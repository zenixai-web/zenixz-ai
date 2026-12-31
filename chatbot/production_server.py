"""Production-only FastAPI entrypoint.

The shared app module contains legacy Admin endpoints for backwards compatibility.
This entrypoint removes those routes so the Production service exposes only
customer-facing application APIs. Run the Admin service separately with
    uvicorn admin_backend:app
"""
from app import app

_ADMIN_ONLY_EXACT_PATHS = {"/admin-portal.html"}
_ADMIN_ONLY_PREFIXES = ("/api/admin", "/admin-api")

app.router.routes = [
    route
    for route in app.router.routes
    if not (
        getattr(route, "path", "") in _ADMIN_ONLY_EXACT_PATHS
        or any(
            getattr(route, "path", "").startswith(prefix)
            for prefix in _ADMIN_ONLY_PREFIXES
        )
    )
]
# The OpenAPI document must be rebuilt after filtering the route table.
app.openapi_schema = None
