"""SQLAlchemy models.

Importing this package imports every model so that `Base.metadata` is fully
populated — Alembic autogenerate and `create_all` both rely on that.
"""
from app.models.match import Match  # noqa: F401
from app.models.prediction import Prediction  # noqa: F401
from app.models.subscription import Subscription  # noqa: F401
from app.models.track_record import TrackRecord  # noqa: F401
from app.models.user import User  # noqa: F401

__all__ = ["Match", "Prediction", "TrackRecord", "User", "Subscription"]
