/* Shared client idle-session guard: one 4-hour inactivity limit across authenticated client pages. */
(function () {
  "use strict";
  const SESSION_KEY = "zenix_auth_pass";
  const IDLE_LIMIT_MS = 4 * 60 * 60 * 1000;
  const LOGIN_URL = "/chatbot/login?reason=inactive";
  let session = null;
  try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch (_) {}
  if (!session || !session.client_id || !session.token || Date.now() > Number(session.expires_at || 0)) {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (_) {}
    window.location.replace(LOGIN_URL);
    return;
  }

  // Legacy links passed client_id/username in the URL. The authenticated session is the source of truth.
  try {
    const cleanUrl = new URL(window.location.href);
    let changed = false;
    const cleanPaths = {"/dashboard.html":"/dashboard","/bot-studio.html":"/bot-studio","/table-rows.html":"/table-rows","/order-tracking.html":"/order-tracking","/workflow-editor.html":"/workflow-editor"};
    if (cleanPaths[cleanUrl.pathname]) { cleanUrl.pathname = cleanPaths[cleanUrl.pathname]; changed = true; }
    ["client_id", "username"].forEach(key => { if (cleanUrl.searchParams.has(key)) { cleanUrl.searchParams.delete(key); changed = true; } });
    if (changed) window.history.replaceState(window.history.state, "", cleanUrl.pathname + (cleanUrl.search ? cleanUrl.search : "") + cleanUrl.hash);
  } catch (_) {}

  const clientId = String(session.client_id).trim().toUpperCase();
  const activityKey = "zenix_client_last_activity_" + clientId;
  const logoutKey = "zenix_client_logout_event";
  let lastActivity = 0;
  let lastWrite = 0;
  let redirected = false;

  function readActivity() {
    const stored = Number(localStorage.getItem(activityKey) || 0);
    if (stored > lastActivity) lastActivity = stored;
    return lastActivity;
  }
  function logout() {
    if (redirected) return;
    redirected = true;
    try {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(activityKey);
      localStorage.setItem(logoutKey, JSON.stringify({ client_id: clientId, at: Date.now() }));
    } catch (_) {}
    window.location.replace(LOGIN_URL);
  }
  function checkSession() {
    if (redirected) return false;
    let current = null;
    try { current = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch (_) {}
    if (!current || current.client_id !== session.client_id || !current.token ||
        Date.now() > Number(current.expires_at || 0)) {
      logout();
      return false;
    }
    const last = readActivity();
    if (!last || Date.now() - last >= IDLE_LIMIT_MS) {
      logout();
      return false;
    }
    return true;
  }
  function markActivity() {
    if (!checkSession()) return;
    const now = Date.now();
    if (now - lastWrite < 2500) return;
    lastActivity = now;
    lastWrite = now;
    try { localStorage.setItem(activityKey, String(now)); } catch (_) {}
  }

  const initial = Number(localStorage.getItem(activityKey) || 0);
  if (!initial) {
    lastActivity = Date.now();
    try { localStorage.setItem(activityKey, String(lastActivity)); } catch (_) {}
  } else {
    lastActivity = initial;
    if (Date.now() - initial >= IDLE_LIMIT_MS) {
      logout();
      return;
    }
  }

  ["pointerdown", "keydown", "touchstart", "scroll", "mousemove"].forEach(type => {
    document.addEventListener(type, markActivity, { passive: true, capture: true });
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkSession(); });
  window.addEventListener("focus", checkSession);
  window.addEventListener("storage", event => {
    if (event.key === activityKey && event.newValue) {
      const value = Number(event.newValue);
      if (value > lastActivity) lastActivity = value;
    }
    if (event.key === logoutKey && event.newValue) {
      try {
        const data = JSON.parse(event.newValue);
        if (data.client_id === clientId) logout();
      } catch (_) {}
    }
  });
  window.setInterval(checkSession, 1000);
})();