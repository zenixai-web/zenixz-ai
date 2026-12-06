(() => {
  const scriptEl =
    document.currentScript ||
    document.querySelector('script[data-client-id]');
  if (!scriptEl) return;

  const API_BASE = (
    scriptEl.getAttribute("data-api-base") || "https://zenixz-ai-1.onrender.com"
  ).replace(/\/+$/, "");
  const CLIENT_ID = (scriptEl.getAttribute("data-client-id") || "").trim().toUpperCase();
  const CLIENT_NAME = (scriptEl.getAttribute("data-client-name") || CLIENT_ID).trim();

  const STORAGE_KEY = `zenix_chat_${CLIENT_ID}`;
  const FIFTEEN_MIN_MS = 15 * 60 * 1000;

  let sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  let chatHistory = [];

  function createResetButton() {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.title = "Reset chat / අලුත් චැට් එකක්";
    btn.setAttribute("aria-label", "Reset chat");
    btn.innerHTML = "↻";
    btn.style.cssText =
      "background:rgba(255,255,255,0.18);color:#fff;border:none;border-radius:6px;width:28px;height:28px;cursor:pointer;font-size:15px;line-height:1;display:inline-flex;align-items:center;justify-content:center;margin-right:6px;";

    btn.addEventListener("click", () => {
      sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      chatHistory = [];
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (_) {}
      const msgBox = document.querySelector("[data-zenix-messages]");
      if (msgBox) msgBox.innerHTML = "";
    });
    return btn;
  }

  function mountResetIconInHeader() {
    const header = document.querySelector("[data-zenix-header]");
    if (!header || header.querySelector("[data-zenix-reset]")) return;
    const btn = createResetButton();
    btn.setAttribute("data-zenix-reset", "1");
    header.appendChild(btn);
  }

  async function restore15MinIpChats(renderMessageFn) {
    // 1. Check local cache first if still within 15 minutes
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Date.now() - Number(parsed.savedAt || 0) <= FIFTEEN_MIN_MS) {
          chatHistory = Array.isArray(parsed.messages) ? parsed.messages : [];
          chatHistory.forEach((m) => renderMessageFn(m.role, m.content));
        } else {
          localStorage.removeItem(STORAGE_KEY);
        }
      }
    } catch (_) {}

    // 2. Sync with backend 15-minute IP-scoped chat history on refresh
    if (!CLIENT_ID) return;
    try {
      const res = await fetch(
        `${API_BASE}/api/customer/chats?client_id=${encodeURIComponent(CLIENT_ID)}&window_15m=true&limit=50`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data && Array.isArray(data.chats) && data.chats.length > 0) {
        const restored = [];
        data.chats.forEach((row) => {
          if (row.user_message) {
            restored.push({ role: "user", content: row.user_message });
          }
          if (row.bot_reply) {
            restored.push({ role: "assistant", content: row.bot_reply });
          }
        });
        if (restored.length > 0) {
          chatHistory = restored;
          const msgBox = document.querySelector("[data-zenix-messages]");
          if (msgBox) msgBox.innerHTML = "";
          chatHistory.forEach((m) => renderMessageFn(m.role, m.content));
          try {
            localStorage.setItem(
              STORAGE_KEY,
              JSON.stringify({ savedAt: Date.now(), messages: chatHistory })
            );
          } catch (_) {}
        }
      }
    } catch (_) {}
  }

  window.ZenixChatHelper = {
    CLIENT_ID,
    CLIENT_NAME,
    getSessionId: () => sessionId,
    getHistory: () => chatHistory,
    pushTurn: (userMsg, botReply) => {
      if (userMsg) chatHistory.push({ role: "user", content: userMsg });
      if (botReply) chatHistory.push({ role: "assistant", content: botReply });
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ savedAt: Date.now(), messages: chatHistory })
        );
      } catch (_) {}
    },
    mountResetIconInHeader,
    restore15MinIpChats,
  };
})();