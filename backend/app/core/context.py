from dataclasses import dataclass
from typing import Annotated, Literal

from fastapi import Depends

from app.core.config import Settings, get_settings


@dataclass(frozen=True, slots=True)
class RequestContext:
    """Single-user request boundary hook for future authentication."""

    actor_id: str
    auth_mode: Literal["single_user", "authenticated"] = "single_user"


def get_request_context(
    settings: Annotated[Settings, Depends(get_settings)],
) -> RequestContext:
    """Provide the default single-user request context.

    Future personal authentication can replace or override this dependency
    without altering downstream route or service signatures.
    """
    return RequestContext(actor_id=settings.default_actor_id)
