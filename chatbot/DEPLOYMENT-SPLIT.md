# Zenix AI split-server deployment

## Services

Run these as two independently deployed services on separate server instances.

### Production Server
- Entrypoint: `production_server:app`
- Command: `uvicorn production_server:app --host 0.0.0.0 --port 8000 --workers 1`
- Hosts the customer-facing application and Production APIs.
- The production entrypoint removes legacy `/api/admin/*`, `/admin-api/*`, and `/admin-portal.html` routes from the public Production app.
- Do not set `ENABLE_ADMIN_API_MOUNT=true`.

### Admin Server
- Entrypoint: `admin_backend:app`
- Command: `uvicorn admin_backend:app --host 0.0.0.0 --port 8000 --workers 1`
- Serves the Admin Portal at `/` and `/admin-portal.html`, plus its Admin API.
- Use a dedicated Admin hostname (for example, `admin.zenixai.online`) and restrict access at the firewall/reverse-proxy layer where practical.

## Shared customer data

The Admin service uses the same Firebase/Firestore project as Production so that authorized Admin Portal changes to client accounts are immediately reflected in Production. The Admin service must have its own protected service-account file and must never expose credentials to the browser. Keep Admin credentials, OTP configuration, and service-account files only in the Admin Server environment; do not commit them.

Required Admin Server settings include:
- `ZENIX_ADMIN_EMAIL`
- `ZENIX_ADMIN_SECRET`
- `FIREBASE_SERVICE_ACCOUNT_PATH` (or the supported secure service-account configuration)
- `BREVO_API_KEY`
- `SENDER_EMAIL`
- `SENDER_NAME`
- `ADMIN_ALLOWED_ORIGINS` (include the exact Admin Portal origin)

Production retains its own Firebase service-account configuration for customer-facing operations. Both services must point to the intended same Firebase project/database.

## Important

This repository change separates the application processes and public route surfaces. It does not provision the second server, DNS, TLS, firewall rules, or systemd services. Configure and verify those separately before switching production traffic. Never deploy the Admin service on the Production host if physical server isolation is a requirement.
