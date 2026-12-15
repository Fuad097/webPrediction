"""Ingest layer — S3 (or local CSV) prediction files → Postgres.

See docs/DATA_CONTRACT.md. The source schema is PROVISIONAL, so parsing is
deliberately drift-tolerant (see `columns.py`): unknown columns are preserved in
the prediction `extra` JSON blob rather than dropped, and families of columns
(over/under lines, corner/card lines, alternate scorelines) are discovered by
pattern instead of hard-coded names.
"""
