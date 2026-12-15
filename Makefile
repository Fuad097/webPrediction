# Convenience commands for local development.
# On Windows without `make`, run the underlying command shown for each target
# (e.g. the ingest line) directly in the activated backend venv.

PY ?= backend/.venv/Scripts/python.exe   # Windows venv; on Linux/macOS: backend/.venv/bin/python
SAMPLE ?= data/sample_latest_predictions.csv
GRADED ?= data/sample_graded_predictions.csv

.PHONY: help migrate ingest ingest-sample worker test sample-data

help:
	@echo "migrate       - apply DB migrations (alembic upgrade head)"
	@echo "ingest        - run the daily ingest from S3 (uses env config)"
	@echo "ingest-sample - run the ingest from the local sample CSVs (no S3 needed)"
	@echo "sample-data   - (re)generate the local sample CSVs in data/"
	@echo "worker        - start the Celery worker + beat (needs Redis)"
	@echo "test          - run the backend test suite"

migrate:
	cd backend && .venv/Scripts/python.exe -m alembic upgrade head

# Daily ingest from S3 (bucket/region/prefix come from backend/.env).
ingest:
	cd backend && .venv/Scripts/python.exe -m app.ingest.run

# Local-dev ingest against the committed sample CSVs (no AWS needed).
ingest-sample:
	cd backend && .venv/Scripts/python.exe -m app.ingest.run --file ../$(SAMPLE) --graded ../$(GRADED)

sample-data:
	cd backend && .venv/Scripts/python.exe scripts/make_sample_data.py

worker:
	cd backend && .venv/Scripts/python.exe -m celery -A app.worker.celery_app worker --beat --loglevel=info

test:
	cd backend && .venv/Scripts/python.exe -m pytest -q
