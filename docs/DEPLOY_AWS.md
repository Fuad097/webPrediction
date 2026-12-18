# Deploy to AWS — Runbook (single EC2 + docker-compose + RDS)

A pragmatic first production deploy for **webPrediction**: one EC2 box running the app via
docker-compose, a managed **RDS PostgreSQL** for user data (automatic backups), **S3** as the
prediction source (already set up), and **Caddy** for automatic HTTPS. Redis runs as a
container on the box to start (move to ElastiCache later if needed).

> Architecture: `[browser] → Caddy (443, TLS) → frontend + api` · `api/worker → RDS Postgres`
> · `api/worker → redis (container)` · `worker (Celery beat) → S3 daily ingest`.
> The EC2 instance reads S3 via an **IAM role** — no AWS keys stored on the server.

---

## 0. Before AWS — prep the repo (do this first, via Claude Code)

The current compose is for local dev (it ships its own Postgres). Production needs a few
changes. Have Claude Code create these files (see the prompt at the bottom), then push:

- `docker-compose.prod.yml` — api + worker + frontend + **caddy**; **no postgres container**
  (uses RDS via `DATABASE_URL`); redis container kept; no source-code volume mounts; no
  `--reload`; restart policies.
- `Caddyfile` — reverse proxy for your domain with automatic HTTPS, routing `/api` → api and
  everything else → frontend.
- `.env.prod.example` — the production env keys (no secrets).
- `deploy.sh` — `git pull && docker compose -f docker-compose.prod.yml up -d --build`.

Confirm it builds, commit, and push to `main`.

---

## 1. RDS PostgreSQL (managed DB)

1. AWS Console → **RDS → Create database** → **PostgreSQL** → template **Free tier** (or
   `db.t4g.micro`).
2. Name the DB instance (e.g. `webprediction-db`); set a master username + **strong password**
   (save it — goes in the server `.env`).
3. **Region: `ca-central-1`** (same as your S3, lower latency).
4. Public access: **No**. Put it in the **same VPC** as the EC2 you'll create.
5. **Automated backups: enabled** (7–35 days) — this is why we use RDS: user data is protected.
6. Create. When ready, copy the **endpoint** (e.g. `webprediction-db.xxxx.ca-central-1.rds.amazonaws.com`).

> The DB security group must allow inbound **5432 from the EC2's security group** (step 2.5).

---

## 2. EC2 instance (the app server)

