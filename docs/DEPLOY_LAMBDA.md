# Deploy — AWS Lambda (serverless)

Serverless deployment of the webprediction backend + frontend. Replaces the EC2/Docker
runbook (`DEPLOY_AWS.md`). The daily ingest moves from Celery beat to a scheduled Lambda;
Redis/Celery are not used.

## Architecture

```
            ┌──────────── CloudFront (HTTPS, *.cloudfront.net) ────────────┐
Browser ──▶ │  /           -> S3 (static React build)                      │
            │  /api/*      -> API Lambda Function URL                       │
            └──────────────────────────────────────────────────────────────┘

API Lambda (container image, in VPC)  ──▶  RDS Postgres  (webprediction DB)
Ingest Lambda (same image, in VPC)    ──▶  S3 (predictions feed)  + RDS
   ▲ EventBridge daily schedule
```

- **One container image** (`backend/Dockerfile.lambda`), three handlers (`app/lambda_app.py`):
  `handler` (API), `ingest_handler` (daily), `migrate_handler` (one-off).
- Lambdas run **inside the VPC** to reach the private RDS. They reach S3 through a **free
  S3 gateway VPC endpoint** (no NAT gateway, so no ~$32/mo cost). The API Lambda needs only
  RDS. Stripe (outbound internet) is deferred until a NAT gateway is added — billing is not
  live yet.
- **No RDS Proxy** initially (low traffic). Add it later if connections climb.

## Known values (account 511452423361, region ca-central-1)

| Thing | Value |
|---|---|
| RDS endpoint | `football-db.c3ukmkqwur46.ca-central-1.rds.amazonaws.com:5432` |
| DB / user | `webprediction` / `fp_admin` (password in your notes, not here) |
| RDS security group | `football-db-sg` (sg-0270dc8321c316495) — **teammate's; only ADD inbound** |
| VPC | `vpc-07ccf2de47cda034c` |
| S3 bucket | `football-predictor-data-8352586` (prefix `latest/`) |

> The `webprediction` DB is already migrated (from the EC2 deploy), so `migrate_handler`
> is only needed when new migrations are added.

---

## Stage 1 — Backend API Lambda

### 1a. ECR repo + build/push (local, PowerShell + Docker)

```powershell
$ACCOUNT="511452423361"; $REGION="ca-central-1"; $REPO="webprediction-api"
aws ecr create-repository --repository-name $REPO --region $REGION
aws ecr get-login-password --region $REGION | docker login --username AWS --password-stdin "$ACCOUNT.dkr.ecr.$REGION.amazonaws.com"

# build the Lambda image from the backend folder
docker build -f backend/Dockerfile.lambda -t "$REPO:latest" ./backend
docker tag "$REPO:latest" "$ACCOUNT.dkr.ecr.$REGION.amazonaws.com/$REPO:latest"
docker push "$ACCOUNT.dkr.ecr.$REGION.amazonaws.com/$REPO:latest"
```

### 1b. IAM execution role

Create role `webprediction-lambda` (trusted entity: Lambda) with:
- `AWSLambdaVPCAccessExecutionRole` (ENI + CloudWatch logs for VPC Lambdas)
- an inline policy allowing `s3:GetObject` + `s3:ListBucket` on the bucket (for ingest).

### 1c. Lambda security group + RDS inbound

- Create SG `webprediction-lambda-sg` in the VPC (no inbound rules needed).
- On the **RDS** SG `football-db-sg`, **ADD** an inbound rule: Postgres 5432, source =
  `webprediction-lambda-sg`. Do not remove existing rules. (Confirm with the teammate.)

### 1d. S3 gateway VPC endpoint (free)

VPC console → Endpoints → Create → service `com.amazonaws.ca-central-1.s3` (Gateway) →
VPC `vpc-07ccf2de47cda034c` → select the route tables of the Lambda subnets. This lets the
in-VPC ingest Lambda reach S3 with no NAT.

### 1e. Create the API Lambda

Lambda console → Create function → **Container image** → image = the ECR URI above →
role = `webprediction-lambda`. Then:
- **General**: memory 512 MB, timeout 30 s.
- **VPC**: the VPC, its private subnets, SG `webprediction-lambda-sg`.
- **Environment variables**:
  ```
  DATABASE_URL=postgresql+psycopg://fp_admin:<password>@football-db.c3ukmkqwur46.ca-central-1.rds.amazonaws.com:5432/webprediction
  JWT_SECRET=<long random>
  CORS_ORIGINS=https://<your-cloudfront-domain>
  APP_ENV=production
  # S3 creds intentionally UNSET -> boto3 uses the execution role
  ```
- **Function URL**: Configure → Auth type **NONE** (the app does its own auth). Note the URL.

Test: `GET <function-url>/health` → `{"status":"ok"}`.

---

## Stage 2 — Ingest Lambda (daily)

- Create a second Lambda from the **same image**; in **Image config → Command** set
  `app.lambda_app.ingest_handler`. Same role, VPC, SG, env vars, timeout 120 s, memory 512 MB.
- **EventBridge Scheduler** → daily rule (e.g. `cron(0 6 * * ? *)` UTC) → target this Lambda.
- Test: invoke manually → check it returns a row-count summary and the site shows data.

---

## Stage 3 — Frontend (S3 + CloudFront)

> CloudFront still needs the one-off **account verification** (the earlier "account must be
> verified" error). Open an AWS Support case first; the backend above works without it.

1. Build with the API URL:
   ```powershell
   cd frontend
   $env:VITE_API_URL="<function-url>"   # or the CloudFront /api origin
   npm run build
   ```
2. Create an S3 bucket for the site; upload `frontend/dist/`.
3. CloudFront distribution (Origin = S3 for `/`, plus a behavior routing `/api/*` to the
   API Lambda Function URL, cache disabled on `/api`). Viewer protocol: redirect to HTTPS.
4. Set the Lambda `CORS_ORIGINS` (and `CHECKOUT_*`) to the CloudFront URL; redeploy env.

---

## Notes

- **Migrations**: already at head on `webprediction`. For a future migration, deploy a
  Lambda (or reuse one) with command `app.lambda_app.migrate_handler` and invoke once.
- **Connections**: no RDS Proxy yet. If `too many connections` appears, add RDS Proxy and
  point `DATABASE_URL` at its endpoint.
- **Stripe / billing**: needs outbound internet → add a NAT gateway (cost) or move billing
  out of the VPC. Deferred until payments go live.
- **Redeploy** after a code change: rebuild + push the image (Stage 1a), then
  `aws lambda update-function-code --function-name <name> --image-uri <uri>` for each Lambda.
