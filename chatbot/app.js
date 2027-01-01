(() => {
  const scriptEl =
    document.currentScript ||
    document.querySelector("script[data-client-id]");
  if (!scriptEl) return;

  const API_BASE = (scriptEl.getAttribute("data-api-base") || "https://api.zenixai.online").trim().replace(/\/+$/, "");
  const DEFAULT_BOT_LOGO_URL = API_BASE + "/chatbot/Logo%203.png";
  const CLIENT_ID = (scriptEl.getAttribute("data-client-id") || "")
    .trim()
    .toUpperCase();
  const IS_PREVIEW_MODE = scriptEl.getAttribute("data-preview-mode") === "true";
  let clientName = (
    scriptEl.getAttribute("data-client-name") ||
    CLIENT_ID ||
    "Zenix AI"
  ).trim();

  if (!CLIENT_ID) return;

  const STORAGE_KEY = IS_PREVIEW_MODE
    ? `zenix_widget_preview_state_${CLIENT_ID}`
    : `zenix_widget_state_${CLIENT_ID}`;
  const FIVE_MIN_MS = 5 * 60 * 1000;

  let lastActivityAt = Date.now();
  let orderDetailsExpired = false;
  let repeatOrderExpired = false;
  let sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  let chatHistory = [];
  let draftText = "";
  let draftCaret = 0;
  let isOpen = IS_PREVIEW_MODE;
  let isDark = true;
  let lang = "si";
  let isSending = false;
  let isBlockedByStatus = false;
  let isSuspendedAccount = false;
  let orderWorkflowEnabled = false;
  let aiCreditsAvailable = true;
  let fileStorageAvailable = true;
  let stockDeductionEnabled = true;
  let orderBankAccounts = [];
  let orderBankInstructions = "";
  let orderStockInventory = {};
  let orderConversation = null;
  let lastCompletedOrder = null;
  let lastOrderRepeatButton = null;
  let attachedFile = null;
  let appearance = {};
  let appliedPreferredTheme = false;
  let widgetStatusLoaded = false;
  let pendingPreviewAppearance = null;
  let widgetOptions = {
    show_language_switcher: true,
    show_theme_toggle: true,
    show_choice_cards: true,
    show_microphone_button: false,
    hide_branding: false,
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
        welcome: `ආයුබෝවන්! මම ${clientName} වෙනුවෙන් Zenix AI සහායක ලෙස ඔබට උදව් කරන්න සූදානම්. ඔබට අවශ්‍ය දේ මගෙන් අහන්න.`,
        choiceTitle: "සේවා විස්තර දැනගන්න",
        choiceMsg: "සේවා විස්තර දැනගන්න",
        productChoiceTitle: "අපේ Products ගැන දැනගන්න",
        productChoiceMsg: "අපේ Products ගැන දැනගන්න",
        errNet: "සම්බන්ධතාවයේ ගැටලුවක් ඇති වුණා. කරුණාකර නැවත උත්සාහ කරන්න.",
        orderButton:"ඇණවුමක් ලබාදෙන්න",orderItem:"Product name",orderQuantity:"Quantity",orderCustomer:"Full name",orderPhone:"Phone number",orderCity:"City / Town",orderAddress:"Delivery address",orderPayment:"Payment method",orderCod:"Cash on Delivery",orderBank:"Bank Transfer",orderProof:"Payment Proof (PDF / JPG / PNG) එක Upload කරන්න",orderSubmit:"ඇණවුම යවන්න",orderCancel:"අවලංගු කරන්න",orderProofRequired:"Bank Transfer සඳහා Payment Proof එක Attach කරන්න.",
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
        welcome: `Hello! I’m the Zenix AI assistant for ${clientName}. How can I help you today?`,
        choiceTitle: "Learn About Our Services",
        choiceMsg: "Learn About Our Services",
        productChoiceTitle: "Explore Our Products",
        productChoiceMsg: "Explore Our Products",
        errNet: "Connection issue occurred. Please try again.",
        orderButton:"Place an order",orderItem:"Product name",orderQuantity:"Quantity",orderCustomer:"Full name",orderPhone:"Phone number",orderCity:"City / Town",orderAddress:"Delivery address",orderPayment:"Payment method",orderCod:"Cash on Delivery",orderBank:"Bank Transfer",orderProof:"Payment receipt (PDF / JPG / PNG)",orderSubmit:"Submit order",orderCancel:"Cancel",orderProofRequired:"Upload a payment receipt for Bank Transfer.",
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

  function detectConversationLanguage(messages, fallback = "si") {
    const internalOrderMessages = /^(please submit my order\.?|please submit my bank transfer order\.?|කරුණාකර මගේ order එක submit කරන්න\.?|කරුණාකර මගේ bank transfer order එක submit කරන්න\.?|payment proof eka samaga mage order eka submit karanna\.?|attached payment proof:|payment proof එක attach කළා:)/i;
    const customerText = (Array.isArray(messages) ? messages : [])
      .filter((message) => message && message.role === "user")
      .map((message) => String(message.content || "").trim())
      .filter((message) => message && !internalOrderMessages.test(message))
      .join("\n");
    const sinhalaCount = (customerText.match(/[\u0D80-\u0DFF]/g) || []).length;
    const englishCount = (customerText.match(/[A-Za-z]/g) || []).length;
    const singlishWords = (customerText.match(/\b(mata|mage|oya|oyata|karanna|puluwan|kohomada|mokak|monawada|kiyala|thiyenawa|thiyenne|wenawa|nisa|mehema|ganna|balanna|karala|hari|hondai|istuthi|bohoma|denna|danna|neda|nehe|nathi|ekata|eka)\b/gi) || []).length;

    if (sinhalaCount >= 2 && sinhalaCount >= Math.max(3, englishCount * 0.08)) {
      return "si";
    }
    if (singlishWords >= 2) return "si";
    if (englishCount >= 3) return "en";
    return fallback === "en" ? "en" : "si";
  }

  function saveLocalCache() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          savedAt: Date.now(),
          lastActivityAt,
          orderDetailsExpired,
          repeatOrderExpired,
          orderSavedAt: orderConversation ? Date.now() : null,
          orderConversation: orderConversation ? JSON.parse(JSON.stringify(orderConversation)) : null,
          lastCompletedOrder: lastCompletedOrder ? JSON.parse(JSON.stringify(lastCompletedOrder)) : null,
          sessionId,
          messages: chatHistory,
          lang,
          isDark,
          clientName,
          isSuspendedAccount,
          draftText: ui && ui.input ? ui.input.value : draftText,
          draftCaret: ui && ui.input && Number.isInteger(ui.input.selectionStart) ? ui.input.selectionStart : draftCaret,
        })
      );
    } catch (_) {}
  }

  function loadLocalCache() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      const cachedActivityAt = Number(parsed && (parsed.lastActivityAt || parsed.savedAt) || 0);
      if (!parsed || !cachedActivityAt) {
        localStorage.removeItem(STORAGE_KEY);
        return false;
      }
      lastActivityAt = cachedActivityAt;
      orderDetailsExpired = parsed.orderDetailsExpired === true;
      repeatOrderExpired = parsed.repeatOrderExpired === true;
      const sessionExpired = Date.now() - cachedActivityAt > FIVE_MIN_MS;
      if (parsed.sessionId) sessionId = parsed.sessionId;
      if (parsed.lang === "en" || parsed.lang === "si") lang = parsed.lang;
      if (typeof parsed.isDark === "boolean") isDark = parsed.isDark;
      if (parsed.clientName) clientName = String(parsed.clientName).trim();
      if (typeof parsed.isSuspendedAccount === "boolean") isSuspendedAccount = parsed.isSuspendedAccount;
      chatHistory = Array.isArray(parsed.messages) ? parsed.messages : [];
      orderConversation = !sessionExpired && parsed.orderConversation && typeof parsed.orderConversation === "object" ? parsed.orderConversation : null;
      lastCompletedOrder = parsed.lastCompletedOrder && typeof parsed.lastCompletedOrder === "object" ? parsed.lastCompletedOrder : null;
      if (sessionExpired) {
        orderDetailsExpired = true;
        repeatOrderExpired = true;
        lastActivityAt = Date.now();
      }
      draftText = typeof parsed.draftText === "string" ? parsed.draftText : "";
      draftCaret = Number.isInteger(parsed.draftCaret) ? parsed.draftCaret : draftText.length;
      return true;
    } catch (_) {
      return false;
    }
  }

  function expireInactiveSession() {
    if (Date.now() - Number(lastActivityAt || 0) <= FIVE_MIN_MS) return false;
    // Expire only temporary, unsubmitted order details. Never delete completed orders.
    orderConversation = null;
    orderDetailsExpired = true;
    repeatOrderExpired = true;
    lastOrderRepeatButton = null;
    if (ui && ui.orderForm) ui.orderForm.hidden = true;
    if (ui && ui.orderWrap) ui.orderWrap.hidden = !orderWorkflowEnabled || isBlockedByStatus || isSuspendedAccount;
    if (ui && ui.orderOpen) ui.orderOpen.hidden = false;
    if (ui && ui.messagesEl) {
      const repeatButtons = ui.messagesEl.querySelectorAll(".zx-order-open");
      repeatButtons.forEach((button) => {
        if (button.textContent && /another order|තවත් Order එකක් දාන්න/i.test(button.textContent)) button.remove();
      });
    }
    lastActivityAt = Date.now();
    saveLocalCache();
    syncOrderWrapVisibility();
    return true;
  }

  function markUserActivity() {
    if (expireInactiveSession()) return;
    lastActivityAt = Date.now();
    saveLocalCache();
  }

  function ensureGeminiFont() {
    if (document.getElementById("zenix-gemini-font-link")) return;
    const link = document.createElement("link");
    link.id = "zenix-gemini-font-link";
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;600;700&family=Inter:wght@400;500;600;700&family=Noto+Sans+Sinhala:wght@400;500;600;700&display=swap";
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
      #zenix-guide-tab {
        position: fixed; right: 20px; bottom: 86px; z-index: 2147483646;
        border: 1px solid rgba(148,163,184,.35); border-radius: 999px;
        padding: 7px 12px; background: #111827; color: #f8fafc;
        font: 600 11px/1.2 system-ui,sans-serif; cursor: pointer;
        box-shadow: 0 8px 20px rgba(0,0,0,.22);
      }
      #zenix-guide-panel {
        position: fixed; right: 20px; bottom: 132px; z-index: 2147483647;
        width: min(320px, calc(100vw - 28px)); max-height: min(360px, 55vh);
        overflow: auto; border: 1px solid rgba(148,163,184,.3); border-radius: 14px;
        background: #0f172a; color: #f8fafc; box-shadow: 0 16px 40px rgba(0,0,0,.35);
        padding: 12px; display: none; font: 13px/1.55 system-ui,sans-serif;
      }
      #zenix-guide-panel.open { display:block; }
      #zenix-guide-panel .zx-guide-tabs { display:flex; gap:6px; margin-bottom:10px; }
      #zenix-guide-panel .zx-guide-tab-btn { flex:1; border:1px solid rgba(148,163,184,.35); border-radius:8px; padding:7px; background:transparent; color:inherit; cursor:pointer; }
      #zenix-guide-panel .zx-guide-tab-btn.active { background:#2563eb; border-color:#2563eb; }
      #zenix-guide-panel [data-zx-guide-content] { white-space:pre-wrap; overflow-wrap:anywhere; }
      .zx-voice-wave {
        flex:1; min-width:0; height:36px; display:flex; align-items:center; justify-content:center;
        gap:4px; border:1px solid rgba(59,130,246,.45); border-radius:10px;
        background:rgba(37,99,235,.10); color:#60a5fa; padding:0 10px;
      }
      .zx-voice-wave[hidden] { display:none !important; }
      .zx-voice-wave i { display:block; width:3px; height:8px; border-radius:8px; background:currentColor; animation:zx-wave .75s ease-in-out infinite alternate; }
      .zx-voice-wave i:nth-child(2n) { animation-delay:.12s; }
      .zx-voice-wave i:nth-child(3n) { animation-delay:.24s; }
      .zx-voice-wave span { font-size:11px; margin-left:7px; white-space:nowrap; }
      @keyframes zx-wave { from { height:5px; opacity:.55; } to { height:24px; opacity:1; } }
      #zenix-chat-panel.open ~ #zenix-guide-tab { display:none !important; }
      #zenix-chat-panel.open ~ #zenix-guide-panel { display:none !important; }
      #zenix-chat-panel,
      #zenix-chat-panel * {
        font-family: var(--zx-font-family, "Google Sans", "Inter", "Noto Sans Sinhala", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif) !important;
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
        .zx-header { transition: none; }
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
      .zx-choice-title { font-size:12.5px;font-weight:600; }
      .zx-order-wrap{padding:0 14px 10px;flex-shrink:0}.zx-order-open{width:100%;min-height:58px;display:flex;align-items:center;justify-content:flex-start;gap:12px;border:1px solid rgba(96,165,250,.32);border-radius:16px;padding:11px 14px;background:linear-gradient(115deg,rgba(37,99,235,.16),rgba(99,102,241,.09));color:inherit;text-align:left;font-size:13px;font-weight:750;cursor:pointer;box-shadow:0 5px 18px rgba(15,23,42,.12);transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}.zx-order-open:hover{transform:translateY(-1px);border-color:rgba(96,165,250,.7);box-shadow:0 8px 22px rgba(37,99,235,.16)}.zx-order-open>svg{width:20px;height:20px;flex:0 0 20px;fill:none;stroke:#60a5fa;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}.zx-order-open .zx-order-copy{display:flex;flex-direction:column;gap:3px;min-width:0}.zx-order-open .zx-order-copy span{font-size:13px;line-height:1.25;font-weight:750}.zx-order-open .zx-order-copy small{font-size:10.5px;line-height:1.35;font-weight:500;opacity:.72}.zx-order-open:disabled{opacity:.45;cursor:not-allowed;filter:grayscale(.35);box-shadow:none;transform:none}.light .zx-order-open{background:linear-gradient(115deg,#eff6ff,#f5f3ff);border-color:#bfdbfe;color:#172554}.light .zx-order-open>svg{stroke:#2563eb}
      .zx-order-form{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:9px;padding:12px;border:1px solid rgba(59,130,246,.35);border-radius:13px;background:rgba(37,99,235,.07)}.zx-order-form label{display:flex;flex-direction:column;gap:5px;min-width:0;color:inherit;font-size:11.5px;font-weight:650}.zx-order-form label.full{grid-column:1/-1}.zx-order-form input,.zx-order-form select{width:100%;min-width:0;border:1px solid rgba(148,163,184,.4);border-radius:9px;padding:9px;background:var(--bg-input,#1e293b);color:inherit;font-size:12px}.zx-order-form input[type=file]{padding:7px}.zx-order-form-actions{grid-column:1/-1;display:flex;gap:8px}.zx-order-form-actions button{flex:1;border:0;border-radius:9px;padding:10px;font-size:12px;font-weight:700;cursor:pointer}.zx-order-submit{background:#2563eb;color:#fff}.zx-order-cancel{background:rgba(148,163,184,.18);color:inherit}.light .zx-order-form{background:#eff6ff}.light .zx-order-form input,.light .zx-order-form select{background:#fff;color:#0f172a}@media(max-width:380px){.zx-order-form{grid-template-columns:1fr}.zx-order-form label.full,.zx-order-form-actions{grid-column:1}}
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
      .zx-powered-by {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        padding: 6px 10px 9px;
        text-align: center;
        font-size: 10.5px;
        line-height: 1.35;
        letter-spacing: .15px;
        color: #e2e8f0;
        background: #0f172a;
      }
      .light .zx-powered-by { background: #ffffff; color: #1e293b; }
      .zx-powered-by strong { color: #3b82f6; font-size: 10px; font-weight: 700; margin-left: 3px; }
      .zx-attach-btn {
        width: 36px;
        height: 36px;
        border-radius: 10px;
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
    `;
    style.textContent += "\n.zx-attach-btn{background:linear-gradient(145deg,rgba(51,65,85,.72),rgba(15,23,42,.9));border-color:rgba(148,163,184,.42);box-shadow:0 2px 8px rgba(0,0,0,.16)}.zx-attach-btn{width:42px;height:42px;min-width:42px;display:inline-flex;align-items:center;justify-content:center;border-radius:13px;border:1px solid rgba(148,163,184,.55);background:linear-gradient(145deg,rgba(51,65,85,.82),rgba(15,23,42,.96));color:#f8fafc;box-shadow:0 3px 10px rgba(0,0,0,.22);-webkit-tap-highlight-color:transparent}.zx-attach-btn svg{width:21px;height:21px;display:block;stroke:currentColor;stroke-width:2.35;stroke-linecap:round;stroke-linejoin:round;opacity:1;filter:drop-shadow(0 1px 1px rgba(0,0,0,.25))}.zx-attach-btn:focus-visible{outline:2px solid #60a5fa;outline-offset:2px}.zx-attach-btn:hover{transform:translateY(-1px);box-shadow:0 5px 12px rgba(37,99,235,.2)}" + "\n.zx-payment-choices{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:8px}.zx-order-proof-preview{margin-top:9px;padding:8px;border:1px solid rgba(100,116,139,.35);border-radius:10px;display:flex;align-items:center;gap:9px;overflow:hidden}.zx-order-proof-preview img{width:64px;height:64px;object-fit:cover;border-radius:7px}.zx-order-proof-preview[hidden]{display:none}.zx-proof-attach-action{display:flex;align-items:center;justify-content:center;gap:9px;min-height:48px;height:auto;line-height:1.45;padding:12px 14px;white-space:normal;text-align:center;overflow-wrap:anywhere}.zx-proof-attach-action::first-letter{font-size:1.15em}.zx-payment-recovery-message{line-height:1.65;overflow-wrap:anywhere}.zx-payment-choice{min-height:46px;padding:10px;border:1px solid #64748b;border-radius:12px;background:transparent;color:inherit;font:inherit;font-weight:650;cursor:pointer}.zx-payment-choice.active{border-color:#2563eb;background:rgba(37,99,235,.13);box-shadow:inset 0 0 0 1px #2563eb}.zx-order-bank-account{white-space:pre-line;padding:10px;margin-top:8px;border:1px solid rgba(100,116,139,.35);border-radius:10px}@media(max-width:420px){.zx-payment-choices{grid-template-columns:1fr}}" + "\n.zx-order-wrap[hidden],.zx-send-btn[hidden],.zx-mic-btn[hidden]{display:none!important}.zx-send-btn{width:40px;height:40px;min-width:40px;padding:0;border-radius:50%;display:inline-flex;align-items:center;justify-content:center}.zx-mic-btn{width:40px;height:40px;min-width:40px;border-radius:50%}.zx-footer{gap:8px;padding:12px 14px}.zx-messages{padding:18px 16px;gap:13px}.zx-msg{max-width:88%;font-size:14px;line-height:1.6}.zx-order-open{display:block;padding:13px 16px;border-radius:14px;font-size:14px;letter-spacing:.1px;box-shadow:0 8px 20px rgba(37,99,235,.24);background:linear-gradient(115deg,#1d4ed8,#4f7cff)}.zx-order-open:hover{filter:brightness(1.08);transform:translateY(-1px)}.zx-order-wrap{padding:0 14px 12px}.zx-payment-recovery-message{border-color:rgba(245,158,11,.35)!important}.zx-payment-recovery{width:100%;margin-top:8px;min-height:48px;background:linear-gradient(120deg,#172554,#1e3a8a);border-color:#3b82f6}.dark .zx-msg.bot.zx-order-bank-account{background:#101c32!important;border:1px solid rgba(96,165,250,.24)!important;line-height:1.8;overflow-wrap:anywhere}.light .zx-msg.bot.zx-order-bank-account{background:#f8fafc!important;border:1px solid rgba(37,99,235,.2)!important;color:#0f172a!important;line-height:1.8;overflow-wrap:anywhere}@media(max-width:640px){#zenix-chat-panel{right:0;bottom:0;width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;border-radius:18px 18px 0 0}.zx-header{padding:13px 15px}.zx-messages{padding:16px 14px;gap:12px}.zx-footer{padding:12px 12px max(12px,env(safe-area-inset-bottom))}}";
    style.textContent += "\n.zx-proof-attach-action{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;max-width:100%;min-height:52px;padding:13px 16px;white-space:normal;overflow-wrap:anywhere;word-break:normal;text-align:center;line-height:1.45;font-size:14px;background:linear-gradient(135deg,#0f766e,#0d9488);border:1px solid rgba(94,234,212,.55);color:#fff;box-shadow:0 6px 16px rgba(13,148,136,.2)}.zx-proof-attach-action:hover{background:linear-gradient(135deg,#115e59,#0f766e)}.zx-product-confirm-card{display:flex;flex-direction:column;gap:9px;margin:10px 0 14px;padding:14px;border:1px solid rgba(45,212,191,.45);border-radius:14px;background:linear-gradient(145deg,#102b35,#142238);color:#f8fafc;max-width:100%;box-sizing:border-box}.zx-product-confirm-card strong{font-size:14px;line-height:1.45}.zx-product-confirm-name{padding:10px 12px;border:1px solid rgba(148,163,184,.38);border-radius:10px;background:#26374c;font-weight:750;overflow-wrap:anywhere}.zx-product-confirm-card p{margin:0;color:#dbeafe;font-size:13px;line-height:1.5}.zx-product-confirm-primary{background:#0f766e!important;border-color:#5eead4!important;color:#fff!important;white-space:normal;line-height:1.4}.zx-order-open{display:flex;align-items:center;justify-content:center;gap:11px;width:calc(100% - 20px);min-height:50px;margin:10px auto 12px;padding:12px 16px;border:1px solid rgba(129,140,248,.58);border-radius:14px;background:linear-gradient(120deg,#312e81,#4f46e5);color:#fff;font-weight:750;line-height:1.35;box-shadow:0 7px 18px rgba(49,46,129,.28)}.zx-order-open:hover{background:linear-gradient(120deg,#3730a3,#4338ca)}.zx-order-open svg{width:22px;height:22px;flex:0 0 22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.zx-order-open span{display:inline-block}.zx-choice-card{background:#243449;color:#fff;border-color:#647f9f}.dark .zx-choice-card{background:#243449;color:#fff;border-color:#647f9f}.light .zx-choice-card{background:#e7f0f8;color:#10243a;border-color:#9bb4cc}@media(max-width:360px){#zenix-chat-panel{width:100vw;max-width:100vw;right:0;bottom:0;border-radius:14px 14px 0 0}.zx-header{gap:4px;padding:9px 10px}.zx-header-actions{gap:3px}.zx-icon-btn{min-width:26px;padding:0 5px}.zx-messages{padding:12px 10px;gap:10px}.zx-msg{max-width:92%;font-size:13px;padding:9px 11px}.zx-footer{gap:6px;padding-left:8px;padding-right:8px}.zx-attach-btn,.zx-mic-btn,.zx-send-btn{width:36px;min-width:36px;height:36px}}@media(max-height:520px){#zenix-chat-panel{height:100dvh;max-height:100dvh;bottom:0}.zx-messages{min-height:0}}";
    style.textContent += `
      .zx-order-payment-choices { display:grid; gap:9px; margin:10px 0 14px; padding:9px; border-radius:16px; border:1px solid rgba(100,116,139,.18); animation:zxOrderChoicesIn .26s cubic-bezier(.2,.75,.25,1) both; }
      .zx-order-payment-choices .zx-payment-choice { width:100%; min-height:48px; padding:12px 15px; border-radius:13px; text-align:left; line-height:1.45; font-size:13px; font-weight:650; border:1px solid rgba(100,116,139,.28); transition:transform .18s ease,box-shadow .18s ease,border-color .18s ease,background .18s ease; }
      .dark .zx-order-payment-choices { background:linear-gradient(145deg,rgba(30,41,59,.72),rgba(15,23,42,.86)); }
      .light .zx-order-payment-choices { background:linear-gradient(145deg,#fff,#f1f5f9); border-color:rgba(71,85,105,.14); }
      .dark .zx-order-payment-choices .zx-payment-choice { background:rgba(51,65,85,.58); color:#f8fafc; border-color:rgba(148,163,184,.22); }
      .light .zx-order-payment-choices .zx-payment-choice { background:#fff; color:#172033; border-color:rgba(71,85,105,.18); }
      .zx-order-payment-choices .zx-payment-choice:hover:not(:disabled) { transform:translateY(-2px); box-shadow:0 7px 18px rgba(37,99,235,.13); border-color:rgba(59,130,246,.6); }
      .zx-order-payment-choices .zx-payment-choice:disabled { opacity:.62; cursor:default; }
      .zx-order-payment-choices .zx-payment-cancel { border-color:rgba(239,68,68,.34)!important; }
      .zx-product-confirm-card { animation:zxOrderChoicesIn .26s cubic-bezier(.2,.75,.25,1) both; }
      .zx-product-confirm-card .zx-payment-choice { width:100%; margin-top:7px; text-align:left; }
      .zx-product-confirm-card .zx-stock-product-option { display:flex; flex-direction:column; align-items:flex-start; gap:8px; min-height:unset; padding:13px 14px; border:1px solid rgba(45,212,191,.28); border-radius:13px; background:linear-gradient(135deg,rgba(30,64,75,.92),rgba(30,41,59,.96)); color:#f8fafc; box-shadow:0 3px 10px rgba(2,8,23,.12); transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease; }
      .zx-product-confirm-card .zx-stock-product-option:hover:not(:disabled) { transform:translateY(-2px); border-color:rgba(45,212,191,.72); box-shadow:0 8px 18px rgba(13,148,136,.16); }
      .zx-stock-product-title { display:block; width:100%; font-size:14px; font-weight:750; line-height:1.4; overflow-wrap:anywhere; }
      .zx-stock-product-meta { display:flex; flex-wrap:wrap; gap:6px; width:100%; }
      .zx-stock-product-tag { display:inline-flex; align-items:center; padding:4px 8px; border-radius:999px; border:1px solid rgba(148,163,184,.28); background:rgba(15,23,42,.36); color:#dbeafe; font-size:11px; font-weight:600; }
      .zx-stock-product-price { border-color:rgba(45,212,191,.35); color:#99f6e4; }
      .zx-stock-product-description { display:block; color:#dbeafe; font-size:12px; line-height:1.5; font-weight:450; white-space:normal; overflow-wrap:anywhere; }
      .light .zx-product-confirm-card .zx-stock-product-option { background:linear-gradient(135deg,#f0fdfa,#f8fafc); color:#10243a; border-color:rgba(13,148,136,.28); }
      .light .zx-stock-product-tag { color:#334155; background:rgba(255,255,255,.82); border-color:rgba(71,85,105,.2); }
      .light .zx-stock-product-price { color:#0f766e; }
      .light .zx-stock-product-description { color:#475569; }
      .zx-proof-attach-action { text-align:center!important; justify-content:center!important; }
      #zenix-chat-panel.open { animation:zxChatPanelEnter .28s cubic-bezier(.2,.75,.25,1) both; }
      .zx-icon-btn svg { width:17px; height:17px; display:block; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
      @keyframes zxChatPanelEnter { from { opacity:0; transform:translateY(10px) scale(.985); } to { opacity:1; transform:translateY(0) scale(1); } }
      @keyframes zxOrderChoicesIn { from { opacity:0; transform:translateY(9px) scale(.99); } to { opacity:1; transform:translateY(0) scale(1); } }
      @media(prefers-reduced-motion:reduce) { .zx-order-payment-choices,.zx-product-confirm-card { animation:none!important; } .zx-order-payment-choices .zx-payment-choice { transition:none!important; } }
    `;

    style.textContent += `
      /* Premium chat layout and pattern layer */
      #zenix-chat-panel { border-radius:24px; border:1px solid rgba(148,163,184,.22); }
      #zenix-chat-panel .zx-header {
        min-height:62px; padding:13px 15px; position:relative; z-index:2;
        border-bottom:1px solid rgba(255,255,255,.30);
        box-shadow:0 1px 0 rgba(15,23,42,.10),0 8px 22px rgba(30,64,175,.18);
      }
      #zenix-chat-panel .zx-brand-title { font-size:14px; font-weight:700; letter-spacing:-.015em; }
      #zenix-chat-panel .zx-brand-sub { font-size:11px; letter-spacing:.01em; }
      #zenix-chat-panel .zx-header-actions { gap:7px; }
      #zenix-chat-panel .zx-icon-btn { height:34px; min-width:34px; border-radius:11px; font-size:12px; backdrop-filter:blur(8px); }
      #zenix-chat-panel .zx-messages {
        padding:22px 17px 20px; gap:14px; min-height:0; flex:1 1 auto;
        background-color:var(--zx-canvas-bg,#0b1020);
        background-image:var(--zx-pattern-image,none) !important;
        background-repeat:repeat; background-blend-mode:soft-light;
        background-attachment:local; border-top:1px solid rgba(148,163,184,.10);
      }
      #zenix-chat-panel .zx-msg {
        max-width:min(88%, 330px); padding:13px 16px; border-radius:18px;
        font-size:14px; line-height:1.68; letter-spacing:.005em;
        overflow-wrap:anywhere; box-shadow:0 6px 18px rgba(2,8,23,.10);
      }
      #zenix-chat-panel .zx-msg.bot { border-bottom-left-radius:7px; }
      #zenix-chat-panel .zx-msg.user {
        border-bottom-right-radius:7px;
        background-image:linear-gradient(145deg,rgba(255,255,255,.15),transparent 68%);
        box-shadow:0 8px 20px rgba(37,99,235,.22);
      }
      #zenix-chat-panel .zx-choices {
        margin:0 12px 10px; padding:10px; border-radius:16px;
        border:1px solid rgba(148,163,184,.14);
      }
      #zenix-chat-panel .zx-choice-card {
        min-height:46px; padding:12px 14px; border-radius:13px;
        text-align:left; line-height:1.45; font-weight:650;
      }
      #zenix-chat-panel .zx-order-wrap {
        padding:12px 13px 10px; border-top:1px solid rgba(148,163,184,.16);
        background:linear-gradient(180deg,rgba(37,99,235,.035),transparent);
      }
      #zenix-chat-panel .zx-order-open {
        display:flex; align-items:center; justify-content:center;
        width:100%; min-height:54px; margin:0; border-radius:16px;
        gap:11px; padding:13px 16px; font-size:14px; line-height:1.4;
        color:#fff !important; border:1px solid rgba(199,210,254,.52) !important;
        background:linear-gradient(112deg,#3730a3 0%,#4f46e5 52%,#6d5dfc 100%) !important;
        background-image:linear-gradient(112deg,rgba(255,255,255,.20),transparent 60%) !important;
        box-shadow:0 9px 24px rgba(67,56,202,.30),inset 0 1px 0 rgba(255,255,255,.18);
        transition:transform .18s ease,box-shadow .18s ease,filter .18s ease;
      }
      #zenix-chat-panel .zx-order-open:hover:not(:disabled) {
        transform:translateY(-1px); filter:brightness(1.07);
        box-shadow:0 12px 28px rgba(67,56,202,.36),inset 0 1px 0 rgba(255,255,255,.2);
      }
      #zenix-chat-panel .zx-order-open svg { stroke:#fff; }
      #zenix-chat-panel .zx-footer {
        gap:9px; padding:12px 13px; min-height:64px;
        border-top:1px solid rgba(148,163,184,.20);
        backdrop-filter:blur(14px);
        box-shadow:0 -5px 18px rgba(2,8,23,.06);
      }
      #zenix-chat-panel .zx-input {
        min-width:0; height:43px; border-radius:13px; padding:10px 13px;
        font-size:13px; line-height:1.4;
      }
      #zenix-chat-panel .zx-attach-btn,
      #zenix-chat-panel .zx-mic-btn,
      #zenix-chat-panel .zx-send-btn {
        width:43px; min-width:43px; height:43px; border-radius:14px;
      }
      #zenix-chat-panel .zx-powered-by { padding:7px 10px 9px; font-size:10px; }
      #zenix-chat-panel.light { border-color:rgba(100,125,165,.22); }
      #zenix-chat-panel.light .zx-msg.bot {
        box-shadow:0 6px 18px rgba(30,64,110,.07); border-color:rgba(100,125,165,.17);
      }
      #zenix-chat-panel.dark .zx-msg.bot {
        box-shadow:0 7px 20px rgba(0,0,0,.18); border-color:rgba(148,183,235,.14);
      }
      #zenix-chat-panel .zx-messages::-webkit-scrollbar { display:block; width:5px; }
      #zenix-chat-panel .zx-messages::-webkit-scrollbar-thumb { background:rgba(148,163,184,.28); border-radius:20px; }
      @media (max-width:640px) {
        #zenix-chat-panel {
          right:0; bottom:0; inset:auto 0 0 0; width:100vw; max-width:100vw;
          height:100dvh; max-height:100dvh; border-radius:20px 20px 0 0;
          border-left:0; border-right:0; border-bottom:0;
        }
        #zenix-chat-panel .zx-header { padding:calc(12px + env(safe-area-inset-top)) 13px 12px; min-height:66px; }
        #zenix-chat-panel .zx-messages { padding:17px 13px 14px; gap:12px; }
        #zenix-chat-panel .zx-msg { max-width:91%; padding:12px 14px; font-size:14px; }
        #zenix-chat-panel .zx-order-wrap { padding:0 11px 9px; }
        #zenix-chat-panel .zx-order-open { min-height:50px; }
        #zenix-chat-panel .zx-footer { padding:10px 11px max(11px,env(safe-area-inset-bottom)); gap:7px; }
      }
      @media (max-width:370px) {
        #zenix-chat-panel .zx-header { gap:5px; padding-left:10px; padding-right:10px; }
        #zenix-chat-panel .zx-header-actions { gap:4px; }
        #zenix-chat-panel .zx-icon-btn { min-width:30px; height:32px; padding:0 5px; }
        #zenix-chat-panel .zx-brand-title { max-width:115px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        #zenix-chat-panel .zx-footer { gap:5px; padding-left:8px; padding-right:8px; }
        #zenix-chat-panel .zx-attach-btn,
        #zenix-chat-panel .zx-mic-btn,
        #zenix-chat-panel .zx-send-btn { width:38px; min-width:38px; height:40px; }
      }
      @media (prefers-reduced-motion:reduce) {
        #zenix-chat-panel, #zenix-chat-panel * { scroll-behavior:auto!important; transition:none!important; }
      }
      /* Compact payment recovery controls and mobile-first order form spacing. */
      #zenix-chat-panel .zx-payment-recovery,
      #zenix-chat-panel .zx-proof-attach-action {
        box-sizing:border-box; width:100%; min-height:39px; height:auto;
        margin:7px 0 2px; padding:8px 11px; border-radius:11px;
        font-size:11.5px; font-weight:650; line-height:1.35;
        letter-spacing:0; white-space:normal; overflow-wrap:anywhere;
        box-shadow:0 3px 9px rgba(37,99,235,.12);
      }
      #zenix-chat-panel .zx-payment-recovery-message {
        padding:10px 12px; margin-top:7px; font-size:12px; line-height:1.55;
        border-radius:12px;
      }
      #zenix-chat-panel .zx-order-form { gap:7px; margin-top:7px; padding:10px; border-radius:12px; }
      #zenix-chat-panel .zx-order-form label { gap:4px; font-size:10.5px; }
      #zenix-chat-panel .zx-order-form input,
      #zenix-chat-panel .zx-order-form select {
        min-height:37px; padding:8px 9px; border-radius:9px; font-size:11.5px;
      }
      #zenix-chat-panel .zx-order-form input[type=file] { min-height:35px; padding:6px; }
      #zenix-chat-panel .zx-order-form-actions { gap:7px; }
      #zenix-chat-panel .zx-order-form-actions button { min-height:38px; padding:8px 10px; border-radius:9px; font-size:11px; }
      #zenix-chat-panel .zx-order-proof-preview {
        gap:8px; margin-top:7px; padding:7px; border-radius:10px;
        font-size:11px; line-height:1.4; min-width:0;
      }
      #zenix-chat-panel .zx-order-proof-preview img { width:48px; height:48px; flex:0 0 48px; }
      #zenix-chat-panel .zx-order-open { min-height:45px; padding:10px 12px; font-size:12px; border-radius:13px; }
      @media (max-width:640px) {
        #zenix-chat-panel .zx-order-wrap { padding:0 10px 8px; }
        #zenix-chat-panel .zx-payment-choices { gap:7px; }
        #zenix-chat-panel .zx-payment-choice { min-height:40px; padding:9px 10px; font-size:11.5px; border-radius:10px; }
        #zenix-chat-panel .zx-payment-recovery,
        #zenix-chat-panel .zx-proof-attach-action { min-height:37px; margin-top:6px; padding:7px 9px; font-size:11px; }
        #zenix-chat-panel .zx-payment-recovery-message { padding:9px 10px; font-size:11.5px; line-height:1.5; }
        #zenix-chat-panel .zx-order-bank-account { padding:9px; font-size:11.5px; line-height:1.6; overflow-wrap:anywhere; }
        #zenix-chat-panel .zx-order-form { grid-template-columns:1fr 1fr; gap:6px; padding:9px; }
      }
      @media (max-width:360px) {
        #zenix-chat-panel .zx-order-form { grid-template-columns:1fr; }
        #zenix-chat-panel .zx-order-form label.full,
        #zenix-chat-panel .zx-order-form-actions { grid-column:1; }
        #zenix-chat-panel .zx-payment-recovery,
        #zenix-chat-panel .zx-proof-attach-action { font-size:10.5px; }
      }
    `;


    /* Final visual hierarchy pass: keep transcript, order CTA and composer in
       separate flex regions so none of them can cover the chat history. */
    style.textContent += `
      #zenix-chat-panel {
        box-sizing:border-box; min-width:0; min-height:0;
        display:none; flex-direction:column; overflow:hidden;
        border-radius:24px; isolation:isolate;
      }
      #zenix-chat-panel.open { display:flex; }
      #zenix-chat-panel > .zx-header {
        position:relative; z-index:3; flex:0 0 auto;
        min-height:70px; box-sizing:border-box;
        padding:12px 15px;
        border:0; border-bottom:1px solid rgba(255,255,255,.24);
        background-image:linear-gradient(112deg,rgba(255,255,255,.17),transparent 48%,rgba(4,12,32,.12));
        box-shadow:0 6px 18px rgba(4,12,32,.16);
      }
      #zenix-chat-panel [data-zx-avatar] {
        border:2px solid rgba(255,255,255,.42);
        box-shadow:0 3px 10px rgba(5,12,32,.2);
      }
      #zenix-chat-panel .zx-brand-title { font-size:14px; font-weight:750; line-height:1.25; }
      #zenix-chat-panel .zx-brand-sub { font-size:10.5px; opacity:.88; }
      #zenix-chat-panel .zx-header-actions { gap:6px; flex:0 0 auto; }
      #zenix-chat-panel .zx-icon-btn {
        height:34px; min-width:34px; border-radius:11px;
        border:1px solid rgba(255,255,255,.15);
        background:rgba(255,255,255,.15);
        box-shadow:inset 0 1px 0 rgba(255,255,255,.12);
        backdrop-filter:blur(8px);
      }
      #zenix-chat-panel > .zx-messages {
        order:1; position:relative; z-index:0;
        flex:1 1 0%; min-height:0; height:auto;
        overflow-x:hidden; overflow-y:auto;
        padding:20px 15px 18px; gap:13px;
        background-color:var(--zx-canvas-bg,#0b1220);
        background-image:var(--zx-pattern-image,radial-gradient(ellipse at 12% 8%,rgba(59,130,246,.14),transparent 48%),radial-gradient(ellipse at 88% 82%,rgba(124,58,237,.12),transparent 48%));
        background-repeat:repeat; background-attachment:local;
        overscroll-behavior:contain; scrollbar-width:thin;
        scrollbar-color:rgba(148,163,184,.28) transparent;
        -webkit-overflow-scrolling:touch;
        border-top:0;
      }
      #zenix-chat-panel > .zx-messages::-webkit-scrollbar { display:block; width:5px; }
      #zenix-chat-panel > .zx-messages::-webkit-scrollbar-thumb { background:rgba(148,163,184,.27); border-radius:10px; }
      #zenix-chat-panel .zx-msg {
        box-sizing:border-box; max-width:min(88%,330px);
        padding:12px 15px; border-radius:17px;
        font-size:14px; line-height:1.62; letter-spacing:0;
        white-space:pre-wrap; overflow-wrap:anywhere; word-break:normal;
        box-shadow:0 5px 16px rgba(0,0,0,.10);
        animation:zxMessageEnter .18s ease-out both;
      }
      #zenix-chat-panel .zx-msg.bot {
        align-self:flex-start; border-bottom-left-radius:6px;
        border:1px solid rgba(148,163,184,.17);
        background-image:linear-gradient(145deg,rgba(255,255,255,.055),transparent 70%);
      }
      #zenix-chat-panel .zx-msg.user {
        align-self:flex-end; border-bottom-right-radius:6px;
        background-image:linear-gradient(145deg,rgba(255,255,255,.18),transparent 72%);
        border:1px solid rgba(255,255,255,.12);
        box-shadow:0 7px 18px rgba(37,99,235,.20);
      }
      @keyframes zxMessageEnter {
        from { opacity:0; transform:translateY(5px); }
        to { opacity:1; transform:translateY(0); }
      }
      #zenix-chat-panel > .zx-typing-wrap,
      #zenix-chat-panel > .zx-attach-preview,
      #zenix-chat-panel > .zx-choices,
      #zenix-chat-panel > .zx-order-wrap,
      #zenix-chat-panel > .zx-footer,
      #zenix-chat-panel > .zx-powered-by { flex:0 0 auto; min-width:0; }
      #zenix-chat-panel > .zx-typing-wrap { order:2; margin:0 14px 7px; }
      #zenix-chat-panel > .zx-attach-preview { order:3; }
      #zenix-chat-panel > .zx-choices {
        order:4; margin:0 11px 8px; padding:9px;
        border-radius:15px; border:1px solid rgba(148,163,184,.14);
      }
      #zenix-chat-panel > .zx-order-wrap {
        order:5; display:block; box-sizing:border-box; width:100%;
        padding:11px 12px 10px;
        border-top:1px solid rgba(148,163,184,.20);
        background:linear-gradient(180deg,rgba(99,102,241,.085),rgba(99,102,241,.025));
      }
      #zenix-chat-panel > .zx-order-wrap[hidden] { display:none !important; }
      #zenix-chat-panel .zx-order-open {
        display:flex; align-items:center; justify-content:center;
        box-sizing:border-box; width:100%; min-height:52px; margin:0;
        padding:12px 15px; gap:10px; border-radius:15px;
        color:#fff !important; font-size:14px; font-weight:750;
        line-height:1.4; letter-spacing:.01em;
        background-color:#5145df !important;
        background-image:linear-gradient(112deg,#3730a3 0%,#5145df 52%,#6d5dfc 100%) !important;
        border:1px solid rgba(224,231,255,.48) !important;
        box-shadow:0 7px 19px rgba(67,56,202,.26),inset 0 1px 0 rgba(255,255,255,.16);
      }
      #zenix-chat-panel .zx-order-open svg { width:21px; height:21px; stroke:#fff; }
      #zenix-chat-panel .zx-order-open:active { transform:scale(.99); }
      #zenix-chat-panel > .zx-footer {
        order:6; display:flex; align-items:center; box-sizing:border-box;
        min-height:64px; padding:11px 12px; gap:8px;
        border-top:1px solid rgba(148,163,184,.20);
        background-image:linear-gradient(180deg,rgba(255,255,255,.025),transparent);
        box-shadow:0 -5px 18px rgba(0,0,0,.055);
      }
      #zenix-chat-panel .zx-input {
        flex:1 1 auto; width:0; min-width:0; height:44px;
        box-sizing:border-box; padding:10px 13px;
        border-radius:13px; line-height:1.4; font-size:13px;
      }
      #zenix-chat-panel .zx-attach-btn,
      #zenix-chat-panel .zx-mic-btn,
      #zenix-chat-panel .zx-send-btn {
        flex:0 0 42px; width:42px; min-width:42px; height:42px;
        border-radius:13px;
      }
      #zenix-chat-panel > .zx-powered-by {
        order:7; min-height:25px; padding:5px 10px 7px;
        border-top:1px solid rgba(148,163,184,.10);
        font-size:10px; letter-spacing:.12px;
      }
      #zenix-chat-panel.light > .zx-header { border-bottom-color:rgba(255,255,255,.40); }
      #zenix-chat-panel.light > .zx-messages { background-color:var(--zx-canvas-bg,#f4f7ff); }
      #zenix-chat-panel.light .zx-msg.bot {
        border-color:rgba(100,125,165,.18);
        box-shadow:0 5px 16px rgba(30,64,110,.065);
        background-image:linear-gradient(145deg,rgba(255,255,255,.62),transparent 78%);
      }
      #zenix-chat-panel.light > .zx-order-wrap { border-top-color:rgba(100,125,165,.19); }
      #zenix-chat-panel.light > .zx-footer { border-top-color:rgba(100,125,165,.20); }
      @media (max-width:640px) {
        #zenix-chat-panel {
          position:fixed; inset:auto 0 0 0; width:100vw; max-width:100vw;
          height:100dvh; max-height:100dvh; border-radius:19px 19px 0 0;
          border-left:0; border-right:0; border-bottom:0;
        }
        #zenix-chat-panel > .zx-header {
          min-height:68px; padding:calc(10px + env(safe-area-inset-top)) 12px 10px;
        }
        #zenix-chat-panel .zx-header-actions { gap:4px; }
        #zenix-chat-panel .zx-icon-btn { height:33px; min-width:33px; padding:0 6px; }
        #zenix-chat-panel > .zx-messages { padding:16px 12px 14px; gap:11px; }
        #zenix-chat-panel .zx-msg { max-width:91%; padding:11px 13px; font-size:13.5px; line-height:1.6; }
        #zenix-chat-panel > .zx-order-wrap { padding:9px 10px 8px; }
        #zenix-chat-panel .zx-order-open { min-height:49px; border-radius:14px; font-size:13.5px; }
        #zenix-chat-panel > .zx-footer { min-height:61px; padding:9px 10px max(9px,env(safe-area-inset-bottom)); gap:7px; }
        #zenix-chat-panel .zx-input { height:42px; padding:9px 11px; }
        #zenix-chat-panel .zx-attach-btn,
        #zenix-chat-panel .zx-mic-btn,
        #zenix-chat-panel .zx-send-btn { flex-basis:40px; width:40px; min-width:40px; height:40px; }
      }
      @media (max-width:370px) {
        #zenix-chat-panel > .zx-header { padding-left:9px; padding-right:9px; }
        #zenix-chat-panel .zx-brand-title { max-width:105px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        #zenix-chat-panel .zx-header-actions { gap:3px; }
        #zenix-chat-panel .zx-icon-btn { min-width:29px; height:31px; padding:0 4px; }
        #zenix-chat-panel > .zx-messages { padding-left:10px; padding-right:10px; }
        #zenix-chat-panel > .zx-footer { gap:5px; padding-left:8px; padding-right:8px; }
        #zenix-chat-panel .zx-attach-btn,
        #zenix-chat-panel .zx-mic-btn,
        #zenix-chat-panel .zx-send-btn { flex-basis:37px; width:37px; min-width:37px; }
      }
      @media (prefers-reduced-motion:reduce) {
        #zenix-chat-panel .zx-msg { animation:none !important; }
      }
    `;

    style.textContent += `
      /* Reference-style circular identities beside customer and bot messages. */
      #zenix-chat-panel .zx-msg-row {
        display:flex;align-items:flex-end;gap:8px;width:100%;min-width:0;
      }
      #zenix-chat-panel .zx-msg-row.bot { justify-content:flex-start; }
      #zenix-chat-panel .zx-msg-row.user { justify-content:flex-end; }
      #zenix-chat-panel .zx-msg-row .zx-msg {
        min-width:0;flex:0 1 auto;margin:0;align-self:auto;
      }
      #zenix-chat-panel .zx-msg-avatar {
        width:27px;height:27px;min-width:27px;flex:0 0 27px;
        display:grid;place-items:center;overflow:hidden;border-radius:50%;
        background:#e8eef8;color:#546b8c;border:1px solid rgba(148,163,184,.24);
        font-size:10px;font-weight:800;
      }
      #zenix-chat-panel .zx-msg-avatar img {
        width:100%;height:100%;display:block;object-fit:cover;border-radius:50%;
      }
      #zenix-chat-panel.dark .zx-msg-avatar.bot-avatar {
        background:#f8fafc;color:#365f9d;border-color:rgba(148,163,184,.32);
      }
      #zenix-chat-panel.light .zx-msg-avatar.customer-avatar {
        background:#e8edf5;color:#64748b;
      }
      #zenix-chat-panel .zx-msg-avatar svg {
        width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.8;
        stroke-linecap:round;stroke-linejoin:round;
      }
      #zenix-chat-panel .zx-feedback-actions {
        display:flex;justify-content:flex-end;gap:5px;margin-top:8px;
      }
      #zenix-chat-panel .zx-feedback-actions button {
        width:25px;height:24px;border:1px solid rgba(148,163,184,.25);
        border-radius:7px;background:rgba(148,163,184,.08);color:inherit;
        cursor:pointer;font-size:12px;line-height:1;
      }
      #zenix-chat-panel .zx-feedback-actions button.selected {
        border-color:#3b82f6;background:rgba(59,130,246,.17);color:#2563eb;
      }
      #zenix-fab-btn img {
        width:100%;height:100%;display:block;object-fit:cover;border-radius:50%;
      }
      #zenix-fab-btn.zx-custom-launcher {
        width:auto;min-width:112px;padding:0 17px;border-radius:24px;
        display:flex;align-items:center;justify-content:center;gap:8px;
        white-space:nowrap;font-size:13px;font-weight:750;
      }
      #zenix-fab-btn.zx-custom-launcher img {
        width:27px;height:27px;flex:0 0 27px;border-radius:50%;
        object-fit:cover;object-position:center;overflow:hidden;
        clip-path:circle(50% at 50% 50%);
      }
      #zenix-chat-panel .zx-choice-card[hidden],
      #zenix-chat-panel [data-zx-choice-card][hidden] { display:none!important; }
      #zenix-chat-panel .zx-choice-card:hover {
        filter:brightness(1.04);border-color:rgba(148,163,184,.42)!important;
        transform:none!important;box-shadow:none!important;
      }
      #zenix-fab-btn:not(.zx-custom-launcher) img {
        width:100%;height:100%;border-radius:50%;object-fit:cover;
        object-position:center;clip-path:circle(50% at 50% 50%);
      }
      #zenix-chat-panel.header-minimal > .zx-header {
        background-image:none!important;
        box-shadow:0 1px 0 rgba(148,163,184,.18)!important;
      }
      #zenix-chat-panel.light.header-minimal > .zx-header {
        background:#fff!important;color:#202938!important;border-bottom:1px solid #e5e9ef!important;
      }
      #zenix-chat-panel.dark.header-minimal > .zx-header {
        background:#151a23!important;color:#f1f5f9!important;border-bottom:1px solid rgba(255,255,255,.08)!important;
      }

      /* Rounded customer-facing logo and consistent, accessible header controls. */
      #zenix-chat-panel [data-zx-avatar] {
        width:38px!important;height:38px!important;min-width:38px!important;flex:0 0 38px!important;
        border-radius:50%!important;clip-path:circle(50% at 50% 50%)!important;
        overflow:hidden!important;padding:0!important;background:#e9eef6!important;
        display:flex!important;align-items:center!important;justify-content:center!important;
      }
      #zenix-chat-panel [data-zx-avatar] img {
        display:block!important;width:100%!important;height:100%!important;
        object-fit:cover!important;object-position:center!important;
        border-radius:50%!important;clip-path:circle(50% at 50% 50%)!important;padding:0!important;
      }
      #zenix-chat-panel .zx-header-actions { gap:6px!important; }
      #zenix-chat-panel .zx-header-actions .zx-icon-btn {
        box-sizing:border-box;position:relative;flex:0 0 36px;
        width:36px;min-width:36px;height:36px;padding:0;
        display:inline-flex;align-items:center;justify-content:center;gap:5px;
        border-radius:12px;border:1px solid rgba(148,163,184,.30);
        cursor:pointer;touch-action:manipulation;
        transition:background .16s ease,border-color .16s ease,transform .16s ease,box-shadow .16s ease;
      }
      #zenix-chat-panel .zx-header-actions .zx-icon-btn svg {
        display:block;width:17px;height:17px;flex:0 0 17px;
        fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;
      }
      #zenix-chat-panel .zx-header-actions .zx-icon-btn:hover {
        transform:translateY(-1px);box-shadow:0 4px 11px rgba(15,23,42,.13);
      }
      #zenix-chat-panel .zx-header-actions .zx-icon-btn:active { transform:scale(.96); }
      #zenix-chat-panel .zx-header-actions .zx-icon-btn:focus-visible {
        outline:3px solid rgba(59,130,246,.55);outline-offset:2px;
      }
      #zenix-chat-panel .zx-header-actions .zx-lang-btn {
        flex:0 0 42px;width:42px;min-width:42px;gap:3px;
        flex-direction:column;font-size:9px;font-weight:750;line-height:1;
      }
      #zenix-chat-panel .zx-header-actions .zx-lang-btn svg { width:14px;height:14px;flex-basis:14px; }
      #zenix-chat-panel .zx-header-actions .zx-reset-btn {
        background:rgba(59,130,246,.13);border-color:rgba(59,130,246,.30);
      }
      #zenix-chat-panel.light .zx-header-actions .zx-icon-btn {
        background:rgba(255,255,255,.96);color:#344256;border-color:#dce3ec;
        box-shadow:0 2px 6px rgba(15,23,42,.06),inset 0 1px 0 rgba(255,255,255,.9);
      }
      #zenix-chat-panel.light .zx-header-actions .zx-reset-btn {
        background:#eaf2ff;color:#2563eb;border-color:#c9dcff;
      }
      #zenix-chat-panel.dark .zx-header-actions .zx-icon-btn {
        background:#202936;color:#e6edf7;border-color:#3a4656;
        box-shadow:0 2px 7px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.045);
      }
      #zenix-chat-panel.dark .zx-header-actions .zx-reset-btn {
        background:rgba(59,130,246,.17);color:#a9caff;border-color:rgba(79,143,255,.38);
      }
      #zenix-chat-panel .zx-header-actions [data-zx-close]:hover {
        color:#ef4444;border-color:rgba(239,68,68,.35);
        background:rgba(239,68,68,.09);
      }
      @media(max-width:370px) {
        #zenix-chat-panel [data-zx-avatar] { width:35px!important;height:35px!important;min-width:35px!important;flex-basis:35px!important; }
        #zenix-chat-panel .zx-header-actions { gap:4px!important; }
        #zenix-chat-panel .zx-header-actions .zx-icon-btn { width:33px;min-width:33px;flex-basis:33px;height:33px;border-radius:10px; }
        #zenix-chat-panel .zx-header-actions .zx-lang-btn { width:39px;min-width:39px;flex-basis:39px; }
      }
      @media(prefers-reduced-motion:reduce) {
        #zenix-chat-panel .zx-header-actions .zx-icon-btn { transition:none!important; }
      }
    `;
    if (IS_PREVIEW_MODE) {
      style.textContent += `
        html,body {
          display:block!important;width:100%!important;height:100%!important;
          min-height:100%!important;margin:0!important;padding:0!important;
          overflow:hidden!important;background:#0d1117!important;
        }
        body { position:relative!important; }
        #zenix-fab-btn,#zenix-guide-tab,#zenix-guide-panel { display:none!important; }
        #zenix-chat-panel {
          position:relative!important;inset:auto!important;top:auto!important;right:auto!important;
          bottom:auto!important;left:auto!important;transform:none!important;
          width:100%!important;min-width:0!important;max-width:100%!important;
          height:100%!important;min-height:100%!important;max-height:100%!important;
          margin:0!important;border-radius:16px!important;border:0!important;
          box-shadow:none!important;overflow:hidden!important;
        }
        #zenix-chat-panel.open { display:flex!important; }
        #zenix-chat-panel:not(.open) { display:none!important; }
        #zenix-chat-panel > .zx-header { flex-shrink:0!important; }
        #zenix-chat-panel > .zx-messages { min-height:0!important; }
      `;
    }
    (document.head || document.documentElement).appendChild(style);
    if (!document.getElementById("zenix-widget-theme-system")) {
      const themeStyle = document.createElement("style");
      themeStyle.id = "zenix-widget-theme-system";
      themeStyle.textContent = `
        /* True monochrome themes. Accent colour is reserved for actions only. */
        #zenix-chat-panel.no-header-avatar [data-zx-avatar] { display:none!important; }

        #zenix-chat-panel.dark {
          background:#050505!important;
          background-image:none!important;
          color:#f5f5f5!important;
          border-color:#292929!important;
          box-shadow:0 24px 64px rgba(0,0,0,.62)!important;
        }
        #zenix-chat-panel.light {
          background:#ffffff!important;
          background-image:none!important;
          color:#202020!important;
          border-color:#e6e6e6!important;
          box-shadow:0 22px 55px rgba(15,23,42,.12)!important;
        }

        /* Header */
        #zenix-chat-panel.dark > .zx-header {
          background:var(--zx-header-bg,#050505)!important;background-image:none!important;
          color:var(--zx-header-foreground,#f5f5f5)!important;border-bottom:1px solid #262626!important;
          box-shadow:0 2px 10px rgba(0,0,0,.24)!important;
        }
        #zenix-chat-panel.light > .zx-header {
          background:var(--zx-header-bg,#ffffff)!important;background-image:none!important;
          color:var(--zx-header-foreground,#202020)!important;border-bottom:1px solid #ededed!important;
          box-shadow:0 2px 10px rgba(15,23,42,.035)!important;
        }
        #zenix-chat-panel.dark.header-minimal .zx-brand-title,
        #zenix-chat-panel.light.header-minimal .zx-brand-title { color:var(--zx-header-foreground)!important; }
        #zenix-chat-panel.dark.header-minimal .zx-brand-sub,
        #zenix-chat-panel.light.header-minimal .zx-brand-sub { color:var(--zx-header-foreground)!important;opacity:.76!important; }
        #zenix-chat-panel.dark.header-solid > .zx-header,
        #zenix-chat-panel.light.header-solid > .zx-header {
          background:var(--zx-header-bg,#3478f6)!important;
          background-image:none!important;color:var(--zx-header-foreground,#ffffff)!important;
          border-bottom:1px solid rgba(128,128,128,.18)!important;
        }
        #zenix-chat-panel.dark.header-solid .zx-brand-title,
        #zenix-chat-panel.light.header-solid .zx-brand-title { color:var(--zx-header-foreground,#ffffff)!important; }
        #zenix-chat-panel.dark.header-solid .zx-brand-sub,
        #zenix-chat-panel.light.header-solid .zx-brand-sub { color:var(--zx-header-foreground,#ffffff)!important;opacity:.76!important; }
        #zenix-chat-panel.dark .zx-brand-title { color:#fafafa!important; }
        #zenix-chat-panel.dark .zx-brand-sub { color:#a3a3a3!important;opacity:1!important; }
        #zenix-chat-panel.light .zx-brand-title { color:#202020!important; }
        #zenix-chat-panel.light .zx-brand-sub { color:#737373!important;opacity:1!important; }

        /* Header action buttons retain the existing icons and geometry. */
        #zenix-chat-panel.dark .zx-header-actions .zx-icon-btn {
          background:#171717!important;color:#e5e5e5!important;
          border:1px solid #333333!important;box-shadow:none!important;
        }
        #zenix-chat-panel.light .zx-header-actions .zx-icon-btn {
          background:#ffffff!important;color:#404040!important;
          border:1px solid #e5e5e5!important;box-shadow:0 1px 3px rgba(0,0,0,.035)!important;
        }
        #zenix-chat-panel.dark .zx-header-actions .zx-icon-btn:hover { background:#262626!important; }
        #zenix-chat-panel.light .zx-header-actions .zx-icon-btn:hover { background:#f5f5f5!important; }

        /* Conversation canvas */
        #zenix-chat-panel.dark > .zx-messages {
          background:var(--zx-canvas-bg,#080808)!important;background-image:none!important;
          background-color:var(--zx-canvas-bg,#080808)!important;color:var(--zx-font-color,#f1f1f1)!important;
        }
        #zenix-chat-panel.light > .zx-messages {
          background:var(--zx-canvas-bg,#ffffff)!important;background-image:none!important;
          background-color:var(--zx-canvas-bg,#ffffff)!important;color:var(--zx-font-color,#262626)!important;
        }
        #zenix-chat-panel.dark .zx-msg.bot {
          background:var(--zx-bot-bg,#171717)!important;background-image:none!important;
          color:var(--zx-font-color,#f2f2f2)!important;border:1px solid #303030!important;
          box-shadow:0 4px 14px rgba(0,0,0,.25)!important;
        }
        #zenix-chat-panel.light .zx-msg.bot {
          background:var(--zx-bot-bg,#ffffff)!important;background-image:none!important;
          color:var(--zx-font-color,#262626)!important;border:1px solid #e8e8e8!important;
          box-shadow:0 3px 12px rgba(0,0,0,.045)!important;
        }
        /* Customer bubbles retain the Zenix brand accent for message distinction. */
        #zenix-chat-panel .zx-msg.user {
          background:var(--zx-user-bg,var(--zx-accent,#3478f6))!important;
          background-image:none!important;
          color:#ffffff!important;border:1px solid rgba(255,255,255,.14)!important;
        }

        /* Typing, attachments and quick-action area */
        #zenix-chat-panel.dark > .zx-typing-wrap {
          background:#171717!important;color:#bdbdbd!important;border:1px solid #303030!important;
        }
        #zenix-chat-panel.light > .zx-typing-wrap {
          background:#ffffff!important;color:#666666!important;border:1px solid #eeeeee!important;
        }
        #zenix-chat-panel.dark > .zx-attach-preview {
          background:#111111!important;color:#e5e5e5!important;border-top:1px solid #292929!important;
        }
        #zenix-chat-panel.light > .zx-attach-preview {
          background:#ffffff!important;color:#404040!important;border-top:1px solid #ededed!important;
        }
        #zenix-chat-panel.dark > .zx-choices {
          background:#080808!important;background-image:none!important;
          border:1px solid #252525!important;box-shadow:none!important;
        }
        #zenix-chat-panel.light > .zx-choices {
          background:#ffffff!important;background-image:none!important;
          border:1px solid #eeeeee!important;box-shadow:none!important;
        }
        #zenix-chat-panel.dark .zx-choice-card {
          background:#151515!important;color:#ededed!important;border:1px solid #353535!important;
          box-shadow:none!important;
        }
        #zenix-chat-panel.dark .zx-choice-title { color:#ededed!important; }
        #zenix-chat-panel.light .zx-choice-card {
          background:#ffffff!important;color:#303030!important;border:1px solid #e5e5e5!important;
          box-shadow:none!important;
        }
        #zenix-chat-panel.light .zx-choice-title { color:#303030!important; }

        /* Order section: same uninterrupted theme as the chat canvas. */
        #zenix-chat-panel.dark > .zx-order-wrap {
          background:#080808!important;background-image:none!important;
          border-top:1px solid #282828!important;
        }
        #zenix-chat-panel.light > .zx-order-wrap {
          background:#ffffff!important;background-image:none!important;
          border-top:1px solid #ededed!important;
        }
        #zenix-chat-panel .zx-order-open {
          color:#ffffff!important;
          background:linear-gradient(112deg,var(--zx-accent,#3478f6),#6550dc)!important;
          border:1px solid rgba(255,255,255,.16)!important;
          box-shadow:0 5px 16px rgba(70,70,180,.16)!important;
        }
        #zenix-chat-panel .zx-order-open .zx-order-copy span,
        #zenix-chat-panel .zx-order-open .zx-order-copy small,
        #zenix-chat-panel .zx-order-open svg { color:#ffffff!important;stroke:#ffffff!important; }
        #zenix-chat-panel.dark .zx-order-form,
        #zenix-chat-panel.dark .zx-order-payment-choices {
          background:#141414!important;background-image:none!important;
          border:1px solid #333333!important;color:#f0f0f0!important;
        }
        #zenix-chat-panel.light .zx-order-form,
        #zenix-chat-panel.light .zx-order-payment-choices {
          background:#ffffff!important;background-image:none!important;
          border:1px solid #e8e8e8!important;color:#262626!important;
        }
        #zenix-chat-panel.dark .zx-order-form label { color:#e5e5e5!important; }
        #zenix-chat-panel.light .zx-order-form label { color:#333333!important; }
        #zenix-chat-panel.dark .zx-order-form input,
        #zenix-chat-panel.dark .zx-order-form select {
          background:#0b0b0b!important;color:#f3f3f3!important;border:1px solid #3a3a3a!important;
        }
        #zenix-chat-panel.light .zx-order-form input,
        #zenix-chat-panel.light .zx-order-form select {
          background:#ffffff!important;color:#222222!important;border:1px solid #dedede!important;
        }
        #zenix-chat-panel.dark .zx-payment-choice {
          background:#1b1b1b!important;color:#f1f1f1!important;border:1px solid #3b3b3b!important;
        }
        #zenix-chat-panel.light .zx-payment-choice {
          background:#ffffff!important;color:#292929!important;border:1px solid #e2e2e2!important;
        }

        /* Composer and footer */
        #zenix-chat-panel.dark > .zx-footer {
          background:#050505!important;background-image:none!important;
          border-top:1px solid #272727!important;box-shadow:none!important;
        }
        #zenix-chat-panel.light > .zx-footer {
          background:#ffffff!important;background-image:none!important;
          border-top:1px solid #ededed!important;box-shadow:none!important;
        }
        #zenix-chat-panel.dark .zx-input {
          background:#171717!important;color:#f5f5f5!important;border:1px solid #383838!important;
          box-shadow:none!important;
        }
        #zenix-chat-panel.light .zx-input {
          background:#ffffff!important;color:#202020!important;border:1px solid #dedede!important;
          box-shadow:none!important;
        }
        #zenix-chat-panel .zx-input::placeholder { color:#999999!important;opacity:1!important; }
        #zenix-chat-panel.dark .zx-attach-btn,
        #zenix-chat-panel.dark .zx-mic-btn {
          background:#171717!important;color:#eeeeee!important;border:1px solid #383838!important;
          box-shadow:none!important;
        }
        #zenix-chat-panel.light .zx-attach-btn,
        #zenix-chat-panel.light .zx-mic-btn {
          background:#ffffff!important;color:#404040!important;border:1px solid #e2e2e2!important;
          box-shadow:none!important;
        }
        #zenix-chat-panel .zx-send-btn {
          background:var(--zx-accent,#3478f6)!important;color:#ffffff!important;border:1px solid transparent!important;
        }
        #zenix-chat-panel.dark > .zx-powered-by {
          background:#050505!important;background-image:none!important;
          color:#3478f6!important;border-top:1px solid #242424!important;
        }
        #zenix-chat-panel.light > .zx-powered-by {
          background:#ffffff!important;background-image:none!important;
          color:#3478f6!important;border-top:1px solid #eeeeee!important;
        }
        #zenix-chat-panel .zx-powered-by,
        #zenix-chat-panel .zx-powered-by strong { color:#3478f6!important; }

        /* Small avatar rings and feedback controls also follow the selected mode. */
        #zenix-chat-panel.dark .zx-msg-avatar.bot-avatar {
          background:#f5f5f5!important;border:1px solid #555555!important;
        }
        #zenix-chat-panel.light .zx-msg-avatar.bot-avatar {
          background:#ffffff!important;border:1px solid #e5e5e5!important;
        }
        #zenix-chat-panel.dark .zx-msg-avatar.customer-avatar {
          background:#202020!important;color:#e5e5e5!important;border:1px solid #3b3b3b!important;
        }
        #zenix-chat-panel.light .zx-msg-avatar.customer-avatar {
          background:#ffffff!important;color:#666666!important;border:1px solid #e5e5e5!important;
        }
        #zenix-chat-panel.dark .zx-feedback-actions button {
          background:#1d1d1d!important;color:#ededed!important;border-color:#3a3a3a!important;
        }
        #zenix-chat-panel.light .zx-feedback-actions button {
          background:#ffffff!important;color:#4a4a4a!important;border-color:#e5e5e5!important;
        }
      `;
      (document.head || document.documentElement).appendChild(themeStyle);
    }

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
    panel.className = `${isOpen ? "open " : ""}${isDark ? "dark" : "light"}`;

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
          <button type="button" class="zx-icon-btn zx-lang-btn" data-zx-lang title="Switch language to English" aria-label="Switch language to English">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"></path></svg><span>EN</span>
          </button>
          <button type="button" class="zx-icon-btn" data-zx-theme title="Switch theme" aria-label="Switch theme">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path></svg>
          </button>
          <button type="button" class="zx-icon-btn zx-reset-btn" data-zx-reset title="Start a new chat" aria-label="Start a new chat">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11a9 9 0 1 1 2.7 6.4"></path><path d="M3 4v7h7"></path><path d="M12 7v5l3 2"></path></svg>
          </button>
          <button type="button" class="zx-icon-btn" data-zx-close title="Close chat" aria-label="Close chat">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"></path></svg>
          </button>
        </div>
      </div>
      <div class="zx-messages" data-zenix-messages="1"></div>
      <div class="zx-typing-wrap" data-zx-typing>
        <span data-zx-typing-text></span>
        <span class="zx-dots"><span></span><span></span><span></span></span>
      </div>
      <div class="zx-attach-preview" data-zx-attach-bar>
        <span data-zx-attach-name></span>
        <button type="button" class="zx-icon-btn" data-zx-attach-clear style="height:22px;min-width:22px;color:inherit;">✕</button>
      </div>
      <div class="zx-choices" data-zx-choices style="flex-direction:column;gap:8px;">
        <button type="button" class="zx-choice-card" data-zx-c1>
          <div class="zx-choice-title" data-zx-c1-t></div>
        </button>
        <button type="button" class="zx-choice-card" data-zx-c2>
          <div class="zx-choice-title" data-zx-c2-t></div>
        </button>
        <button type="button" class="zx-choice-card" data-zx-c3 style="display:none;">
          <div class="zx-choice-title" data-zx-c3-t></div>
        </button>
      </div>
      <div class="zx-order-wrap" data-zx-order-wrap hidden>
        <button type="button" class="zx-order-open" data-zx-order-open><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h2l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 1.9-1.4L22 8H6"/><circle cx="10" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/></svg><span class="zx-order-copy"><span>Place an order</span><small>Choose your product and enter delivery details</small></span></button>
        <input data-zx-order-proof type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" style="display:none" />
      </div>
      <form class="zx-footer" data-zx-form>
        <input type="file" data-zx-file accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" style="display:none" />
        <button type="button" class="zx-attach-btn" data-zx-attach-btn>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path>
          </svg>
        </button>
        <button type="button" class="zx-attach-btn" data-zx-mic title="Voice input" aria-label="Voice input" style="display:none;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8"/></svg>
        </button>
        <div class="zx-voice-wave" data-zx-wave hidden aria-live="polite"><i></i><i></i><i></i><i></i><i></i><span>Listening…</span></div>
        <input type="text" class="zx-input" data-zx-input autocomplete="off" />
        <button type="submit" class="zx-send-btn" data-zx-send aria-label="Send message" title="Send message" hidden><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4Z"/></svg></button>
      </form>
      <div class="zx-powered-by" data-zx-powered-by>Powered by <strong>Zenix AI</strong></div>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(panel);
    const guideBtn = document.createElement("button");
    guideBtn.id = "zenix-guide-tab";
    guideBtn.type = "button";
    guideBtn.textContent = "Guide & Rules";
    guideBtn.style.display = "none";
    const guidePanel = document.createElement("div");
    guidePanel.id = "zenix-guide-panel";
    guidePanel.innerHTML = '<div class="zx-guide-tabs"><button type="button" class="zx-guide-tab-btn active" data-zx-guide-tab="guide">User Guide</button><button type="button" class="zx-guide-tab-btn" data-zx-guide-tab="rules">Rules</button></div><div data-zx-guide-content></div>';
    document.body.appendChild(guideBtn);
    document.body.appendChild(guidePanel);

    ui = {
      fab,
      panel,
      header: panel.querySelector("[data-zenix-header]"),
      footer: panel.querySelector(".zx-footer"),
      poweredBy: panel.querySelector("[data-zx-powered-by]"),
      title: panel.querySelector("[data-zx-title]"),
      sub: panel.querySelector("[data-zx-sub]"),
      avatar: panel.querySelector("[data-zx-avatar]"),
      langBtn: panel.querySelector("[data-zx-lang]"),
      themeBtn: panel.querySelector("[data-zx-theme]"),
      resetBtn: panel.querySelector("[data-zx-reset]"),
      closeBtn: panel.querySelector("[data-zx-close]"),
      messagesEl: panel.querySelector("[data-zenix-messages]"),
      typingWrap: panel.querySelector("[data-zx-typing]"),
      typingText: panel.querySelector("[data-zx-typing-text]"),
      fileInput: panel.querySelector("[data-zx-file]"),
      attachBtn: panel.querySelector("[data-zx-attach-btn]"),
      micBtn: panel.querySelector("[data-zx-mic]"),
      attachBar: panel.querySelector("[data-zx-attach-bar]"),
      attachName: panel.querySelector("[data-zx-attach-name]"),
      attachClear: panel.querySelector("[data-zx-attach-clear]"),
      choicesEl: panel.querySelector("[data-zx-choices]"),
      c1Btn: panel.querySelector("[data-zx-c1]"),
      c1Title: panel.querySelector("[data-zx-c1-t]"),
      c2Btn: panel.querySelector("[data-zx-c2]"),
      c2Title: panel.querySelector("[data-zx-c2-t]"),
      c3Btn: panel.querySelector("[data-zx-c3]"),
      c3Title: panel.querySelector("[data-zx-c3-t]"),
      orderWrap: panel.querySelector("[data-zx-order-wrap]"), orderOpen: panel.querySelector("[data-zx-order-open]"), orderForm: panel.querySelector("[data-zx-order-form]"), orderItem: panel.querySelector("[data-zx-order-item]"), orderQty: panel.querySelector("[data-zx-order-qty]"), orderName: panel.querySelector("[data-zx-order-name]"), orderPhone: panel.querySelector("[data-zx-order-phone]"), orderEmail: panel.querySelector("[data-zx-order-email]"), orderAddress: panel.querySelector("[data-zx-order-address]"), orderCity: panel.querySelector("[data-zx-order-city]"), orderPayment: panel.querySelector("[data-zx-order-payment]"), orderBankInfo: panel.querySelector("[data-zx-order-bank-info]"), orderProof: panel.querySelector("[data-zx-order-proof]"), orderProofRow: panel.querySelector("[data-zx-order-proof-row]"), orderProofPreview: panel.querySelector("[data-zx-order-proof-preview]"), orderSubmit: panel.querySelector("[data-zx-order-submit]"), orderCancel: panel.querySelector("[data-zx-order-cancel]"),
      form: panel.querySelector("[data-zx-form]"),
      input: panel.querySelector("[data-zx-input]"),
      waveEl: panel.querySelector("[data-zx-wave]"),
      sendBtn: panel.querySelector("[data-zx-send]"),
      guideBtn,
      guidePanel,
      guideContent: guidePanel.querySelector("[data-zx-guide-content]"),
      guideTabs: Array.from(guidePanel.querySelectorAll("[data-zx-guide-tab]")),
    };

    if (ui.form && ui.micBtn && ui.sendBtn) ui.form.insertBefore(ui.micBtn, ui.sendBtn);
    applyTexts();
    applyAppearance();
    if (ui.guideBtn) ui.guideBtn.addEventListener("click", () => ui.guidePanel.classList.toggle("open"));
    bindEvents();
  }

  function getBotProfileAvatarUrl(config = appearance) {
    const source = config && typeof config === "object" ? config : {};
    const candidates = [
      source.avatarSvgUrl,
      source.botAvatarUrl,
      source.bot_avatar_url,
      source.profilePictureUrl,
      source.profile_picture_url,
    ];
    const selected = candidates.map(value => String(value || "").trim()).find(value =>
      value &&
      !value.toLowerCase().includes("brand-mark.svg") &&
      (/^https?:\/\//i.test(value) || /^data:image\//i.test(value))
    );
    return selected || DEFAULT_BOT_LOGO_URL;
  }

  function syncExistingBotMessageAvatars(config = appearance) {
    if (!ui || !ui.panel) return;
    const avatarUrl = getBotProfileAvatarUrl(config);
    ui.panel.querySelectorAll(".zx-msg-avatar.bot-avatar").forEach(avatar => {
      let image = avatar.querySelector("img");
      if (!image) {
        avatar.replaceChildren();
        image = document.createElement("img");
        avatar.appendChild(image);
      }
      image.alt = "Bot profile picture";
      image.style.cssText = "width:100%;height:100%;display:block;object-fit:cover;object-position:center;border-radius:50%";
      if (image.getAttribute("src") !== avatarUrl) image.src = avatarUrl;
      image.onerror = () => {
        if (image.src !== DEFAULT_BOT_LOGO_URL) image.src = DEFAULT_BOT_LOGO_URL;
        else avatar.textContent = String(config.botName || clientName || "Z").charAt(0).toUpperCase();
      };
    });
  }

  function applyAppearance() {
    if (!ui.panel || !appearance || typeof appearance !== "object") return;
    const a = appearance;
    if (!appliedPreferredTheme && (a.defaultTheme === "light" || a.defaultTheme === "dark")) {
      isDark = a.defaultTheme === "dark";
      appliedPreferredTheme = true;
    }
    ui.panel.classList.toggle("dark", isDark);
    ui.panel.classList.toggle("light", !isDark);
    ui.panel.classList.toggle("header-minimal", a.headerStyle === "minimal");
    ui.panel.classList.toggle("header-solid", a.headerStyle === "solid");
    ui.panel.classList.toggle("no-header-avatar", a.showHeaderAvatar === false);
    const themeAccent = /^#[0-9a-f]{6}$/i.test(String(a.primaryColor || "")) ? a.primaryColor : "#3478f6";
    ui.panel.style.setProperty("--zx-accent", themeAccent);
    const fontFamilies = {
      "Google Sans": '"Google Sans", "Inter", "Noto Sans Sinhala", system-ui, sans-serif',
      "Inter": '"Inter", "Noto Sans Sinhala", "Google Sans", system-ui, sans-serif',
      "Noto Sans Sinhala": '"Noto Sans Sinhala", "Google Sans", "Inter", system-ui, sans-serif',
      "Roboto": '"Roboto", "Noto Sans Sinhala", sans-serif',
      "Arial": '"Arial", "Noto Sans Sinhala", sans-serif',
      "system-ui": "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    };
    if (a.fontFamily && fontFamilies[a.fontFamily]) {
      ui.panel.style.setProperty("--zx-font-family", fontFamilies[a.fontFamily]);
    }
    const selectedWidgetFont = ui.panel.style.getPropertyValue("--zx-font-family") || '"Google Sans", "Inter", "Noto Sans Sinhala", system-ui, sans-serif';
    if (ui.input) ui.input.style.setProperty("font-family", selectedWidgetFont, "important");
    // The floating launcher is outside #zenix-chat-panel, so explicitly apply the selected widget font to it too.
    if (ui.fab) ui.fab.style.setProperty("font-family", selectedWidgetFont, "important");
    const activePalette = a.themePalettes && typeof a.themePalettes === "object"
      ? a.themePalettes[isDark ? "dark" : "light"] || {}
      : {};
    const normalizeDefaultSurface = (value, kind) => {
      const hex = String(value || "").trim().toLowerCase();
      const legacyDark = {
        canvas: ["#0b1020","#0c1426","#0d1420","#10151d"],
        bot: ["#161f38","#18243a","#1a2638","#1b2431"],
        text: ["#eef2ff","#edf2f8","#eff5ff"]
      };
      const legacyLight = {
        canvas: ["#f4f7ff","#f4f8ff","#f4f7fb"],
        bot: ["#e2e8f0","#f3f5f8","#f3f5f7"],
        text: ["#0f172a","#202938"]
      };
      if (isDark && (legacyDark[kind] || []).includes(hex)) {
        return kind === "canvas" ? "#050505" : (kind === "bot" ? "#171717" : "#f5f5f5");
      }
      if (!isDark && (legacyLight[kind] || []).includes(hex)) {
        return kind === "canvas" || kind === "bot" ? "#ffffff" : "#202020";
      }
      return value;
    };
    const effectiveHeaderBg = activePalette.headerColor || a.headerBg || (isDark ? "#050505" : "#ffffff");
    const headerHex = /^#[0-9a-f]{6}$/i.test(String(effectiveHeaderBg)) ? effectiveHeaderBg : (isDark ? "#050505" : "#ffffff");
    const headerRgb = [1,3,5].map(index => parseInt(headerHex.slice(index,index+2),16));
    const headerBrightness = (headerRgb[0]*299 + headerRgb[1]*587 + headerRgb[2]*114) / 1000;
    const headerForeground = headerBrightness > 160 ? "#202020" : "#ffffff";
    ui.panel.style.setProperty("--zx-header-bg", effectiveHeaderBg);
    ui.panel.style.setProperty("--zx-header-foreground", headerForeground);
    if (a.botName) clientName = String(a.botName).slice(0, 120);
    if (ui.title) ui.title.textContent = a.botName || `${clientName} Assistant`;
    if (ui.sub && a.subTitle) ui.sub.textContent = a.subTitle;
    if (ui.header) {
      if (a.headerStyle === "minimal") {
        ui.header.style.backgroundColor = effectiveHeaderBg;
        ui.header.style.backgroundImage = "none";
        ui.header.style.color = headerForeground;
      } else {
        ui.header.style.backgroundColor = effectiveHeaderBg;
        ui.header.style.backgroundImage = "none";
        ui.header.style.color = "#ffffff";
      }
    }
    ui.panel.querySelectorAll(".bot-avatar").forEach(el => {
      const visible = a.showBotMessageAvatar !== false;
      el.hidden = !visible;
      el.style.display = visible ? "grid" : "none";
      el.setAttribute("aria-hidden", visible ? "false" : "true");
    });
    // The welcome bubble may render before /api/widget/status returns.
    // Update existing message avatars once the customer's saved DP arrives.
    syncExistingBotMessageAvatars(a);
    ui.panel.querySelectorAll(".customer-avatar").forEach(el => {
      const visible = a.showCustomerAvatar !== false;
      el.hidden = !visible;
      el.style.display = visible ? "grid" : "none";
      el.setAttribute("aria-hidden", visible ? "false" : "true");
    });
    ui.panel.querySelectorAll(".zx-msg.bot").forEach(bubble => {
      let actions = bubble.querySelector(".zx-feedback-actions");
      if (a.showMessageFeedback !== true) {
        if (actions) actions.remove();
      } else if (!actions) {
        actions = document.createElement("div");
        actions.className = "zx-feedback-actions";
        [["up","👍"],["down","👎"]].forEach(([value,label]) => {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = label;
          button.setAttribute("aria-label", value === "up" ? "Helpful response" : "Not helpful");
          button.addEventListener("click", () => {
            actions.querySelectorAll("button").forEach(item => item.classList.toggle("selected", item === button));
          });
          actions.appendChild(button);
        });
        bubble.appendChild(actions);
      }
    });
    if (ui.avatar) {
      const avatarUrl = getBotProfileAvatarUrl(a);
      ui.avatar.replaceChildren();
      const img = document.createElement("img");
      img.src = avatarUrl;
      img.alt = "Bot profile picture";
      img.style.cssText = "width:100%;height:100%;display:block;object-fit:cover;object-position:center;border-radius:50%;padding:0";
      img.onerror = () => { ui.avatar.textContent = String(a.botName || clientName || "Z").charAt(0).toUpperCase(); };
      ui.avatar.appendChild(img);
    }
    if (ui.panel && a.shape) {
      const radius = a.shape === "pill" ? "26px" : a.shape === "sharp" ? "6px" : a.shape === "leaf" ? "20px" : "18px";
      ui.panel.style.borderRadius = radius;
    }
    const canvasColor = String(normalizeDefaultSurface(activePalette.canvasColor || a.canvasBg || (isDark ? "#050505" : "#ffffff"), "canvas")).trim();
    const botBubbleColor = String(normalizeDefaultSurface(activePalette.botColor || a.botBg || (isDark ? "#171717" : "#ffffff"), "bot")).trim();
    const textColor = String(normalizeDefaultSurface(activePalette.textColor || a.fontColor || (isDark ? "#f5f5f5" : "#202020"), "text")).trim();
    const userBubbleColor = String(activePalette.userColor || a.userBg || "#3478f6").trim();
    // Keep every surface tied to the current dashboard colour controls.
    if (canvasColor) {
      ui.panel.style.setProperty("--zx-canvas-bg", canvasColor);
      if (ui.messagesEl) ui.messagesEl.style.backgroundColor = canvasColor;
      if (ui.footer) ui.footer.style.backgroundColor = canvasColor;
    }
    let patternName = String(a.canvasPattern || "none").toLowerCase();
    const sourceCanvas = String(activePalette.canvasColor || a.canvasBg || "").toLowerCase();
    if (patternName === "soft-glow" && ["#0b1020","#0c1426","#0d1420","#10151d"].includes(sourceCanvas)) patternName = "none";
    const patternInk = ui.panel.classList.contains("light") ? "rgba(30,64,110,.075)" : "rgba(191,219,254,.095)";
    const patternImages = {
      none: "none",
      dots: `radial-gradient(circle, ${patternInk} 1px, transparent 1.5px)`,
      grid: `linear-gradient(${patternInk} 1px, transparent 1px), linear-gradient(90deg, ${patternInk} 1px, transparent 1px)`,
      "soft-glow": "radial-gradient(ellipse at 12% 8%, rgba(59,130,246,.16), transparent 48%), radial-gradient(ellipse at 88% 82%, rgba(124,58,237,.13), transparent 48%)",
      diagonal: `repeating-linear-gradient(135deg, ${patternInk} 0, ${patternInk} 1px, transparent 1px, transparent 18px)`,
    };
    if (ui.messagesEl) {
      // Apply the selected texture as an inline background layer so legacy
      // dark/light gradient rules cannot silently hide the dashboard selection.
      const selectedPatternImage = patternImages[patternName] || patternImages.none;
      ui.messagesEl.style.setProperty("--zx-pattern-image", selectedPatternImage);
      ui.messagesEl.style.backgroundColor = canvasColor || (ui.panel.classList.contains("light") ? "#f4f8ff" : "#0b1220");
      ui.messagesEl.style.backgroundImage = selectedPatternImage;
      ui.messagesEl.style.backgroundRepeat = patternName === "soft-glow" ? "no-repeat" : "repeat";
      ui.messagesEl.style.backgroundBlendMode = "soft-light";
      ui.messagesEl.style.backgroundSize = patternName === "dots" ? "20px 20px" : patternName === "grid" ? "24px 24px" : "auto";
      ui.messagesEl.style.backgroundPosition = "center top";
    }
    if (canvasColor) ui.panel.style.setProperty("--zx-canvas-bg", canvasColor);
    if (botBubbleColor) ui.panel.style.setProperty("--zx-bot-bg", botBubbleColor);
    if (textColor) ui.panel.style.setProperty("--zx-font-color", textColor);
    if (userBubbleColor) ui.panel.style.setProperty("--zx-user-bg", userBubbleColor);
    if (ui.input) {
      if (botBubbleColor) ui.input.style.background = botBubbleColor;
      if (textColor) ui.input.style.color = textColor;
    }
    if (ui.sendBtn && userBubbleColor) ui.sendBtn.style.background = userBubbleColor;
    if (a.fontSize) ui.panel.querySelectorAll(".zx-msg, .zx-input, .zx-send-btn").forEach(el => { el.style.fontSize = a.fontSize; });
    if (a.shape) ui.panel.querySelectorAll(".zx-msg").forEach(el => { el.style.borderRadius = a.shape === "pill" ? "20px" : a.shape === "sharp" ? "5px" : a.shape === "leaf" ? "16px 16px 16px 4px" : "14px"; });
    if (ui.input && a.fontSize) ui.input.style.fontSize = a.fontSize;
    if (ui.sendBtn && a.userBg) ui.sendBtn.style.backgroundColor = a.userBg;
    if (ui.fab) {
      const scheme = String(a.chatIconScheme || "gradient").toLowerCase();
      const styles = {
        gradient: { background: "linear-gradient(135deg,#2563eb,#7c3aed)", border: "0", radius: "999px", shadow: "0 10px 25px rgba(37,99,235,.45)" },
        bubble: { background: "#2563eb", border: "0", radius: "18px 18px 5px 18px", shadow: "0 10px 25px rgba(37,99,235,.35)" },
        outline: { background: "#0f172a", border: "2px solid #60a5fa", radius: "16px", shadow: "0 8px 22px rgba(0,0,0,.28)" },
        minimal: { background: "#111827", border: "1px solid rgba(148,163,184,.45)", radius: "14px", shadow: "0 8px 20px rgba(0,0,0,.22)" },
        black: { background: "#050505", border: "1px solid #303030", radius: "999px", shadow: "0 10px 25px rgba(0,0,0,.4)" },
        primary: { background: themeAccent, border: "0", radius: "999px", shadow: "0 10px 25px rgba(37,99,235,.3)" },
      };
      const chosen = styles[scheme] || styles.gradient;
      ui.fab.classList.toggle("zx-custom-launcher", a.launcherStyle === "custom-element");
      ui.fab.style.background = chosen.background; ui.fab.style.border = chosen.border;
      ui.fab.style.borderRadius = a.launcherStyle === "custom-element" ? "24px" : chosen.radius;
      ui.fab.style.boxShadow = chosen.shadow;
      if (a.launcherStyle === "custom-element") {
        ui.fab.style.width = "auto";
        ui.fab.style.minWidth = "112px";
        ui.fab.style.height = "52px";
      } else {
        ui.fab.style.width = "58px";
        ui.fab.style.minWidth = "58px";
        ui.fab.style.height = "58px";
      }
      const launcherImage = String(a.buttonImageUrl || a.avatarSvgUrl || "").trim();
      const isLegacySvgLauncher = /brand-mark\.svg(?:[?#]|$)/i.test(launcherImage);
      const useAvatar = false;
      const imageUrl = launcherImage && !isLegacySvgLauncher && /^(https?:\/\/|data:image\/)/i.test(launcherImage)
        ? launcherImage
        : DEFAULT_BOT_LOGO_URL;
      ui.fab.replaceChildren();
      if (useAvatar) {
        const img = document.createElement("img");
        img.src = imageUrl;
        img.alt = "Open chat";
        img.style.cssText = "width:100%;height:100%;display:block;object-fit:cover;object-position:center;border-radius:50%;clip-path:circle(50% at 50% 50%);";
        img.onerror = () => { img.onerror = null; img.src = DEFAULT_BOT_LOGO_URL; };
        ui.fab.appendChild(img);
      } else {
        ui.fab.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>';
      }
      if (a.launcherStyle === "custom-element") {
        const label = document.createElement("span");
        label.textContent = String(a.launcherLabel || a.launcherLabelEn || a.launcherLabelSi || "අප සමඟ කතා කරන්න");
        // Apply the selected widget font directly to the label so host-page button/span CSS cannot override inheritance.
        label.style.setProperty("font-family", selectedWidgetFont, "important");
        ui.fab.appendChild(label);
        if (!useAvatar) ui.fab.style.padding = "0 18px";
      } else {
        ui.fab.style.padding = "0";
      }
      const launcherTooltip = String(a.launcherLabel || a.launcherLabelEn || a.launcherLabelSi || "අප සමඟ කතා කරන්න").trim();
      ui.fab.title = launcherTooltip;
      ui.fab.setAttribute("aria-label", launcherTooltip || "Open chat");
    }
    const guideText = String(a.userGuide || "").trim();
    const rulesText = String(a.usageRules || "").trim();
    const hasGuide = Boolean(guideText || rulesText);
    if (ui.guideBtn) ui.guideBtn.style.display = hasGuide ? "inline-flex" : "none";
    if (ui.guideContent) ui.guideContent.textContent = guideText || "No user guide has been added yet.";
    if (ui.guideTabs) ui.guideTabs.forEach(btn => {
      btn.onclick = () => {
        const isRules = btn.getAttribute("data-zx-guide-tab") === "rules";
        ui.guideTabs.forEach(x => x.classList.toggle("active", x === btn));
        if (ui.guideContent) ui.guideContent.textContent = isRules ? (rulesText || "No rules have been added yet.") : (guideText || "No user guide has been added yet.");
      };
    });
    if (ui.input && a.fontColor) ui.input.style.color = a.fontColor;
    ui.panel.querySelectorAll(".zx-msg.bot").forEach(el => {
      if (a.botBg) el.style.backgroundColor = a.botBg;
      if (a.fontColor) el.style.color = a.fontColor;
      if (a.fontSize) el.style.fontSize = a.fontSize;
    });
    ui.panel.querySelectorAll(".zx-msg.user").forEach(el => {
      if (a.userBg) el.style.backgroundColor = a.userBg;
      if (a.fontSize) el.style.fontSize = a.fontSize;
    });
    if ((a.welcomeMsg || a.welcomeMsgEn) && !chatHistory.length && ui.messagesEl) {
      ui.messagesEl.innerHTML = "";
      const welcomeSource = lang === "en" ? (a.welcomeMsgEn || a.welcomeMsg) : a.welcomeMsg;
      let welcomeText = String(welcomeSource || "").replace(/\{business_name\}/gi, clientName);
      if (!/Zenix AI/i.test(welcomeText)) {
        const brandIntro = lang === "si"
          ? `මම Zenix AI සහායක. ${clientName} වෙනුවෙන් ඔබට උදව් කරන්න සූදානම්.`
          : `I’m the Zenix AI assistant for ${clientName}. How can I help you today?`;
        welcomeText = brandIntro + (welcomeText.trim() ? "\n" + welcomeText.trim() : "");
      }
      appendBubble("bot", welcomeText);
    }
    if (a.quickCard && ui.c1Title) ui.c1Title.textContent = a.quickCard;
    applyTexts();
  }


  function getQuickCardLabel(kind) {
    const si = lang === "si";
    if (kind === "products") {
      return String((si ? appearance.productCardSi : appearance.productCardEn) || (si ? "අපේ Products ගැන දැනගන්න" : "Explore Our Products"));
    }
    if (kind === "custom") {
      return String((si ? appearance.extraCardSi : appearance.extraCardEn) || (si ? "අපේ මිල ගණන් දැනගන්න" : "Ask About Our Pricing"));
    }
    return String((si ? (appearance.quickCardSi || appearance.quickCard) : appearance.quickCardEn) || (si ? "සේවා විස්තර දැනගන්න" : "Learn About Our Services"));
  }

  function updateComposerControls() {
    if (!ui.input || !ui.sendBtn || !ui.micBtn) return;
    const hasText = Boolean(String(ui.input.value || "").trim()) || Boolean(attachedFile);
    const voiceEnabled = widgetOptions.show_microphone_button === true;
    ui.micBtn.hidden = hasText || !voiceEnabled;
    ui.micBtn.style.display = hasText || !voiceEnabled ? "none" : "inline-flex";
    ui.sendBtn.hidden = !hasText;
    ui.sendBtn.style.display = hasText ? "inline-flex" : "none";
    ui.sendBtn.setAttribute("aria-label", lang === "si" ? "පණිවිඩය යවන්න" : "Send message");
    ui.sendBtn.title = lang === "si" ? "පණිවිඩය යවන්න" : "Send message";
  }

  function syncOrderWrapVisibility() {
    if (!ui || !ui.orderWrap) return;
    const orderAlreadyCompleted = Boolean(lastCompletedOrder && lastCompletedOrder.order_id && !repeatOrderExpired);
    ui.orderWrap.hidden = !orderWorkflowEnabled || isBlockedByStatus || isSuspendedAccount || Boolean(orderConversation) || orderAlreadyCompleted;
    if (ui.orderOpen) ui.orderOpen.hidden = Boolean(orderConversation) || orderAlreadyCompleted;
  }

  function applyTexts() {
    const i18n = getI18N();
    const t = i18n[lang] || i18n.si;
    if (ui.title) ui.title.textContent = appearance.botName || `${clientName} Assistant`;
    if (ui.fab && appearance.launcherStyle === "custom-element") {
      const launcherLabel = ui.fab.querySelector("span");
      const labelText = String(appearance.launcherLabel || appearance.launcherLabelEn || appearance.launcherLabelSi || "අප සමඟ කතා කරන්න");
      if (launcherLabel) launcherLabel.textContent = labelText;
      ui.fab.title = labelText;
      ui.fab.setAttribute("aria-label", labelText || "Open chat");
    }
    const localizedSubtitle = lang === "en"
      ? (appearance.subTitleEn || appearance.subTitle || t.subtitle)
      : (appearance.subTitle || t.subtitle);
    const localizedPlaceholder = lang === "en"
      ? (appearance.placeholderEn || "Type your message here...")
      : (appearance.placeholder || t.placeholder);
    ui.sub.textContent = isSuspendedAccount ? t.suspendedSub : localizedSubtitle;
    ui.input.placeholder = localizedPlaceholder;
    updateComposerControls();
    ui.typingText.textContent = t.typing;
    ui.attachBtn.title = t.attachTitle;
    ui.attachBtn.setAttribute("aria-label", t.attachTitle);
    ui.attachBtn.style.display = widgetOptions.show_attachment_button === true ? "inline-flex" : "none";
    if (ui.fileInput) ui.fileInput.disabled = widgetOptions.show_attachment_button !== true;
    updateComposerControls();
    if (ui.poweredBy) ui.poweredBy.style.display = widgetOptions.hide_branding === true ? "none" : "block";
    ui.resetBtn.title = t.resetTitle;
    if (ui.resetBtn) {
      ui.resetBtn.style.display = widgetOptions.show_refresh_button === false ? "none" : "inline-flex";
      ui.resetBtn.setAttribute("aria-label", t.resetTitle || (lang === "si" ? "අලුත් chat එකක් ආරම්භ කරන්න" : "Start a new chat"));
    }
    ui.c1Title.textContent = getQuickCardLabel("services");
    if (ui.c2Title) ui.c2Title.textContent = getQuickCardLabel("products");
    if (ui.c3Title) ui.c3Title.textContent = getQuickCardLabel("custom");
    syncOrderWrapVisibility();
    if (lastCompletedOrder && !repeatOrderExpired) appendRepeatOrderButton();
    const orderLabels=[["[data-zx-order-open]","orderButton"],["[data-zx-order-item-label]","orderItem"],["[data-zx-order-qty-label]","orderQuantity"],["[data-zx-order-name-label]","orderCustomer"],["[data-zx-order-phone-label]","orderPhone"],["[data-zx-order-city-label]","orderCity"],["[data-zx-order-address-label]","orderAddress"],["[data-zx-order-payment-label]","orderPayment"],["[data-zx-order-proof-label]","orderProof"],["[data-zx-order-submit]","orderSubmit"],["[data-zx-order-cancel]","orderCancel"]];
    orderLabels.forEach(([selector,key])=>{
      const el=ui.panel.querySelector(selector);
      if(!el)return;
      if(key==="orderButton"){
        const label=el.querySelector("span");
        if(label)label.textContent=t[key]||"";
        else el.textContent=t[key]||"";
      }else{
        el.textContent=t[key]||"";
      }
    });
    const codOpt=ui.orderPayment&&ui.orderPayment.querySelector('option[value="COD"]');if(codOpt)codOpt.textContent=t.orderCod;
    const bankOpt=ui.orderPayment&&ui.orderPayment.querySelector('option[value="Bank Transfer"]');if(bankOpt)bankOpt.textContent=t.orderBank;const codCard=ui.panel.querySelector('[data-zx-payment-choice="COD"]');if(codCard)codCard.textContent=t.orderCod;const bankCard=ui.panel.querySelector('[data-zx-payment-choice="Bank Transfer"]');if(bankCard)bankCard.textContent=t.orderBank;
    const cardCount = Math.max(0, Math.min(3, Number(appearance.quickCardCount ?? widgetOptions.quick_card_count ?? 2)));
    const showServiceCard = appearance.showServiceCard !== false;
    const showProductCard = appearance.showProductCard !== false;
    const showExtraCard = appearance.showExtraCard !== false;
    [[ui.c1Btn, cardCount >= 1 && showServiceCard],
     [ui.c2Btn, cardCount >= 2 && showProductCard],
     [ui.c3Btn, cardCount >= 3 && showExtraCard]].forEach(([button, visible]) => {
      if (!button) return;
      button.hidden = !visible;
      button.disabled = !visible;
      button.style.display = visible ? "block" : "none";
      button.setAttribute("aria-hidden", visible ? "false" : "true");
      button.tabIndex = visible ? 0 : -1;
    });
    const hasVisibleQuickCard =
      (cardCount >= 1 && showServiceCard) ||
      (cardCount >= 2 && showProductCard) ||
      (cardCount >= 3 && showExtraCard);
    if (ui.themeBtn) {
      ui.themeBtn.innerHTML = isDark
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.8"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42"></path></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.6 8.6 0 1 0 20.5 14.2Z"></path></svg>';
      ui.themeBtn.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
      ui.themeBtn.title = isDark ? "Switch to light mode" : "Switch to dark mode";
    }
    if (ui.langBtn) {
      const nextLang = lang === "si" ? "EN" : "සිං";
      ui.langBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"></path></svg><span>' + nextLang + '</span>';
      const languageLabel = lang === "si" ? "Switch language to English" : "භාෂාව සිංහලට මාරු කරන්න";
      ui.langBtn.title = languageLabel;
      ui.langBtn.setAttribute("aria-label", languageLabel);
      ui.langBtn.style.display =
        widgetOptions.show_language_switcher === false ? "none" : "inline-flex";
    }
    if (ui.themeBtn) {
      ui.themeBtn.style.display =
        widgetOptions.show_theme_toggle === false ? "none" : "inline-flex";
    }
    if (ui.choicesEl) {
      ui.choicesEl.style.display =
        widgetOptions.show_choice_cards === false || !hasVisibleQuickCard || isBlockedByStatus || isSuspendedAccount || !aiCreditsAvailable
          ? "none"
          : "flex";
    }
    const lockInput = isBlockedByStatus || isSuspendedAccount || !aiCreditsAvailable || isSending;
    ui.input.disabled = lockInput;
    ui.sendBtn.disabled = lockInput;
    ui.attachBtn.disabled = lockInput;
    if (ui.micBtn) ui.micBtn.disabled = lockInput;
    if (ui.orderOpen) {
      ui.orderOpen.disabled = lockInput || !aiCreditsAvailable;
      ui.orderOpen.title = !aiCreditsAvailable ? (lang === "si" ? "AI Credits අවසන්. නව Order භාරගත නොහැක." : "AI credits exhausted. New orders are unavailable.") : "";
      ui.orderOpen.setAttribute("aria-disabled", String(ui.orderOpen.disabled));
    }
    if (ui.orderSubmit) ui.orderSubmit.disabled = lockInput || !aiCreditsAvailable;
    const bankOption = ui.orderPayment && ui.orderPayment.querySelector('option[value="Bank Transfer"]');
    if (bankOption) {
      bankOption.disabled = !fileStorageAvailable;
      bankOption.textContent = !fileStorageAvailable
        ? (lang === "si" ? "Bank Transfer (File Storage පිරී ඇත)" : "Bank Transfer (File storage full)")
        : (lang === "si" ? "Bank Transfer" : "Bank Transfer");
    }
    ui.panel.className = `${isOpen ? "open " : ""}${isDark ? "dark" : "light"}`;
    ui.panel.classList.toggle("header-minimal", appearance.headerStyle === "minimal");
    ui.panel.classList.toggle("no-header-avatar", appearance.showHeaderAvatar === false);
    if (!chatHistory.length) renderAllMessages();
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
    const isUser = role === "user";
    const row = document.createElement("div");
    row.className = "zx-msg-row " + (isUser ? "user" : "bot");
    const bubble = document.createElement("div");
    bubble.className = `zx-msg ${isUser ? "user" : "bot"}`;
    bubble.textContent = cleaned;
    const selectedWidgetFont = ui.panel
      ? getComputedStyle(ui.panel).getPropertyValue("--zx-font-family").trim()
      : "";
    bubble.style.fontFamily = selectedWidgetFont || '"Google Sans", "Inter", "Noto Sans Sinhala", system-ui, sans-serif';
    if (appearance && typeof appearance === "object") {
      if (!isUser) {
        if (appearance.botBg) bubble.style.background = appearance.botBg;
        if (appearance.fontColor) bubble.style.color = appearance.fontColor;
      } else if (appearance.userBg) bubble.style.background = appearance.userBg;
      if (appearance.fontSize) bubble.style.fontSize = appearance.fontSize;
    }
    const avatar = document.createElement("div");
    avatar.className = "zx-msg-avatar " + (isUser ? "customer-avatar" : "bot-avatar");
    if (isUser) {
      avatar.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
      avatar.style.display = appearance.showCustomerAvatar === false ? "none" : "grid";
      row.appendChild(bubble);
      row.appendChild(avatar);
    } else {
      const avatarUrl = getBotProfileAvatarUrl(appearance);
      const img = document.createElement("img");
      img.src = avatarUrl;
      img.alt = "Zenix AI logo";
      img.onerror = () => { avatar.textContent = String(appearance.botName || clientName || "Z").charAt(0).toUpperCase(); };
      avatar.appendChild(img);
      avatar.style.display = appearance.showBotMessageAvatar === false ? "none" : "grid";
      row.appendChild(avatar);
      row.appendChild(bubble);
      if (appearance.showMessageFeedback === true) {
        const feedback = document.createElement("div");
        feedback.className = "zx-feedback-actions";
        [["up","👍"],["down","👎"]].forEach(([value,label]) => {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = label;
          button.setAttribute("aria-label", value === "up" ? "Helpful response" : "Not helpful");
          button.addEventListener("click", () => {
            feedback.querySelectorAll("button").forEach(item => item.classList.toggle("selected", item === button));
          });
          feedback.appendChild(button);
        });
        bubble.appendChild(feedback);
      }
    }
    ui.messagesEl.appendChild(row);
    ui.messagesEl.scrollTop = ui.messagesEl.scrollHeight;
    if (!isUser && chatHistory.length > 0 && appearance.messageNotificationSound === true) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const oscillator = ctx.createOscillator();
          const gain = ctx.createGain();
          oscillator.frequency.value = 740;
          gain.gain.setValueAtTime(0.045, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
          oscillator.connect(gain); gain.connect(ctx.destination);
          oscillator.start(); oscillator.stop(ctx.currentTime + 0.12);
          oscillator.onended = () => ctx.close();
        }
      } catch (_) {}
    }
  }

  function pushOrderTurn(role, message) {
    appendBubble(role, message);
    chatHistory.push({ role: role === "user" ? "user" : "assistant", content: message });
    saveLocalCache();
  }

  function appendRepeatOrderButton(replaceExisting = false) {
    if (!ui || !ui.messagesEl || !lastCompletedOrder || !lastCompletedOrder.order_id || repeatOrderExpired || !orderWorkflowEnabled || isBlockedByStatus || isSuspendedAccount) return;
    if (lastOrderRepeatButton && lastOrderRepeatButton.isConnected) {
      if (!replaceExisting) return;
      lastOrderRepeatButton.remove();
    }
    const again = document.createElement("button");
    again.type = "button";
    again.className = "zx-order-open";
    again.disabled = !aiCreditsAvailable;
    again.title = !aiCreditsAvailable
      ? (lang === "si" ? "AI Credits අවසන්. නව Order භාරගත නොහැක." : "AI credits exhausted. New orders are unavailable.")
      : "";
    again.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h2l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 1.9-1.4L22 8H6"/><circle cx="10" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/></svg><span>' + (lang === "si" ? "තවත් Order එකක් දාන්න" : "Place another order") + '</span>';
    again.addEventListener("click", () => {
      if (again.disabled || repeatOrderExpired) return;
      again.disabled = true;
      pushOrderTurn("user", lang === "si" ? "තවත් Order එකක් දාන්න" : "Place another order");
      startOrderConversation(true);
    });
    lastOrderRepeatButton = again;
    ui.messagesEl.appendChild(again);
    ui.messagesEl.scrollTop = ui.messagesEl.scrollHeight;
  }

  function parseOrderMoney(value) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    const raw = String(value ?? "").trim();
    if (!raw) return 0;
    let cleaned = raw.replace(/[^0-9,.-]/g, "");
    if (/^\s*(?:Rs\.?|LKR|රු\.?)\s*/i.test(raw)) cleaned = cleaned.replace(/^\./, "");
    if (!cleaned || !/\d/.test(cleaned)) return 0;
    const comma = cleaned.lastIndexOf(",");
    const dot = cleaned.lastIndexOf(".");
    let normalized = cleaned;
    if (comma >= 0 && dot >= 0) {
      const decimalSeparator = comma > dot ? "," : ".";
      const groupingSeparator = decimalSeparator === "," ? "." : ",";
      normalized = cleaned.split(groupingSeparator).join("").replace(decimalSeparator, ".");
    } else if (comma >= 0 || dot >= 0) {
      const separator = comma >= 0 ? "," : ".";
      const parts = cleaned.split(separator);
      normalized = parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0])
        ? parts.join("")
        : parts.join(".");
    }
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function formatOrderMoney(amount, sourceValue) {
    const number = Number(amount);
    if (!Number.isFinite(number)) return "Rs. 0";
    const raw = String(sourceValue ?? "");
    const currency = (raw.match(/^\s*(Rs\.?|LKR|රු\.?|₹|\$)\s*/i) || [])[1] || "Rs.";
    return currency + " " + number.toLocaleString("en-LK", { maximumFractionDigits: 2 });
  }

    function getOrderStockInfo(productName) {
    const inventory = orderStockInventory && typeof orderStockInventory === "object" ? orderStockInventory : {};
    const key = Object.keys(inventory).find(name => String(name).toLowerCase() === String(productName || "").toLowerCase());
    return key ? { name: key, ...(inventory[key] || {}) } : null;
  }

  function findPreviousAnswer(promptPattern) {
    for (let i = chatHistory.length - 2; i >= 0; i--) {
      const a = chatHistory[i], u = chatHistory[i + 1];
      if (a && a.role === "assistant" && promptPattern.test(String(a.content || "")) && u && u.role === "user") {
        const answer = String(u.content || "").trim();
        if (answer) return answer;
      }
    }
    return "";
  }

  function findOrderProductMatches(query) {
    const inventory = orderStockInventory && typeof orderStockInventory === "object" ? orderStockInventory : {};
    const names = Object.keys(inventory).filter(name => String(name || "").trim());
    const normalize = value => String(value || "").toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
    const q = normalize(query);
    if (!q) return [];
    const paddedQuery = " " + q + " ";
    const exactPhraseMatches = names.filter(name => {
      const normalizedName = normalize(name);
      return normalizedName && paddedQuery.includes(" " + normalizedName + " ");
    });
    if (!exactPhraseMatches.length) return [];
    const longest = Math.max(...exactPhraseMatches.map(name => normalize(name).length));
    return exactPhraseMatches.filter(name => normalize(name).length === longest);
  }

  function showProductMatchChoices(matches, options = {}) {
    if (!ui.messagesEl || !orderConversation) return;
    const inventoryNames = Object.keys(orderStockInventory || {}).filter(name => String(name || "").trim());
    const choices = Array.isArray(matches) && matches.length ? matches : inventoryNames;
    if (!choices.length) {
      orderConversation.step = "item";
      pushOrderTurn("assistant", lang === "si"
        ? "ඔබ ඇතුළත් කළ නිෂ්පාදනයේ නම අපගේ තොග ලැයිස්තුවේ හමු වුණේ නැහැ. කරුණාකර නිවැරදි නිෂ්පාදන නම ඇතුළත් කරන්න."
        : "The product name you entered was not found in our stock list. Please enter the correct product name.");
      return;
    }
    orderConversation.step = "item_confirm";
    const card = document.createElement("div");
    card.className = "zx-product-confirm-card";
    const title = document.createElement("strong");
    title.textContent = lang === "si"
      ? (options.fallback
          ? "අපගේ තොගයේ ඇති පහත නිෂ්පාදන අතරින් ඔබට අවශ්‍ය නිෂ්පාදනය තෝරන්න."
          : "ඔබ අදහස් කළේ පහත නිෂ්පාදනවලින් එකක්ද? නිවැරදි නිෂ්පාදනය තෝරන්න.")
      : (options.fallback
          ? "Choose the product you need from the items currently in our stock."
          : "Did you mean one of these products? Please select the correct one.");
    card.appendChild(title);
    choices.forEach(productName => {
      const info = getOrderStockInfo(productName) || {};
      const button = document.createElement("button");
      button.type = "button";
      button.className = "zx-payment-choice zx-stock-product-option";
      const quantity = Number(info.quantity ?? info.stock ?? 0);
      const price = parseOrderMoney(info.price_amount ?? info.price);
      const priceLabel = String(info.price ?? "").trim() || (price > 0 ? price.toLocaleString() : "");
      const description = String(info.description || info.details || "").trim();
      const sku = String(info.sku || info.code || "").trim();
      const productTitle = document.createElement("span");
      productTitle.className = "zx-stock-product-title";
      productTitle.textContent = productName;
      const meta = document.createElement("span");
      meta.className = "zx-stock-product-meta";
      const stockTag = document.createElement("span");
      stockTag.className = "zx-stock-product-tag";
      stockTag.textContent = lang === "si" ? "තොගය: " + quantity.toLocaleString() : "Stock: " + quantity.toLocaleString();
      meta.appendChild(stockTag);
      if (priceLabel) {
        const priceTag = document.createElement("span");
        priceTag.className = "zx-stock-product-tag zx-stock-product-price";
        priceTag.textContent = (lang === "si" ? "එකක මිල " : "Unit price ") + priceLabel;
        meta.appendChild(priceTag);
      }
      if (sku) {
        const skuTag = document.createElement("span");
        skuTag.className = "zx-stock-product-tag zx-stock-product-sku";
        skuTag.textContent = "SKU: " + sku;
        meta.appendChild(skuTag);
      }
      button.append(productTitle, meta);
      if (description) {
        const descriptionText = document.createElement("span");
        descriptionText.className = "zx-stock-product-description";
        descriptionText.textContent = description.slice(0, 140);
        button.appendChild(descriptionText);
      }
      button.addEventListener("click", () => {
        if (!dismissChoiceGroup(button)) return;
        window.setTimeout(() => showProductConfirmationCard(productName), 185);
      });
      card.appendChild(button);
    });
    const other = document.createElement("button");
    other.type = "button";
    other.className = "zx-payment-choice";
    other.textContent = lang === "si" ? "වෙනත් නිෂ්පාදන නමක් ඇතුළත් කරන්න" : "Enter another product name";
    other.addEventListener("click", () => {
      if (!dismissChoiceGroup(other)) return;
      window.setTimeout(() => askOrderStep("item"), 185);
    });
    card.appendChild(other);
    ui.messagesEl.appendChild(card);
    ui.messagesEl.scrollTop = ui.messagesEl.scrollHeight;
  }

  function askOrderStep(step) {
    if (!orderConversation) return;
    orderConversation.step = step;
    const prompts = {
      si: {
        customer_name: "ඇණවුම තහවුරු කිරීම සඳහා අවශ්‍ය විස්තර ලබාගැනීමට, කරුණාකර ඔබගේ සම්පූර්ණ නම ඇතුළත් කරන්න.",
        phone: "ඇණවුම සම්බන්ධයෙන් ඔබව සම්බන්ධ කරගත හැකි දුරකථන අංකය ලබා දෙන්න.",
        email: "Order details සඳහා භාවිතා කරන Email address එක දෙන්න.",
        item: "ඔයාට order කරන්න අවශ්‍ය Product එකේ exact name එක මොකක්ද?",
        quantity: "මේ Product එකෙන් units කීයක් අවශ්‍යද?",
        customer_city: "Delivery කරන්න ඕන City / Town එක මොකක්ද? (උදා: Wellawatta)",
        address: "භාණ්ඩය ඔබට ලබාදිය හැකි සම්පූර්ණ ලිපිනය ලබා දෙන්න. නිවසේ අංකය, වීථිය සහ ප්‍රදේශය ඇතුළත් කරන්න.",
        postal_code: "Delivery සඳහා Postal Code එකත් දෙන්න.",
        payment: "Payment method එක තෝරන්න."
      },
      en: {
        customer_name: "To confirm your order, please enter your full name.",
        phone: "Please provide your contact phone number.",
        email: "Please provide your email address for the order.",
        item: "What is the exact product name you would like to order?",
        quantity: "How many units would you like to order?",
        customer_city: "Which City / Town should we deliver to? (e.g. Wellawatta)",
        address: "Please provide the complete address where the items can be delivered, including house number, street and area.",
        postal_code: "Please enter the delivery Postal Code.",
        payment: "Please select your payment method."
      }
    };
    pushOrderTurn("assistant", (prompts[lang] || prompts.si)[step]);
    if (step === "payment") showOrderPaymentChoices();
    ui.input.focus();
  }

  function dismissChoiceGroup(button) {
    const group = button && button.closest(".zx-order-payment-choices, .zx-product-confirm-card, .zx-choices");
    if (!group || group.dataset.choiceLocked === "1") return false;
    group.dataset.choiceLocked = "1";
    group.querySelectorAll("button").forEach(choice => { choice.disabled = true; });
    if (typeof group.animate === "function") {
      group.animate(
        [{ opacity: 1, transform: "translateY(0) scale(1)" }, { opacity: 0, transform: "translateY(-6px) scale(.985)" }],
        { duration: 180, easing: "ease-in", fill: "forwards" }
      );
      window.setTimeout(() => group.remove(), 185);
    } else {
      group.remove();
    }
    return true;
  }

  async function requestOrderStockReservation(action, item, quantity, reservationId) {
    const response = await fetch(API_BASE + "/api/public/stock/reservations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: CLIENT_ID,
        action,
        item: item || "",
        quantity: Math.max(1, Number(quantity || 1)),
        reservation_id: reservationId || ""
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) throw new Error(data.detail || data.reservation?.error || "Could not reserve stock. Please try again.");
    return data;
  }

  async function cancelOrderConversation() {
    if (!orderConversation) return;
    const reservationId = String(orderConversation.order?.stock_reservation_id || "");
    if (reservationId) {
      try {
        await requestOrderStockReservation("release", orderConversation.order.item, 1, reservationId);
      } catch (error) {
        pushOrderTurn("assistant", lang === "si"
          ? "Stock reservation එක release කරන්න බැරි වුණා. කරුණාකර නැවත උත්සාහ කරන්න."
          : "I couldn't release the stock reservation yet. Please try again.");
        return;
      }
    }
    orderConversation = null;
    if (lastOrderRepeatButton && lastOrderRepeatButton.isConnected) lastOrderRepeatButton.disabled = false;
    syncOrderWrapVisibility();
    pushOrderTurn("assistant", lang === "si"
      ? "Order eka cancel kala. Passe order karanna one nam mata kiyanna."
      : "Your order has been cancelled. Let me know if you would like to order later.");
    if (lastOrderRepeatButton && lastOrderRepeatButton.isConnected) ui.messagesEl.appendChild(lastOrderRepeatButton);
  }

  function showOrderPaymentChoices() {
    if (!ui.messagesEl || !orderConversation) return;
    if (!document.getElementById("zx-order-choice-motion-style")) {
      const style = document.createElement("style");
      style.id = "zx-order-choice-motion-style";
      style.textContent = ".zx-order-payment-choices{overflow:hidden;animation:zxOrderChoicesIn .24s ease-out both}.zx-order-payment-choices .zx-payment-choice{border-radius:14px;transition:transform .18s ease,background .18s ease,border-color .18s ease;box-shadow:0 3px 12px rgba(15,23,42,.10)}.zx-order-payment-choices .zx-payment-choice:hover{transform:translateY(-2px);border-color:rgba(99,102,241,.75);background:rgba(99,102,241,.10)}@keyframes zxOrderChoicesIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}@media(prefers-reduced-motion:reduce){.zx-order-payment-choices{animation:none}.zx-order-payment-choices .zx-payment-choice{transition:none}}";
  
    style.textContent += `
      /* Refined customer widget themes — shared by the live widget and dashboard iframe preview. */
      #zenix-chat-panel { transition: background .22s ease, color .22s ease, border-color .22s ease, box-shadow .22s ease; }
      #zenix-chat-panel.dark {
        background: linear-gradient(160deg,#0b1220 0%,#101a2e 58%,#0c1425 100%);
        color:#edf4ff;
        border-color:rgba(125,160,220,.22);
        box-shadow:0 24px 64px rgba(2,8,23,.48),0 0 0 1px rgba(96,165,250,.06);
      }
      #zenix-chat-panel.light {
        background:linear-gradient(160deg,#ffffff 0%,#f6f9ff 58%,#eef4ff 100%);
        color:#17243b;
        border-color:rgba(100,125,165,.22);
        box-shadow:0 24px 60px rgba(30,64,110,.18),0 0 0 1px rgba(59,130,246,.05);
      }
      #zenix-chat-panel .zx-header {
        background:linear-gradient(112deg,#2563eb 0%,#3457d5 52%,#6546d9 100%);
        box-shadow:0 5px 18px rgba(30,64,175,.22);
      }
      #zenix-chat-panel.dark .zx-messages { background:linear-gradient(180deg,#0b1220 0%,#101a2c 100%); }
      #zenix-chat-panel.light .zx-messages { background:linear-gradient(180deg,#f8fbff 0%,#eef4ff 100%); }
      #zenix-chat-panel.dark .zx-msg.bot {
        background:linear-gradient(145deg,#17243b 0%,#1b2a43 100%);
        color:#edf4ff;border:1px solid rgba(148,183,235,.15);
        box-shadow:0 5px 16px rgba(0,0,0,.16);
      }
      #zenix-chat-panel.light .zx-msg.bot {
        background:linear-gradient(145deg,#ffffff 0%,#f8fbff 100%);
        color:#17243b;border:1px solid rgba(100,125,165,.18);
        box-shadow:0 5px 16px rgba(30,64,110,.07);
      }
      #zenix-chat-panel .zx-msg.user {
        background:linear-gradient(120deg,#2563eb 0%,#4f46e5 100%);
        color:#fff;box-shadow:0 6px 16px rgba(37,99,235,.2);
      }
      #zenix-chat-panel.dark .zx-choices {
        background:rgba(18,31,52,.92);border:1px solid rgba(125,160,220,.16);
        box-shadow:0 8px 22px rgba(0,0,0,.18);
      }
      #zenix-chat-panel.light .zx-choices {
        background:rgba(255,255,255,.88);border:1px solid rgba(100,125,165,.16);
        box-shadow:0 8px 22px rgba(30,64,110,.07);
      }
      #zenix-chat-panel.light .zx-choice-card {
        background:linear-gradient(120deg,#fff 0%,#edf4ff 100%);
        color:#17243b;border-color:#d6e3f7;
      }
      #zenix-chat-panel.light .zx-choice-title { color:#17243b; }
      #zenix-chat-panel.dark .zx-choice-card {
        background:linear-gradient(120deg,#172943 0%,#1c3150 100%);
        color:#edf4ff;border-color:rgba(148,183,235,.2);
      }
      #zenix-chat-panel.dark .zx-choice-title { color:#edf4ff; }
      #zenix-chat-panel.dark .zx-footer {
        background:linear-gradient(180deg,#101a2c 0%,#0b1220 100%);
        border-top:1px solid rgba(148,183,235,.14);
      }
      #zenix-chat-panel.light .zx-footer {
        background:linear-gradient(180deg,#ffffff 0%,#f3f7ff 100%);
        border-top:1px solid rgba(100,125,165,.16);
      }
      #zenix-chat-panel.dark .zx-input {
        background:#1b2940;color:#f1f5f9;border:1px solid rgba(148,183,235,.22);
      }
      #zenix-chat-panel.light .zx-input {
        background:#fff;color:#17243b;border:1px solid #d6e1f1;
        box-shadow:inset 0 1px 2px rgba(30,64,110,.03);
      }
      #zenix-chat-panel .zx-input:focus {
        border-color:#4f7cff;box-shadow:0 0 0 3px rgba(79,124,255,.14);
      }
      #zenix-chat-panel .zx-attach-btn,
      #zenix-chat-panel .zx-mic-btn {
        border-radius:13px;transition:background .18s ease,border-color .18s ease,transform .18s ease;
      }
      #zenix-chat-panel.light .zx-attach-btn,
      #zenix-chat-panel.light .zx-mic-btn {
        background:linear-gradient(145deg,#fff,#eaf1ff);color:#24436f;
        border-color:#cfdbef;box-shadow:0 3px 10px rgba(30,64,110,.08);
      }
      #zenix-chat-panel.dark .zx-attach-btn,
      #zenix-chat-panel.dark .zx-mic-btn {
        background:linear-gradient(145deg,#263750,#17243a);color:#e7efff;
        border-color:rgba(148,183,235,.24);
      }
      #zenix-chat-panel.light .zx-powered-by { background:#f3f7ff;color:#52627b;border-top:1px solid #e3ebf8; }
      #zenix-chat-panel.dark .zx-powered-by { background:#0b1220;color:#9fb0ca;border-top:1px solid rgba(148,183,235,.1); }
      #zenix-chat-panel .zx-order-open { box-shadow:0 9px 22px rgba(79,70,229,.22); }
      #zenix-chat-panel { min-height:0; min-width:0; overscroll-behavior:contain; }
      #zenix-chat-panel .zx-messages { min-height:0; flex:1 1 auto; overflow-y:auto; overscroll-behavior:contain; scrollbar-width:thin; }
      #zenix-chat-panel .zx-footer { flex:0 0 auto; min-width:0; }
      #zenix-chat-panel .zx-input { min-width:0; max-width:100%; }
      #zenix-chat-panel .zx-msg { overflow-wrap:anywhere; word-break:normal; }
      #zenix-chat-panel .zx-header, #zenix-chat-panel .zx-header-actions { min-width:0; }
      #zenix-chat-panel .zx-icon-btn { flex:0 0 auto; touch-action:manipulation; }
      #zenix-chat-panel .zx-choice-card, #zenix-chat-panel .zx-order-open { max-width:100%; white-space:normal; overflow-wrap:anywhere; }
      @media (max-width:640px) {
        #zenix-chat-panel { inset:auto 0 0 0; width:100%; max-width:100%; height:100dvh; max-height:100dvh; border-radius:18px 18px 0 0; }
        #zenix-chat-panel .zx-header { padding-top:max(11px,env(safe-area-inset-top)); }
        #zenix-chat-panel .zx-messages { padding-left:13px; padding-right:13px; }
        #zenix-chat-panel .zx-footer { padding-bottom:max(12px,env(safe-area-inset-bottom)); }
      }
      @media (max-width:360px) {
        #zenix-chat-panel .zx-brand-title { max-width:104px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        #zenix-chat-panel .zx-header-actions { gap:3px; }
        #zenix-chat-panel .zx-icon-btn { min-width:28px; padding-left:5px; padding-right:5px; }
        #zenix-chat-panel .zx-footer { gap:5px; }
      }
      #zenix-chat-panel.light .zx-order-form { background:#f2f6ff;border:1px solid #d9e5f7;color:#17243b; }
      #zenix-chat-panel.light .zx-order-form input,
      #zenix-chat-panel.light .zx-order-form select { background:#fff;color:#17243b;border-color:#d4e0f2; }
      #zenix-chat-panel.dark .zx-order-form { background:#142139;border:1px solid rgba(148,183,235,.16);color:#edf4ff; }
      #zenix-chat-panel.dark .zx-order-form input,
      #zenix-chat-panel.dark .zx-order-form select { background:#1b2940;color:#edf4ff;border-color:rgba(148,183,235,.2); }
      #zenix-chat-panel .zx-icon-btn:focus-visible,
      #zenix-chat-panel .zx-attach-btn:focus-visible,
      #zenix-chat-panel .zx-send-btn:focus-visible { outline:2px solid #93c5fd;outline-offset:2px; }
      @media (prefers-reduced-motion: reduce) {
        #zenix-chat-panel, #zenix-chat-panel * { scroll-behavior:auto!important;transition:none!important; }
      }
    `;

    
    style.textContent += `
      /* Minimal, monochrome Order Collection action shared by the website widget and Bot Studio live preview. */
      #zenix-chat-panel .zx-order-wrap {
        overflow:hidden;
        max-height:100px;
      }
      #zenix-chat-panel .zx-order-open {
        display:flex;
        align-items:center;
        justify-content:flex-start;
        gap:11px;
        width:100%;
        min-height:54px;
        padding:12px 15px;
        border:1px solid rgba(148,163,184,.25);
        border-radius:13px;
        background:rgba(148,163,184,.065);
        color:inherit;
        text-align:left;
        font-size:13px;
        font-weight:650;
        letter-spacing:0;
        box-shadow:0 2px 8px rgba(0,0,0,.07);
        transition:background .18s ease,border-color .18s ease,transform .18s ease,box-shadow .18s ease;
      }
      #zenix-chat-panel.dark .zx-order-open {
        background:#182232;
        border-color:#344256;
        color:#e7edf5;
        box-shadow:0 2px 9px rgba(0,0,0,.14);
      }
      #zenix-chat-panel.light .zx-order-open {
        background:#fff;
        border-color:#dce3ec;
        color:#273449;
        box-shadow:0 2px 8px rgba(30,41,59,.055);
      }
      #zenix-chat-panel .zx-order-open>svg {
        stroke:currentColor;
        opacity:.76;
      }
      #zenix-chat-panel .zx-order-open .zx-order-copy span {
        font-size:13px;
        font-weight:650;
      }
      #zenix-chat-panel .zx-order-open .zx-order-copy small {
        font-size:10.5px;
        font-weight:450;
        opacity:.62;
      }
      #zenix-chat-panel .zx-order-open:hover:not(:disabled) {
        transform:translateY(-1px);
        border-color:rgba(148,163,184,.48);
        background:rgba(148,163,184,.11);
        box-shadow:0 4px 12px rgba(0,0,0,.08);
      }
      #zenix-chat-panel .zx-order-open:disabled {
        opacity:.52;
        cursor:not-allowed;
        box-shadow:none;
      }
      #zenix-chat-panel .zx-order-wrap-dismissing {
        pointer-events:none;
        animation:zxOrderCardSlideAway .28s cubic-bezier(.22,.68,.25,1) forwards;
      }
      @keyframes zxOrderCardSlideAway {
        0% { opacity:1; transform:translateY(0); max-height:100px; padding-bottom:12px; }
        65% { opacity:.32; transform:translateY(17px); max-height:64px; }
        100% { opacity:0; transform:translateY(26px); max-height:0; padding-bottom:0; }
      }
      @media(prefers-reduced-motion:reduce) {
        #zenix-chat-panel .zx-order-wrap-dismissing { animation-duration:.01ms; }
        #zenix-chat-panel .zx-order-open { transition:none; }
      }
    `;


    style.textContent += `
      /* Refined monochrome Order Collection button; keeps the existing click/dismiss flow unchanged. */
      #zenix-chat-panel .zx-order-open {
        min-height:54px;
        padding:13px 16px;
        border-radius:14px;
        font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;
        font-size:14px;
        font-weight:650;
        letter-spacing:.12px;
        line-height:1.45;
        -webkit-font-smoothing:antialiased;
        box-shadow:0 2px 9px rgba(0,0,0,.08);
      }
      #zenix-chat-panel.dark .zx-order-open {
        background:linear-gradient(145deg,#1b2636,#151f2d);
        border:1px solid #465366;
        color:#f8fafc;
        box-shadow:0 3px 12px rgba(0,0,0,.2);
      }
      #zenix-chat-panel.light .zx-order-open {
        background:linear-gradient(145deg,#ffffff,#f7f8fa);
        border:1px solid #d5dbe3;
        color:#202938;
        box-shadow:0 3px 10px rgba(15,23,42,.055);
      }
      #zenix-chat-panel .zx-order-open .zx-order-copy span {
        font-size:14px;
        font-weight:700;
        letter-spacing:.12px;
        line-height:1.4;
      }
      #zenix-chat-panel .zx-order-open .zx-order-copy small {
        font-size:10.5px;
        font-weight:450;
        letter-spacing:.08px;
        opacity:.68;
      }
      #zenix-chat-panel.dark .zx-order-open>svg { color:#e2e8f0;stroke:#e2e8f0;opacity:.88; }
      #zenix-chat-panel.light .zx-order-open>svg { color:#475569;stroke:#475569;opacity:.82; }
      #zenix-chat-panel.dark .zx-order-open:hover:not(:disabled) {
        background:linear-gradient(145deg,#222f42,#192638);
        border-color:#64748b;
        box-shadow:0 5px 14px rgba(0,0,0,.24);
      }
      #zenix-chat-panel.light .zx-order-open:hover:not(:disabled) {
        background:linear-gradient(145deg,#fff,#f1f4f7);
        border-color:#b8c2ce;
        box-shadow:0 5px 13px rgba(15,23,42,.09);
      }
    `;
    document.head.appendChild(style);
    }
    const wrap = document.createElement("div");
    wrap.className = "zx-choices zx-order-payment-choices";
    wrap.style.cssText = "display:flex;flex-direction:column;gap:8px;margin:8px 0 12px";
    const choices = [["COD", lang === "si" ? "භාණ්ඩය ලැබුණු පසු මුදල් ගෙවන්න (Cash on Delivery)" : "Cash on Delivery (pay when goods arrive)"]];
    const bankReady = Array.isArray(orderBankAccounts) && orderBankAccounts.some(account => account && String(account.bank || "").trim() && String(account.account_name || "").trim() && String(account.account_number || "").trim());
    if (bankReady && fileStorageAvailable) choices.push(["Bank Transfer", "Bank Transfer"]);
    if (bankReady && !fileStorageAvailable) {
      pushOrderTurn("assistant", lang === "si"
        ? "දැනට File Storage සීමාව පිරී ඇති නිසා Bank Transfer Payment Slip එක ආරක්ෂිතව save කරන්න බැහැ. ඒ නිසා මේ වෙලාවේ Bank Transfer ලබාගත නොහැකියි. භාණ්ඩය ලැබුණු පසු මුදල් ගෙවීමේ Cash on Delivery ක්‍රමය පමණක් තෝරන්න."
        : "File storage is full, so we cannot securely save a Bank Transfer receipt right now. Bank Transfer is temporarily unavailable. Please choose Cash on Delivery and pay when the goods arrive.");
    }
    choices.forEach(([value,label]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "zx-payment-choice";
      btn.textContent = label;
      btn.addEventListener("click", () => {
        if (wrap.dataset.choiceLocked === "1") return;
        wrap.dataset.choiceLocked = "1";
        wrap.querySelectorAll("button").forEach(choice => { choice.disabled = true; });
        if (typeof wrap.animate === "function") {
          wrap.animate(
            [{ opacity: 1, transform: "translateY(0) scale(1)" }, { opacity: 0, transform: "translateY(-5px) scale(.985)" }],
            { duration: 180, easing: "ease-in", fill: "forwards" }
          );
        }
        window.setTimeout(() => {
          wrap.remove();
          chooseOrderPayment(value);
        }, 180);
      });
      wrap.appendChild(btn);
    });
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "zx-payment-choice zx-payment-cancel";
    cancelBtn.textContent = lang === "si" ? "Order eka cancel karanna" : "Cancel this order";
    cancelBtn.addEventListener("click", () => {
      if (!dismissChoiceGroup(cancelBtn)) return;
      window.setTimeout(cancelOrderConversation, 185);
    });
    wrap.appendChild(cancelBtn);
    ui.messagesEl.appendChild(wrap);
    ui.messagesEl.scrollTop = ui.messagesEl.scrollHeight;
  }

  function showOrderBankDetails() {
    if (!fileStorageAvailable) {
      pushOrderTurn("assistant", lang === "si"
        ? "File Storage පිරී ඇති නිසා Bank Transfer receipt එක save කළ නොහැකියි. කරුණාකර Cash on Delivery තෝරන්න."
        : "Bank Transfer is unavailable because file storage is full. Please choose Cash on Delivery.");
      showOrderPaymentChoices();
      return;
    }
    const accounts = Array.isArray(orderBankAccounts) ? orderBankAccounts : [];
    const lines = accounts.map(account => {
      if (!account || typeof account !== "object") return "";
      const labels = lang === "si"
        ? [["බැංකුව",account.bank],["ශාඛාව",account.branch],["ගිණුම් හිමියා",account.account_name],["ගිණුම් අංකය",account.account_number]]
        : [["Bank",account.bank],["Branch",account.branch],["Account Holder",account.account_name],["Account Number",account.account_number]];
      return labels.filter(([,v]) => String(v || "").trim()).map(([k,v]) => k + ": " + v).join("\n");
    }).filter(Boolean);
    const extraInstructions = String(orderBankInstructions || "").trim();
    const message = lang === "si"
      ? (lines.length ? "ඔබ Bank Transfer තෝරාගෙන තිබෙනවා. පහත Bank Details අනුව මුදල් transfer කරලා, Payment Proof එක Attach කරන්න. ඉන්පසු Order එක යවන්න.\n\nBank Details:\n" + lines.join("\n\n") + (extraInstructions ? "\n\nඅමතර උපදෙස්:\n" + extraInstructions : "") : "Bank account details දැනට සකස් කර නැහැ. කරුණාකර Business එක අමතන්න.")
      : (lines.length ? "You selected Bank Transfer. Transfer the payment using the Bank Details below, then attach your Payment Proof and submit the order.\n\nBank Details:\n" + lines.join("\n\n") + (extraInstructions ? "\n\nAdditional instructions:\n" + extraInstructions : "") : "Bank account details are not configured yet. Please contact the business.");
    pushOrderTurn("assistant", message);
    if (ui.messagesEl.lastElementChild) ui.messagesEl.lastElementChild.classList.add("zx-order-bank-account");
    if (!lines.length) { orderConversation = null; syncOrderWrapVisibility(); return; }
    const actionGroup = document.createElement("div");
    actionGroup.className = "zx-choices zx-order-payment-choices zx-bank-payment-actions";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "zx-payment-choice zx-proof-attach-action";
    btn.textContent = lang === "si" ? "📎 Payment Proof එක මෙතැනින් Attach කරලා යවන්න" : "📎 Attach Payment Proof and Send";
    btn.addEventListener("click", () => { if (ui.orderProof) ui.orderProof.click(); });
    actionGroup.appendChild(btn);
    const codBtn = document.createElement("button");
    codBtn.type = "button";
    codBtn.className = "zx-payment-choice";
    codBtn.textContent = lang === "si" ? "Cash on Delivery තෝරන්න" : "Switch to Cash on Delivery";
    codBtn.addEventListener("click", () => {
      if (!dismissChoiceGroup(codBtn)) return;
      window.setTimeout(() => chooseOrderPayment("COD"), 185);
    });
    actionGroup.appendChild(codBtn);
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "zx-payment-choice zx-payment-cancel";
    cancelBtn.textContent = lang === "si" ? "Order eka cancel karanna" : "Cancel this order";
    cancelBtn.addEventListener("click", () => {
      if (!dismissChoiceGroup(cancelBtn)) return;
      window.setTimeout(cancelOrderConversation, 185);
    });
    actionGroup.appendChild(cancelBtn);
    ui.messagesEl.appendChild(actionGroup);
    ui.messagesEl.scrollTop = ui.messagesEl.scrollHeight;
    orderConversation.step = "bank_receipt";
    saveLocalCache();
  }

  function chooseOrderPayment(method) {
    if (!orderConversation) return;
    if (method === "Bank Transfer" && !fileStorageAvailable) {
      pushOrderTurn("assistant", lang === "si"
        ? "දැනට File Storage සීමාව පිරී ඇති නිසා Bank Transfer කරන්න බැහැ. භාණ්ඩය ලැබුණු පසු මුදල් ගෙවීමට Cash on Delivery තෝරන්න."
        : "File storage is full. Bank Transfer is unavailable; please choose Cash on Delivery.");
      showOrderPaymentChoices();
      return;
    }
    if (method === "Bank Transfer" && !(Array.isArray(orderBankAccounts) && orderBankAccounts.some(account => account && String(account.bank || "").trim() && String(account.account_name || "").trim() && String(account.account_number || "").trim()))) {
      pushOrderTurn("assistant", lang === "si" ? "දැනට Bank Transfer පහසුකම සකස් කර නැහැ. Cash on Delivery තෝරන්න." : "Bank Transfer is not configured. Please choose Cash on Delivery.");
      showOrderPaymentChoices();
      return;
    }
    orderConversation.order.payment_method = method;
    if (!orderConversation.order.order_id) {
      orderConversation.order.order_id = "ORD-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8).toUpperCase();
    }
    saveLocalCache();
    pushOrderTurn("user", method);
    if (method === "COD") {
      const payload = { ...orderConversation.order };
      orderConversation.step = "order_submit_retry";
      saveLocalCache();
      pushOrderTurn("assistant", lang === "si" ? "හරි. ඔබ ලබාදුන් විස්තර අනුව Order එක යොමු කරනවා." : "Thank you. I’m submitting your order details now.");
      sendMessage(lang === "si" ? "කරුණාකර මගේ Order එක submit කරන්න." : "Please submit my order.", null, payload, null);
    } else {
      showOrderBankDetails();
    }
  }

  async function handleOrderConversationInput(value) {
    if (!orderConversation) return false;
    if (orderConversation.step === "repeat_customer_details" || orderConversation.step === "repeat_product_choice") {
      pushOrderTurn("assistant", lang === "si" ? "කරුණාකර ඉහළ ඇති විකල්ප දෙකෙන් එකක් තෝරන්න." : "Please choose one of the options above.");
      return true;
    }
    if (orderConversation.step === "item_confirm") {
      pushOrderTurn("assistant", lang === "si" ? "කරුණාකර Product එක තහවුරු කිරීමට ඉහළ ඇති Card එකෙන් තෝරන්න." : "Please confirm the product using the card above.");
      return true;
    }
    if (orderConversation.step === "bank_receipt") { pushOrderTurn("assistant", lang === "si" ? "Order එක ඉදිරියට කරගෙන යන්න ඉහළ තියෙන Payment Proof එක Attach කරන්න button එක භාවිතා කරන්න." : "Please use the Payment Proof button above to continue."); return true; }
    if (orderConversation.step === "bank_submit_retry" || orderConversation.step === "order_submit_retry") {
      const retryPayload = { ...orderConversation.order };
      orderConversation = null;
      sendMessage(lang === "si" ? "Payment Proof eka samaga mage Order eka submit karanna." : "Please submit my order with the uploaded Payment Proof.", null, retryPayload, null);
      return true;
    }
    const answer = String(value || "").trim();
    if (!answer) return true;
    if (/^(cancel|stop|අවලංගු|නවත්වන්න)$/i.test(answer)) { orderConversation = null; if (lastOrderRepeatButton && lastOrderRepeatButton.isConnected) lastOrderRepeatButton.disabled = false; syncOrderWrapVisibility(); pushOrderTurn("user", answer); pushOrderTurn("assistant", lang === "si" ? "Order එක අවලංගු කළා. අවශ්‍ය නම් පසුව නැවත ආරම්භ කරන්න." : "The order has been cancelled. You can start again whenever you are ready."); if (lastOrderRepeatButton && lastOrderRepeatButton.isConnected) ui.messagesEl.appendChild(lastOrderRepeatButton); return true; }
    const step = orderConversation.step;
    if (step === "payment") {
      const normalized = answer.toLowerCase();
      if (/cash|cod|delivery|අතට|ලැබුණු පසු/.test(normalized)) { chooseOrderPayment("COD"); return true; }
      if (/bank|transfer|බැංකු/.test(normalized)) { chooseOrderPayment("Bank Transfer"); return true; }
      pushOrderTurn("assistant", lang === "si" ? "Cash on Delivery හෝ Bank Transfer යන ක්‍රම දෙකෙන් එකක් තෝරන්න." : "Please choose Cash on Delivery or Bank Transfer.");
      showOrderPaymentChoices();
      return true;
    }
    if (step === "item") {
      const matches = findOrderProductMatches(answer);
      pushOrderTurn("user", answer);
      if (!matches.length) {
        pushOrderTurn("assistant", lang === "si"
          ? "ඔබ ඇතුළත් කළ නිෂ්පාදනයේ නම අපගේ තොග ලැයිස්තුවේ හමු වුණේ නැහැ. කරුණාකර නිවැරදි නිෂ්පාදන නම ඇතුළත් කරන්න. නැතිනම් පහත පෙන්වා ඇති නිෂ්පාදන අතරින් ඔබ අදහස් කළ නිෂ්පාදනය තෝරන්න."
          : "The product name you entered was not found in our stock list. Please enter the correct product name, or choose the product you meant from the suggestions below.");
        showProductMatchChoices([], { fallback: true });
        return true;
      }
      if (matches.length > 1) showProductMatchChoices(matches);
      else showProductConfirmationCard(matches[0]);
      return true;
    }
    if (step === "quantity") {
      const digits = answer.replace(/[\u0DE6-\u0DEF]/g, ch => String(ch.charCodeAt(0) - 3558));
      const words = {"එකක්":1,"එක":1,"දෙකක්":2,"දෙක":2,"තුනක්":3,"තුන":3,"හතරක්":4,"පහක්":5,"one":1,"two":2,"three":3};
      const qty = words[answer.toLowerCase()] || Number((digits.match(/\d+/) || [])[0]);
      if (!Number.isInteger(qty) || qty < 1 || qty > 999) {
        pushOrderTurn("assistant", lang === "si" ? "කරුණාකර 1 සිට 999 දක්වා නිවැරදි ප්‍රමාණයක් සඳහන් කරන්න." : "Please enter a quantity from 1 to 999.");
        return true;
      }
      const stockInfo = getOrderStockInfo(orderConversation.order.item) || {};
      const availableUnits = Number(stockInfo.quantity ?? stockInfo.stock ?? 0);
      if (availableUnits > 0 && qty > availableUnits) {
        pushOrderTurn("assistant", lang === "si"
          ? "කණගාටුයි. " + orderConversation.order.item + " දැනට units " + availableUnits + "ක් පමණයි තිබෙන්නේ. කරුණාකර එම ප්‍රමාණයට සමාන හෝ අඩු quantity එකක් දෙන්න."
          : "Sorry, only " + availableUnits + " units of " + orderConversation.order.item + " are currently available. Please enter that quantity or less.");
        return true;
      }
      if (orderConversation.order.stock_reservation_id) {
        try {
          await requestOrderStockReservation("resize", orderConversation.order.item, qty, orderConversation.order.stock_reservation_id);
        } catch (error) {
          pushOrderTurn("assistant", lang === "si"
            ? "කණගාටුයි. ඒ Quantity එකට ප්‍රමාණවත් Stock දැන් නැහැ. " + (error.message || "")
            : "Sorry, that quantity is no longer available. " + (error.message || ""));
          return true;
        }
      }
      orderConversation.order.quantity = qty;
    } else if (step === "phone") {
      const normalizedPhone = answer.replace(/[\u0DE6-\u0DEF]/g, ch => String(ch.charCodeAt(0) - 3558));
      const digits = normalizedPhone.replace(/[^0-9+]/g, "");
      if (digits.replace(/\D/g, "").length < 9) {
        pushOrderTurn("assistant", lang === "si" ? "කරුණාකර නිවැරදි දුරකථන අංකයක් දෙන්න." : "Please enter a valid phone number.");
        return true;
      }
      orderConversation.order.phone = answer;
    } else if (step === "email") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answer)) {
        pushOrderTurn("assistant", lang === "si" ? "කරුණාකර නිවැරදි Email address එකක් දෙන්න. Order එක සම්පූර්ණ කිරීමට එය අවශ්‍යයි." : "Please enter a valid email address. It is required to complete the order.");
        return true;
      }
      orderConversation.order.email = answer;
    } else {
      const keys = {item:"item",customer_name:"customer_name",customer_city:"customer_city",address:"address",postal_code:"postal_code"};
      if (keys[step]) orderConversation.order[keys[step]] = answer;
    }
    pushOrderTurn("user", answer);
    if (step === "email" && orderConversation.pendingDetectedProduct) {
      showProductConfirmationCard(orderConversation.pendingDetectedProduct);
      return true;
    }
    const next = {customer_name:"phone",phone:"email",email:"item",quantity:orderConversation.order.customer_city ? (orderConversation.order.address ? (orderConversation.order.postal_code ? "payment" : "postal_code") : "address") : "customer_city",customer_city:orderConversation.order.address ? (orderConversation.order.postal_code ? "payment" : "postal_code") : "address",address:orderConversation.order.postal_code ? "payment" : "postal_code",postal_code:"payment"};
    if (step === "quantity") {
      const info = getOrderStockInfo(orderConversation.order.item) || {};
      const unitPrice = parseOrderMoney(info.price_amount ?? info.price);
      const quantity = Math.max(1, Number(orderConversation.order.quantity || 1));
      const total = Math.round((unitPrice * quantity + Number.EPSILON) * 100) / 100;
      const unitPriceLabel = String(info.price ?? "").trim() || formatOrderMoney(unitPrice, info.price);
      const totalLabel = formatOrderMoney(total, info.price);
      pushOrderTurn("assistant", lang === "si"
        ? "ඔබ තෝරාගත් " + orderConversation.order.item + " — " + quantity.toLocaleString("en-LK") + " units. එක් Unit එකක මිල: " + unitPriceLabel + ". ඔබ ගෙවිය යුතු මුළු මුදල: " + totalLabel + "."
        : "Selected: " + orderConversation.order.item + " — " + quantity.toLocaleString("en-LK") + " units. Unit price: " + unitPriceLabel + ". Total payable: " + totalLabel + ".");
    }
    if (next[step]) askOrderStep(next[step]);
    return true;
  }

  function findRecentStockProduct() {
    const inventory = orderStockInventory && typeof orderStockInventory === "object" ? orderStockInventory : {};
    const productNames = Object.keys(inventory).filter(name => String(name || "").trim());
    if (!productNames.length) return "";
    const recentCustomerMessages = chatHistory
      .filter(message => message && message.role === "user")
      .slice(-30)
      .reverse()
      .map(message => String(message.content || ""));
    const normalize = value => String(value || "").toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
    for (const customerMessage of recentCustomerMessages) {
      const messageText = " " + normalize(customerMessage) + " ";
      if (messageText.trim().length < 2) continue;
      const exactMatches = productNames.filter(name => {
        const normalizedName = normalize(name);
        return normalizedName && messageText.includes(" " + normalizedName + " ");
      });
      if (exactMatches.length) {
        const longest = Math.max(...exactMatches.map(name => normalize(name).length));
        const best = exactMatches.filter(name => normalize(name).length === longest);
        return best.length === 1 ? best[0] : "";
      }
    }
    return "";
  }

  function showProductConfirmationCard(productName) {
    if (!ui.messagesEl || !orderConversation || !productName) return;
    orderConversation.step = "item_confirm";
    const card = document.createElement("div");
    card.className = "zx-product-confirm-card";
    const title = document.createElement("strong");
    title.textContent = lang === "si" ? "ඔයා තෝරාගත් Product එක මේකද?" : "Is this the product you selected?";
    const name = document.createElement("div");
    name.className = "zx-product-confirm-name";
    name.textContent = productName;
    const info = getOrderStockInfo(productName) || {};
    const details = document.createElement("p");
    const available = Number(info.quantity ?? info.stock ?? 0);
    const reservationAvailable = info.reservation_available !== false;
    const unitPrice = parseOrderMoney(info.price_amount ?? info.price);
    const unitPriceLabel = String(info.price ?? "").trim() || (unitPrice > 0 ? unitPrice.toLocaleString() : "");
    details.textContent = lang === "si"
      ? (reservationAvailable ? "දැනට Available Stock: " : "Google Sheet එකේ Physical Stock: ") + available.toLocaleString() + " units" + (unitPriceLabel ? " | එක් Unit එකක මිල: " + unitPriceLabel : "")
      : (reservationAvailable ? "Available stock: " : "Physical stock in Google Sheet: ") + available.toLocaleString() + " units" + (unitPriceLabel ? " | Unit price: " + unitPriceLabel : "");
    const note = document.createElement("p");
    note.textContent = reservationAvailable
      ? (lang === "si"
          ? "මේ නිෂ්පාදිතයම නම් Confirm කරන්න. වෙනත් එකක් නම් Change Product තෝරන්න."
          : "Confirm if this is correct, or choose Change Product.")
      : (lang === "si"
          ? "දැනට Stock Reservation සේවාව සම්බන්ධ විය නොහැකියි. Stock අගය Sheet එකෙන් පෙන්වයි, නමුත් Order එකක් තහවුරු කළ නොහැකියි."
          : "Stock reservation is temporarily unavailable. The Sheet quantity is shown, but an order cannot be confirmed right now.");
    const confirm = document.createElement("button");
    confirm.type = "button";
    confirm.className = "zx-payment-choice zx-product-confirm-primary";
    confirm.textContent = lang === "si" ? "ඔව්, මේ Product එකයි" : "Yes, confirm this product";
    confirm.disabled = !reservationAvailable;
    confirm.title = reservationAvailable ? "" : (lang === "si" ? "Stock Reservation සේවාව දැනට ලබාගත නොහැකියි" : "Stock reservation service is unavailable");
    confirm.addEventListener("click", async () => {
      if (!orderConversation || confirm.disabled) return;
      confirm.disabled = true;
      try {
        const reservation = await requestOrderStockReservation("reserve", productName, 1, "");
        if (!orderConversation) return;
        orderConversation.order.item = productName;
        orderConversation.order.stock_reservation_id = reservation.reservation_id;
        orderConversation.pendingDetectedProduct = "";
        saveLocalCache();
        if (!dismissChoiceGroup(confirm)) return;
        pushOrderTurn("user", productName);
        askOrderStep("quantity");
      } catch (error) {
        confirm.disabled = false;
        pushOrderTurn("assistant", lang === "si"
          ? "කණගාටුයි. මේ Product එකේ Stock එක දැන් Reserve කරන්න බැහැ. " + (error.message || "")
          : "Sorry, this product could not be reserved right now. " + (error.message || ""));
      }
    });
    const change = document.createElement("button");
    change.type = "button";
    change.className = "zx-payment-choice";
    change.textContent = lang === "si" ? "වෙනත් Product එකක් තෝරන්න" : "Choose another product";
    change.addEventListener("click", () => {
      if (!orderConversation || !dismissChoiceGroup(change)) return;
      orderConversation.pendingDetectedProduct = "";
      orderConversation.order.item = "";
      askOrderStep("item");
    });
    card.append(title,name,details,note,confirm,change);
    ui.messagesEl.appendChild(card);
    ui.messagesEl.scrollTop = ui.messagesEl.scrollHeight;
  }

  function showRepeatProductChoice() {
    if (!orderConversation || !ui.messagesEl) return;
    orderConversation.step = "repeat_product_choice";
    pushOrderTurn("assistant", lang === "si"
      ? "කලින් Order කළ Product එකම නැවත ගන්නවාද, නැත්නම් වෙනත් Product එකක් තෝරනවාද?"
      : "Would you like to order the same product as last time, or choose a different product?");
    const wrap = document.createElement("div");
    wrap.className = "zx-choices zx-order-payment-choices";
    wrap.style.cssText = "display:flex;flex-direction:column;gap:8px;margin:8px 0 12px";
    const same = document.createElement("button");
    same.type = "button"; same.className = "zx-payment-choice";
    same.textContent = lang === "si" ? "කලින් Product එකම නැවත Order කරන්න" : "Order the same product";
    same.addEventListener("click", () => {
      if (!dismissChoiceGroup(same)) return;
      orderConversation.order.item = String(orderConversation.pendingDetectedProduct || "");
      delete orderConversation.order.quantity;
      pushOrderTurn("user", same.textContent);
      showProductConfirmationCard(orderConversation.order.item);
    });
    const different = document.createElement("button");
    different.type = "button"; different.className = "zx-payment-choice";
    different.textContent = lang === "si" ? "වෙනත් Product එකක් තෝරන්න" : "Choose a different product";
    different.addEventListener("click", () => {
      if (!dismissChoiceGroup(different)) return;
      orderConversation.order.item = "";
      delete orderConversation.order.quantity;
      pushOrderTurn("user", different.textContent);
      askOrderStep("item");
    });
    wrap.append(same, different);
    ui.messagesEl.appendChild(wrap);
    ui.messagesEl.scrollTop = ui.messagesEl.scrollHeight;
    saveLocalCache();
  }

  function showRepeatCustomerChoice() {
    if (!orderConversation || !ui.messagesEl) return;
    orderConversation.step = "repeat_customer_details";
    pushOrderTurn("assistant", lang === "si"
      ? "කලින් Order එකේ ලබාදුන් නම, දුරකථන අංකය, Email සහ Delivery ලිපිනය ඇතුළු විස්තරම නැවත භාවිතා කරන්නද? නැත්නම් අලුත් විස්තර ලබාදෙන්නද?"
      : "Would you like to reuse the name, phone, email and delivery details from your previous order, or enter new customer details?");
    const wrap = document.createElement("div");
    wrap.className = "zx-choices zx-order-payment-choices";
    wrap.style.cssText = "display:flex;flex-direction:column;gap:8px;margin:8px 0 12px";
    const same = document.createElement("button");
    same.type = "button"; same.className = "zx-payment-choice";
    same.textContent = lang === "si" ? "ඔව්, කලින් විස්තරම භාවිතා කරන්න" : "Yes, use the same details";
    same.addEventListener("click", () => {
      if (!dismissChoiceGroup(same)) return;
      pushOrderTurn("user", same.textContent);
      showRepeatProductChoice();
    });
    const different = document.createElement("button");
    different.type = "button"; different.className = "zx-payment-choice";
    different.textContent = lang === "si" ? "නැහැ, අලුත් විස්තර ලබාදෙන්නම්" : "No, enter new details";
    different.addEventListener("click", () => {
      if (!dismissChoiceGroup(different)) return;
      pushOrderTurn("user", different.textContent);
      orderConversation.order = { quantity: 1 };
      orderConversation.pendingDetectedProduct = "";
      askOrderStep("customer_name");
    });
    wrap.append(same, different);
    ui.messagesEl.appendChild(wrap);
    ui.messagesEl.scrollTop = ui.messagesEl.scrollHeight;
    saveLocalCache();
  }

  function startOrderConversation(repeatPrevious = false) {
    if (!orderWorkflowEnabled || isBlockedByStatus || isSuspendedAccount || !aiCreditsAvailable) return;
    if (ui.orderForm) ui.orderForm.hidden = true;
    clearAttachment();
    if (ui.orderProof) ui.orderProof.value = "";
    if (repeatPrevious && lastCompletedOrder && !repeatOrderExpired) {
      const previous = lastCompletedOrder;
      const repeatedOrder = {
        customer_name: String(previous.customer_name || ""),
        phone: String(previous.phone || ""),
        email: String(previous.email || ""),
        customer_city: String(previous.customer_city || ""),
        address: String(previous.address || previous.delivery_address || ""),
        postal_code: String(previous.postal_code || ""),
      };
      orderConversation = {
        step: "repeat_customer_details",
        order: repeatedOrder,
        pendingDetectedProduct: String(previous.item || ""),
      };
      syncOrderWrapVisibility();
      showRepeatCustomerChoice();
      return;
    }
    const canReuseTemporaryDetails = !orderDetailsExpired;
    const detectedProduct = canReuseTemporaryDetails ? findRecentStockProduct() : "";
    const previousName = canReuseTemporaryDetails ? findPreviousAnswer(/name|full name|නම/i) : "";
    const previousPhone = canReuseTemporaryDetails ? findPreviousAnswer(/phone|contact|දුරකථන|අංකය/i) : "";
    const previousEmail = canReuseTemporaryDetails ? findPreviousAnswer(/email|ඊමේල්/i) : "";
    const previousCity = canReuseTemporaryDetails ? findPreviousAnswer(/city|town|නගරය/i) : "";
    const previousAddress = canReuseTemporaryDetails ? findPreviousAnswer(/address|ලිපිනය/i) : "";
    const previousPostal = canReuseTemporaryDetails ? findPreviousAnswer(/postal|zip|තැපැල් කේතය/i) : "";
    orderDetailsExpired = false;
    const order = { quantity: 1 };
    if (previousName && previousName.length > 1) order.customer_name = previousName;
    if (previousPhone && previousPhone.replace(/\D/g, "").length >= 9) order.phone = previousPhone;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(previousEmail)) order.email = previousEmail;
    if (previousCity) order.customer_city = previousCity;
    if (previousAddress) order.address = previousAddress;
    if (previousPostal) order.postal_code = previousPostal;
    orderConversation = { step: "", order, pendingDetectedProduct: detectedProduct || "" };
    syncOrderWrapVisibility();
    const firstMissing = !order.customer_name ? "customer_name" : !order.phone ? "phone" : !order.email ? "email" : "item";
    if (firstMissing === "item" && detectedProduct) showProductConfirmationCard(detectedProduct);
    else askOrderStep(firstMissing);
  }

  function renderAllMessages() {
    if (!ui.messagesEl) return;
    ui.messagesEl.innerHTML = "";
    const i18n = getI18N();
    const t = i18n[lang] || i18n.si;
    if (isSuspendedAccount) {
      appendBubble("bot", t.suspendedMsg);
      return;
    }
    if (!chatHistory.length) {
      const welcomeSource = lang === "en"
        ? (appearance.welcomeMsgEn || appearance.welcomeMsg || t.welcome)
        : (appearance.welcomeMsg || t.welcome);
      appendBubble("bot", String(welcomeSource).replace(/\\{business_name\\}/gi, clientName).replace(/Zenix AI/gi, clientName || "our team"));
    } else {
      chatHistory.forEach((m) => appendBubble(m.role, m.content));
    }
    lastOrderRepeatButton = null;
    if (lastCompletedOrder && !repeatOrderExpired) appendRepeatOrderButton();
  }

  function resetConversation() {
    orderConversation = null;
    lastCompletedOrder = null;
    lastOrderRepeatButton = null;
    orderDetailsExpired = false;
    repeatOrderExpired = false;
    lastActivityAt = Date.now();
    sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    chatHistory = [];
    draftText = "";
    draftCaret = 0;
    if (ui && ui.input) ui.input.value = "";
    clearAttachment();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    renderAllMessages();
    syncOrderWrapVisibility();
  }

  async function sendMessage(text, quickAction, orderPayload = null, fileOverride = null) {
    if (isBlockedByStatus || isSuspendedAccount) return;
    const rawText = (text || "").trim();
    if (!orderPayload && orderConversation && await handleOrderConversationInput(rawText)) { if (ui.input) ui.input.value = ""; return; }
    const combined = rawText;
    const fileToUpload = fileOverride || attachedFile;
    const outgoingOrder = orderPayload && typeof orderPayload === "object" ? { ...orderPayload } : null;
    if ((!combined && !fileToUpload) || isSending) return;

    isSending = true;
    applyTexts();
    ui.input.value = "";
    draftText = "";
    draftCaret = 0;
    clearAttachment();

    appendBubble("user", combined);
    const historySnapshot = chatHistory.slice(-8);
    const responseLanguage = outgoingOrder
      ? detectConversationLanguage(
          chatHistory.slice(-30).concat([{ role: "user", content: combined }]),
          lang
        )
      : lang;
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
        fd.append("purpose", outgoingOrder ? "payment_proof" : "attachment");
        fd.append("file", fileToUpload);
        const uploadController = new AbortController();
        const uploadTimeout = setTimeout(() => uploadController.abort(), 105000);
        let upRes;
        try {
          upRes = await fetch(`${API_BASE}/api/customer/upload`, {
            method: "POST",
            body: fd,
            signal: uploadController.signal,
          });
        } catch (uploadError) {
          if (uploadError && uploadError.name === "AbortError") {
            throw new Error(lang === "si"
              ? "Payment Proof upload එකට වැඩි වේලාවක් ගතවුණා. ඔබගේ Order details ආරක්ෂිතයි. නැවත උත්සාහ කරන්න."
              : "The Payment Proof upload timed out. Your order details are preserved. Please try again.");
          }
          throw uploadError;
        } finally {
          clearTimeout(uploadTimeout);
        }
        const upData = await upRes.json().catch(() => ({}));
        if (!upRes.ok || !upData.upload) throw new Error(upData.detail || "File upload failed");
        uploaded = upData.upload;
        if (outgoingOrder) {
          outgoingOrder.payment_proof=uploaded.upload_id;
          outgoingOrder.payment_proof_upload_id=uploaded.upload_id;
          outgoingOrder.payment_proof_name=uploaded.file_name;
          if (orderConversation && orderConversation.order && orderConversation.order.order_id === outgoingOrder.order_id) {
            orderConversation.order.payment_proof = uploaded.upload_id;
            orderConversation.order.payment_proof_upload_id = uploaded.upload_id;
            orderConversation.order.payment_proof_name = uploaded.file_name;
            saveLocalCache();
          }
        }
      }
      const finalMessage = [combined, uploaded ? `Customer attached file: ${uploaded.file_name}. Secure file reference: ${uploaded.upload_id}` : ""].filter(Boolean).join("\n");
      const chatController = new AbortController();
      const chatTimeout = setTimeout(() => chatController.abort(), 26000);
      let res;
      try {
        res = await fetch(`${API_BASE}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client_id: CLIENT_ID,
            session_id: sessionId,
            message: finalMessage,
            history: historySnapshot,
            language: responseLanguage,
            quick_action: quickAction || null,
            quick_action_label: quickAction === "card" ? rawText : null,
            order: outgoingOrder,
          }),
          signal: chatController.signal,
        });
      } finally {
        clearTimeout(chatTimeout);
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Order submission failed");
      if (outgoingOrder) { orderConversation = null; syncOrderWrapVisibility(); }
      if (data && data.order && data.order.order_id) {
        lastCompletedOrder = { ...data.order };
        repeatOrderExpired = false;
        syncOrderWrapVisibility();
      }
      setTyping(false);

      if (data && (data.suspended || data.reason === "suspended")) {
        isSuspendedAccount = true;
        isBlockedByStatus = true;
      } else if (data && data.reason === "no_ai_credits") {
        aiCreditsAvailable = false;
      } else if (data && (data.ai_credits_usd !== undefined || data.ai_credits !== undefined)) {
        aiCreditsAvailable = Number(data.ai_credits_usd ?? data.ai_credits) > 0;
      } else if (data && data.maintenance_mode) {
        isBlockedByStatus = true;
      }

      let reply =
        data && typeof data.reply === "string" && data.reply.trim()
          ? cleanDisplayText(data.reply.trim())
          : t.errNet;
      if (uploaded) {
        const orderWasSaved = Boolean(outgoingOrder && data && data.order && data.order.order_id);
        const uploadNotice = responseLanguage === "si"
          ? (orderWasSaved
              ? `ස්තූතියි! Payment Proof එක සාර්ථකව ලැබුණා. ඔබගේ Order එකත් යොමු කර තිබෙනවා.\\n`
              : `Payment Proof එක සාර්ථකව upload වුණා: ${uploaded.file_name}.\\n`)
          : (orderWasSaved
              ? "Thank you! Your Payment Proof was received successfully and your order was submitted.\\n"
              : `Payment Proof uploaded successfully: ${uploaded.file_name}.\\n`);
        reply = uploadNotice + reply;
      }

      if (data && data.order && data.order.order_id) {
        const savedOrder = data.order || {};
        const submittedOrder = outgoingOrder || {};
        const customerPhone = String(savedOrder.phone || submittedOrder.phone || "").trim();
        const customerEmail = String(savedOrder.email || submittedOrder.email || "").trim();
        reply += `\n\nOrder ID: ${data.order.order_id}`;
        if (customerPhone) reply += `\nPhone: ${customerPhone}`;
        if (customerEmail) reply += `\nEmail: ${customerEmail}`;
        reply += responseLanguage === "si"
          ? "\nOrder updates ඔබ ලබාදුන් Email address එකට එවනු ලැබේ. කරුණාකර ඔබගේ Email inbox එක පරීක්ෂා කරන්න."
          : "\nFurther order updates will be sent to your email address. Please check your inbox.";
      }

      appendBubble("bot", reply);
      if (data && data.order && data.order.order_id && orderWorkflowEnabled && ui.messagesEl) {
        appendRepeatOrderButton(true);
      }
      chatHistory.push({ role: "assistant", content: reply });
      saveLocalCache();
    } catch (error) {
      setTyping(false);
      if (outgoingOrder) {
        const isBankTransfer = String(outgoingOrder.payment_method || "").toLowerCase().includes("bank");
        const proofAlreadyUploaded = Boolean(outgoingOrder.payment_proof_upload_id || outgoingOrder.payment_proof);
        orderConversation = {
          step: isBankTransfer ? (proofAlreadyUploaded ? "bank_submit_retry" : "bank_receipt") : "order_submit_retry",
          order: outgoingOrder
        };
        const duplicateProof = /already been uploaded|already been used|receipt has already/i.test(String(error && error.message || ""));
        ui.messagesEl.querySelectorAll(".zx-payment-recovery-message,.zx-payment-recovery").forEach(el => el.remove());
        const storageFull = /file storage is full/i.test(String(error && error.message || ""));
        const creditsExhausted = /AI credits are exhausted/i.test(String(error && error.message || ""));
        if (creditsExhausted) aiCreditsAvailable = false;
        if (storageFull) fileStorageAvailable = false;
        const recoveryText = duplicateProof
          ? (lang === "si"
              ? "මෙම Payment Proof file එක මීට පෙර upload කරලා තියෙනවා. එකම receipt එක නැවත භාවිතා කළ නොහැකියි. මෙම ගෙවීමට අලුත් receipt එකක් තිබේ නම් එය තෝරන්න, නැතිනම් Cash on Delivery තෝරන්න."
              : "This exact payment receipt has already been uploaded and cannot be reused. Select a new receipt for this payment, or choose Cash on Delivery.")
          : creditsExhausted
          ? (lang === "si"
              ? "AI Credits අවසන් වී ඇති නිසා අලුත් Order එකක් භාරගත නොහැකියි. කරුණාකර Credits නැවත එකතු කරන තුරු රැඳී සිටින්න හෝ ව්‍යාපාරිකයා අමතන්න."
              : "AI credits are exhausted, so new orders cannot be accepted right now. Please wait until credits are added or contact the business.")
          : storageFull
          ? (lang === "si"
              ? "File Storage සීමාව පිරී ඇති නිසා Bank Transfer Payment Slip එක save කරන්න බැහැ. මේ වෙලාවේ Bank Transfer භාවිතා කළ නොහැකියි. පහත button එකෙන් Cash on Delivery තෝරන්න. භාණ්ඩය ලැබුණු පසු මුදල් ගෙවිය හැකියි."
              : "File storage is full, so the Bank Transfer receipt cannot be saved. Bank Transfer is unavailable right now. Choose Cash on Delivery below and pay when the goods arrive.")
          : isBankTransfer
            ? (proofAlreadyUploaded
                ? (lang === "si" ? "Payment Proof එක upload වුණා. නමුත් Order එක save කිරීම තහවුරු කරගන්න බැරි වුණා. Order details ආරක්ෂිතව තබාගෙන තියෙනවා. පහත button එක ඔබලා නැවත උත්සාහ කරන්න." : "The Payment Proof was uploaded, but the order save could not be confirmed. Your order details are preserved. Retry below.")
                : (lang === "si" ? "Payment Proof එක upload කරන්න බැරි වුණා. ඔබගේ Order details ආරක්ෂිතව තබාගෙන තියෙනවා. නැවත Payment Proof එක Attach කරන්න." : "The Payment Proof upload failed. Your order details are preserved. Attach the proof again to retry."))
            : (lang === "si" ? "Network ගැටලුවක් නිසා Order එක save කිරීම තහවුරු කරගන්න බැරි වුණා. ඔබගේ විස්තර මකා නැහැ. පහත button එක ඔබලා එම Order එකම නැවත යවන්න." : "A network issue prevented confirmation that your order was saved. Your details are preserved. Retry the same order below.");
        pushOrderTurn("assistant", recoveryText);
        if (ui.messagesEl.lastElementChild) ui.messagesEl.lastElementChild.classList.add("zx-payment-recovery-message");
        if (ui.orderProof) ui.orderProof.value = "";
        const retryBtn = document.createElement("button");
        retryBtn.type = "button";
        retryBtn.className = "zx-payment-choice zx-payment-recovery";
        if (duplicateProof) {
          retryBtn.textContent = lang === "si" ? "Cash on Delivery තෝරන්න" : "Choose Cash on Delivery";
          retryBtn.addEventListener("click", () => chooseOrderPayment("COD"));
          ui.messagesEl.appendChild(retryBtn);
        } else if (storageFull) {
          retryBtn.textContent = lang === "si" ? "Cash on Delivery තෝරන්න" : "Choose Cash on Delivery";
          retryBtn.addEventListener("click", () => chooseOrderPayment("COD"));
          ui.messagesEl.appendChild(retryBtn);
        } else if (!creditsExhausted && isBankTransfer && !proofAlreadyUploaded) {
          retryBtn.textContent = lang === "si" ? "📎 Payment Proof එක නැවත Attach කරන්න" : "📎 Attach Payment Proof again";
          retryBtn.addEventListener("click", () => { if (ui.orderProof) ui.orderProof.click(); });
          ui.messagesEl.appendChild(retryBtn);
        } else if (!creditsExhausted) {
          retryBtn.textContent = lang === "si" ? "Order එක නැවත Submit කරන්න" : "Retry order submission";
          retryBtn.addEventListener("click", () => {
            const retryPayload = { ...orderConversation.order };
            const retryText = isBankTransfer
              ? "Payment Proof eka samaga mage Order eka submit karanna."
              : "Please submit my order again.";
            sendMessage(retryText, null, retryPayload, null);
          });
          ui.messagesEl.appendChild(retryBtn);
        }
        ui.messagesEl.scrollTop = ui.messagesEl.scrollHeight;
      } else {
        appendBubble("bot", t.errNet);
        chatHistory.push({ role: "assistant", content: t.errNet });
      }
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
      orderWorkflowEnabled = Boolean(st && st.order_workflow_enabled === true);
      aiCreditsAvailable = st && typeof st.ai_credits_available === "boolean"
        ? st.ai_credits_available
        : Number(st && (st.ai_credits_usd ?? st.ai_credits) || 0) > 0;
      fileStorageAvailable = st && typeof st.file_storage_available === "boolean"
        ? st.file_storage_available
        : Number(st && st.file_storage_limit_mb || 0) > Number(st && st.file_storage_mb || 0);
      stockDeductionEnabled = !(st && st.stock_deduction_enabled === false);
      orderBankAccounts = st && Array.isArray(st.bank_accounts) ? st.bank_accounts : [];
      orderBankInstructions = st && typeof st.bank_details === "string" ? st.bank_details : "";
      orderStockInventory = st && st.stock_inventory && typeof st.stock_inventory === "object" ? st.stock_inventory : {};
      if (st && st.appearance && typeof st.appearance === "object") {
        appearance = IS_PREVIEW_MODE && pendingPreviewAppearance
          ? { ...st.appearance, ...pendingPreviewAppearance }
          : st.appearance;
        applyAppearance();
      }
      isSuspendedAccount = Boolean(st && (st.suspended || st.reason === "suspended"));
      if (st && (st.maintenance_mode || st.reason === "limit_reached")) {
        isBlockedByStatus = true;
        if (!chatHistory.length && st.message) {
          chatHistory.push({
            role: "assistant",
            content: cleanDisplayText(String(st.message)),
          });
          renderAllMessages();
        }
      } else if (st && st.reason === "no_ai_credits") {
        isBlockedByStatus = false;
        aiCreditsAvailable = false;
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
      widgetStatusLoaded = true;
      if (IS_PREVIEW_MODE && pendingPreviewAppearance) applyPreviewAppearance(pendingPreviewAppearance);
      saveLocalCache();
    } catch (_) {
      widgetStatusLoaded = true;
      if (IS_PREVIEW_MODE && pendingPreviewAppearance) applyPreviewAppearance(pendingPreviewAppearance);
    }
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
    if (ui.input) {
      if (draftText) {
        ui.input.value = draftText;
        const savedCaret = Math.max(0, Math.min(draftText.length, draftCaret));
        try { ui.input.setSelectionRange(savedCaret, savedCaret); } catch (_) {}
      }
      const saveDraft = () => {
        draftText = ui.input.value || "";
        updateComposerControls();
        draftCaret = Number.isInteger(ui.input.selectionStart) ? ui.input.selectionStart : draftText.length;
        saveLocalCache();
      };
      ui.input.addEventListener("input", saveDraft);
      ui.input.addEventListener("keyup", saveDraft);
      ui.input.addEventListener("click", saveDraft);
      ui.input.addEventListener("select", saveDraft);
    }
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
      // Recompute pattern contrast after switching theme without changing saved colours.
      applyAppearance();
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
      updateComposerControls();
    });

    ui.attachClear.addEventListener("click", () => {
      clearAttachment();
    });

    if (ui.orderOpen) {
      ui.orderOpen.addEventListener("click", () => {
        const label = lang === "si" ? "ඇණවුමක් ලබාදෙන්න" : "Place an order";
        if (orderConversation || ui.orderOpen.disabled) return;
        const orderWrap = ui.orderWrap;
        if (orderWrap) {
          orderWrap.classList.remove("zx-order-wrap-dismissing");
          void orderWrap.offsetWidth;
          orderWrap.classList.add("zx-order-wrap-dismissing");
        }
        ui.orderOpen.disabled = true;
        window.setTimeout(() => {
          if (orderWrap) orderWrap.classList.remove("zx-order-wrap-dismissing");
          pushOrderTurn("user", label);
          startOrderConversation(false);
        }, 280);
      });
      if (ui.orderCancel) ui.orderCancel.addEventListener("click", () => { orderConversation = null; if (ui.orderForm) ui.orderForm.hidden = true; syncOrderWrapVisibility(); saveLocalCache(); });
      const proofPick = ui.panel.querySelector("[data-zx-proof-pick]");
      if (proofPick && ui.orderProof) proofPick.addEventListener("click", () => ui.orderProof.click());
      if (ui.orderProof) ui.orderProof.addEventListener("change", () => {
        const file = ui.orderProof.files && ui.orderProof.files[0];
        if (!file) return;
        if (file.size > 5 * 1024 * 1024 || !/^(application\/pdf|image\/jpeg|image\/png)$/.test(file.type)) {
          alert(lang === "si" ? "PDF, JPG හෝ PNG receipt එකක් (5 MB හෝ ඊට අඩු) තෝරන්න." : "Choose a PDF, JPG or PNG receipt (5 MB or smaller).");
          ui.orderProof.value = "";
          return;
        }
        if (orderConversation && orderConversation.step === "bank_receipt") {
          const proofActions = ui.messagesEl && ui.messagesEl.querySelector(".zx-bank-payment-actions");
          if (proofActions) dismissChoiceGroup(proofActions.querySelector("button"));
          const payload = { ...orderConversation.order };
          orderConversation = null;
          pushOrderTurn("user", (lang === "si" ? "Payment Proof එක Attach කළා: " : "Attached Payment Proof: ") + file.name);
          pushOrderTurn("assistant", lang === "si" ? "Payment Proof එක යොමු කරලා Order එක submit කරනවා." : "I’m submitting your Payment Proof and order now.");
          sendMessage(lang === "si" ? "කරුණාකර මගේ Bank Transfer Order එක submit කරන්න." : "Please submit my bank transfer order.", null, payload, file);
        }
      });
    }
    ui.c1Btn.addEventListener("click", () => {
      const label = getQuickCardLabel("services");
      sendMessage(label, "card");
    });
    if (ui.c2Btn) ui.c2Btn.addEventListener("click", () => {
      const label = getQuickCardLabel("products");
      sendMessage(label, "card");
    });
    if (ui.c3Btn) ui.c3Btn.addEventListener("click", () => {
      const label = getQuickCardLabel("custom");
      sendMessage(label, "card");
    });

    let speechRecognition = null;
    let voiceInputActive = false;
    let voiceSessionBase = "";
    let voiceInsertStart = 0;
    let voiceInsertEnd = 0;
    let voiceFinalTranscript = "";
    let voiceInterimTranscript = "";
    let applyingVoiceText = false;
    let pendingVoiceSend = false;
    const setVoiceVisual = (active) => {
      if (ui.input) { ui.input.disabled = !!active; ui.input.style.display = active ? "none" : ""; }
      if (ui.waveEl) ui.waveEl.hidden = !active;
      if (ui.micBtn) {
        ui.micBtn.style.color = active ? "#dc2626" : "";
        ui.micBtn.title = active ? (lang === "si" ? "අහගෙන සිටී… නවත්වන්න" : "Listening… tap to stop") : "Voice input";
      }
    };
    if (ui.micBtn) {
      ui.micBtn.addEventListener("click", () => {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
          appendBubble("bot", lang === "si" ? "මෙම browser එකේ voice input සහාය නැහැ. Chrome භාවිතා කරන්න හෝ message එක type කරන්න." : "Voice input is not supported in this browser. Please use Chrome or type your message.");
          return;
        }
        if (voiceInputActive) {
          voiceInputActive = false;
          if (speechRecognition) { try { speechRecognition.stop(); } catch (_) {} }
          else setVoiceVisual(false);
          return;
        }
        voiceInputActive = true;
        voiceSessionBase = ui.input.value || "";
        voiceInsertStart = Number.isInteger(ui.input.selectionStart) ? ui.input.selectionStart : voiceSessionBase.length;
        voiceInsertEnd = Number.isInteger(ui.input.selectionEnd) ? ui.input.selectionEnd : voiceInsertStart;
        voiceFinalTranscript = "";
        voiceInterimTranscript = "";
        setVoiceVisual(true);
        const renderVoiceDraft = () => {
          const inserted = voiceFinalTranscript + voiceInterimTranscript;
          const before = voiceSessionBase.slice(0, voiceInsertStart);
          const after = voiceSessionBase.slice(voiceInsertEnd);
          applyingVoiceText = true;
          ui.input.value = before + inserted + after;
          updateComposerControls();
          const caret = before.length + inserted.length;
          try { ui.input.setSelectionRange(caret, caret); } catch (_) {}
          applyingVoiceText = false;
          draftText = ui.input.value || "";
          draftCaret = caret;
          saveLocalCache();
        };
        const runRecognition = () => {
          if (!voiceInputActive) return;
          const recognition = new SpeechRecognition();
          speechRecognition = recognition;
          recognition.lang = lang === "en" ? "en-US" : "si-LK";
          recognition.interimResults = true;
          recognition.continuous = true;
          recognition.onresult = (event) => {
            let interim = "";
            for (let i = event.resultIndex; i < event.results.length; i++) {
              const transcript = event.results[i][0] && event.results[i][0].transcript || "";
              if (event.results[i].isFinal) voiceFinalTranscript += transcript + " "; else interim += transcript;
            }
            voiceInterimTranscript = interim;
            renderVoiceDraft();
          };
          recognition.onerror = (event) => {
            if (event.error === "not-allowed" || event.error === "service-not-allowed") {
              voiceInputActive = false;
              pendingVoiceSend = false;
              setVoiceVisual(false);
              appendBubble("bot", lang === "si" ? "Microphone permission ලබාදී නැහැ. Browser microphone permission පරීක්ෂා කරන්න." : "Microphone permission was denied. Check browser microphone permission.");
            }
          };
          recognition.onend = () => {
            if (speechRecognition === recognition) speechRecognition = null;
            if (voiceInputActive) { setTimeout(runRecognition, 250); return; }
            voiceInterimTranscript = "";
            renderVoiceDraft();
            setVoiceVisual(false);
            const caret = Math.min(ui.input.value.length, voiceInsertStart + voiceFinalTranscript.length);
            try { ui.input.setSelectionRange(caret, caret); } catch (_) {}
            draftText = ui.input.value || ""; draftCaret = caret; saveLocalCache();
            if (pendingVoiceSend) {
              pendingVoiceSend = false;
              sendMessage(ui.input.value);
            } else if (ui.input) ui.input.focus();
          };
          try { recognition.start(); } catch (_) { if (voiceInputActive) setTimeout(runRecognition, 500); }
        };
        runRecognition();
      });
    }

    ui.form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (voiceInputActive) {
        pendingVoiceSend = true;
        voiceInputActive = false;
        if (speechRecognition) { try { speechRecognition.stop(); } catch (_) {} }
        else { pendingVoiceSend = false; setVoiceVisual(false); sendMessage(ui.input.value); }
        return;
      }
      sendMessage(ui.input.value);
    });

    // Keep the mobile header stationary while the message list scrolls.
  }


  function applyPreviewAppearance(nextAppearance) {
    if (!IS_PREVIEW_MODE || !nextAppearance || typeof nextAppearance !== "object") return;
    if (typeof nextAppearance.showAttachmentButton === "boolean") widgetOptions.show_attachment_button = nextAppearance.showAttachmentButton;
    if (typeof nextAppearance.showLanguageSwitcher === "boolean") widgetOptions.show_language_switcher = nextAppearance.showLanguageSwitcher;
    if (typeof nextAppearance.showThemeToggle === "boolean") widgetOptions.show_theme_toggle = nextAppearance.showThemeToggle;
    if (typeof nextAppearance.showRefreshButton === "boolean") widgetOptions.show_refresh_button = nextAppearance.showRefreshButton;
    if (typeof nextAppearance.showMicrophoneButton === "boolean") widgetOptions.show_microphone_button = nextAppearance.showMicrophoneButton;
    if (typeof nextAppearance.showChoiceCards === "boolean") widgetOptions.show_choice_cards = nextAppearance.showChoiceCards;
    if (Number.isFinite(Number(nextAppearance.quickCardCount))) {
      widgetOptions.quick_card_count = Math.max(0, Math.min(3, Number(nextAppearance.quickCardCount)));
    }
    if (typeof nextAppearance.hideBranding === "boolean") widgetOptions.hide_branding = nextAppearance.hideBranding;
    appearance = { ...appearance, ...nextAppearance };
    appliedPreferredTheme = false;
    applyTexts();
    applyAppearance();
  }

  window.addEventListener("message", (event) => {
    if (!IS_PREVIEW_MODE || event.source !== window.parent || event.origin !== window.location.origin) return;
    const message = event.data;
    if (!message || message.type !== "ZENIX_PREVIEW_APPEARANCE" || !message.appearance) return;
    pendingPreviewAppearance = message.appearance;
    if (widgetStatusLoaded) applyPreviewAppearance(pendingPreviewAppearance);
  });

  function restoreOrderRecoveryControls() {
    if (!orderConversation || !ui.messagesEl) return;
    if (ui.orderWrap) ui.orderWrap.hidden = false;
    if (orderConversation.step === "bank_receipt") {
      const attachBtn = document.createElement("button");
      attachBtn.type = "button";
      attachBtn.className = "zx-payment-choice zx-proof-attach-action";
      attachBtn.textContent = lang === "si" ? "📎 Payment Proof එක නැවත Attach කරන්න" : "📎 Attach Payment Proof";
      attachBtn.addEventListener("click", () => { if (ui.orderProof) ui.orderProof.click(); });
      ui.messagesEl.appendChild(attachBtn);
    } else if (orderConversation.step === "bank_submit_retry" || orderConversation.step === "order_submit_retry") {
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "zx-payment-choice zx-payment-recovery";
      retryBtn.textContent = lang === "si" ? "Order එක නැවත Submit කරන්න" : "Retry order submission";
      retryBtn.addEventListener("click", () => {
        const retryPayload = { ...orderConversation.order };
        const isBank = String(retryPayload.payment_method || "").toLowerCase().includes("bank");
        sendMessage(isBank ? "Payment Proof eka samaga mage Order eka submit karanna." : "Please submit my order again.", null, retryPayload, null);
      });
      ui.messagesEl.appendChild(retryBtn);
    }
    syncOrderWrapVisibility();
    ui.messagesEl.scrollTop = ui.messagesEl.scrollHeight;
  }

  function init() {
    loadLocalCache();
    buildUI();
    if (ui && ui.panel) {
      ["pointerdown", "keydown", "input", "change"].forEach((eventName) => {
        ui.panel.addEventListener(eventName, markUserActivity, true);
      });
    }
    if (ui && ui.fab) ui.fab.addEventListener("click", markUserActivity, true);
    window.setInterval(expireInactiveSession, 15000);
    renderAllMessages();
    restoreOrderRecoveryControls();
    if (IS_PREVIEW_MODE) {
      window.addEventListener("message", (event) => {
        if (event.source !== window.parent || !event.data) return;
        if (event.data.type === "ZENIX_PREVIEW_RESET_CHAT") {
          resetConversation();
        }
      });
    }
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "ZENIX_PREVIEW_WIDGET_READY" }, "*");
    }
    checkWidgetStatus().then(() => restore15MinIpHistory());
    // Keep customer-facing appearance and service status fresh after dashboard publishes changes.
    window.setInterval(() => { checkWidgetStatus(); }, 20000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
