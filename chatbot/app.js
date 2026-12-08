(() => {
  const scriptEl =
    document.currentScript ||
    document.querySelector("script[data-client-id]");
  if (!scriptEl) return;

  const API_BASE = (
    scriptEl.getAttribute("data-api-base") || "https://zenixz-ai-1.onrender.com"
  ).replace(/\/+$/, "");
  const CLIENT_ID = (scriptEl.getAttribute("data-client-id") || "")
    .trim()
    .toUpperCase();
  let clientName = (
    scriptEl.getAttribute("data-client-name") ||
    CLIENT_ID ||
    "Zenix AI"
  ).trim();

  if (!CLIENT_ID) return;

  const STORAGE_KEY = `zenix_widget_state_${CLIENT_ID}`;
  const FIFTEEN_MIN_MS = 15 * 60 * 1000;

  let sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  let chatHistory = [];
  let isOpen = false;
  let isDark = true;
  let lang = "si";
  let isSending = false;
  let isBlockedByStatus = false;
  let isSuspendedAccount = false;
  let attachedFile = null;
  let appearance = {};
  let stockInventory = {};
  let bankDetails = "";
  let bankAccounts = [];
  let orderFlowActive = false;
  let activeOrderCard = null;
  let orderFeatureEnabled = false;
  let widgetOptions = {
    show_language_switcher: true,
    show_theme_toggle: true,
    show_refresh_button: true,
    show_choice_cards: true,
    strict_off_topic: true,
  };

  function getI18N() {
    return {
      si: {
        subtitle: "AI Assistant • Online",
        suspendedSub: "Account Suspended",
        suspendedMsg: "මෙම account එක තාවකාලිකව suspend කර ඇත. කරුණාකර support අමතන්න.",
        placeholder: "ඔබේ පණිවිඩය මෙතන ලියන්න...",
        send: "Send",
        typing: "ටයිප් කරමින්...",
        attachTitle: "ගොනුවක් ඇටෑච් කරන්න (Attach file)",
        resetTitle: "අලුත් චැට් එකක් (Reset)",
        welcome: `ආයුබෝවන්! මම ${clientName} AI සහායක. ඔබට දැනගන්න අවශ්‍ය දේ සරලව අහන්න.`,
        choiceTitle: "සේවා ගැන විස්තර දැනගන්න",
        choiceMsg: "ඔබේ සේවා ගැන විස්තර පැහැදිලි කරන්න.",
        errNet: "සම්බන්ධතාවයේ ගැටලුවක් ඇති වුණා. කරුණාකර නැවත උත්සාහ කරන්න.",
      },
      en: {
        subtitle: "AI Assistant • Online",
        suspendedSub: "Account Suspended",
        suspendedMsg: "This account is currently suspended. Please contact support.",
        placeholder: "Type your message here...",
        send: "Send",
        typing: "Typing...",
        attachTitle: "Attach file",
        resetTitle: "Reset chat",
        welcome: `Hello! I'm the ${clientName} AI assistant. Ask me anything about our services.`,
        choiceTitle: "Learn About Services",
        choiceMsg: "Tell me more about your services.",
        errNet: "Connection issue occurred. Please try again.",
      },
    };
  }

  function cleanDisplayText(txt) {
    return String(txt || "")
      .replace(/\*\*/g, "")
      .replace(/__/g, "")
      .replace(/කාර්ය\s*මනඃකල්පනය/g, "සේවා වේලාවන්")
      .replace(/කාර්ය\s*සාධ්‍ය/g, "සේවා වේලාවන්")
      .replace(/සති\s*6ක්/g, "සතියේ දින 6ක්")
      .replace(/සති\s*6/g, "සතියේ දින 6")
      .trim();
  }

  function saveLocalCache() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          savedAt: Date.now(),
          sessionId,
          messages: chatHistory,
          lang,
          isDark,
          clientName,
          isSuspendedAccount,
        })
      );
    } catch (_) {}
  }

  function loadLocalCache() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || Date.now() - Number(parsed.savedAt || 0) > FIFTEEN_MIN_MS) {
        localStorage.removeItem(STORAGE_KEY);
        return false;
      }
      if (parsed.sessionId) sessionId = parsed.sessionId;
      if (parsed.lang === "en" || parsed.lang === "si") lang = parsed.lang;
      if (typeof parsed.isDark === "boolean") isDark = parsed.isDark;
      if (parsed.clientName) clientName = String(parsed.clientName).trim();
      if (typeof parsed.isSuspendedAccount === "boolean") isSuspendedAccount = parsed.isSuspendedAccount;
      chatHistory = Array.isArray(parsed.messages) ? parsed.messages : [];
      return true;
    } catch (_) {
      return false;
    }
  }

  function ensureGeminiFont() {
    if (document.getElementById("zenix-gemini-font-link")) return;
    const link = document.createElement("link");
    link.id = "zenix-gemini-font-link";
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;600;700&family=Google+Sans+Text:wght@400;500;600;700&family=Noto+Sans+Sinhala:wght@400;500;600;700&display=swap";
    (document.head || document.documentElement).appendChild(link);
  }

  function injectStyles() {
    ensureGeminiFont();
    if (document.getElementById("zenix-widget-styles")) return;
    const style = document.createElement("style");
    style.id = "zenix-widget-styles";
    style.textContent = `
      #zenix-fab-btn {
        position: fixed;
        right: 20px;
        bottom: 20px;
        width: 58px;
        height: 58px;
        border-radius: 999px;
        border: none;
        background: linear-gradient(135deg, #2563eb, #1d4ed8);
        color: #ffffff;
        box-shadow: 0 10px 25px rgba(37, 99, 235, 0.45);
        cursor: pointer;
        z-index: 2147483646;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.2s ease, box-shadow 0.2s ease;
      }
      #zenix-fab-btn:hover {
        transform: translateY(-2px) scale(1.03);
        box-shadow: 0 14px 30px rgba(37, 99, 235, 0.55);
      }
      #zenix-chat-panel,
      #zenix-chat-panel * {
        font-family: "Google Sans Text", "Google Sans", "Noto Sans Sinhala", system-ui, -apple-system, sans-serif !important;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
      }
      #zenix-chat-panel {
        position: fixed;
        right: 20px;
        bottom: 90px;
        width: 380px;
        max-width: calc(100vw - 24px);
        height: 550px;
        max-height: calc(100vh - 115px);
        border-radius: 20px;
        overflow: hidden;
        display: none;
        flex-direction: column;
        z-index: 2147483647;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
        border: 1px solid rgba(148, 163, 184, 0.22);
      }
      #zenix-chat-panel.open {
        display: flex;
      }
      #zenix-chat-panel.dark {
        background: #0b1220;
        color: #f1f5f9;
      }
      #zenix-chat-panel.light {
        background: #f8fafc;
        color: #0f172a;
      }
      [data-zenix-score],
      [data-zenix-score-bar],
      .zx-score-bar,
      .zx-score-wrap,
      .score-bar,
      .confidence-bar {
        display: none !important;
      }
      .zx-header {
        background: linear-gradient(135deg, #2563eb, #1d4ed8);
        color: #ffffff;
        padding: 12px 14px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-shrink: 0;
        transition: transform 0.22s ease, opacity 0.22s ease;
      }
      @media (max-width: 640px) {
        .zx-header.zx-mobile-hidden {
          display: none;
        }
      }
      .zx-brand-title {
        font-size: 14px;
        font-weight: 600;
        line-height: 1.3;
        letter-spacing: -0.01em;
      }
      .zx-brand-sub {
        font-size: 11px;
        opacity: 0.9;
        margin-top: 2px;
      }
      .zx-header-actions {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .zx-icon-btn {
        background: rgba(255, 255, 255, 0.18);
        color: #ffffff;
        border: none;
        border-radius: 8px;
        height: 28px;
        min-width: 28px;
        padding: 0 7px;
        cursor: pointer;
        font-size: 12px;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: background 0.15s ease;
      }
      .zx-icon-btn:hover {
        background: rgba(255, 255, 255, 0.28);
      }
      /* Welcome is the first normal chat message, so it scrolls with the conversation. */
      .zx-welcome-message {
        align-self: flex-start;
        max-width: 100%;
        margin: 0;
        flex: 0 0 auto;
      }
      .zx-messages {
        flex: 1 1 auto;
        overflow-y: auto;
        padding: 16px 14px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        scroll-behavior: smooth;
        scrollbar-width: none;
        -ms-overflow-style: none;
        -webkit-overflow-scrolling: touch;
      }
      .zx-messages::-webkit-scrollbar {
        display: none;
        width: 0;
        height: 0;
      }
      .zx-msg {
        max-width: 85%;
        padding: 11px 14px;
        border-radius: 16px;
        font-size: 13.5px;
        font-weight: 400;
        line-height: 1.65;
        white-space: pre-wrap;
        word-break: break-word;
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
      }
      .zx-msg.user {
        align-self: flex-end;
        background: linear-gradient(135deg, #2563eb, #1d4ed8);
        color: #ffffff;
        border-bottom-right-radius: 5px;
      }
      .dark .zx-msg.bot {
        align-self: flex-start;
        background: #162033;
        color: #e2e8f0;
        border: 1px solid rgba(148, 163, 184, 0.12);
        border-bottom-left-radius: 5px;
      }
      .light .zx-msg.bot {
        align-self: flex-start;
        background: #ffffff;
        color: #0f172a;
        border: 1px solid rgba(15, 23, 42, 0.08);
        border-bottom-left-radius: 5px;
      }
      .zx-typing-wrap {
        align-self: flex-start;
        display: none;
        align-items: center;
        gap: 8px;
        padding: 8px 12px;
        margin: 0 14px 6px;
        border-radius: 12px;
        font-size: 12px;
        font-weight: 500;
        flex-shrink: 0;
      }
      .zx-typing-wrap.active {
        display: inline-flex;
      }
      .dark .zx-typing-wrap {
        background: #162033;
        color: #cbd5e1;
      }
      .light .zx-typing-wrap {
        background: #e2e8f0;
        color: #334155;
      }
      .zx-dots {
        display: inline-flex;
        gap: 3px;
      }
      .zx-dots span {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: currentColor;
        animation: zxBounce 1.1s infinite ease-in-out;
      }
      .zx-dots span:nth-child(2) { animation-delay: 0.18s; }
      .zx-dots span:nth-child(3) { animation-delay: 0.36s; }
      @keyframes zxBounce {
        0%, 80%, 100% { transform: translateY(0); opacity: 0.45; }
        40% { transform: translateY(-4px); opacity: 1; }
      }
      .zx-attach-btn {
        width: 32px; height: 32px; min-width: 32px; flex: 0 0 32px;
        display: inline-flex; align-items: center; justify-content: center;
        border: 1px solid rgba(100,116,139,.42); border-radius: 12px;
        background: rgba(100,116,139,.12); color: currentColor;
        cursor: pointer; transition: background .16s ease, transform .16s ease, border-color .16s ease;
      }
      .zx-attach-btn:hover { background: rgba(59,130,246,.16); border-color: #3b82f6; transform: translateY(-1px); }
      .zx-attach-btn:focus-visible { outline: 2px solid #60a5fa; outline-offset: 2px; }
      .zx-attach-btn svg { width: 16px; height: 16px; stroke-width: 2.1; }
      .zx-attach-btn[style*="display: none"] { display: none !important; }
      .zx-attach-preview {
        display: none;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 6px 12px;
        font-size: 12px;
        border-top: 1px solid rgba(148, 163, 184, 0.18);
        flex-shrink: 0;
      }
      .zx-attach-preview.active {
        display: flex;
      }
      .dark .zx-attach-preview {
        background: #111b2e;
        color: #93c5fd;
      }
      .light .zx-attach-preview {
        background: #eff6ff;
        color: #1d4ed8;
      }
      .zx-choices {
        display: flex;
        padding: 0 14px 10px;
        flex-shrink: 0;
      }
      .zx-choice-card {
        width: 100%;
        text-align: left;
        border-radius: 11px;
        padding: 9px 12px;
        cursor: pointer;
        border: 1px solid rgba(59, 130, 246, 0.45);
        transition: all 0.15s ease;
      }
      .dark .zx-choice-card {
        background: rgba(37, 99, 235, 0.12);
        color: #f8fafc;
      }
      .light .zx-choice-card {
        background: #eff6ff;
        color: #0f172a;
      }
      .zx-choice-card:hover {
        border-color: #2563eb;
        transform: translateY(-1px);
      }
      .zx-choice-title {
        font-size: 12.5px;
        font-weight: 600;
      }
      .zx-footer {
        padding: 10px 12px;
        display: flex;
        align-items: center;
        gap: 6px;
        border-top: 1px solid rgba(148, 163, 184, 0.18);
        flex-shrink: 0;
      }
      .dark .zx-footer {
        background: #0f172a;
      }
      .light .zx-footer {
        background: #ffffff;
      }
      .zx-attach-btn {
        width: 32px;
        height: 32px;
        min-width: 32px;
        border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: transparent;
        color: inherit;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        transition: all 0.15s ease;
      }
      .zx-attach-btn svg { width:16px; height:16px; }
      .zx-attach-btn:hover {
        border-color: #2563eb;
        color: #3b82f6;
        background: rgba(37, 99, 235, 0.1);
      }
      .zx-input {
        flex: 1;
        min-width: 0;
        border-radius: 10px;
        padding: 9px 11px;
        font-size: 13px;
        outline: none;
        border: 1px solid rgba(148, 163, 184, 0.35);
      }
      .dark .zx-input {
        background: #1e293b;
        color: #f8fafc;
      }
      .light .zx-input {
        background: #f1f5f9;
        color: #0f172a;
      }
      .zx-send-btn {
        background: #2563eb;
        color: #ffffff;
        border: none;
        border-radius: 10px;
        padding: 9px 13px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        flex-shrink: 0;
      }
      .zx-send-btn:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
      .zx-order-card { margin: 12px 0; padding: 14px; border: 1px solid rgba(100,116,139,.35); border-radius: 14px; background: rgba(100,116,139,.08); color: inherit; display: grid; gap: 9px; }
      .zx-order-card h4 { margin: 0; font-size: 14px; }
      .zx-order-card label { display: grid; gap: 4px; font-size: 12px; font-weight: 600; }
      .zx-order-card input, .zx-order-card select, .zx-order-card textarea { width:100%; min-width:0; box-sizing:border-box; padding:9px 10px; border-radius:8px; border:1px solid rgba(100,116,139,.45); background:rgba(255,255,255,.9); color:#0f172a; font:inherit; }
      .zx-order-card .zx-order-actions { display:flex; gap:8px; flex-wrap:wrap; }
      .zx-order-card button { border:0; border-radius:9px; padding:9px 12px; cursor:pointer; font-weight:700; }
      .zx-order-payment { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
      .zx-order-payment button { border:1px solid rgba(100,116,139,.4); background:rgba(100,116,139,.1); color:inherit; min-height:44px; }
      .zx-order-payment button.selected { border-color:#2563eb; background:rgba(37,99,235,.16); box-shadow:inset 0 0 0 1px #2563eb; }
      .zx-order-submit { background:#2563eb; color:#fff; }
      .zx-order-cancel { background:rgba(100,116,139,.2); color:inherit; }
      .zx-order-bank { display:grid; gap:8px; padding:0; background:transparent; font-size:12px; }
      .zx-bank-card { padding:11px 12px; border:1px solid rgba(59,130,246,.28); border-radius:11px; background:rgba(37,99,235,.075); display:grid; gap:7px; }
      .zx-bank-card-title { font-size:12px; font-weight:800; color:inherit; padding-bottom:5px; border-bottom:1px solid rgba(100,116,139,.22); }
      .zx-bank-row { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; }
      .zx-bank-row span { opacity:.68; flex:0 0 38%; }
      .zx-bank-row strong { text-align:right; overflow-wrap:anywhere; font-weight:700; }
      .zx-bank-note { opacity:.78; line-height:1.5; white-space:normal; }
      .zx-order-help { color:inherit; opacity:.72; font-size:11px; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  let ui = {};

  function buildUI() {
    injectStyles();

    const fab = document.createElement("button");
    fab.id = "zenix-fab-btn";
    fab.type = "button";
    fab.setAttribute("aria-label", "Open chat");
    fab.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>`;

    const panel = document.createElement("div");
    panel.id = "zenix-chat-panel";
    panel.className = isDark ? "dark" : "light";

    panel.innerHTML = `
      <div class="zx-header" data-zenix-header="1">
        <div style="display:flex;align-items:center;gap:9px;min-width:0;">
          <div data-zx-avatar style="width:34px;height:34px;min-width:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;overflow:hidden;background:rgba(255,255,255,.16);font-weight:700;">${String(clientName || "Z").charAt(0).toUpperCase()}</div>
          <div style="min-width:0;">
          <div class="zx-brand-title" data-zx-title>${clientName} Assistant</div>
          <div class="zx-brand-sub" data-zx-sub></div>
          </div>
        </div>
        <div class="zx-header-actions">
          <button type="button" class="zx-icon-btn" data-zx-lang>සිං / EN</button>
          <button type="button" class="zx-icon-btn" data-zx-theme>${isDark ? "☀️" : "🌙"}</button>
          <button type="button" class="zx-icon-btn" data-zx-reset title="Reset chat">↻</button>
          <button type="button" class="zx-icon-btn" data-zx-close title="Close">✕</button>
        </div>
      </div>
      <div class="zx-messages" data-zenix-messages="1">
        <div class="zx-msg bot zx-welcome-message" data-zx-welcome role="status"></div>
      </div>
      <div class="zx-typing-wrap" data-zx-typing>
        <span data-zx-typing-text></span>
        <span class="zx-dots"><span></span><span></span><span></span></span>
      </div>
      <div class="zx-attach-preview" data-zx-attach-bar>
        <span data-zx-attach-name></span>
        <button type="button" class="zx-icon-btn" data-zx-attach-clear style="height:22px;min-width:22px;color:inherit;">✕</button>
      </div>
      <div class="zx-choices" data-zx-choices>
        <button type="button" class="zx-choice-card" data-zx-c1>
          <div class="zx-choice-title" data-zx-c1-t></div>
        </button>
      </div>
      <form class="zx-footer" data-zx-form>
        <input type="file" data-zx-file accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" style="display:none" />
        <button type="button" class="zx-attach-btn" data-zx-attach-btn>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path>
          </svg>
        </button>
        <input type="text" class="zx-input" data-zx-input autocomplete="off" />
        <button type="submit" class="zx-send-btn" data-zx-send></button>
      </form>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(panel);

    ui = {
      fab,
      panel,
      header: panel.querySelector("[data-zenix-header]"),
      footer: panel.querySelector(".zx-footer"),
      title: panel.querySelector("[data-zx-title]"),
      sub: panel.querySelector("[data-zx-sub]"),
      avatar: panel.querySelector("[data-zx-avatar]"),
      langBtn: panel.querySelector("[data-zx-lang]"),
      themeBtn: panel.querySelector("[data-zx-theme]"),
      resetBtn: panel.querySelector("[data-zx-reset]"),
      closeBtn: panel.querySelector("[data-zx-close]"),
      welcome: panel.querySelector("[data-zx-welcome]"),
      messagesEl: panel.querySelector("[data-zenix-messages]"),
      typingWrap: panel.querySelector("[data-zx-typing]"),
      typingText: panel.querySelector("[data-zx-typing-text]"),
      fileInput: panel.querySelector("[data-zx-file]"),
      attachBtn: panel.querySelector("[data-zx-attach-btn]"),
      attachBar: panel.querySelector("[data-zx-attach-bar]"),
      attachName: panel.querySelector("[data-zx-attach-name]"),
      attachClear: panel.querySelector("[data-zx-attach-clear]"),
      choicesEl: panel.querySelector("[data-zx-choices]"),
      c1Btn: panel.querySelector("[data-zx-c1]"),
      c1Title: panel.querySelector("[data-zx-c1-t]"),
      form: panel.querySelector("[data-zx-form]"),
      input: panel.querySelector("[data-zx-input]"),
      sendBtn: panel.querySelector("[data-zx-send]"),
    };

    applyTexts();
    applyAppearance();
    bindEvents();
  }

  function applyAppearance() {
    if (!ui.panel || !appearance || typeof appearance !== "object") return;
    const a = appearance;
    if (a.botName) clientName = String(a.botName).slice(0, 120);
    if (ui.title) ui.title.textContent = a.botName || `${clientName} Assistant`;
    if (ui.sub && a.subTitle) ui.sub.textContent = a.subTitle;
    if (ui.welcome) ui.welcome.textContent = String(a.welcomeMsg || getI18N()[lang].welcome || "");
    if (ui.header && a.headerBg) ui.header.style.background = a.headerBg;
    if (ui.avatar) {
      const avatarUrl = String(a.avatarSvgUrl || "").trim();
      if (avatarUrl && /^(https?:\/\/|data:image\/)/i.test(avatarUrl)) {
        ui.avatar.innerHTML = "";
        const img = document.createElement("img"); img.src = avatarUrl; img.alt = "Bot avatar";
        img.style.cssText = "width:100%;height:100%;object-fit:cover;border-radius:inherit";
        ui.avatar.appendChild(img);
      } else { ui.avatar.textContent = String(a.botName || clientName || "Z").charAt(0).toUpperCase(); }
    }
    if (ui.panel && a.shape) {
      const radius = a.shape === "pill" ? "26px" : a.shape === "sharp" ? "6px" : a.shape === "leaf" ? "20px" : "18px";
      ui.panel.style.borderRadius = radius;
    }
    const palette = {
      canvas: a.canvasBg && a.canvasBg.toLowerCase() !== "#0b1020" ? a.canvasBg : (isDark ? "#0b1220" : "#f8fafc"),
      bot: a.botBg && a.botBg.toLowerCase() !== "#161f38" ? a.botBg : (isDark ? "#162033" : "#ffffff"),
      text: a.fontColor && a.fontColor.toLowerCase() !== "#eef2ff" ? a.fontColor : (isDark ? "#e2e8f0" : "#0f172a"),
      input: isDark ? "#1e293b" : "#f1f5f9"
    };
    if (ui.panel) ui.panel.style.background = palette.canvas;
    if (ui.messagesEl) ui.messagesEl.style.background = palette.canvas;
    if (ui.footer) ui.footer.style.background = palette.canvas;
    if (ui.input) { ui.input.style.background = palette.input; ui.input.style.color = palette.text; }
    if (ui.welcome) { ui.welcome.style.background = palette.bot; ui.welcome.style.color = palette.text; }
    ui.panel.querySelectorAll(".zx-msg.bot").forEach(el => { el.style.background = palette.bot; el.style.color = palette.text; });
    if (a.fontSize) ui.panel.querySelectorAll(".zx-msg, .zx-input, .zx-send-btn").forEach(el => { el.style.fontSize = a.fontSize; });
    if (a.shape) ui.panel.querySelectorAll(".zx-msg").forEach(el => { el.style.borderRadius = a.shape === "pill" ? "20px" : a.shape === "sharp" ? "5px" : a.shape === "leaf" ? "16px 16px 16px 4px" : "14px"; });
    if (ui.input && a.fontSize) ui.input.style.fontSize = a.fontSize;
    if (ui.sendBtn && a.userBg) ui.sendBtn.style.background = a.userBg;
    if (ui.input && a.fontColor) ui.input.style.color = a.fontColor;
    ui.panel.querySelectorAll(".zx-msg.bot").forEach(el => {
      el.style.background = palette.bot;
      el.style.color = palette.text;
      if (a.fontSize) el.style.fontSize = a.fontSize;
    });
    ui.panel.querySelectorAll(".zx-msg.user").forEach(el => {
      if (a.userBg) el.style.background = a.userBg;
      if (a.fontSize) el.style.fontSize = a.fontSize;
    });
    if (a.quickCard && ui.c1Title) ui.c1Title.textContent = a.quickCard;
  }

  function applyTexts() {
    const i18n = getI18N();
    const t = i18n[lang] || i18n.si;
    if (ui.title) ui.title.textContent = appearance.botName || `${clientName} Assistant`;
    ui.sub.textContent = isSuspendedAccount ? t.suspendedSub : (appearance.subTitle || t.subtitle);
    ui.input.placeholder = t.placeholder;
    ui.sendBtn.textContent = t.send;
    ui.typingText.textContent = t.typing;
    ui.attachBtn.title = t.attachTitle;
    ui.attachBtn.setAttribute("aria-label", t.attachTitle);
    const attachmentEnabled = widgetOptions.show_attachment_button === true || appearance.showAttachmentButton === true;
    ui.attachBtn.style.display = attachmentEnabled ? "inline-flex" : "none";
    if (ui.fileInput) ui.fileInput.disabled = !attachmentEnabled;
    if (ui.welcome) ui.welcome.textContent = String(appearance.welcomeMsg || t.welcome);
    ui.resetBtn.title = t.resetTitle;
    ui.resetBtn.style.display = widgetOptions.show_refresh_button === false ? "none" : "inline-flex";
    ui.c1Title.textContent = appearance.quickCard || t.choiceTitle;
    ui.themeBtn.textContent = isDark ? "☀️" : "🌙";
    if (ui.langBtn) {
      ui.langBtn.style.display =
        widgetOptions.show_language_switcher === false ? "none" : "inline-flex";
    }
    if (ui.themeBtn) {
      ui.themeBtn.style.display =
        widgetOptions.show_theme_toggle === false ? "none" : "inline-flex";
    }
    if (ui.choicesEl) {
      ui.choicesEl.style.display =
        widgetOptions.show_choice_cards === false || isBlockedByStatus || isSuspendedAccount
          ? "none"
          : "flex";
    }
    const lockInput = isBlockedByStatus || isSuspendedAccount || isSending;
    ui.input.disabled = lockInput;
    ui.sendBtn.disabled = lockInput;
    ui.attachBtn.disabled = lockInput;
    ui.panel.className = `${isOpen ? "open " : ""}${isDark ? "dark" : "light"}`;
    applyAppearance();
  }

  function setTyping(active) {
    if (!ui.typingWrap) return;
    if (active) {
      ui.typingWrap.classList.add("active");
      ui.messagesEl.scrollTop = ui.messagesEl.scrollHeight;
    } else {
      ui.typingWrap.classList.remove("active");
    }
  }

  function clearAttachment() {
    attachedFile = null;
    if (ui.fileInput) ui.fileInput.value = "";
    if (ui.attachName) ui.attachName.textContent = "";
    if (ui.attachBar) ui.attachBar.classList.remove("active");
  }

  function appendBubble(role, text) {
    const cleaned = role === "user" ? String(text || "").trim() : cleanDisplayText(text);
    if (!cleaned || !ui.messagesEl) return;
    const bubble = document.createElement("div");
    bubble.className = `zx-msg ${role === "user" ? "user" : "bot"}`;
    bubble.textContent = cleaned;
    if (appearance && typeof appearance === "object") {
      const botBg = appearance.botBg && appearance.botBg.toLowerCase() !== "#161f38" ? appearance.botBg : (isDark ? "#162033" : "#ffffff");
      const textColor = appearance.fontColor && appearance.fontColor.toLowerCase() !== "#eef2ff" ? appearance.fontColor : (isDark ? "#e2e8f0" : "#0f172a");
      if (role === "bot") { bubble.style.background = botBg; bubble.style.color = textColor; }
      else if (appearance.userBg) bubble.style.background = appearance.userBg;
      if (appearance.fontSize) bubble.style.fontSize = appearance.fontSize;
    }
    ui.messagesEl.appendChild(bubble);
    ui.messagesEl.scrollTop = ui.messagesEl.scrollHeight;
  }

  function renderAllMessages() {
    if (!ui.messagesEl) return;
    ui.messagesEl.innerHTML = "";
    const welcome = document.createElement("div");
    welcome.className = "zx-msg bot zx-welcome-message";
    welcome.setAttribute("data-zx-welcome", "");
    welcome.setAttribute("role", "status");
    welcome.textContent = String(appearance.welcomeMsg || getI18N()[lang].welcome || "");
    ui.messagesEl.appendChild(welcome);
    ui.welcome = welcome;
    applyAppearance();
    const i18n = getI18N();
    const t = i18n[lang] || i18n.si;
    if (isSuspendedAccount) {
      appendBubble("bot", t.suspendedMsg);
      return;
    }
    if (!chatHistory.length) return;
    chatHistory.forEach((m) => appendBubble(m.role, m.content));
  }

  function resetConversation() {
    sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    chatHistory = [];
    clearAttachment();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    renderAllMessages();
  }

  function isOrderIntent(text) {
    return /\b(order|buy|purchase|checkout)\b|order එකක්|ඕඩර්|ගන්න ඕන|ගන්නම්|මිලදී ගන්න/i.test(String(text || ""));
  }

  function formatBankDetails() {
    const lines = [];
    (Array.isArray(bankAccounts) ? bankAccounts : []).forEach((a, i) => {
      const parts = [a.bank, a.branch, a.account_name, a.account_number, a.instructions].filter(Boolean);
      if (parts.length) lines.push((bankAccounts.length > 1 ? `Account ${i + 1}:\n` : "") + parts.join("\n"));
    });
    if (!lines.length && bankDetails) lines.push(bankDetails);
    return lines.join("\n\n");
  }

  function escapeWidgetHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]));
  }

  function formatBankDetailsHtml() {
    const accounts = Array.isArray(bankAccounts) ? bankAccounts.filter(a => a && (a.bank || a.branch || a.account_name || a.account_number)) : [];
    if (!accounts.length) return `<div class="zx-bank-card"><div class="zx-bank-note">${escapeWidgetHtml(bankDetails).replace(/\n/g, "<br>")}</div></div>`;
    return accounts.map((a, index) => {
      const fields = [["Bank", a.bank], ["Branch", a.branch], ["Account Holder", a.account_name], ["Account Number", a.account_number]];
      return `<div class="zx-bank-card"><div class="zx-bank-card-title">${accounts.length > 1 ? `Bank Account ${index + 1}` : "Bank Transfer Details"}</div>${fields.filter(x => x[1]).map(([label, value]) => `<div class="zx-bank-row"><span>${label}</span><strong>${escapeWidgetHtml(value)}</strong></div>`).join("")}${a.instructions ? `<div class="zx-bank-note">${escapeWidgetHtml(a.instructions)}</div>` : ""}</div>`;
    }).join("");
  }

  function startOrderFlow() {
    if (orderFlowActive || !ui.messagesEl || isBlockedByStatus || isSuspendedAccount) return;
    const products = Object.entries(stockInventory || {}).filter(([, item]) => Number(item && (item.quantity ?? item.qty) || 0) > 0);
    if (!products.length) {
      appendBubble("bot", lang === "si" ? "දැනට order කිරීමට available stock එකක් නැහැ. කරුණාකර ටික වේලාවකින් නැවත උත්සාහ කරන්න." : "There are currently no in-stock products available to order. Please try again later.");
      return;
    }
    orderFlowActive = true;
    const card = document.createElement("form");
    card.className = "zx-order-card";
    const productControl = products.length
      ? `<select name="product" required>${products.map(([name, item]) => `<option value="${String(name).replace(/[&<>\"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}">${String(name).replace(/[&<>\"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))} — Stock: ${Number(item && (item.quantity ?? item.qty) || 0)}${item && Number.isFinite(Number(item.price)) && Number(item.price) > 0 ? ` • ${Number(item.price).toLocaleString()}` : ""}</option>`).join("")}</select>`
      : `<input name="product" type="text" placeholder="Product name" required maxlength="120" />`;
    const bankText = formatBankDetails();
    const paymentOptions = `<div class="zx-order-payment"><button type="button" class="selected" data-pay="COD">Cash on Delivery</button>${bankText ? `<button type="button" data-pay="Bank Transfer">Bank Transfer</button>` : ""}</div><input type="hidden" name="payment_method" value="COD" />`;
    card.innerHTML = `<h4>${lang === "si" ? "Order එකක් Place කරන්න" : "Place an Order"}</h4>
      <label>${lang === "si" ? "Product" : "Product"}${productControl}</label>
      <label>${lang === "si" ? "Quantity" : "Quantity"}<input name="quantity" type="number" min="1" max="999" value="1" required /></label>
      <div><div style="font-size:12px;font-weight:600;margin-bottom:5px;">${lang === "si" ? "Payment Method" : "Payment method"}</div>${paymentOptions}</div>
      <div class="zx-order-bank" data-order-bank hidden></div>
      <label data-order-proof-wrap hidden>${lang === "si" ? "Payment Receipt (PDF / JPG / PNG, max 5 MB)" : "Payment receipt (PDF / JPG / PNG, max 5 MB)"}<input name="payment_proof" type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" /></label>
      <div data-order-customer-fields>
        <label>${lang === "si" ? "ඔබගේ නම" : "Your name"}<input name="customer_name" type="text" required maxlength="120" /></label>
        <label>${lang === "si" ? "දුරකථන අංකය" : "Phone number"}<input name="phone" type="tel" required maxlength="30" /></label>
        <label>${lang === "si" ? "ලිපිනය" : "Delivery address"}<textarea name="address" rows="2" required maxlength="500"></textarea></label>
      </div>
      <div class="zx-order-help">${lang === "si" ? "Bank Transfer තෝරාගත්තොත් receipt එක upload කරන තුරු order එක submit කළ නොහැකියි." : "For Bank Transfer, upload the receipt before submitting the order."}</div>
      <div class="zx-order-actions"><button class="zx-order-submit" type="submit">${lang === "si" ? "Place Order" : "Place Order"}</button><button class="zx-order-cancel" type="button" data-order-cancel>${lang === "si" ? "Cancel" : "Cancel"}</button></div>`;
    ui.messagesEl.appendChild(card);
    activeOrderCard = card;
    const payment = card.querySelector('[name="payment_method"]');
    const paymentButtons = Array.from(card.querySelectorAll("[data-pay]"));
    const bankBox = card.querySelector("[data-order-bank]");
    const proofWrap = card.querySelector("[data-order-proof-wrap]");
    const proofInput = card.querySelector('[name="payment_proof"]');
    const customerFields = card.querySelector("[data-order-customer-fields]");
    const updatePayment = () => {
      const isBank = payment.value === "Bank Transfer";
      const hasProof = Boolean(proofInput.files && proofInput.files[0]);
      bankBox.hidden = !isBank; proofWrap.hidden = !isBank; proofInput.required = isBank;
      customerFields.hidden = isBank && !hasProof;
      customerFields.querySelectorAll("input,textarea").forEach(el => { el.required = !customerFields.hidden; });
      bankBox.innerHTML = isBank ? formatBankDetailsHtml() : "";
    };
    proofInput.addEventListener("change", updatePayment);
    paymentButtons.forEach(button => button.addEventListener("click", () => {
      payment.value = button.dataset.pay || "COD";
      paymentButtons.forEach(other => other.classList.toggle("selected", other === button));
      updatePayment();
    }));
    updatePayment();
    card.querySelector("[data-order-cancel]").addEventListener("click", () => {
      orderFlowActive = false; activeOrderCard = null; card.remove(); appendBubble("bot", lang === "si" ? "Order process එක cancel කළා. අවශ්‍ය නම් නැවත order එකක් ආරම්භ කරන්න." : "Order process cancelled. You can start a new order anytime.");
    });
    card.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (card.dataset.busy === "1") return;
      const fd = new FormData(card);
      const product = String(fd.get("product") || "").trim();
      const quantity = Math.max(1, Number(fd.get("quantity") || 1));
      const customerName = String(fd.get("customer_name") || "").trim();
      const phone = String(fd.get("phone") || "").trim();
      const address = String(fd.get("address") || "").trim();
      const paymentMethod = String(fd.get("payment_method") || "COD");
      const proofFile = proofInput.files && proofInput.files[0];
      if (!product || !customerName || !phone || !address || !Number.isInteger(quantity)) { alert("Please complete all required order fields."); return; }
      if (paymentMethod === "Bank Transfer" && !proofFile) { alert("Please upload the bank transfer receipt before continuing."); return; }
      if (proofFile) {
        const allowed = ["application/pdf", "image/jpeg", "image/png"];
        if (!allowed.includes((proofFile.type || "").toLowerCase()) || proofFile.size > 5 * 1024 * 1024) { alert("Only PDF, JPG or PNG files up to 5 MB are allowed."); return; }
      }
      card.dataset.busy = "1";
      const submitBtn = card.querySelector(".zx-order-submit"); submitBtn.disabled = true; submitBtn.textContent = lang === "si" ? "Submitting..." : "Submitting...";
      try {
        let proof = "", proofName = "", proofUploadId = "";
        if (paymentMethod === "Bank Transfer" && proofFile) {
          const uploadFd = new FormData(); uploadFd.append("client_id", CLIENT_ID); uploadFd.append("session_id", sessionId); uploadFd.append("purpose", "payment_proof"); uploadFd.append("file", proofFile);
          const uploadRes = await fetch(`${API_BASE}/api/customer/upload`, { method: "POST", body: uploadFd });
          const uploadData = await uploadRes.json().catch(() => ({}));
          if (!uploadRes.ok || !uploadData.upload) throw new Error(uploadData.detail || "Payment receipt upload failed");
          proof = uploadData.upload.download_url || uploadData.upload.upload_id;
          proofName = uploadData.upload.file_name || proofFile.name;
          proofUploadId = uploadData.upload.upload_id || "";
        }
        const order = { item: product, quantity, customer_name: customerName, phone, address, payment_method: paymentMethod, payment_proof: proof, payment_proof_name: proofName, payment_proof_upload_id: proofUploadId };
        const res = await fetch(`${API_BASE}/api/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_id: CLIENT_ID, session_id: sessionId, message: "", history: chatHistory.slice(-8), order }) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || "Order could not be submitted");
        const reply = cleanDisplayText(data.reply || (data.order ? `Order received: ${data.order.order_id}` : "Order could not be completed."));
        card.remove(); orderFlowActive = false; activeOrderCard = null; appendBubble("bot", reply); chatHistory.push({ role: "assistant", content: reply }); saveLocalCache();
      } catch (error) {
        alert(error.message || "Order submission failed. Please try again.");
        card.dataset.busy = "0"; submitBtn.disabled = false; submitBtn.textContent = "Place Order";
      }
    });
    ui.messagesEl.scrollTop = ui.messagesEl.scrollHeight;
  }

  async function sendMessage(text) {
    if (isBlockedByStatus || isSuspendedAccount) return;
    const rawText = (text || "").trim();
    const combined = rawText;
    const fileToUpload = attachedFile;
    if ((!combined && !fileToUpload) || isSending) return;
    if (orderFlowActive && rawText && /^(cancel|stop|අවලංගු|cancel order)$/i.test(rawText)) {
      if (activeOrderCard) activeOrderCard.remove();
      activeOrderCard = null; orderFlowActive = false;
      appendBubble("user", rawText);
      appendBubble("bot", lang === "si" ? "Order process එක cancel කළා. අලුත් order එකක් අවශ්‍ය නම් කියන්න." : "Order process cancelled. Tell me if you want to start a new order.");
      return;
    }
    if (orderFlowActive && rawText) {
      if (activeOrderCard) activeOrderCard.remove();
      activeOrderCard = null; orderFlowActive = false;
    }
    if (orderFeatureEnabled && !orderFlowActive && rawText && isOrderIntent(rawText)) {
      appendBubble("user", rawText);
      chatHistory.push({ role: "user", content: rawText });
      saveLocalCache();
      startOrderFlow();
      return;
    }

    isSending = true;
    applyTexts();
    ui.input.value = "";
    clearAttachment();

    appendBubble("user", combined);
    const historySnapshot = chatHistory.slice(-8);
    chatHistory.push({ role: "user", content: combined });
    saveLocalCache();

    setTyping(true);
    const i18n = getI18N();
    const t = i18n[lang] || i18n.si;

    try {
      let uploaded = null;
      if (fileToUpload) {
        const fd = new FormData();
        fd.append("client_id", CLIENT_ID);
        fd.append("session_id", sessionId);
        fd.append("file", fileToUpload);
        const upRes = await fetch(`${API_BASE}/api/customer/upload`, { method: "POST", body: fd });
        const upData = await upRes.json().catch(() => ({}));
        if (!upRes.ok || !upData.upload) throw new Error(upData.detail || "File upload failed");
        uploaded = upData.upload;
      }
      const finalMessage = [combined, uploaded ? `Customer attached file: ${uploaded.file_name}. Secure file reference: ${uploaded.upload_id}` : ""].filter(Boolean).join("\n");
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: CLIENT_ID,
          session_id: sessionId,
          message: finalMessage,
          history: historySnapshot,
        }),
      });
      const data = await res.json();
      setTyping(false);

      if (data && (data.suspended || data.reason === "suspended")) {
        isSuspendedAccount = true;
        isBlockedByStatus = true;
      } else if (data && data.maintenance_mode) {
        isBlockedByStatus = true;
      }

      let reply =
        data && typeof data.reply === "string" && data.reply.trim()
          ? cleanDisplayText(data.reply.trim())
          : t.errNet;
      if (uploaded) reply = `File received: ${uploaded.file_name}.\n` + reply;

      if (data && data.order && data.order.order_id) {
        reply += `\n\nOrder ID: ${data.order.order_id}`;
      }

      appendBubble("bot", reply);
      chatHistory.push({ role: "assistant", content: reply });
      saveLocalCache();
    } catch (_) {
      setTyping(false);
      appendBubble("bot", t.errNet);
      chatHistory.push({ role: "assistant", content: t.errNet });
      saveLocalCache();
    } finally {
      isSending = false;
      applyTexts();
      ui.input.focus();
    }
  }

  async function checkWidgetStatus() {
    try {
      const res = await fetch(
        `${API_BASE}/api/widget/status?client_id=${encodeURIComponent(CLIENT_ID)}`
      );
      if (!res.ok) return;
      const st = await res.json();
      if (st && st.store_name && !scriptEl.getAttribute("data-client-name")) {
        clientName = String(st.store_name).trim();
      }
      if (st && st.widget_options && typeof st.widget_options === "object") {
        widgetOptions = { ...widgetOptions, ...st.widget_options };
      }
      if (st && st.stock_inventory && typeof st.stock_inventory === "object") stockInventory = st.stock_inventory;
      orderFeatureEnabled = st && st.order_workflow_enabled === true;
      if (st && typeof st.bank_details === "string") bankDetails = st.bank_details;
      if (st && Array.isArray(st.bank_accounts)) bankAccounts = st.bank_accounts;
      if (st && st.appearance && typeof st.appearance === "object") {
        appearance = st.appearance;
        if (appearance.showAttachmentButton === true) widgetOptions.show_attachment_button = true;
        applyAppearance();
      }
      isSuspendedAccount = Boolean(st && (st.suspended || st.reason === "suspended"));
      if (st && (st.maintenance_mode || st.reason === "no_ai_credits" || st.reason === "limit_reached")) {
        isBlockedByStatus = true;
        if (!chatHistory.length && st.message) {
          chatHistory.push({
            role: "assistant",
            content: cleanDisplayText(String(st.message)),
          });
          renderAllMessages();
        }
      } else if (st && (st.allowed === false || isSuspendedAccount)) {
        isBlockedByStatus = true;
        if (isSuspendedAccount) {
          renderAllMessages();
        }
      } else {
        isBlockedByStatus = false;
      }
      applyTexts();
      saveLocalCache();
    } catch (_) {}
  }

  async function restore15MinIpHistory() {
    try {
      const res = await fetch(
        `${API_BASE}/api/customer/chats?client_id=${encodeURIComponent(
          CLIENT_ID
        )}&window_15m=true&limit=50`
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
            restored.push({
              role: "assistant",
              content: cleanDisplayText(row.bot_reply),
            });
          }
        });
        if (restored.length > 0) {
          chatHistory = restored;
          saveLocalCache();
          renderAllMessages();
        }
      }
    } catch (_) {}
  }

  function bindEvents() {
    ui.fab.addEventListener("click", () => {
      isOpen = !isOpen;
      applyTexts();
      if (isOpen) {
        ui.messagesEl.scrollTop = ui.messagesEl.scrollHeight;
        ui.input.focus();
      }
    });

    ui.closeBtn.addEventListener("click", () => {
      isOpen = false;
      applyTexts();
    });

    ui.resetBtn.addEventListener("click", () => {
      resetConversation();
    });

    ui.langBtn.addEventListener("click", () => {
      lang = lang === "si" ? "en" : "si";
      applyTexts();
      saveLocalCache();
    });

    ui.themeBtn.addEventListener("click", () => {
      isDark = !isDark;
      applyTexts();
      saveLocalCache();
    });

    ui.attachBtn.addEventListener("click", () => {
      if (ui.fileInput) ui.fileInput.click();
    });

    ui.fileInput.addEventListener("change", () => {
      const f = ui.fileInput.files && ui.fileInput.files[0];
      if (!f) {
        clearAttachment();
        return;
      }
      const allowed = ["application/pdf", "image/jpeg", "image/png"];
      if (!allowed.includes((f.type || "").toLowerCase())) {
        alert("PDF, JPG සහ PNG files පමණක් upload කළ හැකියි.");
        clearAttachment(); return;
      }
      if (f.size > 5 * 1024 * 1024) {
        alert("File size එක 5 MB හෝ ඊට අඩු විය යුතුයි.");
        clearAttachment(); return;
      }
      attachedFile = f;
      ui.attachName.textContent = `📎 ${f.name} (${(f.size / 1024 / 1024).toFixed(2)} MB)`;
      ui.attachBar.classList.add("active");
    });

    ui.attachClear.addEventListener("click", () => {
      clearAttachment();
    });

    ui.c1Btn.addEventListener("click", () => {
      const i18n = getI18N();
      const t = i18n[lang] || i18n.si;
      sendMessage(t.choiceMsg);
    });

    ui.form.addEventListener("submit", (e) => {
      e.preventDefault();
      sendMessage(ui.input.value);
    });

    // Mobile scroll hide/show for widget header
    let lastMsgScrollTop = 0;
    if (ui.messagesEl && ui.header) {
      ui.messagesEl.addEventListener(
        "scroll",
        () => {
          if (!window.matchMedia("(max-width: 640px)").matches) {
            ui.header.classList.remove("zx-mobile-hidden");
            return;
          }
          const cur = ui.messagesEl.scrollTop;
          if (cur > lastMsgScrollTop + 12 && cur > 24) {
            ui.header.classList.add("zx-mobile-hidden");
          } else if (cur < lastMsgScrollTop - 8 || cur <= 12) {
            ui.header.classList.remove("zx-mobile-hidden");
          }
          lastMsgScrollTop = cur;
        },
        { passive: true }
      );
    }
  }

  function init() {
    loadLocalCache();
    buildUI();
    renderAllMessages();
    checkWidgetStatus().then(() => restore15MinIpHistory());
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
