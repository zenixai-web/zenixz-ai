const ACCOUNTS_KEY = "zenix_client_records_v5";
    const SESSION_PASS_KEY = "zenix_auth_pass";
    const LAST_ID_KEY = "zenix_last_username_hint";
    const LAST_EMAIL_KEY = "zenix_last_email_hint";

    const OTP_CONFIG = {
      API_BASE_URL: (() => {
        const host = window.location.hostname.toLowerCase();
        if (host === "test-api.zenixai.online") {
          return window.location.origin;
        }
        if (host === "zenixai.online" || host.endsWith(".zenixai.online")) {
          return "https://zenixz-ai-1.onrender.com";
        }
        if (host === "test-complaints.onrender.com") {
          return window.location.origin;
        }
        if (host === "zenixz-ai-1.onrender.com") {
          return window.location.origin;
        }
        if (host === "localhost" || host === "127.0.0.1") {
          return window.location.port === "8000" ? window.location.origin : "http://127.0.0.1:8000";
        }
        return "https://zenixz-ai-1.onrender.com";
      })()
    };

    const ALLOWED_BR_PREFIXES = ["BR", "PV", "NR"];
    const BR_REGEX = new RegExp(`^(${ALLOWED_BR_PREFIXES.join("|")})[-\\s]?\\d{4,10}$`, "i");
    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

    (function adaptToDevice() {
      const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      const saveData = Boolean(conn && conn.saveData);
      const lowCores = typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 2;
      const lowMem = typeof navigator.deviceMemory === "number" && navigator.deviceMemory <= 2;
      const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (saveData || lowCores || lowMem || reduced) {
        document.body.classList.add("lite-mode");
      }
    })();

    function setButtonBusy(btn, busy, busyLabel, idleLabel) {
      if (!btn) return;
      btn.disabled = Boolean(busy);
      btn.classList.toggle("is-sending", Boolean(busy));
      if (busy) {
        btn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${busyLabel}</span>`;
      } else {
        btn.textContent = idleLabel;
      }
    }

    let errorHideTimer = null;
    const errorPopupWrap = document.getElementById("errorPopupWrap");
    const errorPopupBox = document.getElementById("errorPopupBox");
    const errorPopupText = document.getElementById("errorPopupText");

    function showPopupBanner(message, isInfo = false) {
      errorPopupText.textContent = message;
      errorPopupBox.classList.toggle("is-info", Boolean(isInfo));
      errorPopupWrap.classList.remove("hidden");
      errorPopupBox.style.animation = "none";
      void errorPopupBox.offsetWidth;
      errorPopupBox.style.animation = "";

      if (errorHideTimer) clearTimeout(errorHideTimer);
      errorHideTimer = setTimeout(() => {
        hideErrorPopup();
      }, 5000);
    }

    function showErrorPopup(message) {
      showPopupBanner(message, false);
    }

    function showInfoPopup(message) {
      showPopupBanner(message, true);
    }

    function hideErrorPopup() {
      errorPopupWrap.classList.add("hidden");
      errorPopupText.textContent = "";
      errorPopupBox.classList.remove("is-info");
    }

    document.getElementById("closeErrorPopup").addEventListener("click", hideErrorPopup);

    let otpCooldownInterval = null;
    const resendOtpBtn = document.getElementById("resendOtpBtn");
    const otpCountdownText = document.getElementById("otpCountdownText");

    function startOtpResendCooldown(seconds = 30) {
      if (otpCooldownInterval) {
        clearInterval(otpCooldownInterval);
        otpCooldownInterval = null;
      }
      let left = Math.max(1, Number(seconds) || 30);
      resendOtpBtn.disabled = true;
      resendOtpBtn.textContent = `Resend Code (${left}s)`;
      if (otpCountdownText) {
        otpCountdownText.textContent = `Resend available in ${left}s`;
      }

      otpCooldownInterval = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          clearInterval(otpCooldownInterval);
          otpCooldownInterval = null;
          resendOtpBtn.disabled = false;
          resendOtpBtn.textContent = "Resend Code";
          if (otpCountdownText) {
            otpCountdownText.textContent = "You can now click Resend Code.";
          }
        } else {
          resendOtpBtn.disabled = true;
          resendOtpBtn.textContent = `Resend Code (${left}s)`;
          if (otpCountdownText) {
            otpCountdownText.textContent = `Resend available in ${left}s`;
          }
        }
      }, 1000);
    }

    function clearOtpResendCooldown() {
      if (otpCooldownInterval) {
        clearInterval(otpCooldownInterval);
        otpCooldownInterval = null;
      }
      resendOtpBtn.disabled = false;
      resendOtpBtn.textContent = "Resend Code";
      if (otpCountdownText) {
        otpCountdownText.textContent = "";
      }
    }

    function validateStrongPassword(pw) {
      const val = String(pw || "").trim();
      const orderedChecks = [
        { ok: val.length >= 8, label: "At least 8 characters" },
        { ok: /[A-Z]/.test(val), label: "Capital letter (A–Z)" },
        { ok: /[a-z]/.test(val), label: "Simple letter (a–z)" },
        { ok: /[0-9]/.test(val), label: "Number (0–9)" },
        { ok: /[^A-Za-z0-9]/.test(val), label: "Symbol (e.g. @, #, !, $)" }
      ];
      const missing = orderedChecks.filter((c) => !c.ok).map((c) => c.label);

      return {
        valid: missing.length === 0,
        formatted: val,
        missing
      };
    }

    function showFieldPasswordError(inputEl, popEl, missingItems) {
      inputEl.classList.add("input-invalid");
      const itemsHtml = missingItems.map((item) => `<li>${item}</li>`).join("");
      popEl.innerHTML = `
        <div class="field-error-title">Password incorrect.</div>
        <div class="field-error-sub">Read the instruction above and add these required items in order:</div>
        <ul class="field-error-list">${itemsHtml}</ul>
      `;
      popEl.classList.remove("hidden");
    }

    function clearFieldPasswordError(inputEl, popEl) {
      inputEl.classList.remove("input-invalid");
      popEl.innerHTML = "";
      popEl.classList.add("hidden");
    }

    function generateSixDigitOtp() {
      return String(Math.floor(100000 + Math.random() * 900000));
    }

    function generateMatchingCredentials(records) {
      const existingNums = new Set(
        Object.values(records).map((r) => {
          const m = String(r.client_id || r.generated_username || "").match(/(\d+)/);
          return m ? Number(m[1]) : 0;
        })
      );
      for (let i = 0; i < 40; i++) {
        const codeNum = Math.floor(1000 + Math.random() * 9000);
        if (!existingNums.has(codeNum)) {
          return {
            client_id: `CLT-${codeNum}`,
            generated_username: `USR-${codeNum}`
          };
        }
      }
      const fallbackNum = 1000 + (Date.now() % 9000);
      return {
        client_id: `CLT-${fallbackNum}`,
        generated_username: `USR-${fallbackNum}`
      };
    }

    function normalizeEmail(email) {
      return String(email || "").trim().toLowerCase();
    }

    function normalizeBr(br) {
      return String(br || "").trim().toUpperCase().replace(/[\s-]+/g, "");
    }

    function isValidBusinessReg(br) {
      return BR_REGEX.test(String(br || "").trim());
    }

    function isValidEmailAddress(email) {
      return EMAIL_REGEX.test(String(email || "").trim());
    }

    function findDuplicateAccount(records, emailVal, brVal) {
      const targetEmail = normalizeEmail(emailVal);
      const targetBr = normalizeBr(brVal);

      for (const rec of Object.values(records)) {
        const ownerEmail = normalizeEmail(rec.owner_email || rec.email);
        if (targetEmail && ownerEmail === targetEmail) {
          return "An account with this email address already exists. Please log in instead.";
        }
        if (targetBr && normalizeBr(rec.business_reg_no) === targetBr) {
          return "An account with this Business Registration Number already exists.";
        }
      }
      return "";
    }

    function getRecords() {
      try {
        const parsed = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || "{}");
        if (!parsed["CLT-101"]) {
          parsed["CLT-101"] = {
            client_id: "CLT-101",
            store_name: "Demo Store",
            email: "demo@gmail.com",
            owner_email: "demo@gmail.com",
            business_reg_no: "BR-10001",
            password: "Demo@1234",
            username: "USR-101",
            generated_username: "USR-101",
            plan_active: false,
            last_login_at: "-"
          };
        }
        return parsed;
      } catch {
        return {};
      }
    }

    function saveRecords(records) {
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(records));
    }

    const tabSignIn = document.getElementById("tabSignIn");
    const tabRegister = document.getElementById("tabRegister");
    const signInSection = document.getElementById("signInSection");
    const registerSection = document.getElementById("registerSection");
    const loginForm = document.getElementById("loginForm");
    const sendIdForm = document.getElementById("sendIdForm");
    const otpForm = document.getElementById("otpForm");
    const resetForm = document.getElementById("resetForm");
    const registerForm = document.getElementById("registerForm");
    const emailSentSection = document.getElementById("emailSentSection");
    const loginEmailOrUser = document.getElementById("loginEmailOrUser");
    const loginPassword = document.getElementById("loginPassword");
    const otpVerifyInput = document.getElementById("otpVerifyInput");
    const AUTH_PAGE_MODE = /\/chatbot\/signup\/?$/i.test(window.location.pathname) ? "signup" : "login";
    // Keep auth URLs clean and let the pathname select the page, not a legacy mode query.
    if (window.location.search) {
      const cleanUrl = new URL(window.location.href);
      if (cleanUrl.searchParams.has("mode")) {
        cleanUrl.searchParams.delete("mode");
        window.history.replaceState(window.history.state, "", cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
      }
    }
    const loginRouteSwitch = document.getElementById("loginRouteSwitch");
    const signupRouteSwitch = document.getElementById("signupRouteSwitch");

    let records = getRecords();
    let expectedOtp = "";
    let backendOtpActive = false;
    let pendingUserKey = "";
    let pendingFlowType = "login";
    let pendingNewPassword = "";
    let pendingDraftRecord = null;
    let lastBackendClientId = "";

    function showOnlySubView(target) {
      hideErrorPopup();
      loginForm.classList.add("hidden");
      sendIdForm.classList.add("hidden");
      otpForm.classList.add("hidden");
      resetForm.classList.add("hidden");
      emailSentSection.classList.add("hidden");
      target.classList.remove("hidden");
      if (loginRouteSwitch) loginRouteSwitch.classList.toggle("hidden", target !== loginForm);
      if (target === otpForm) {
        otpForm.style.animation = "none";
        void otpForm.offsetWidth;
        otpForm.style.animation = "otpPanelReveal 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards";
      }
    }

    function resetLoginStateOnEntry(isBackNavigation = false) {
      sessionStorage.removeItem(SESSION_PASS_KEY);
      clearOtpResendCooldown();
      expectedOtp = "";
      backendOtpActive = false;
      pendingUserKey = "";
      pendingFlowType = "login";
      pendingNewPassword = "";
      pendingDraftRecord = null;
      lastBackendClientId = "";

      loginPassword.value = "";
      otpVerifyInput.value = "";
      hideErrorPopup();

      const savedId = sessionStorage.getItem(LAST_ID_KEY) || "";
      const savedEmail = sessionStorage.getItem(LAST_EMAIL_KEY) || "";
      if (!loginEmailOrUser.value) {
        loginEmailOrUser.value = savedEmail || "";
      }

      if (AUTH_PAGE_MODE === "signup") {
        tabSignIn.classList.remove("active");
        tabRegister.classList.add("active");
        signInSection.classList.add("hidden");
        registerSection.classList.remove("hidden");
        showOnlySubView(loginForm);
        if (loginRouteSwitch) loginRouteSwitch.classList.add("hidden");
        if (signupRouteSwitch) signupRouteSwitch.classList.remove("hidden");
      } else {
        tabSignIn.classList.add("active");
        tabRegister.classList.remove("active");
        registerSection.classList.add("hidden");
        signInSection.classList.remove("hidden");
        showOnlySubView(loginForm);
        if (loginRouteSwitch) loginRouteSwitch.classList.remove("hidden");
        if (signupRouteSwitch) signupRouteSwitch.classList.add("hidden");
      }

    }

    window.addEventListener("pageshow", (event) => {
      if (event.persisted || sessionStorage.getItem(SESSION_PASS_KEY)) {
        resetLoginStateOnEntry(true);
      }
    });

    resetLoginStateOnEntry(false);

    document.getElementById("homeNavBtn").addEventListener("click", async () => {
      const hint = document.getElementById("homeNavHint");
      try {
        const res = await fetch("./index.html", { method: "HEAD" });
        if (res.ok) {
          window.location.href = "./index.html";
          return;
        }
      } catch {
        // Fallback below
      }
      if (window.history.length > 1) {
        window.history.back();
      } else {
        hint.textContent = "index.html not found";
      }
    });

    tabSignIn.addEventListener("click", () => {
      tabSignIn.classList.add("active");
      tabRegister.classList.remove("active");
      signInSection.classList.remove("hidden");
      registerSection.classList.add("hidden");
      if (loginRouteSwitch) loginRouteSwitch.classList.remove("hidden");
      if (signupRouteSwitch) signupRouteSwitch.classList.add("hidden");
      showOnlySubView(loginForm);
    });

    tabRegister.addEventListener("click", () => {
      tabRegister.classList.add("active");
      tabSignIn.classList.remove("active");
      registerSection.classList.remove("hidden");
      signInSection.classList.add("hidden");
      if (loginRouteSwitch) loginRouteSwitch.classList.add("hidden");
      if (signupRouteSwitch) signupRouteSwitch.classList.remove("hidden");
      hideErrorPopup();
    });

    document.getElementById("toggleLoginPw").addEventListener("click", (e) => {
      const hidden = loginPassword.type === "password";
      loginPassword.type = hidden ? "text" : "password";
      e.target.textContent = hidden ? "Hide" : "Show";
    });

    const regPassInput = document.getElementById("regPassInput");
    const regPassConfirmInput = document.getElementById("regPassConfirmInput");
    const regPwErrorPop = document.getElementById("regPwErrorPop");
    document.getElementById("toggleRegPw").addEventListener("click", (e) => {
      const hidden = regPassInput.type === "password";
      regPassInput.type = hidden ? "text" : "password";
      e.target.textContent = hidden ? "Hide" : "Show";
    });

    regPassInput.addEventListener("input", () => {
      clearFieldPasswordError(regPassInput, regPwErrorPop);
      const value = String(regPassInput.value || "");
      const checks = {
        length: value.length >= 8,
        uppercase: /[A-Z]/.test(value),
        lowercase: /[a-z]/.test(value),
        number: /[0-9]/.test(value),
        symbol: /[^A-Za-z0-9]/.test(value),
      };
      document.querySelectorAll("#regPwRules [data-rule]").forEach((li) => {
        li.classList.toggle("valid", Boolean(checks[li.dataset.rule]));
      });
    });
    regPassConfirmInput.addEventListener("input", () => {
      const matchError = document.getElementById("regPwMatchError");
      if (!regPassConfirmInput.value || regPassConfirmInput.value === regPassInput.value) {
        matchError.classList.add("hidden");
        matchError.textContent = "";
      }
    });

    const newPassInput = document.getElementById("newPassInput");
    const resetPwErrorPop = document.getElementById("resetPwErrorPop");
    newPassInput.addEventListener("input", () => {
      clearFieldPasswordError(newPassInput, resetPwErrorPop);
    });

    document.getElementById("openSendIdBtn").addEventListener("click", () => {
      document.getElementById("sendIdOk").textContent = "";
      const idOrEmail = loginEmailOrUser.value.trim();
      if (isValidEmailAddress(idOrEmail)) {
        document.getElementById("sendIdEmailInput").value = normalizeEmail(idOrEmail);
      }
      showOnlySubView(sendIdForm);
    });

    document.getElementById("backFromSendIdBtn").addEventListener("click", () => {
      showOnlySubView(loginForm);
    });

    sendIdForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const emailVal = normalizeEmail(document.getElementById("sendIdEmailInput").value);
      const okEl = document.getElementById("sendIdOk");
      okEl.textContent = "";

      if (!isValidEmailAddress(emailVal)) {
        showErrorPopup("වලංගු Email Address එකක් ඇතුළත් කරන්න.");
        return;
      }

      const btn = document.getElementById("sendClientIdSubmitBtn");
      setButtonBusy(btn, true, "Sending Client ID...", "Send Client ID");

      try {
        let sentViaBackend = false;
        let resolvedCid = "";

        if (OTP_CONFIG.API_BASE_URL) {
          for (const endpoint of ["/api/client/forgot-id", "/api/client/resend-id"]) {
            try {
              const res = await fetch(`${OTP_CONFIG.API_BASE_URL}${endpoint}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: emailVal })
              });
              const data = await res.json().catch(() => ({}));
              if (res.ok) {
                sentViaBackend = true;
                resolvedCid = String(data.client_id || "").trim().toUpperCase();
                break;
              }
              if (res.status === 404 || res.status === 400 || res.status === 403 || res.status === 401) {
                showErrorPopup(data.error || data.detail || "මෙම Email එකට අදාළ Client ID එක හමු නොවීය.");
                return;
              }
            } catch {
              // Fallback below
            }
          }
        }

        if (!sentViaBackend) {
          records = getRecords();
          const localMatch = Object.values(records).find(
            (r) => normalizeEmail(r.owner_email || r.email) === emailVal
          );
          if (localMatch && localMatch.client_id) {
            resolvedCid = String(localMatch.client_id).toUpperCase();
          }
        }

        if (resolvedCid) {
          loginEmailOrUser.value = resolvedCid;
          sessionStorage.setItem(LAST_ID_KEY, resolvedCid);
          sessionStorage.setItem(LAST_EMAIL_KEY, emailVal);
          okEl.textContent = `Client ID (${resolvedCid}) ඔබගේ Email එකට (${emailVal}) යවන ලදී.`;
          showInfoPopup(`Client ID (${resolvedCid}) sent to ${emailVal}.`);
        } else if (sentViaBackend) {
          okEl.textContent = `ඔබගේ Client ID විස්තරය ${emailVal} වෙත යවන ලදී.`;
          showInfoPopup(`Client ID sent to ${emailVal}.`);
        } else {
          showErrorPopup("මෙම Email Address එකට අදාළ Account එකක් හමු නොවීය.");
        }
      } finally {
        setButtonBusy(btn, false, "Sending Client ID...", "Send Client ID");
      }
    });

    async function lookupBackendAccount(identifierVal) {
      if (!OTP_CONFIG.API_BASE_URL) return null;
      const cleanVal = String(identifierVal || "").trim();
      if (!cleanVal) return null;

      const isEmail = isValidEmailAddress(cleanVal);
      const isCid = /^(CLT-|USR-)/i.test(cleanVal);
      const bodyPayload = {
        identifier: cleanVal,
        client_id: /^CLT-/i.test(cleanVal) ? cleanVal.toUpperCase() : "",
        email: isEmail ? normalizeEmail(cleanVal) : "",
        username: !isEmail ? cleanVal : ""
      };

      for (const path of ["/api/clients/lookup", "/api/client/lookup"]) {
        try {
          const res = await fetch(`${OTP_CONFIG.API_BASE_URL}${path}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(bodyPayload)
          });
          if (res.ok) {
            return await res.json();
          }
          if (res.status !== 404) {
            return null;
          }
        } catch {
          // Try next endpoint
        }
      }
      return null;
    }

    async function dispatchOtpToEmail(rec, flowType = "login", newPassword = "") {
      expectedOtp = "";
      backendOtpActive = false;
      if (!OTP_CONFIG.API_BASE_URL) {
        showErrorPopup("Security verification server එක සකසා නැත. පසුව නැවත උත්සාහ කරන්න.");
        return false;
      }

      const targetEmail = normalizeEmail(rec?.owner_email || rec?.email);
      if (!rec || !isValidEmailAddress(targetEmail)) {
        showErrorPopup("මෙම Account එකට වලංගු Email Address එකක් ලියාපදිංචි වී නැත.");
        return false;
      }

      const isReset = flowType === "reset";
      const isRegister = flowType === "register";
      const uname = rec.username || rec.generated_username || "";

      if (OTP_CONFIG.API_BASE_URL) {
        try {
          const endpoint = isReset ? "/api/password/reset/send-otp" : "/api/otp/send";
          const payload = isReset
            ? {
                client_id: rec.client_id,
                username: uname,
                email: targetEmail,
                identifier: uname || rec.client_id || targetEmail,
                new_password: newPassword
              }
            : {
                client_id: isRegister ? "" : rec.client_id,
                email: targetEmail,
                username: uname,
                identifier: uname || rec.client_id || targetEmail,
                store_name: rec.store_name || "",
                business_reg_no: rec.business_reg_no || "",
                password: rec.password || "",
                profile_avatar_key: rec.profile_avatar_key || "default",
                legal_accepted: isRegister ? rec.legal_accepted === true : false,
                legal_version: rec.legal_version || "",
                is_new_account: isRegister
              };

          let res = await fetch(`${OTP_CONFIG.API_BASE_URL}${endpoint}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          });

          if (isReset && res.status === 404) {
            res = await fetch(`${OTP_CONFIG.API_BASE_URL}/api/otp/send`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                client_id: rec.client_id,
                email: targetEmail,
                username: uname,
                identifier: uname || rec.client_id || targetEmail,
                is_new_account: false
              })
            });
          }

          const data = await res.json().catch(() => ({}));
          if (res.ok) {
            backendOtpActive = true;
            if (data.client_id) {
              lastBackendClientId = String(data.client_id).trim().toUpperCase();
            }
          } else {
            showErrorPopup(data.error || data.detail || "Email OTP යැවීමේදී ගැටලුවක් ඇති විය.");
            return false;
          }
        } catch {
          showErrorPopup("Server සම්බන්ධතාවයේ ගැටලුවක් හේතුවෙන් OTP යැවීමට නොහැකි විය.");
          return false;
        }
      }

      const sentMsg = `OTP code sent successfully to ${targetEmail}.`;
      document.getElementById("otpEmailNotice").innerHTML = `
        ${sentMsg} Please check your inbox and enter the 6-digit verification code.
        <div class="otp-timer-text" id="otpCountdownText">Resend available in 30s</div>
      `;
      startOtpResendCooldown(30);
      showInfoPopup(sentMsg);
      return true;
    }

    async function openOtpStep(userKey, flowType = "login", newPassword = "", draftRecord = null) {
      const rec = draftRecord || records[userKey];
      const targetEmail = normalizeEmail(rec?.owner_email || rec?.email);
      if (!rec || !isValidEmailAddress(targetEmail)) {
        showErrorPopup("මෙම Account එකට වලංගු Email Address එකක් සොයාගත නොහැක.");
        return;
      }

      pendingUserKey = userKey;
      pendingFlowType = flowType;
      pendingNewPassword = newPassword;
      pendingDraftRecord = draftRecord ? { ...draftRecord } : null;
      otpVerifyInput.value = "";
      showOnlySubView(otpForm);
      otpVerifyInput.focus();

      const sent = await dispatchOtpToEmail(rec, flowType, newPassword);
      if (!sent) {
        clearOtpResendCooldown();
        pendingDraftRecord = null;
        if (flowType === "register") {
          delete records[userKey];
          saveRecords(records);
        }
        showOnlySubView(flowType === "reset" ? resetForm : loginForm);
      }
    }

    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const rawIdentifier = String(loginEmailOrUser.value || "").trim();
      const identifier = isValidEmailAddress(rawIdentifier) ? normalizeEmail(rawIdentifier) : rawIdentifier;
      const password = String(loginPassword.value || "");
      if (!identifier || !password) { showErrorPopup("Email Address, Client ID හෝ Username එකක් සහ Password එකක් ඇතුළත් කරන්න."); return; }
      if (!OTP_CONFIG.API_BASE_URL) { showErrorPopup("OTP verification server එක සකසා නැත. පසුව නැවත උත්සාහ කරන්න."); return; }
      const isEmailIdentifier = isValidEmailAddress(identifier);
      const isClientIdIdentifier = /^CLT-/i.test(identifier);
      const loginPayload = JSON.stringify({
        identifier,
        client_id: isClientIdIdentifier ? identifier.toUpperCase() : "",
        email: isEmailIdentifier ? normalizeEmail(identifier) : "",
        username: (!isEmailIdentifier && !isClientIdIdentifier) ? identifier : "",
        password
      });
      const btn = document.getElementById("continueBtn");
      setButtonBusy(btn, true, "Checking credentials...", "Continue");
      try {
        let res = await fetch(`${OTP_CONFIG.API_BASE_URL}/api/auth/password-login`, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: loginPayload
        });
        // Both login route aliases are registered by the API.
        // A 404 may mean "Account not found", so do not retry the same login.
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) { showErrorPopup(data.detail || "Login failed. Please check your credentials."); return; }
        if (data.otp_required !== true) {
          showErrorPopup("Security check failed: server did not require Email OTP. Please update the server and try again.");
          return;
        }
        const cid = String(data.client_id || "").toUpperCase();
        const username = data.username || data.generated_username || cid;
        const email = normalizeEmail(data.email || data.owner_email || "");
        if (!isValidEmailAddress(email)) { showErrorPopup("මෙම account එකට OTP යැවීමට වලංගු email address එකක් නැත."); return; }
        sessionStorage.setItem(LAST_ID_KEY, username);
        sessionStorage.setItem(LAST_EMAIL_KEY, email);
        const loginDraft = {
          client_id: cid, store_name: data.store_name || `${cid} Store`,
          email, owner_email: email, username,
          generated_username: data.generated_username || username,
          business_reg_no: data.business_reg_no || "", br_number: data.business_reg_no || "",
          plan_active: Boolean(data.plan_active), password
        };
        loginPassword.value = "";
        await openOtpStep(username || cid, "login", "", loginDraft);
      } catch (err) {
        showErrorPopup("Server connection failed. Please try again.");
      } finally { setButtonBusy(btn, false, "Checking credentials...", "Continue"); }
    });

    resendOtpBtn.addEventListener("click", async () => {
      if (resendOtpBtn.disabled) return;
      const rec = pendingDraftRecord || (pendingUserKey ? records[pendingUserKey] : null);
      if (!rec) return;
      setButtonBusy(resendOtpBtn, true, "Resending...", "Resend Code");
      try {
        await dispatchOtpToEmail(rec, pendingFlowType, pendingNewPassword);
        otpVerifyInput.value = "";
      } finally {
        if (!otpCooldownInterval) {
          setButtonBusy(resendOtpBtn, false, "Resending...", "Resend Code");
        }
      }
    });

    document.getElementById("cancelOtpBtn").addEventListener("click", () => {
      const prevFlow = pendingFlowType;
      clearOtpResendCooldown();
      expectedOtp = "";
      backendOtpActive = false;
      pendingNewPassword = "";
      pendingDraftRecord = null;
      otpVerifyInput.value = "";
      showOnlySubView(prevFlow === "reset" ? resetForm : loginForm);
    });

    function renderEmailSummary(rec) {
      const boundEmail = rec.owner_email || rec.email || "registered email";
      const userDisp = rec.username || rec.generated_username || rec.client_id;
      document.getElementById("emailSentHeader").textContent =
        `Email sent to ${boundEmail}.`;
      document.getElementById("emailPreviewBox").innerHTML = `
        <div><strong>Client ID:</strong> <code>${rec.client_id}</code></div>
        <div><strong>Username:</strong> <code>${userDisp}</code></div>
        <div><strong>Owner Email:</strong> <code>${boundEmail}</code></div>
        <div><strong>Plan Status:</strong> <code>Inactive (false)</code></div>
      `;
    }

    otpForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const enteredOtp = otpVerifyInput.value.trim();

      if (!/^\d{6}$/.test(enteredOtp)) {
        showErrorPopup("OTP rejected: Invalid Email OTP code.");
        return;
      }

      const verifyBtn = document.getElementById("verifyOtpBtn");
      setButtonBusy(verifyBtn, true, "Verifying...", "Verify & Continue");

      try {
        records = getRecords();
        let rec = pendingDraftRecord || records[pendingUserKey];
        if (!rec) {
          showErrorPopup("Account record එක සොයාගත නොහැක.");
          return;
        }

        const boundEmail = normalizeEmail(rec.owner_email || rec.email);
        let backendToken = "";
        let resolvedCid = rec.client_id;
        let resolvedPlanActive = pendingFlowType === "register" ? false : Boolean(rec.plan_active === true);
        let resolvedUsername = rec.username || rec.generated_username || rec.client_id;
        let verifyData = {};

        if (backendOtpActive && OTP_CONFIG.API_BASE_URL) {
          try {
            if (pendingFlowType === "reset") {
              let resetConfirmRes = await fetch(`${OTP_CONFIG.API_BASE_URL}/api/password/reset/confirm`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  client_id: rec.client_id,
                  username: resolvedUsername,
                  email: boundEmail,
                  identifier: resolvedUsername || rec.client_id || boundEmail,
                  otp: enteredOtp,
                  new_password: pendingNewPassword
                })
              });
              if (resetConfirmRes.status === 404) {
                resetConfirmRes = await fetch(`${OTP_CONFIG.API_BASE_URL}/api/otp/verify`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    client_id: rec.client_id,
                    username: resolvedUsername,
                    email: boundEmail,
                    identifier: resolvedUsername || rec.client_id || boundEmail,
                    otp: enteredOtp,
                    password: pendingNewPassword,
                    is_new_account: false
                  })
                });
              }
              const resetConfirmData = await resetConfirmRes.json().catch(() => ({}));
              if (!resetConfirmRes.ok) {
                showErrorPopup(resetConfirmData.error || resetConfirmData.detail || "OTP rejected: Invalid Email OTP code.");
                return;
              }
              if (resetConfirmData.client_id) {
                resolvedCid = String(resetConfirmData.client_id).trim().toUpperCase();
              }
              if (resetConfirmData.username || resetConfirmData.generated_username) {
                resolvedUsername = String(resetConfirmData.username || resetConfirmData.generated_username).trim();
              }
            } else {
              const verifyRes = await fetch(`${OTP_CONFIG.API_BASE_URL}/api/otp/verify`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  client_id: pendingFlowType === "register" ? "" : rec.client_id,
                  email: boundEmail,
                  owner_email: boundEmail,
                  username: resolvedUsername,
                  identifier: resolvedUsername || rec.client_id || boundEmail,
                  store_name: rec.store_name || "",
                  business_reg_no: rec.business_reg_no || "",
                  otp: enteredOtp,
                  is_new_account: pendingFlowType === "register"
                })
              });
              verifyData = await verifyRes.json().catch(() => ({}));
              if (!verifyRes.ok) {
                showErrorPopup(verifyData.error || verifyData.detail || "OTP rejected: Invalid Email OTP code.");
                return;
              }
              backendToken = String(verifyData.token || "").trim();
              if (!backendToken || verifyData.firebase_record_loaded !== true || !verifyData.client_id) {
                showErrorPopup("Firebase account record was not confirmed after OTP. Dashboard login was stopped for safety.");
                return;
              }
              resolvedCid = String(verifyData.client_id).trim().toUpperCase();

              // Re-read the authenticated account from Firestore after OTP verification.
              // Do not continue using only browser localStorage account data.
              const accountReadRes = await fetch(
                `${OTP_CONFIG.API_BASE_URL}/api/my/dashboard?client_id=${encodeURIComponent(resolvedCid)}`,
                { method: "GET", headers: { "Authorization": `Bearer ${backendToken}` }, cache: "no-store" }
              );
              const accountReadData = await accountReadRes.json().catch(() => ({}));
              if (!accountReadRes.ok || accountReadData.ok !== true || String(accountReadData.client_id || "").toUpperCase() !== resolvedCid) {
                showErrorPopup(accountReadData.detail || "Firebase account data could not be loaded. Please try again.");
                return;
              }
              verifyData = { ...verifyData, ...accountReadData, firebase_record_loaded: true };
              // Reuse this authenticated account read below; avoid a second identical Firestore request.
              verifyData.dashboard = accountReadData;
              if (typeof verifyData.plan_active === "boolean") {
                resolvedPlanActive = pendingFlowType === "register" ? false : (verifyData.plan_active === true);
              }
              if (verifyData.username || verifyData.generated_username) {
                resolvedUsername = String(verifyData.username || verifyData.generated_username).trim();
              }
            }
          } catch {
            showErrorPopup("OTP verify කිරීමේදී server සම්බන්ධතාවයේ ගැටලුවක් ඇති විය.");
            return;
          }
        } else if (!expectedOtp || enteredOtp !== expectedOtp) {
          showErrorPopup("OTP rejected: Invalid Email OTP code.");
          return;
        }

        // Existing-account login is not complete until the verified session can
        // read its own client document from Firebase through the authenticated API.
        if (pendingFlowType === "login") {
          if (!backendToken || !resolvedCid) {
            showErrorPopup("OTP verified, but the secure Firebase session was not created. Please try signing in again.");
            return;
          }
          const firebaseData = verifyData.dashboard;
          if (!firebaseData || firebaseData.ok !== true || String(firebaseData.client_id || "").toUpperCase() !== String(resolvedCid).toUpperCase()) {
            showErrorPopup("OTP verified, but the authenticated Firebase account data was not available. Please sign in again.");
            return;
          }
          resolvedPlanActive = firebaseData.plan_active === true;
          rec = {
            ...rec,
            client_id: resolvedCid,
            store_name: firebaseData.store_name || rec.store_name,
            email: firebaseData.email || boundEmail,
            owner_email: firebaseData.email || boundEmail,
            username: firebaseData.username || resolvedUsername,
            generated_username: firebaseData.username || resolvedUsername,
            business_reg_no: firebaseData.business_reg_no || firebaseData.br_number || rec.business_reg_no || "",
            br_number: firebaseData.br_number || firebaseData.business_reg_no || rec.br_number || "",
            plan_active: resolvedPlanActive,
            last_login_ip: firebaseData.last_login_ip || "",
            previous_login_ip: firebaseData.previous_login_ip || "",
            last_login_at: firebaseData.last_login_at || ""
          };
        }

        clearOtpResendCooldown();
        expectedOtp = "";
        backendOtpActive = false;
        otpVerifyInput.value = "";

        if (pendingFlowType === "register") {
          const numMatch = String(resolvedCid || rec.client_id || "").match(/(\d+)/);
          if (numMatch) {
            resolvedCid = `CLT-${numMatch[1]}`;
            if (!resolvedUsername || /^CLT-/i.test(resolvedUsername)) {
              resolvedUsername = `USR-${numMatch[1]}`;
            }
          }
          resolvedPlanActive = false;
        }

        rec = {
          ...rec,
          client_id: resolvedCid,
          email: boundEmail,
          owner_email: boundEmail,
          username: resolvedUsername,
          generated_username: rec.generated_username || resolvedUsername,
          plan_active: resolvedPlanActive
        };

        if (pendingFlowType === "reset") {
          delete rec.password;
          records[resolvedCid] = rec;
          saveRecords(records);
          pendingNewPassword = "";
          pendingDraftRecord = null;
          pendingFlowType = "login";
          sessionStorage.removeItem(SESSION_PASS_KEY);
          sessionStorage.setItem(LAST_ID_KEY, resolvedUsername);
          sessionStorage.setItem(LAST_EMAIL_KEY, boundEmail);

          loginEmailOrUser.value = boundEmail;
          loginPassword.value = "";
          newPassInput.value = "";
          document.getElementById("resetOk").textContent = "";
          showOnlySubView(loginForm);
          showInfoPopup("OTP verified! New password saved. Sign in with your new password.");
          return;
        }

        rec.last_login_at = new Date().toLocaleString();
        // Never persist the just-entered password in browser localStorage.
        delete rec.password;
        records[resolvedCid] = rec;
        saveRecords(records);
        pendingUserKey = resolvedCid;
        pendingDraftRecord = null;
        sessionStorage.setItem(LAST_ID_KEY, resolvedUsername);
        sessionStorage.setItem(LAST_EMAIL_KEY, boundEmail);

        sessionStorage.setItem(
          SESSION_PASS_KEY,
          JSON.stringify({
            client_id: resolvedCid,
            store_name: rec.store_name,
            email: boundEmail,
            owner_email: boundEmail,
            business_reg_no: rec.business_reg_no || rec.br_number || "",
            br_number: rec.br_number || rec.business_reg_no || "",
            client_key: (verifyData.dashboard && verifyData.dashboard.client_key) || "",
            username: resolvedUsername,
            generated_username: rec.generated_username || resolvedUsername,
            plan_active: resolvedPlanActive,
            verification_status: String(verifyData.verification_status || (pendingFlowType === "register" ? "unverified" : "verified")),
            onboarding_required: Boolean(verifyData.onboarding_required),
            onboarding_completed: Boolean(verifyData.onboarding_completed),
            dashboard_lang: verifyData.dashboard_lang === "si" ? "si" : "en",
            dashboard_mode: verifyData.dashboard_mode === "advanced" ? "advanced" : "basic",
            dashboard_theme: verifyData.dashboard_theme === "light" ? "light" : "dark",
            api_base: OTP_CONFIG.API_BASE_URL,
            token: backendToken,
            last_login_ip: verifyData.last_login_ip || "",
            previous_login_ip: verifyData.previous_login_ip || "",
            last_login_at: verifyData.last_login_at || verifyData.logged_in_at || rec.last_login_at,
            logged_in_at: verifyData.last_login_at || verifyData.logged_in_at || rec.last_login_at,
            expires_at: Date.now() + 60 * 60 * 1000
          })
        );

        // A verified new client is signed in immediately and sent to their own
        // server-authorized dashboard, just like an existing client.
        loginPassword.value = "";
        window.location.replace("/dashboard");
      } finally {
        setButtonBusy(verifyBtn, false, "Verifying...", "Verify & Continue");
      }
    });

    document.getElementById("goToSignInBtn").addEventListener("click", () => {
      const rec = records[pendingUserKey];
      sessionStorage.removeItem(SESSION_PASS_KEY);
      tabSignIn.classList.add("active");
      tabRegister.classList.remove("active");
      registerSection.classList.add("hidden");
      signInSection.classList.remove("hidden");
      showOnlySubView(loginForm);
      if (rec?.owner_email || rec?.email) {
        loginEmailOrUser.value = normalizeEmail(rec.owner_email || rec.email);
        sessionStorage.setItem(LAST_EMAIL_KEY, loginEmailOrUser.value);
      }
      loginPassword.value = "";
      loginPassword.focus();
    });

    document.getElementById("resetFromMailBtn").addEventListener("click", () => {
      const rec = records[pendingUserKey];
      showOnlySubView(resetForm);
      document.getElementById("resetIdInput").value = rec?.username || rec?.generated_username || rec?.client_id || pendingUserKey || "";
      document.getElementById("resetEmailInput").value = normalizeEmail(rec?.owner_email || rec?.email || "");
      document.getElementById("resetOk").textContent = "";
      clearFieldPasswordError(newPassInput, resetPwErrorPop);
    });

    document.getElementById("openResetBtn").addEventListener("click", () => {
      showOnlySubView(resetForm);
      const val = loginEmailOrUser.value.trim();
      if (isValidEmailAddress(val)) {
        document.getElementById("resetEmailInput").value = normalizeEmail(val);
      } else {
        document.getElementById("resetIdInput").value = val;
      }
      document.getElementById("resetOk").textContent = "";
      clearFieldPasswordError(newPassInput, resetPwErrorPop);
    });

    document.getElementById("backFromResetBtn").addEventListener("click", () => {
      showOnlySubView(loginForm);
    });

    resetForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      records = getRecords();
      const idVal = document.getElementById("resetIdInput").value.trim();
      const upperId = idVal.toUpperCase();
      const emailVal = normalizeEmail(document.getElementById("resetEmailInput").value);
      const pwCheck = validateStrongPassword(newPassInput.value);
      const okEl = document.getElementById("resetOk");
      okEl.textContent = "";

      if (!emailVal) {
        showErrorPopup("Registered Email Address ඇතුළත් කරන්න.");
        return;
      }

      if (!isValidEmailAddress(emailVal)) {
        showErrorPopup("වලංගු Email Address එකක් ඇතුළත් කරන්න.");
        return;
      }

      if (!pwCheck.valid) {
        showFieldPasswordError(newPassInput, resetPwErrorPop, pwCheck.missing);
        return;
      }

      const saveBtn = document.getElementById("saveNewPassBtn");
      setButtonBusy(saveBtn, true, "Sending OTP...", "Save New Password");

      try {
        let matchedKey = Object.keys(records).find((k) => {
          const rec = records[k];
          const recCid = String(rec.client_id || k).toUpperCase();
          const recUser = String(rec.username || "").toUpperCase();
          const recGenUser = String(rec.generated_username || "").toUpperCase();
          const recEmail = normalizeEmail(rec.owner_email || rec.email);
          const idOk = !idVal || recCid === upperId || recUser === upperId || recGenUser === upperId;
          return idOk && recEmail === emailVal;
        });

        let targetRec = matchedKey ? records[matchedKey] : null;
        if (!targetRec) {
          const remoteAcc = await lookupBackendAccount(idVal || emailVal);
          if (remoteAcc && remoteAcc.client_id) {
            const resolvedCid = String(remoteAcc.client_id).trim().toUpperCase();
            const remoteOwnerEmail = normalizeEmail(remoteAcc.owner_email || remoteAcc.email || "");
            if (remoteOwnerEmail && remoteOwnerEmail !== emailVal) {
              showErrorPopup("මෙම Account එකට ලියාපදිංචි වී ඇති Email එක මෙය නොවේ.");
              return;
            }
            matchedKey = resolvedCid;
            targetRec = {
              client_id: resolvedCid,
              store_name: remoteAcc.store_name || `${resolvedCid} Store`,
              email: emailVal,
              owner_email: emailVal,
              business_reg_no: remoteAcc.business_reg_no || "",
              password: pwCheck.formatted,
              username: remoteAcc.username || remoteAcc.generated_username || idVal || resolvedCid,
              generated_username: remoteAcc.generated_username || remoteAcc.username || idVal || resolvedCid,
              plan_active: Boolean(remoteAcc.plan_active === true),
              last_login_at: "-"
            };
          }
        }

        if (!targetRec) {
          showErrorPopup("ගැළපෙන Account එකක් හමු නොවීය.");
          return;
        }

        clearFieldPasswordError(newPassInput, resetPwErrorPop);
        okEl.textContent = "Sending OTP to registered email...";
        await openOtpStep(matchedKey, "reset", pwCheck.formatted, targetRec);
      } finally {
        setButtonBusy(saveBtn, false, "Sending OTP...", "Save New Password");
      }
    });

    registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      records = getRecords();

      const emailVal = normalizeEmail(document.getElementById("regEmailInput").value);
      if (document.getElementById("signupLegalAccepted")?.checked !== true) {
        showErrorPopup("Please read and accept the Privacy Policy and Terms & Conditions before creating your account.");
        document.getElementById("openSignupLegal")?.focus();
        return;
      }
      const signupPassword = String(regPassInput.value || "").trim();
      const missingPasswordRules = [];
      if (signupPassword.length < 8) missingPasswordRules.push("At least 8 characters");
      if (!/[A-Z]/.test(signupPassword)) missingPasswordRules.push("One capital letter (A–Z)");
      if (!/[a-z]/.test(signupPassword)) missingPasswordRules.push("One simple letter (a–z)");
      if (!/[0-9]/.test(signupPassword)) missingPasswordRules.push("One number (0–9)");
      if (!/[^A-Za-z0-9]/.test(signupPassword)) missingPasswordRules.push("One symbol");
      const passwordCheck = { valid: missingPasswordRules.length === 0, formatted: signupPassword, missing: missingPasswordRules };
      const confirmPassword = String(regPassConfirmInput.value || "");

      if (!emailVal || !regPassInput.value || !confirmPassword) {
        showErrorPopup("Email Address සහ Password fields සියල්ල පුරවන්න.");
        return;
      }

      if (!isValidEmailAddress(emailVal)) {
        showErrorPopup("වලංගු Email Address එකක් ඇතුළත් කරන්න.");
        return;
      }

      if (!passwordCheck.valid) {
        showFieldPasswordError(regPassInput, regPwErrorPop, passwordCheck.missing);
        return;
      }
      if (passwordCheck.formatted !== confirmPassword) {
        const matchError = document.getElementById("regPwMatchError");
        matchError.textContent = "Passwords do not match. Please enter the same password in both fields.";
        matchError.classList.remove("hidden");
        regPassConfirmInput.focus();
        return;
      }
      document.getElementById("regPwMatchError").classList.add("hidden");

      const duplicateMsg = findDuplicateAccount(records, emailVal, "");
      if (duplicateMsg) {
        showErrorPopup(duplicateMsg);
        return;
      }

      const regBtn = document.getElementById("registerContinueBtn");
      setButtonBusy(regBtn, true, "Sending OTP...", "Continue");

      try {
        const existingRemote = await lookupBackendAccount(emailVal);
        if (existingRemote && existingRemote.client_id) {
          showErrorPopup("An account with this email address already exists. Please log in instead.");
          return;
        }

        const creds = generateMatchingCredentials(records);
        const key = creds.client_id;
        const newRec = {
          client_id: key,
          store_name: String(document.getElementById("regStoreInput").value || "").trim(),
          email: emailVal,
          owner_email: emailVal,
          business_reg_no: String(document.getElementById("regBrInput").value || "").trim().toUpperCase(),
          profile_avatar_key: String(document.getElementById("regAvatarKey")?.value || "default"),
          legal_accepted: true,
          legal_version: "2026-12",
          username: creds.generated_username,
          generated_username: creds.generated_username,
          password: passwordCheck.formatted,
          plan_active: false,
          last_login_at: "-"
        };
        // Keep the password only in this temporary in-memory OTP draft.
        // Never write a plaintext password to localStorage.
        clearFieldPasswordError(regPassInput, regPwErrorPop);

        tabSignIn.classList.add("active");
        tabRegister.classList.remove("active");
        registerSection.classList.add("hidden");
        signInSection.classList.remove("hidden");

        await openOtpStep(key, "register", "", newRec);
        regPassInput.value = "";
        regPassConfirmInput.value = "";
      } finally {
        setButtonBusy(regBtn, false, "Sending OTP...", "Continue");
      }
    });
  