1. **EC2 → Launch instance.** Ubuntu Server 24.04 LTS, type **t3.small** (2 GB) or t3.medium.
2. Create/choose a **key pair** (for SSH).
3. **Security group** inbound rules: `22` (SSH, your IP only), `80` (HTTP), `443` (HTTPS).
4. Launch; note the **public IP** (allocate an Elastic IP so it doesn't change).
5. Edit the **RDS** security group → allow inbound `5432` from **this EC2's security group**.

### 2b. IAM role for S3 (no keys on the server)
1. **IAM → Roles → Create role** → trusted entity **AWS service → EC2**.
2. Attach a policy with read access to the bucket (same as `WebPredictionS3Read`):
   `s3:GetObject` + `s3:ListBucket` on `arn:aws:s3:::football-predictor-data-8352586` and `/*`.
3. Name it `webprediction-ec2-s3`, create.
4. **EC2 → your instance → Actions → Security → Modify IAM role** → attach `webprediction-ec2-s3`.

With the role attached, **do not put `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` in the server
`.env`** — boto3 uses the role automatically.

---

## 3. Set up the server

SSH in: `ssh -i your-key.pem ubuntu@<elastic-ip>`

```bash
# Install Docker + compose plugin
sudo apt-get update && sudo apt-get install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu && newgrp docker

# Clone the repo
sudo mkdir -p /opt && sudo chown ubuntu:ubuntu /opt
cd /opt && git clone https://github.com/Fuad097/webPrediction.git
cd webPrediction
```

Create the production env (NOT committed):

```bash
cp .env.prod.example .env    # or backend/.env — match what docker-compose.prod.yml reads
nano .env
```

Fill in:
- `DATABASE_URL=postgresql+psycopg://<user>:<password>@<rds-endpoint>:5432/<dbname>`
- `REDIS_URL=redis://redis:6379/0` (the redis container)
- `JWT_SECRET=<new strong value>`
- `PREDICTIONS_S3_BUCKET=football-predictor-data-8352586`, `AWS_REGION=ca-central-1`,
  `PREDICTIONS_S3_PREFIX=latest/`, `PREDICTIONS_LATEST_KEY=predictions.csv`,
  `PREDICTIONS_GRADED_KEY=track_record.csv`
- **No AWS keys** (the IAM role handles S3).
- `STRIPE_*` (test or live), `CORS_ORIGINS=https://yourdomain.com`
- `INGEST_LOCAL_CSV=` (empty — must stay blank so it reads S3)

---

## 4. Domain + HTTPS (Caddy)

1. Point your domain's **A record** → the EC2 **Elastic IP** (in Route 53 or your registrar).
2. Put the domain in the `Caddyfile` (Caddy fetches a Let's Encrypt cert automatically on first run).

---

## 5. Launch

```bash
cd /opt/webPrediction
docker compose -f docker-compose.prod.yml up -d --build
# apply migrations (if not in the api start command)
docker compose -f docker-compose.prod.yml exec api alembic upgrade head
# seed the first data pull from S3
docker compose -f docker-compose.prod.yml exec api python -m app.ingest.run --no-manifest
```

Check: `docker compose -f docker-compose.prod.yml ps` (all Up), logs clean, then open
`https://yourdomain.com`. The Celery beat now runs the **daily ingest** automatically (21:30
America/Toronto).

---

## 6. Auto-deploy on git push (optional, add later)

EC2 doesn't auto-deploy by itself. Add a **GitHub Actions** workflow that, on push to `main`,
SSHes to the EC2 and runs `deploy.sh` (`git pull && docker compose -f docker-compose.prod.yml up
-d --build`). Store the SSH key + host as GitHub repo **secrets**. (Claude Code can write this
workflow when you're ready.)

---

## 7. Later upgrades (not needed day one)
- **ElastiCache (Redis)** instead of the redis container.
- **Cross-region RDS snapshot copy** + `pg_dump → S3` for disaster recovery (plan §4).
- **CloudFront + ACM** in front, or move to **ECS Fargate** when traffic grows.
- **AWS Secrets Manager** for secrets instead of a server `.env`.

---

## Claude Code prompt — generate the production files (Step 0)

> Create production deploy files for an AWS single-EC2 + docker-compose setup, without changing
> the local dev setup:
> - `docker-compose.prod.yml`: services **api**, **worker**, **frontend**, **redis**, **caddy**.
>   **No postgres service** — the app uses RDS via `DATABASE_URL` from the env. Remove source-code
>   volume mounts and `--reload`; add `restart: unless-stopped`; the frontend should be built and
>   served as static files (production build), not the Vite dev server. Caddy terminates TLS and
>   reverse-proxies `/api` → api and the rest → the frontend; expose only 80/443.
> - `Caddyfile`: a site block for a `${DOMAIN}` with automatic HTTPS, the routing above.
> - `.env.prod.example`: all production env keys (DATABASE_URL, REDIS_URL, JWT_SECRET, the
>   PREDICTIONS_S3_* keys, STRIPE_*, CORS_ORIGINS, DOMAIN) with placeholders and **no secrets**;
>   note that AWS creds are omitted because the EC2 uses an IAM role.
> - `deploy.sh`: `git pull && docker compose -f docker-compose.prod.yml up -d --build`.
> Make sure the api binds the right port behind Caddy, migrations run on deploy, and the frontend
> is production-built. Confirm `docker compose -f docker-compose.prod.yml config` is valid. Commit
> with a clear message. Do not commit any real secrets.
