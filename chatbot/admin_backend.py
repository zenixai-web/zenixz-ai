"""Zenix AI standalone Admin API and Admin Portal server.
Deploy this application independently from the customer-facing Production API.
It manages authorized Admin Portal operations and the shared Firestore client
records, plus Admin OTP/session and audit collections.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
from pathlib import Path
import secrets
import time
import urllib.request
from datetime import datetime, timezone
from typing import Any

import firebase_admin
from firebase_admin import credentials, firestore
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

APP_NAME = "Zenix AI Admin API"
ADMIN_EMAIL = os.getenv("ZENIX_ADMIN_EMAIL", "").strip().lower()
ADMIN_SECRET = os.getenv("ZENIX_ADMIN_SECRET", "").strip()
SESSION_TTL = 8 * 60 * 60
OTP_TTL = 5 * 60
OTP_RESEND_SECONDS = 60
MAX_OTP_ATTEMPTS = 5


def _utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _sha(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _admin_email_doc(email: str) -> str:
    return _sha(email.strip().lower())


def _init_firebase():
    if firebase_admin._apps:
        return firestore.client()
    raw = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
    path = os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH", "").strip()
    if raw:
        data = json.loads(raw)
        if data.get("private_key"):
            data["private_key"] = data["private_key"].replace("\\n", "\n")
        cred = credentials.Certificate(data)
    elif path:
        cred = credentials.Certificate(path)
    else:
        # Render must be configured with one of the service-account options.
        raise RuntimeError("Firebase service account is not configured")
    firebase_admin.initialize_app(cred)
    return firestore.client()


def _db():
    try:
        return _init_firebase()
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Firebase unavailable: {exc}") from exc


app = FastAPI(title=APP_NAME, version="1.0.0")

origins = [x.strip().rstrip("/") for x in os.getenv("ADMIN_ALLOWED_ORIGINS", "").split(",") if x.strip()]
if not origins:
    # Production Admin Portal and the isolated Test Complaints Admin Portal.
    origins = ["https://zenixai.online", "https://test-complaints.onrender.com"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    # Permit local VS Code Live Server previews; protected admin routes still
    # require the verified OTP session and Admin Secret.
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "X-Admin-Secret", "X-Admin-Portal-Token"],
    max_age=600,
)


class EmailRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)


class OTPVerify(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    otp: str = Field(min_length=6, max_length=6)


class ClientUpdate(BaseModel):
    data: dict[str, Any] = Field(default_factory=dict)


def _send_otp(email: str, code: str) -> None:
    api_key = os.getenv("BREVO_API_KEY", "").strip()
    sender_email = os.getenv("SENDER_EMAIL", "").strip()
    sender_name = os.getenv("SENDER_NAME", "Zenix AI").strip()
    if not api_key or not sender_email:
        raise HTTPException(status_code=503, detail="Admin OTP email is not configured in Render")
    payload = {
        "sender": {"name": sender_name, "email": sender_email},
        "to": [{"email": email}],
        "subject": "Zenix AI — Admin Portal Verification Code",
        "htmlContent": (
            "<div style='font-family:Arial,sans-serif;line-height:1.6'>"
            "<h3>Zenix AI Admin Portal</h3><p>Your verification code:</p>"
            f"<p style='font-size:28px;font-weight:bold;letter-spacing:6px'>{code}</p>"
            "<p>This code expires in 5 minutes. If you did not request it, ignore this email.</p></div>"
        ),
    }
    req = urllib.request.Request(
        "https://api.brevo.com/v3/smtp/email",
        data=json.dumps(payload).encode("utf-8"),
        headers={"accept": "application/json", "api-key": api_key, "content-type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as response:
            if response.status not in (200, 201, 202):
                raise RuntimeError(f"Brevo returned HTTP {response.status}")
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Could not send Admin OTP email") from exc


def _require_admin(x_admin_secret: str | None, x_admin_portal_token: str | None):
    if not ADMIN_SECRET or not x_admin_secret or not hmac.compare_digest(x_admin_secret, ADMIN_SECRET):
        raise HTTPException(status_code=403, detail="Admin authorization failed")
    if not x_admin_portal_token:
        raise HTTPException(status_code=401, detail="Verify the email OTP first")
    db = _db()
    token_doc = db.collection("admin_portal_sessions").document(_sha(x_admin_portal_token)).get()
    row = token_doc.to_dict() if token_doc.exists else None
    if not row or float(row.get("expires_at", 0)) <= time.time():
        raise HTTPException(status_code=401, detail="Admin session expired. Sign in again")
    if not ADMIN_EMAIL or not hmac.compare_digest(str(row.get("email", "")).lower(), ADMIN_EMAIL):
        raise HTTPException(status_code=403, detail="Admin session is not authorized")
    return db

def _maintenance_doc_id() -> str:
    explicit = str(os.getenv("ZENIX_MAINTENANCE_DOC_ID") or "").strip()
    if explicit:
        return explicit
    service_hint = " ".join((
        str(os.getenv("RENDER_EXTERNAL_URL") or ""),
        str(os.getenv("RENDER_SERVICE_NAME") or ""),
    )).lower()
    return "maintenance_test" if "test-complaints" in service_hint or "test_complaints" in service_hint else "maintenance"


class SystemMaintenanceUpdate(BaseModel):
    maintenance_mode: bool
    maintenance_message: str = Field(default="", max_length=500)
    maintenance_exempt_client_ids: list[str] = Field(default_factory=list, max_length=200)
    maintenance_scheduled_at: str = Field(default="", max_length=64)
    maintenance_duration_hours: int = Field(default=3, ge=1, le=24)
    maintenance_notice: str = Field(default="", max_length=500)


@app.get("/api/admin/portal/maintenance")
def get_system_maintenance(
    x_admin_secret: str | None = Header(default=None),
    x_admin_portal_token: str | None = Header(default=None),
):
    db = _require_admin(x_admin_secret, x_admin_portal_token)
    snap = db.collection("system").document(_maintenance_doc_id()).get()
    raw = snap.to_dict() if snap.exists else {}
    ids = raw.get("maintenance_exempt_client_ids") if isinstance(raw.get("maintenance_exempt_client_ids"), list) else []
    scheduled_at = str(raw.get("maintenance_scheduled_at") or "").strip()
    duration_hours = max(1, min(24, int(raw.get("maintenance_duration_hours") or 3)))
    now = datetime.now(timezone.utc)
    scheduled_active = False
    scheduled_pending = False
    scheduled_end_at = ""
    if scheduled_at:
        try:
            scheduled_dt = datetime.fromisoformat(scheduled_at.replace("Z", "+00:00"))
            if scheduled_dt.tzinfo is None:
                scheduled_dt = scheduled_dt.replace(tzinfo=timezone.utc)
            scheduled_start = scheduled_dt.astimezone(timezone.utc)
            scheduled_end = scheduled_start + timedelta(hours=duration_hours)
            scheduled_active = scheduled_start <= now < scheduled_end
            scheduled_pending = now < scheduled_start
            scheduled_end_at = scheduled_end.isoformat()
        except (TypeError, ValueError):
            scheduled_active = False
            scheduled_pending = False
    started_at = str(raw.get("maintenance_started_at") or "").strip()
    manual_active = bool(raw.get("maintenance_mode", False))
    manual_end_at = ""
    if manual_active and started_at:
        try:
            started_dt = datetime.fromisoformat(started_at.replace("Z", "+00:00"))
            if started_dt.tzinfo is None:
                started_dt = started_dt.replace(tzinfo=timezone.utc)
            manual_end = started_dt.astimezone(timezone.utc) + timedelta(hours=duration_hours)
            manual_end_at = manual_end.isoformat()
            manual_active = now < manual_end
        except (TypeError, ValueError):
            pass
    active = bool(manual_active or scheduled_active)
    return {
        "ok": True,
        "maintenance_mode": active,
        "maintenance_active": active,
        "maintenance_scheduled_active": scheduled_active,
        "maintenance_scheduled": scheduled_pending,
        "maintenance_message": str(raw.get("maintenance_message") or "Zenix AI is temporarily unavailable for scheduled maintenance.")[:500],
        "maintenance_exempt_client_ids": sorted({str(x).strip().upper() for x in ids if str(x).strip()}),
        "maintenance_scheduled_at": scheduled_at[:64],
        "maintenance_duration_hours": duration_hours,
        "maintenance_end_at": scheduled_end_at or manual_end_at,
        "maintenance_started_at": started_at[:64],
        "maintenance_notice": str(raw.get("maintenance_notice") or "")[:500],
        "updated_at": raw.get("updated_at") or "",
    }

class MaintenanceBypassUpdate(BaseModel):
    maintenance_exempt_client_ids: list[str] = Field(default_factory=list, max_length=200)


@app.post("/api/admin/portal/maintenance/bypass")
def save_maintenance_bypass(
    payload: MaintenanceBypassUpdate,
    x_admin_secret: str | None = Header(default=None),
    x_admin_portal_token: str | None = Header(default=None),
):
    """Update only the bypass Client ID list; preserve every other maintenance setting."""
    db = _require_admin(x_admin_secret, x_admin_portal_token)
    exempt_ids = sorted({
        str(value or "").strip().upper()[:100]
        for value in payload.maintenance_exempt_client_ids
        if str(value or "").strip()
    })[:200]
    ref = db.collection("system").document(_maintenance_doc_id())
    updated_at = _utc_iso()
    try:
        ref.set({
            "maintenance_exempt_client_ids": exempt_ids,
            "updated_at": updated_at,
        }, merge=True)
        saved = ref.get()
        raw = saved.to_dict() if saved.exists else {}
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Could not save maintenance bypass Client IDs to Firestore") from exc
    saved_ids = sorted({
        str(value).strip().upper()
        for value in (raw.get("maintenance_exempt_client_ids") or [])
        if str(value).strip()
    }) if isinstance(raw.get("maintenance_exempt_client_ids"), list) else []
    db.collection("admin_portal_audit").add({
        "action": "maintenance_bypass_client_ids_updated",
        "exempt_client_count": len(saved_ids),
        "at": updated_at,
        "by": ADMIN_EMAIL,
    })
    return {
        "ok": True,
        "maintenance_exempt_client_ids": saved_ids,
        "maintenance_scheduled_at": str(raw.get("maintenance_scheduled_at") or ""),
        "maintenance_mode": bool(raw.get("maintenance_mode", False)),
    }


@app.post("/api/admin/portal/maintenance")
def save_system_maintenance(
    payload: SystemMaintenanceUpdate,
    x_admin_secret: str | None = Header(default=None),
    x_admin_portal_token: str | None = Header(default=None),
):
    db = _require_admin(x_admin_secret, x_admin_portal_token)
    message = payload.maintenance_message.strip() or "Zenix AI is temporarily unavailable for scheduled maintenance. Please try again later."
    exempt_ids = sorted({
        str(value or "").strip().upper()[:100]
        for value in payload.maintenance_exempt_client_ids
        if str(value or "").strip()
    })
    state = {
        "maintenance_mode": bool(payload.maintenance_mode),
        "maintenance_started_at": _utc_iso() if payload.maintenance_mode else "",
        "maintenance_duration_hours": payload.maintenance_duration_hours,
        "maintenance_message": message[:500],
        "maintenance_exempt_client_ids": exempt_ids[:200],
        "maintenance_scheduled_at": payload.maintenance_scheduled_at.strip()[:64] if payload.maintenance_mode or payload.maintenance_scheduled_at.strip() else "",
        "maintenance_duration_hours": payload.maintenance_duration_hours,
        "maintenance_notice": payload.maintenance_notice.strip()[:500] if payload.maintenance_mode or payload.maintenance_scheduled_at.strip() else "",
        "updated_at": _utc_iso(),
    }
    try:
        db.collection("system").document(_maintenance_doc_id()).set(state, merge=True)
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Could not save system maintenance settings to Firestore") from exc
    db.collection("admin_portal_audit").add({
        "action": "system_maintenance_updated",
        "maintenance_mode": state["maintenance_mode"],
        "exempt_client_count": len(exempt_ids),
        "at": state["updated_at"],
        "by": ADMIN_EMAIL,
    })
    return {"ok": True, **state}


@app.get("/")
@app.get("/admin-portal.html")
def root():
    # Serve the Admin Portal from the isolated Admin service itself.
    portal_path = Path(__file__).resolve().parent / "admin-portal.html"
    if not portal_path.is_file():
        raise HTTPException(status_code=404, detail="Admin Portal frontend not found")
    return FileResponse(
        portal_path,
        media_type="text/html",
        headers={"Cache-Control": "no-store"},
    )


@app.get("/health")
def health():
    # Do not expose Firebase errors, credentials, or environment values publicly.
    return {"ok": True, "service": APP_NAME, "timestamp": _utc_iso()}


@app.post("/api/admin/portal/request-otp")
def request_otp(payload: EmailRequest, request: Request):
    email = payload.email.strip().lower()
    if not ADMIN_EMAIL or not hmac.compare_digest(email, ADMIN_EMAIL):
        raise HTTPException(status_code=403, detail="This email is not authorized")
    db = _db()
    ref = db.collection("admin_portal_otps").document(_admin_email_doc(email))
    old_snap = ref.get()
    old = old_snap.to_dict() if old_snap.exists else {}
    if time.time() - float((old or {}).get("last_sent_at", 0)) < OTP_RESEND_SECONDS:
        raise HTTPException(status_code=429, detail="Please wait 60 seconds before requesting another code")
    code = f"{secrets.randbelow(900000) + 100000}"
    ref.set({
        "email": email,
        "otp_hash": _sha(code),
        "expires_at": time.time() + OTP_TTL,
        "last_sent_at": time.time(),
        "attempts": 0,
        "created_at": _utc_iso(),
        "request_ip": request.client.host if request.client else "unknown",
    })
    _send_otp(email, code)
    return {"ok": True, "expires_in": OTP_TTL}


@app.post("/api/admin/portal/verify-otp")
def verify_otp(payload: OTPVerify, request: Request):
    email = payload.email.strip().lower()
    if not payload.otp.isdigit():
        raise HTTPException(status_code=400, detail="OTP must contain exactly 6 digits")
    if not ADMIN_EMAIL or not hmac.compare_digest(email, ADMIN_EMAIL):
        raise HTTPException(status_code=403, detail="Admin email is not authorized")
    db = _db()
    ref = db.collection("admin_portal_otps").document(_admin_email_doc(email))
    snap = ref.get()
    row = snap.to_dict() if snap.exists else None
    if not row:
        raise HTTPException(status_code=400, detail="Request a new OTP first")
    attempts = int(row.get("attempts", 0))
    if attempts >= MAX_OTP_ATTEMPTS or time.time() > float(row.get("expires_at", 0)):
        ref.delete()
        raise HTTPException(status_code=400, detail="OTP expired or too many attempts. Request a new code")
    if not hmac.compare_digest(_sha(payload.otp), str(row.get("otp_hash", ""))):
        next_attempts = attempts + 1
        ref.set({"attempts": next_attempts}, merge=True)
        ip = request.client.host if request.client else "unknown"
        db.collection("admin_security_events").add({
            "type": "otp_failed", "severity": "warning" if next_attempts < 3 else "high",
            "message": f"Incorrect admin OTP attempt ({next_attempts}/{MAX_OTP_ATTEMPTS})",
            "email": email, "ip": ip, "user_agent": request.headers.get("user-agent", ""),
            "created_at": _utc_iso(), "acknowledged": False,
        })
        if next_attempts >= 3:
            db.collection("admin_security_events").add({
                "type": "repeated_otp_failures", "severity": "high",
                "message": "Repeated incorrect OTP attempts detected",
                "email": email, "ip": ip, "user_agent": request.headers.get("user-agent", ""),
                "created_at": _utc_iso(), "acknowledged": False,
            })
        raise HTTPException(status_code=400, detail="Incorrect OTP")
    ref.delete()
    token = secrets.token_urlsafe(48)
    ip = request.client.host if request.client else "unknown"
    user_agent = request.headers.get("user-agent", "")
    settings_ref = db.collection("admin_portal_security_state").document(_admin_email_doc(email))
    previous_snap = settings_ref.get()
    previous = previous_snap.to_dict() if previous_snap.exists else {}
    if previous.get("last_login_ip") and previous.get("last_login_ip") != ip:
        db.collection("admin_security_events").add({
            "type": "new_ip", "severity": "warning", "message": "Admin login from a new IP address",
            "email": email, "ip": ip, "previous_ip": previous.get("last_login_ip"),
            "user_agent": user_agent, "created_at": _utc_iso(), "acknowledged": False,
        })
    if previous.get("last_user_agent") and previous.get("last_user_agent") != user_agent:
        db.collection("admin_security_events").add({
            "type": "new_device", "severity": "warning", "message": "Admin login from a new browser or device",
            "email": email, "ip": ip, "user_agent": user_agent,
            "created_at": _utc_iso(), "acknowledged": False,
        })
    settings_ref.set({"last_login_ip": ip, "last_user_agent": user_agent, "last_login_at": _utc_iso()}, merge=True)
    token_hash = _sha(token)
    db.collection("admin_portal_sessions").document(token_hash).set({
        "email": email, "ip": ip, "user_agent": user_agent,
        "created_at": _utc_iso(), "expires_at": time.time() + SESSION_TTL,
    })
    db.collection("admin_security_events").add({
        "type": "admin_login", "severity": "info", "message": "Admin login successful",
        "email": email, "ip": ip, "user_agent": user_agent,
        "created_at": _utc_iso(), "acknowledged": False,
    })
    return {"ok": True, "session_token": token, "expires_in": SESSION_TTL}


@app.get("/api/admin/portal/security-events")
def list_security_events(limit: int = 100, x_admin_secret: str | None = Header(default=None), x_admin_portal_token: str | None = Header(default=None)):
    db = _require_admin(x_admin_secret, x_admin_portal_token)
    limit = max(1, min(int(limit), 200))
    rows = []
    for doc in db.collection("admin_security_events").stream():
        row = doc.to_dict() or {}
        rows.append({"id": doc.id, **{k: row.get(k) for k in ("type", "severity", "message", "email", "ip", "previous_ip", "user_agent", "created_at", "acknowledged")}})
    rows.sort(key=lambda x: str(x.get("created_at") or ""), reverse=True)
    return {"ok": True, "events": rows[:limit], "unacknowledged": sum(1 for x in rows if not x.get("acknowledged"))}


class SecurityEventAck(BaseModel):
    event_id: str = Field(min_length=1, max_length=200)


@app.post("/api/admin/portal/security-events/acknowledge")
def acknowledge_security_event(payload: SecurityEventAck, x_admin_secret: str | None = Header(default=None), x_admin_portal_token: str | None = Header(default=None)):
    db = _require_admin(x_admin_secret, x_admin_portal_token)
    ref = db.collection("admin_security_events").document(payload.event_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Security event not found")
    ref.set({"acknowledged": True, "acknowledged_at": _utc_iso(), "acknowledged_by": ADMIN_EMAIL}, merge=True)
    return {"ok": True, "acknowledged": True}


SAFE_CLIENT_FIELDS = (
    "client_id", "email", "username", "generated_username", "store_name",
    "business_reg_no", "br_number", "plan", "plan_active", "is_premium",
    "expires_at", "conversations_limit", "conversations_used", "ai_credits_usd", "stock_deduction_enabled",
    "file_storage_mb", "file_storage_limit_mb", "vector_db_mb", "vector_db_limit_mb",
    "table_rows_used", "table_rows_limit", "registration_ip", "last_login_ip", "last_login_at",
    "last_login_device", "last_login_model", "last_login_platform", "last_login_browser", "last_login_user_agent", "stock_webapp_url",
    "stock_csv_url", "widget_options", "suspended", "order_automation_access",
    "order_workflow_enabled", "contact_phone", "business_area", "delivery_info",
    "bank_details", "bank_accounts", "basic_info", "knowledge_base", "ai_fallback_message", "ai_fallback_contact", "dashboard_lang", "otp_limit_mode", "staff_link_limit", "staff_order_access_enabled",
    "feature_permissions", "show_microphone_button", "hide_branding", "strict_off_topic",
    "appearance", "public_preview_enabled", "maintenance_enabled", "maintenance_message",
    "verification_status", "verified_at", "verified_by",
    "onboarding_required", "onboarding_completed", "onboarding_step",
    "onboarding_status", "onboarding_submitted_at", "business_type",
    "business_description", "trial_offer_eligible", "trial_offer_dismissed", "trial_3_days_used", "trial_10_days_used", "trial_started_at",
)


def _safe_client(cid: str, raw: dict[str, Any]) -> dict[str, Any]:
    result = {key: raw.get(key) for key in SAFE_CLIENT_FIELDS if key in raw}
    result["client_id"] = str(raw.get("client_id") or cid).upper()
    # Legacy accounts without this field are treated as verified; do not mutate them.
    status = str(raw.get("verification_status") or "verified").strip().lower()
    onboarding_pending = bool(raw.get("onboarding_required")) and not bool(raw.get("onboarding_completed"))
    result["verification_status"] = "unverified" if status == "unverified" or onboarding_pending else "verified"
    result["verified_at"] = raw.get("verified_at") or ""
    result["verified_by"] = raw.get("verified_by") or ""
    result["email"] = str(raw.get("email") or raw.get("owner_email") or "")
    result["username"] = str(raw.get("username") or raw.get("generated_username") or "")
    result["store_name"] = str(raw.get("store_name") or "")
    result["plan"] = str(raw.get("plan") or "normal")
    # Older client documents may store the balance only as `ai_credits`.
    # Always expose a populated value so the Admin form can save it unchanged.
    result["ai_credits_usd"] = raw.get("ai_credits_usd", raw.get("ai_credits", 0.0))
    result["ai_fallback_message"] = str(raw.get("ai_fallback_message") or "")
    result["ai_fallback_contact"] = str(raw.get("ai_fallback_contact") or raw.get("contact_phone") or raw.get("whatsapp_number") or "")
    result["staff_link_limit"] = max(1, min(int(raw.get("staff_link_limit", 5) or 5), 100))
    result["staff_order_access_enabled"] = bool(raw.get("staff_order_access_enabled", False))
    result["plan_active"] = bool(raw.get("plan_active", False))
    result["suspended"] = bool(raw.get("suspended", False))
    result["is_premium"] = bool(raw.get("is_premium", "premium" in result["plan"].lower()))
    result["widget_options"] = raw.get("widget_options") if isinstance(raw.get("widget_options"), dict) else {}
    result["feature_permissions"] = raw.get("feature_permissions") if isinstance(raw.get("feature_permissions"), dict) else {}
    appearance = raw.get("appearance") if isinstance(raw.get("appearance"), dict) else {}
    result["appearance"] = appearance
    result["chat_icon_scheme"] = str(appearance.get("chatIconScheme") or "gradient")
    result["user_guide"] = str(appearance.get("userGuide") or "")
    result["usage_rules"] = str(appearance.get("usageRules") or "")
    result["public_preview_enabled"] = bool(raw.get("public_preview_enabled", True))
    result["maintenance_enabled"] = bool(raw.get("maintenance_enabled", False))
    result["maintenance_message"] = str(raw.get("maintenance_message") or "")
    return result


@app.get("/api/admin/portal/clients")
def list_clients(x_admin_secret: str | None = Header(default=None), x_admin_portal_token: str | None = Header(default=None)):
    db = _require_admin(x_admin_secret, x_admin_portal_token)
    try:
        docs = db.collection("clients").stream()
        clients = []
        google_services = ("drive", "sheets", "docs", "gmail")
        for doc in docs:
            raw = doc.to_dict() or {}
            safe = _safe_client(doc.id, raw)
            connections = {service: False for service in google_services}
            try:
                for connection_doc in doc.reference.collection("google_connections").stream():
                    service = str(connection_doc.id or "").strip().lower()
                    connection_data = connection_doc.to_dict() or {}
                    if service in connections and connection_data.get("refresh_token_encrypted"):
                        connections[service] = True
            except Exception:
                pass
            safe["google_connections"] = connections
            clients.append(safe)
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Could not read client records from Firestore") from exc
    clients.sort(key=lambda c: (c.get("store_name", "").lower(), c["client_id"]))
    return {"ok": True, "clients": clients, "storage": "firestore"}


EDITABLE_TEXT = {
    "email", "username", "store_name", "business_reg_no", "plan", "expires_at",
    "dashboard_lang", "otp_limit_mode", "contact_phone", "business_area",
    "delivery_info", "bank_details", "basic_info", "knowledge_base", "ai_fallback_message", "ai_fallback_contact",
    "stock_csv_url", "stock_webapp_url", "chat_icon_scheme", "user_guide", "usage_rules",
    "maintenance_message",
}
EDITABLE_NUMBERS = {
    "conversations_limit", "conversations_used", "ai_credits_usd", "file_storage_mb",
    "file_storage_limit_mb", "vector_db_mb", "vector_db_limit_mb", "table_rows_used", "table_rows_limit", "staff_link_limit",
}
EDITABLE_BOOLEANS = {
    "plan_active", "suspended", "is_premium", "order_automation_access",
    "order_workflow_enabled", "stock_deduction_enabled", "public_preview_enabled", "staff_order_access_enabled", "show_attachment_button", "show_language_switcher",
    "show_theme_toggle", "show_refresh_button", "show_choice_cards",
    "show_microphone_button", "hide_branding", "strict_off_topic", "maintenance_enabled",
}
FEATURE_KEYS = {
    "basic_edition", "advanced_workflow_builder", "knowledge_base", "stock_csv_integration",
    "stock_webapp_integration", "order_tracking", "order_automation", "payment_proof_upload",
    "bank_transfer", "cash_on_delivery", "webhook_integration", "custom_branding",
    "file_attachments", "voice_input", "language_switcher", "theme_switcher", "choice_cards",
}


@app.get("/api/admin/portal/staff-links")
def list_staff_links(client_id: str, x_admin_secret: str | None = Header(default=None), x_admin_portal_token: str | None = Header(default=None)):
    db = _require_admin(x_admin_secret, x_admin_portal_token)
    cid = client_id.strip().upper()
    links = []
    for doc in db.collection("staff_access_links").where("client_id", "==", cid).stream():
        row = doc.to_dict() or {}
        links.append({"link_id": row.get("link_id"), "label": row.get("label"), "created_at": row.get("created_at"), "expires_at": row.get("expires_at"), "revoked": bool(row.get("revoked")), "can_view_orders": bool(row.get("can_view_orders", True)), "can_access_full_tracking": bool(row.get("can_access_full_tracking")), "can_confirm_orders": bool(row.get("can_confirm_orders")), "can_verify_payments": bool(row.get("can_verify_payments")), "last_access_at": row.get("last_access_at"), "last_access_ip": row.get("last_access_ip"), "last_access_user_agent": row.get("last_access_user_agent"), "last_access_device": row.get("last_access_device"), "last_access_model": row.get("last_access_model"), "last_access_count": int(row.get("unique_device_count") or len(row.get("access_devices") if isinstance(row.get("access_devices"), list) else [])), "access_devices": row.get("access_devices") if isinstance(row.get("access_devices"), list) else []})
    links.sort(key=lambda x: str(x.get("created_at") or ""), reverse=True)
    logs = []
    for doc in db.collection("staff_access_logs").where("client_id", "==", cid).stream():
        row = doc.to_dict() or {}
        logs.append({k: row.get(k) for k in ("link_id", "ip", "accessed_at", "action", "order_id", "status", "device", "user_agent", "can_confirm_orders", "can_verify_payments", "revoked")})
    logs.sort(key=lambda x: str(x.get("accessed_at") or ""), reverse=True)
    return {"ok": True, "client_id": cid, "links": links, "logs": logs[:200]}


class StaffLinkAdminUpdate(BaseModel):
    client_id: str = Field(min_length=1, max_length=100)
    link_id: str = Field(min_length=8, max_length=80)
    label: str = Field(min_length=1, max_length=80)
    can_view_orders: bool = True
    can_access_full_tracking: bool = False
    can_confirm_orders: bool = False
    can_verify_payments: bool = False
    revoked: bool = False


def _staff_link_control_seed(db, client_id: str) -> list[str]:
    now = time.time()
    ids = []
    for item in db.collection("staff_access_links").where("client_id", "==", client_id).stream():
        row = item.to_dict() or {}
        if row.get("revoked") is not True and float(row.get("expires_at_ts") or 0) > now:
            ids.append(item.id)
    return ids


@app.post("/api/admin/portal/staff-link/update")
def update_staff_link(payload: StaffLinkAdminUpdate, x_admin_secret: str | None = Header(default=None), x_admin_portal_token: str | None = Header(default=None)):
    db = _require_admin(x_admin_secret, x_admin_portal_token)
    cid = payload.client_id.strip().upper()
    target_ref = None
    for item in db.collection("staff_access_links").where("client_id", "==", cid).stream():
        row = item.to_dict() or {}
        if str(row.get("link_id") or "") == payload.link_id:
            target_ref = item.reference
            break
    if target_ref is None:
        raise HTTPException(status_code=404, detail="Staff link not found")

    links_collection = db.collection("staff_access_links")
    control_ref = db.collection("staff_access_controls").document(cid)
    seed_ids = _staff_link_control_seed(db, cid)
    transaction = db.transaction()

    @firestore.transactional
    def _apply_admin_link_update(txn):
        control_snap = control_ref.get(transaction=txn)
        control = control_snap.to_dict() or {} if control_snap.exists else {}
        stored_ids = control.get("active_link_ids") if isinstance(control.get("active_link_ids"), list) else []
        candidate_ids = list(dict.fromkeys([*(str(value) for value in stored_ids if value), *seed_ids]))
        if target_ref.id not in candidate_ids:
            candidate_ids.append(target_ref.id)

        snapshots = {}
        for digest in candidate_ids:
            ref = links_collection.document(digest)
            snapshots[digest] = txn.get(ref)
        target_snap = snapshots.get(target_ref.id)
        if target_snap is None or not target_snap.exists:
            raise HTTPException(status_code=404, detail="Staff link not found")

        now = time.time()
        active_ids = []
        active_confirmers = []
        for digest, snap in snapshots.items():
            row = snap.to_dict() or {} if snap.exists else {}
            if row.get("revoked") is not True and float(row.get("expires_at_ts") or 0) > now:
                active_ids.append(digest)
                if row.get("can_confirm_orders") is True:
                    active_confirmers.append(digest)

        target_row = target_snap.to_dict() or {}
        if target_row.get("revoked") is True and not payload.revoked:
            raise HTTPException(status_code=409, detail="Revoked staff links cannot be reactivated. Create a new staff link instead.")
        can_confirm = bool(payload.can_view_orders and payload.can_confirm_orders and not payload.revoked)
        target_is_active = target_ref.id in active_ids
        if can_confirm and target_is_active:
            other_confirmers = [digest for digest in active_confirmers if digest != target_ref.id]
            if other_confirmers:
                raise HTTPException(status_code=409, detail="Only one active staff link can have order-confirmation permission. Revoke or remove that permission from the current confirmer first.")
            active_confirmers = [target_ref.id]
        else:
            # Clean up duplicate confirmer permissions left by older non-atomic versions.
            active_confirmers = [digest for digest in active_confirmers if digest != target_ref.id]
            for duplicate_digest in active_confirmers[1:]:
                txn.set(links_collection.document(duplicate_digest), {"can_confirm_orders": False}, merge=True)
            active_confirmers = active_confirmers[:1]

        patch = {
            "label": payload.label.strip(),
            "can_view_orders": bool(payload.can_view_orders),
            "can_access_full_tracking": bool(payload.can_view_orders and payload.can_access_full_tracking),
            "can_confirm_orders": can_confirm,
            "can_verify_payments": bool(payload.can_view_orders and payload.can_verify_payments),
            "revoked": bool(payload.revoked),
        }
        if payload.revoked and not target_row.get("revoked"):
            patch["revoked_at"] = _utc_iso()

        if payload.revoked:
            active_ids = [digest for digest in active_ids if digest != target_ref.id]
        if target_ref.id in active_ids:
            if can_confirm:
                active_confirmers = [digest for digest in active_confirmers if digest != target_ref.id]
                active_confirmers.append(target_ref.id)
            else:
                active_confirmers = [digest for digest in active_confirmers if digest != target_ref.id]

        confirmer_id = active_confirmers[0] if active_confirmers else ""
        txn.set(target_ref, patch, merge=True)
        txn.set(control_ref, {
            "client_id": cid,
            "active_link_ids": active_ids,
            "confirmer_link_id": confirmer_id,
            "updated_at": _utc_iso(),
        }, merge=True)
        return patch

    patch = _apply_admin_link_update(transaction)
    db.collection("staff_access_logs").add({
        "link_id": payload.link_id,
        "client_id": cid,
        "accessed_at": _utc_iso(),
        "action": "admin_update",
        "revoked": bool(payload.revoked),
        "can_confirm_orders": patch["can_confirm_orders"],
        "can_verify_payments": patch["can_verify_payments"],
    })
    return {"ok": True, "updated": True, "link_id": payload.link_id}




# Client workflow drafts are stored separately from live client settings.
# Saving or validating a draft never changes chatbot runtime behaviour.
WORKFLOW_NODE_TYPES = {
    "start", "message", "question", "input", "condition", "collect_customer_details",
    "collect_order", "payment_method", "cash_on_delivery", "bank_transfer",
    "confirm_order", "webhook", "api", "end",
}

class WorkflowDraft(BaseModel):
    client_id: str = Field(min_length=1, max_length=100)
    name: str = Field(default="Main workflow", min_length=1, max_length=120)
    nodes: list[dict[str, Any]] = Field(default_factory=list, max_length=200)
    edges: list[dict[str, Any]] = Field(default_factory=list, max_length=500)

def _validate_workflow(nodes: list[dict[str, Any]], edges: list[dict[str, Any]]) -> list[str]:
    errors: list[str] = []
    ids: list[str] = []
    for index, node in enumerate(nodes):
        node_id = str(node.get("id") or "").strip()
        node_type = str(node.get("type") or "").strip().lower()
        if not node_id:
            errors.append(f"Node {index + 1}: missing id")
        elif node_id in ids:
            errors.append(f"Duplicate node id: {node_id}")
        else:
            ids.append(node_id)
        if node_type not in WORKFLOW_NODE_TYPES:
            errors.append(f"Node {node_id or index + 1}: unsupported type '{node_type}'")
        if len(str(node.get("label") or "")) > 160:
            errors.append(f"Node {node_id or index + 1}: label is too long")
    starts = [n for n in nodes if str(n.get("type") or "").lower() == "start"]
    ends = [n for n in nodes if str(n.get("type") or "").lower() == "end"]
    if len(starts) != 1:
        errors.append("Workflow must contain exactly one Start node")
    if not ends:
        errors.append("Workflow must contain at least one End node")
    known = set(ids)
    for index, edge in enumerate(edges):
        source = str(edge.get("from") or edge.get("source") or "").strip()
        target = str(edge.get("to") or edge.get("target") or "").strip()
        if source not in known or target not in known:
            errors.append(f"Connection {index + 1}: source or target node does not exist")
        if source == target and source:
            errors.append(f"Connection {index + 1}: self-connections are not allowed")
    if not errors and starts:
        adjacency: dict[str, list[str]] = {node_id: [] for node_id in ids}
        for edge in edges:
            source = str(edge.get("from") or edge.get("source") or "").strip()
            target = str(edge.get("to") or edge.get("target") or "").strip()
            adjacency[source].append(target)
        seen: set[str] = set()
        stack = [str(starts[0].get("id"))]
        while stack:
            current = stack.pop()
            if current in seen:
                continue
            seen.add(current)
            stack.extend(adjacency.get(current, []))
        if not any(str(end.get("id")) in seen for end in ends):
            errors.append("No End node is reachable from Start")
    return errors

@app.get("/api/admin/portal/workflow")
def get_workflow_draft(client_id: str, x_admin_secret: str | None = Header(default=None), x_admin_portal_token: str | None = Header(default=None)):
    db = _require_admin(x_admin_secret, x_admin_portal_token)
    cid = client_id.strip().upper()
    if not cid or len(cid) > 100:
        raise HTTPException(status_code=400, detail="Valid client_id is required")
    snap = db.collection("client_workflow_drafts").document(cid).get()
    return {"ok": True, "workflow": snap.to_dict() if snap.exists else None, "client_id": cid}

@app.post("/api/admin/portal/workflow/save")
def save_workflow_draft(payload: WorkflowDraft, x_admin_secret: str | None = Header(default=None), x_admin_portal_token: str | None = Header(default=None)):
    db = _require_admin(x_admin_secret, x_admin_portal_token)
    cid = payload.client_id.strip().upper()
    if not db.collection("clients").document(cid).get().exists:
        # Support installations whose document IDs differ from client_id.
        found = any(str((doc.to_dict() or {}).get("client_id") or doc.id).strip().upper() == cid for doc in db.collection("clients").stream())
        if not found:
            raise HTTPException(status_code=404, detail="Client not found")
    errors = _validate_workflow(payload.nodes, payload.edges)
    doc = {"client_id": cid, "name": payload.name.strip(), "nodes": payload.nodes, "edges": payload.edges, "validation_errors": errors, "valid": not errors, "status": "draft", "updated_at": _utc_iso()}
    db.collection("client_workflow_drafts").document(cid).set(doc, merge=True)
    db.collection("admin_portal_audit").add({"action": "workflow_draft_saved", "client_id": cid, "at": _utc_iso(), "valid": not errors})
    return {"ok": True, "workflow": doc}

@app.post("/api/admin/portal/workflow/validate")
def validate_workflow_draft(payload: WorkflowDraft, x_admin_secret: str | None = Header(default=None), x_admin_portal_token: str | None = Header(default=None)):
    _require_admin(x_admin_secret, x_admin_portal_token)
    errors = _validate_workflow(payload.nodes, payload.edges)
    return {"ok": True, "valid": not errors, "errors": errors}


class ClientVerificationUpdate(BaseModel):
    client_id: str = Field(min_length=1, max_length=100)


@app.post("/api/admin/portal/client/verify")
def verify_client_account(payload: ClientVerificationUpdate, x_admin_secret: str | None = Header(default=None), x_admin_portal_token: str | None = Header(default=None)):
    db = _require_admin(x_admin_secret, x_admin_portal_token)
    cid = payload.client_id.strip().upper()
    if not cid:
        raise HTTPException(status_code=400, detail="Valid client_id is required")
    doc_ref = db.collection("clients").document(cid)
    snap = doc_ref.get()
    if not snap.exists:
        found = None
        for doc in db.collection("clients").stream():
            row = doc.to_dict() or {}
            if str(row.get("client_id") or doc.id).strip().upper() == cid:
                found = doc.reference
                break
        if found is None:
            raise HTTPException(status_code=404, detail="Client not found")
        doc_ref = found
        snap = doc_ref.get()
    current = snap.to_dict() or {}
    if bool(current.get("onboarding_required")) and not bool(current.get("onboarding_completed")):
        raise HTTPException(status_code=409, detail="The client must complete business onboarding before admin verification.")
    existing_status = str(current.get("verification_status") or "verified").strip().lower()
    if existing_status != "unverified":
        return {"ok": True, "client_id": cid, "verification_status": "verified", "already_verified": True}
    now = _utc_iso()
    doc_ref.set({"verification_status": "verified", "verified_at": now, "verified_by": ADMIN_EMAIL or "admin"}, merge=True)
    db.collection("admin_portal_audit").add({"action": "client_verified", "client_id": cid, "at": now, "admin_email": ADMIN_EMAIL or "admin"})
    updated = doc_ref.get().to_dict() or {}
    if str(updated.get("verification_status") or "").lower() != "verified":
        raise HTTPException(status_code=503, detail="Firebase did not confirm the verification update")
    return {"ok": True, "client_id": cid, "verification_status": "verified", "verified_at": updated.get("verified_at", now)}




class GoogleSheetsAdminDisconnect(BaseModel):
    client_id: str = Field(min_length=1, max_length=100)


@app.post("/api/admin/portal/google/sheets/disconnect")
def admin_disconnect_google_sheets(payload: GoogleSheetsAdminDisconnect, x_admin_secret: str | None = Header(default=None), x_admin_portal_token: str | None = Header(default=None)):
    db = _require_admin(x_admin_secret, x_admin_portal_token)
    cid = payload.client_id.strip().upper()
    if not cid:
        raise HTTPException(status_code=400, detail="Valid client_id is required")
    client_ref = db.collection("clients").document(cid)
    snap = client_ref.get()
    if not snap.exists:
        found = None
        for item in db.collection("clients").stream():
            row = item.to_dict() or {}
            if str(row.get("client_id") or item.id).strip().upper() == cid:
                found = item.reference
                break
        if found is None:
            raise HTTPException(status_code=404, detail="Client not found")
        client_ref = found
    connection_ref = client_ref.collection("google_connections").document("sheets")
    connection_snap = connection_ref.get()
    if not connection_snap.exists:
        return {"ok": True, "client_id": cid, "connected": False, "already_disconnected": True}
    connection_ref.delete()
    # Clear the old sheet/script binding so a later reconnect must explicitly
    # choose its stock spreadsheet and deploy a fresh reservation connector.
    client_ref.set({"google_inventory": {}, "google_stock_reservation": {}}, merge=True)
    now = _utc_iso()
    db.collection("admin_portal_audit").add({
        "action": "google_sheets_disconnected_by_admin",
        "client_id": cid,
        "at": now,
        "by": ADMIN_EMAIL or "admin",
    })
    return {"ok": True, "client_id": cid, "connected": False, "disconnected_at": now}

@app.post("/api/admin/portal/client/update")
def update_client(payload: ClientUpdate | None = None, x_admin_secret: str | None = Header(default=None), x_admin_portal_token: str | None = Header(default=None)):
    db = _require_admin(x_admin_secret, x_admin_portal_token)
    data = payload.data if payload is not None else {}
    cid = str(data.get("client_id", "")).strip().upper()
    if not cid or len(cid) > 100:
        raise HTTPException(status_code=400, detail="Valid client_id is required")
    doc_ref = db.collection("clients").document(cid)
    snap = doc_ref.get()
    if not snap.exists:
        # Existing installations may have a document ID different from client_id.
        found = None
        for doc in db.collection("clients").stream():
            rec = doc.to_dict() or {}
            if str(rec.get("client_id") or doc.id).strip().upper() == cid:
                found = doc.reference
                break
        if found is None:
            raise HTTPException(status_code=404, detail="Client not found")
        doc_ref = found
        snap = doc_ref.get()
    current = snap.to_dict() or {}
    patch: dict[str, Any] = {}
    for key in EDITABLE_TEXT:
        if key in data and data[key] is not None:
            value = str(data[key]).strip()
            if key in {"stock_csv_url", "stock_webapp_url"} and value and not value.startswith(("https://", "http://")):
                raise HTTPException(status_code=400, detail=f"{key} must be an http(s) URL")
            if key == "email":
                value = value.lower()
                if value and ("@" not in value or len(value) > 254):
                    raise HTTPException(status_code=400, detail="Invalid email address")
            if key == "dashboard_lang" and value not in {"en", "si"}:
                raise HTTPException(status_code=400, detail="dashboard_lang must be en or si")
            if key == "otp_limit_mode" and value not in {"three_hours", "no_limit", "remote"}:
                raise HTTPException(status_code=400, detail="Invalid OTP limit mode")
            if key == "plan":
                value = value.lower()
            if key in {"ai_fallback_message", "ai_fallback_contact", "maintenance_message"}:
                max_len = 2000 if key == "ai_fallback_message" else (500 if key == "maintenance_message" else 100)
                if len(value) > max_len:
                    raise HTTPException(status_code=400, detail=f"{key} must be {max_len} characters or fewer")
            if key in {"chat_icon_scheme", "user_guide", "usage_rules"}:
                if key == "chat_icon_scheme" and value not in {"gradient", "bubble", "outline", "minimal", "black", "primary"}:
                    raise HTTPException(status_code=400, detail="Invalid chat icon design scheme")
                if key in {"user_guide", "usage_rules"} and len(value) > 4000:
                    raise HTTPException(status_code=400, detail=f"{key} must be 4000 characters or fewer")
                old_appearance = current.get("appearance") if isinstance(current.get("appearance"), dict) else {}
                merged_appearance = dict(old_appearance)
                appearance_key = {"chat_icon_scheme": "chatIconScheme", "user_guide": "userGuide", "usage_rules": "usageRules"}[key]
                merged_appearance[appearance_key] = value
                patch["appearance"] = merged_appearance
                continue
            patch[key] = value
            if key == "username":
                patch["generated_username"] = value
            if key == "business_reg_no":
                patch["br_number"] = value.upper()
    selected_plan = str(patch.get("plan") or "").strip().lower()
    if selected_plan in {"trial_3_days", "trial_10_days"}:
        trial_flag = "trial_3_days_used" if selected_plan == "trial_3_days" else "trial_10_days_used"
        already_used = bool(current.get("trial_3_days_used") or current.get("trial_10_days_used"))
        same_trial_plan = str(current.get("plan") or "").strip().lower() == selected_plan
        expiry_changed = "expires_at" in data and str(data.get("expires_at") or "").strip() != str(current.get("expires_at") or "").strip()
        if already_used and (not same_trial_plan or expiry_changed):
            raise HTTPException(status_code=409, detail="This free trial has already been used for this account.")
        if not already_used:
            patch[trial_flag] = True
            patch["trial_started_at"] = _utc_iso()
        patch["plan_active"] = True
        patch["is_premium"] = False
    if selected_plan == "starter":
        patch["is_premium"] = False
    elif selected_plan == "premium":
        patch["is_premium"] = True

    if "bank_accounts" in data:
        accounts = data.get("bank_accounts")
        if not isinstance(accounts, list) or len(accounts) > 10:
            raise HTTPException(status_code=400, detail="bank_accounts must be a list with at most 10 accounts")
        clean_accounts = []
        for account in accounts:
            if not isinstance(account, dict):
                raise HTTPException(status_code=400, detail="Each bank account must be an object")
            clean = {name: str(account.get(name) or "").strip()[:160] for name in ("bank", "branch", "account_name", "account_number", "instructions")}
            if any(clean.values()):
                clean_accounts.append(clean)
        patch["bank_accounts"] = clean_accounts
    for key in EDITABLE_NUMBERS:
        if key in data and data[key] is not None:
            try:
                value = float(data[key]) if key == "ai_credits_usd" else int(data[key])
            except (TypeError, ValueError):
                raise HTTPException(status_code=400, detail=f"Invalid number for {key}")
            if value < 0:
                raise HTTPException(status_code=400, detail=f"{key} cannot be negative")
            if key == "staff_link_limit" and not (1 <= value <= 100):
                raise HTTPException(status_code=400, detail="staff_link_limit must be between 1 and 100")
            patch[key] = value
            if key == "ai_credits_usd":
                patch["ai_credits"] = value
    widget_boolean_keys = {
        "show_attachment_button", "show_language_switcher", "show_theme_toggle",
        "show_refresh_button", "show_choice_cards", "show_microphone_button",
        "hide_branding", "strict_off_topic",
    }
    for key in EDITABLE_BOOLEANS:
        if key in data and data[key] is not None:
            if key in widget_boolean_keys:
                # The main chatbot reads these values from clients/{id}.widget_options.
                pass
            else:
                patch[key] = bool(data[key])
    if patch.get("suspended") is True:
        if not bool(current.get("suspended", False)):
            patch["suspended_previous_plan_active"] = bool(current.get("plan_active", False))
        patch["plan_active"] = False
        if not bool(current.get("suspended", False)):
            ips = sorted({str(current.get(k) or "").strip() for k in ("registration_ip", "last_login_ip") if str(current.get(k) or "").strip() not in {"", "Unknown"}})
            block_keys = []
            for ip in ips:
                ip_key = _sha(ip)
                block_ref = db.collection("suspended_client_ip_blocks").document(ip_key)
                block_snap = block_ref.get()
                block_row = block_snap.to_dict() if block_snap.exists else {}
                blocked_ids = block_row.get("blocked_client_ids") if isinstance(block_row.get("blocked_client_ids"), list) else []
                if cid not in blocked_ids:
                    blocked_ids.append(cid)
                block_ref.set({"ip_hash": ip_key, "blocked_client_ids": sorted(set(blocked_ids)), "updated_at": _utc_iso()}, merge=True)
                block_keys.append(ip_key)
            patch["suspended_ip_block_keys"] = block_keys
    elif patch.get("suspended") is False and bool(current.get("suspended", False)):
        previous_active = current.get("suspended_previous_plan_active")
        if previous_active is not None:
            patch["plan_active"] = bool(previous_active)
        patch["suspended_previous_plan_active"] = False
        for ip_key in current.get("suspended_ip_block_keys", []) if isinstance(current.get("suspended_ip_block_keys"), list) else []:
            block_ref = db.collection("suspended_client_ip_blocks").document(str(ip_key))
            block_snap = block_ref.get()
            block_row = block_snap.to_dict() if block_snap.exists else {}
            blocked_ids = [value for value in (block_row.get("blocked_client_ids") or []) if str(value) != cid]
            if blocked_ids:
                block_ref.set({"blocked_client_ids": blocked_ids, "updated_at": _utc_iso()}, merge=True)
            elif block_snap.exists:
                block_ref.delete()
        patch["suspended_ip_block_keys"] = []
    if "feature_permissions" in data:
        perms = data["feature_permissions"]
        if not isinstance(perms, dict):
            raise HTTPException(status_code=400, detail="feature_permissions must be an object")
        old = current.get("feature_permissions") if isinstance(current.get("feature_permissions"), dict) else {}
        merged = dict(old)
        for key, value in perms.items():
            if key not in FEATURE_KEYS or value not in {"inherit", "allow", "deny"}:
                raise HTTPException(status_code=400, detail=f"Invalid feature permission: {key}")
            merged[key] = value
        patch["feature_permissions"] = merged
    old_widget_options = current.get("widget_options") if isinstance(current.get("widget_options"), dict) else {}
    merged_widget_options = dict(old_widget_options)
    for key in widget_boolean_keys:
        if key in data and data[key] is not None:
            merged_widget_options[key] = bool(data[key])
    if "widget_options" in data and isinstance(data["widget_options"], dict):
        for key in widget_boolean_keys:
            if key in data["widget_options"]:
                merged_widget_options[key] = bool(data["widget_options"][key])
    if any(key in data for key in widget_boolean_keys) or "widget_options" in data:
        patch["widget_options"] = merged_widget_options
    if patch.get("order_automation_access") is False:
        patch["order_workflow_enabled"] = False
    if not patch:
        raise HTTPException(status_code=400, detail="No editable fields supplied")
    patch["admin_updated_at"] = _utc_iso()
    patch["admin_updated_by"] = ADMIN_EMAIL
    try:
        doc_ref.set(patch, merge=True)
        updated = doc_ref.get().to_dict() or {}
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Could not update client record in Firestore") from exc
    return {"ok": True, "client": _safe_client(cid, updated)}
