// Semplycode Sidepanel - Full Auth + Nav + Playground (Manifest V3)

// API Bases
const DEV_API_BASE  = "http://localhost:3000/api";
const PROD_API_BASE = "https://semplycode.vercel.app/api";

// Storage helpers
const storage = {
  get: (keys) => new Promise(resolve => chrome.storage.local.get(keys, resolve)),
  set: (obj) => new Promise(resolve => chrome.storage.local.set(obj, resolve)),
  remove: (keys) => new Promise(resolve => chrome.storage.local.remove(keys, resolve)),
};

// Default to production
let API_BASE = PROD_API_BASE;

// L'autenticazione è attiva: l'utente accede con codice email e riceve
// un JWT Bearer firmato dal server (usato come Authorization header).
const DEV_BYPASS_AUTH = false;

// CodeMirror 6 Editor instance
let codeEditor = null;

// ===== Lingua (vedi i18n.js) =====

const I18n = window.SemplycodeI18n;

function t(key, subs) {
  return I18n.t(key, subs);
}

function langHeaders() {
  return I18n.lang ? { "Accept-Language": I18n.lang } : {};
}

function editorSample(withEllipsis) {
  const comment = t("editorSampleComment") + (withEllipsis ? "..." : "");
  const fn = t("editorSampleFunction");
  return withEllipsis
    ? `// ${comment}\n\nfunction ${fn}() {\n  console.log("Hello from Semplycode");\n}\n`
    : `// ${comment}\n\nfunction ${fn}() {\n  console.log('Hello from Semplycode');\n}`;
}

// ===== Helpers =====

function escapeHtml(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function $(id) {
  return document.getElementById(id);
}

let toastTimer = null;
function showToast(message, ms = 2000) {
  const toast = $("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), ms);
}

function currentTabUrl() {
  return new Promise((resolve) => {
    try {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        resolve((tabs && tabs[0] && tabs[0].url) || "");
      });
    } catch (e) {
      resolve("");
    }
  });
}

// ===== Theme =====

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme || "light");
  const dark = theme === "dark";
  const sunIcon = $("theme-icon-sun");
  const moonIcon = $("theme-icon-moon");
  if (sunIcon && moonIcon) {
    sunIcon.style.display = dark ? "block" : "none";
    moonIcon.style.display = dark ? "none" : "block";
  }
}

async function initTheme() {
  let current = "light";
  try {
    const saved = await storage.get("theme");
    // Se non è mai stato salvato nulla usa 'light' come default
    current = saved.theme || "light";
  } catch (e) {
    current = "light";
  }
  applyTheme(current);

  const toggle = $("theme-toggle");
  if (toggle) {
    toggle.onclick = () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      storage.set({ theme: next });
    };
  }
}

// ===== Enhanced fallback textarea (used when CodeMirror cannot load) =====

function enhanceFallbackEditor(textarea) {
  if (!textarea) return;

  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const value = textarea.value;

      if (e.shiftKey) {
        const before = value.substring(0, start);
        const after = value.substring(end);
        const lineStart = before.lastIndexOf('\n') + 1;
        const lineContent = before.substring(lineStart);
        const dedented = lineContent.replace(/^([ \t]{1,2})/, '');
        const newBefore = before.substring(0, lineStart) + dedented;
        textarea.value = newBefore + after;
        const newPos = lineStart + dedented.length;
        textarea.selectionStart = textarea.selectionEnd = newPos;
      } else {
        textarea.value = value.substring(0, start) + '  ' + value.substring(end);
        textarea.selectionStart = textarea.selectionEnd = start + 2;
      }
    }
  });

  let draftTimer = null;
  textarea.addEventListener('input', () => {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      try {
        chrome.storage.local.set({ draftCode: textarea.value });
      } catch (_) {}
    }, 800);
  });

  if (!textarea.value.trim()) {
    textarea.value = editorSample(true);
    textarea.selectionStart = textarea.selectionEnd = 0;
  }
}

async function initCodeEditor() {
  const container = $("code-editor");
  if (!container || codeEditor) return;

  const isExtension = typeof chrome !== 'undefined' && !!chrome.runtime && !!chrome.runtime.id;

  if (isExtension && window.__SemplycodeCodeMirror) {
    const cm = window.__SemplycodeCodeMirror;
    try {
      codeEditor = new cm.EditorView({
        doc: editorSample(false),
        extensions: [
          cm.basicSetup,
          cm.javascript(),
          cm.oneDark,
          cm.EditorView.lineWrapping,
          cm.EditorView.theme({
            "&": { height: "100%", minHeight: "100%" },
            ".cm-scroller": { minHeight: "100%" },
          }),
        ],
        parent: container,
      });
      console.log('[Semplycode] CodeMirror 6 loaded from local bundle');
      return;
    } catch (e) {
      console.warn('[Semplycode] Bundled CodeMirror failed:', e);
    }
  }

  if (!isExtension) {
    try {
      const { EditorView, basicSetup } = await import('https://cdn.jsdelivr.net/npm/codemirror@6/dist/index.js');
      const { javascript } = await import('https://cdn.jsdelivr.net/npm/@codemirror/lang-javascript@6/dist/index.js');
      const { oneDark } = await import('https://cdn.jsdelivr.net/npm/@codemirror/theme-one-dark@6/dist/index.js');

      codeEditor = new EditorView({
        doc: editorSample(false),
        extensions: [basicSetup, javascript(), oneDark, EditorView.lineWrapping],
        parent: container,
      });
      console.log('[Semplycode] CodeMirror 6 loaded from CDN');
      return;
    } catch (e) {
      console.warn('[Semplycode] CDN CodeMirror failed, using fallback');
    }
  }

  console.log('[Semplycode] Using enhanced textarea fallback');
  container.innerHTML = `<textarea id="code-editor-fallback" spellcheck="false"></textarea>`;
  const ta = $("code-editor-fallback");
  try {
    const saved = await chrome.storage.local.get('draftCode');
    if (saved.draftCode) {
      ta.value = saved.draftCode;
      ta.selectionStart = ta.selectionEnd = 0;
    }
  } catch (_) {}
  enhanceFallbackEditor(ta);
}

function getEditorValue() {
  if (codeEditor) {
    return codeEditor.state.doc.toString();
  }
  const fallback = $("code-editor-fallback");
  return fallback ? fallback.value : "";
}

function setEditorValue(text) {
  if (codeEditor) {
    codeEditor.dispatch({
      changes: { from: 0, to: codeEditor.state.doc.length, insert: text },
    });
  } else {
    const fallback = $("code-editor-fallback");
    if (fallback) fallback.value = text;
  }
}

// ===== API =====

window.setApiBase = async function (newBase) {
  await storage.set({ apiBase: newBase });
  console.log("[Semplycode] API base salvata. Ricarica il side panel per applicare:", newBase);
};

let currentToken = null;
let currentUser = null;
let chatMessages = [];

let lastAnalyzedCode = "";
let lastAssistantReply = "";

async function initApiBase() {
  try {
    const result = await storage.get(['apiBase']);
    if (result.apiBase && typeof result.apiBase === 'string') {
      API_BASE = result.apiBase;
      console.log('[Semplycode] Usando API base personalizzata:', API_BASE);
    }
  } catch (e) {
    console.warn('[Semplycode] Errore caricamento API base, uso default', e);
  }
}

const SITE_BASE = () => API_BASE.replace(/\/api\/?$/, "");

let sharedApi = null;

function getSharedApi() {
  if (!sharedApi && window.SemplycodeAPI) {
    sharedApi = window.SemplycodeAPI.createApiClient({
      baseUrl: SITE_BASE, // i metodi del client aggiungono già /api
      getToken: () => currentToken,
      onUnauthorized: () => handleSessionExpired(),
    });
  }
  return sharedApi;
}

async function apiFetch(path, options = {}) {
  const api = getSharedApi();
  if (api) {
    return api.fetch(`/api${path}`, { ...options, headers: { ...langHeaders(), ...(options.headers || {}) } });
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...langHeaders(),
      ...(currentToken && { Authorization: `Bearer ${currentToken}` }),
      ...(options.headers || {}),
    },
  });
  return res;
}

function handleSessionExpired() {
  if (!currentToken) return;
  const email = currentUser?.email;
  currentToken = null;
  currentUser = null;
  storage.remove(["token", "user"]).catch(() => {});
  showAuth();
  const emailInput = $("auth-email");
  if (emailInput && email) emailInput.value = email;
  showToast(t("sessionExpired"));
}

// ===== Screen management =====

function showApp() {
  document.body.classList.remove("auth-mode");
}

function showAuthStep(step) {
  $("auth-email-step").style.display = step === "email" ? "flex" : "none";
  $("auth-code-step").style.display = step === "code" ? "flex" : "none";
  $("auth-error").style.display = "none";
}

function showAuth() {
  stopNotesPolling();
  showAuthStep("email");
  document.body.classList.add("auth-mode");
}

// ===== Webapp links =====

function initHubUi() {
  document.querySelectorAll(".dash-action-card").forEach((card) => {
    card.onclick = () => {
      const action = card.dataset.action;
      const base = SITE_BASE();
      if (action === "notes") chrome.tabs.create({ url: base + "/notes" });
      if (action === "settings") chrome.tabs.create({ url: base + "/settings" });
      if (action === "webapp") chrome.tabs.create({ url: base });
      if (action === "login") showAuth();
    };
  });
}

// ===== Account & plans =====

// Testi dei piani in _locales: name/tokens/note/features sono chiavi.
const ACCOUNT_PLANS = [
  {
    id: "free",
    name: "planFreeName",
    price: "0",
    tokensLabel: "planFreeTokens",
    tokensNote: "planFreeNote",
    features: ["planFreeF1", "planFreeF2", "planFreeF3", "planFreeF4", "planFreeF5"],
    popular: false,
  },
  {
    id: "starter",
    name: null, // nome proprio, uguale in tutte le lingue
    displayName: "Starter",
    price: "4.99",
    tokensLabel: "planStarterTokens",
    tokensNote: "planStarterNote",
    features: ["planStarterF1", "planStarterF2", "planStarterF3", "planStarterF4", "planStarterF5"],
    popular: false,
  },
  {
    id: "pro",
    name: null,
    displayName: "Pro",
    price: "7.99",
    tokensLabel: "planProTokens",
    tokensNote: "planProNote",
    features: ["planProF1", "planProF2", "planProF3", "planProF4", "planProF5"],
    popular: true,
  },
  {
    id: "enterprise",
    name: null,
    displayName: "Team",
    price: "—",
    tokensLabel: null,
    tokensNote: "planTeamNote",
    features: ["planTeamF1", "planTeamF2", "planTeamF3", "planTeamF4", "planTeamF5"],
    popular: false,
  },
];

function planName(plan) {
  return plan.name ? t(plan.name) : plan.displayName;
}

function planTokens(plan) {
  return plan.tokensLabel ? t(plan.tokensLabel) : "—";
}

function currentPlanId() {
  if (currentUser?.plan) return currentUser.plan;
  return "free";
}

function renderPlans() {
  const list = $("plans-list");
  if (!list) return;

  const currentId = currentPlanId();

  list.innerHTML = ACCOUNT_PLANS.map((plan) => {
    const isCurrent = plan.id === currentId;
    const popularBadge = plan.popular
      ? `<span class="plan-card-popular">${escapeHtml(t("planPopular"))}</span>`
      : "";

    return `
      <div class="plan-card ${isCurrent ? "current" : ""}">
        <div class="plan-card-head">
          <div>
            <span class="plan-card-name">${escapeHtml(planName(plan))}</span>
            ${popularBadge}
            ${isCurrent ? `<span class="plan-card-popular">${escapeHtml(t("planCurrent"))}</span>` : ""}
          </div>
          <span class="plan-card-tokens">${escapeHtml(planTokens(plan))} <span style="font-weight:500;color:var(--text-faint);">${escapeHtml(t(plan.tokensNote))}</span></span>
        </div>
        <div class="plan-card-price">
          ${escapeHtml(plan.price === "—" ? "" : plan.price === "0" ? t("planAlwaysFree") : t("planPerMonth", plan.price))}
        </div>
        <ul class="plan-card-features">
          ${plan.features.map((f) => `<li>${escapeHtml(t(f))}</li>`).join("")}
        </ul>
        <button class="btn btn-primary plan-card-cta">
          ${escapeHtml(isCurrent ? t("planCurrent") : t("planManage"))}
        </button>
      </div>
    `;
  }).join("");

  list.querySelectorAll(".plan-card-cta").forEach((btn) => {
    btn.onclick = () => chrome.tabs.create({ url: SITE_BASE() + "/pricing" });
  });
}

async function fetchAccountPlan() {
  if (!currentUser || !currentToken) return;
  try {
    const res = await apiFetch("/usage/stats");
    const data = await res.json().catch(() => ({}));
    if (data?.plan) {
      currentUser.plan = data.plan;
      await storage.set({ user: currentUser });
      updateAccountSummary();
      renderPlans();
    }
  } catch (e) {
    console.warn("[Semplycode] Impossibile recuperare il piano:", e);
  }
}

function updateAccountSummary() {
  const nameEl = $("account-plan-name");
  const tokensEl = $("account-plan-tokens");
  const subtitle = $("account-subtitle");
  if (!nameEl || !tokensEl) return;

  const plan = ACCOUNT_PLANS.find((p) => p.id === currentPlanId()) || ACCOUNT_PLANS[0];

  nameEl.textContent = plan.id === "free" ? t("accountPlanFree") : t("accountPlanNamed", planName(plan));
  tokensEl.textContent = `${planTokens(plan)} ${t(plan.tokensNote)}${
    currentUser ? ` · ${currentUser.email}` : ` · ${t("accountSignInToSync")}`
  }`;
  if (subtitle) subtitle.textContent = t("accountSubtitle");
}

// ===== Guided tour =====

// title/desc sono chiavi di _locales.
const TOUR_STEPS = [
  { selector: '.nav-item[data-section="playground"]', title: "tour1Title", desc: "tour1Desc" },
  { selector: '.nav-item[data-section="notes"]', title: "tour2Title", desc: "tour2Desc" },
  { selector: '.nav-item[data-section="account"]', title: "tour3Title", desc: "tour3Desc" },
  { selector: '#tour-btn', title: "tour4Title", desc: "tour4Desc" },
  { selector: '#theme-toggle', title: "tour5Title", desc: "tour5Desc" },
];

let tourActive = false;
let tourIndex = 0;

function positionSpotlight(step) {
  const overlay = $("tour-overlay");
  const spotlight = $("tour-spotlight");
  const tooltip = $("tour-tooltip");
  if (!overlay || !spotlight || !tooltip) return;

  const target = document.querySelector(step.selector);
  if (!target) return;

  const rect = target.getBoundingClientRect();
  const pad = 6;
  const left = Math.max(4, rect.left - pad);
  const top = Math.max(4, rect.top - pad);
  const width = rect.width + pad * 2;
  const height = rect.height + pad * 2;

  spotlight.style.inset = "auto";
  spotlight.style.left = left + "px";
  spotlight.style.top = top + "px";
  spotlight.style.width = width + "px";
  spotlight.style.height = height + "px";
  spotlight.style.background = "rgba(16, 185, 129, 0.06)";
  spotlight.style.boxShadow =
    `0 0 0 9999px rgba(2, 6, 23, 0.55), ` +
    `0 0 0 2px var(--primary), 0 0 0 5px rgba(16, 185, 129, 0.3)`;

  const viewport = { w: window.innerWidth, h: window.innerHeight };
  // Tutti i passi indicano un pulsante della barra di sinistra: il riquadro va alla sua destra.
  const leftPos = Math.max(12, Math.min(viewport.w - tooltip.offsetWidth - 8, left + width + 12));
  const topPos = Math.max(12, Math.min(viewport.h - tooltip.offsetHeight - 12, rect.top));

  tooltip.style.left = leftPos + "px";
  tooltip.style.top = topPos + "px";
}

function tourTargetVisible(step) {
  const target = document.querySelector(step.selector);
  return target && target.offsetParent !== null;
}

function showTourStep() {
  const step = TOUR_STEPS[tourIndex];
  if (!step) return;

  if (!tourTargetVisible(step)) {
    nextTourStep();
    return;
  }

  const overlay = $("tour-overlay");
  const titleEl = $("tour-title");
  const descEl = $("tour-desc");
  const labelEl = $("tour-step-label");
  const prevBtn = $("tour-prev");
  const nextBtn = $("tour-next");

  if (titleEl) titleEl.textContent = t(step.title);
  if (descEl) descEl.textContent = t(step.desc);
  if (labelEl) labelEl.textContent = `${tourIndex + 1} / ${TOUR_STEPS.length}`;
  if (prevBtn) prevBtn.style.visibility = tourIndex === 0 ? "hidden" : "visible";
  if (nextBtn) nextBtn.textContent = tourIndex === TOUR_STEPS.length - 1 ? t("tourClose") : t("tourNext");

  if (overlay) overlay.classList.add("show");
  positionSpotlight(step);
}

function nextTourStep() {
  tourIndex += 1;
  if (tourIndex >= TOUR_STEPS.length) {
    closeTour();
    return;
  }
  showTourStep();
}

function prevTourStep() {
  if (tourIndex <= 0) return;
  tourIndex -= 1;
  showTourStep();
}

function closeTour() {
  tourActive = false;
  tourIndex = 0;
  const overlay = $("tour-overlay");
  if (overlay) overlay.classList.remove("show");
  const spotlight = $("tour-spotlight");
  if (spotlight) spotlight.style.inset = "0";
}

function startTour() {
  if (tourActive) return;
  tourActive = true;
  tourIndex = 0;
  showTourStep();
}

function initTour() {
  const overlay = $("tour-overlay");
  if (!overlay) return;

  overlay.onclick = (e) => {
    if (e.target === overlay) closeTour();
  };

  const tooltip = $("tour-tooltip");
  if (tooltip) tooltip.onclick = (e) => e.stopPropagation();

  const tourBtn = $("tour-btn");
  if (tourBtn) tourBtn.onclick = startTour;

  const nextBtn = $("tour-next");
  const prevBtn = $("tour-prev");
  const skipBtn = $("tour-skip");
  if (nextBtn) nextBtn.onclick = nextTourStep;
  if (prevBtn) prevBtn.onclick = prevTourStep;
  if (skipBtn) skipBtn.onclick = closeTour;

  window.onresize = () => {
    if (tourActive) showTourStep();
  };

  storage.get("tourSeen").then((r) => {
    if (!r.tourSeen) {
      storage.set({ tourSeen: true });
      setTimeout(startTour, 600);
    }
  });
}


// ===== Auth =====

function initAuth() {
  const emailInput = $("auth-email");
  const sendBtn = $("auth-send-code");
  const codeInput = $("auth-code");
  const verifyBtn = $("auth-verify");
  const resendBtn = $("auth-resend");
  const cooldownEl = $("auth-cooldown");
  const linkInput = $("auth-link-code");
  const linkBtn = $("auth-link-submit");
  const errorBox = $("auth-error");

  let emailForCode = "";
  let cooldownTimer = null;

  const showError = (msg) => {
    errorBox.textContent = msg;
    errorBox.style.display = "block";
  };

  async function post(path, body) {
    let res;
    try {
      res = await fetch(`${API_BASE}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...langHeaders() },
        body: JSON.stringify(body),
      });
    } catch (_) {
      throw new Error(t(API_BASE.includes("localhost") ? "authErrLocal" : "authErrNetwork"));
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    if (res.status === 401 && path === "/auth/link-code") throw new Error(t("authErrLink"));
    if (res.status === 429) throw new Error(t("authErr429"));
    if (res.status >= 500) throw new Error(t("authErr500"));
    throw new Error(data.error || t("authErrSendStatus", String(res.status)));
  }

  // Supabase accetta una nuova richiesta per la stessa email ogni 60 secondi.
  function startCooldown() {
    clearInterval(cooldownTimer);
    const end = Date.now() + 60 * 1000;
    const tick = () => {
      const left = Math.ceil((end - Date.now()) / 1000);
      resendBtn.disabled = left > 0;
      cooldownEl.style.display = left > 0 ? "block" : "none";
      cooldownEl.textContent = t("authResendIn", String(left));
      if (left <= 0) clearInterval(cooldownTimer);
    };
    tick();
    cooldownTimer = setInterval(tick, 1000);
  }

  async function sendCode(email) {
    await post("/auth/send-login-code", { email });
    emailForCode = email;
    $("auth-email-display").textContent = email;
    codeInput.value = "";
    showAuthStep("code");
    startCooldown();
    codeInput.focus();
  }

  async function signIn(data, fallbackEmail) {
    if (!data.token) throw new Error(t("authErrVerify"));
    currentToken = data.token;
    currentUser = { email: data.user?.email || fallbackEmail };
    await storage.set({ token: currentToken, user: currentUser });
    codeInput.value = "";
    linkInput.value = "";
    enterApp();
  }

  sendBtn.onclick = async () => {
    const email = emailInput.value.trim();
    if (!email || !emailInput.checkValidity()) {
      showError(t("authErrEmail"));
      return;
    }
    const label = $("auth-send-code-label");
    sendBtn.disabled = true;
    label.textContent = t("authSending");
    errorBox.style.display = "none";
    try {
      await sendCode(email);
    } catch (err) {
      showError(err.message);
    } finally {
      sendBtn.disabled = false;
      label.textContent = t("authSendCode");
    }
  };

  resendBtn.onclick = async () => {
    resendBtn.disabled = true;
    errorBox.style.display = "none";
    try {
      await sendCode(emailForCode);
    } catch (err) {
      showError(err.message);
      resendBtn.disabled = false;
    }
  };

  $("auth-change-email").onclick = () => {
    showAuthStep("email");
    emailInput.focus();
  };

  verifyBtn.onclick = async () => {
    const code = codeInput.value.trim();
    if (!code) {
      showError(t("authErrCode"));
      return;
    }
    verifyBtn.disabled = true;
    verifyBtn.textContent = t("authVerifying");
    errorBox.style.display = "none";
    try {
      await signIn(await post("/auth/verify-login-code", { email: emailForCode, code }), emailForCode);
    } catch (err) {
      showError(err.message);
    } finally {
      verifyBtn.disabled = false;
      verifyBtn.textContent = t("authVerify");
    }
  };

  // Accesso con il codice generato dalla webapp in /extension-link.
  $("auth-link-open").onclick = () => chrome.tabs.create({ url: SITE_BASE() + "/extension-link" });
  linkBtn.onclick = async () => {
    const code = linkInput.value.trim();
    if (!code) return linkInput.focus();
    linkBtn.disabled = true;
    errorBox.style.display = "none";
    try {
      await signIn(await post("/auth/link-code", { code }), "");
    } catch (err) {
      showError(err.message);
    } finally {
      linkBtn.disabled = false;
    }
  };

  const submitOnEnter = (input, button) => {
    input.onkeydown = (e) => {
      if (e.key === "Enter") button.click();
    };
  };
  submitOnEnter(emailInput, sendBtn);
  submitOnEnter(codeInput, verifyBtn);
  submitOnEnter(linkInput, linkBtn);
}

// ===== Chat / messages =====

function renderMarkdown(text) {
  if (!text) return "";
  let html = escapeHtml(text);

  // I blocchi di codice restano fuori dalle regole sotto: un commento "# ..."
  // non è un titolo. Il blocco può essere ancora aperto mentre l'AI scrive.
  const blocks = [];
  html = html.replace(/```[^\n`]*\n([\s\S]*?)(?:\n?```|$)/g, (_, code) => {
    blocks.push(`<pre><code>${code}</code></pre>`);
    return `<pre>${blocks.length - 1}</pre>`;
  });
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/^### (.+)$/gm, "<h4>$1</h4>");
  html = html.replace(/^## (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^# (.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/^> (.+)$/gm, "<blockquote>$1</blockquote>");
  html = html.replace(/^---$/gm, "<hr>");

  html = html.replace(/^(?:- (.+)\n?)+/gm, (match) => {
    const items = match
      .split("\n")
      .filter((l) => l.startsWith("- "))
      .map((l) => `<li>${l.slice(2)}</li>`)
      .join("");
    return `<ul>${items}</ul>`;
  });

  html = html.replace(/^(?:\d+\. (.+)\n?)+/gm, (match) => {
    const items = match
      .split("\n")
      .filter((l) => /^\d+\. /.test(l))
      .map((l) => `<li>${l.replace(/^\d+\. /, "")}</li>`)
      .join("");
    return `<ol>${items}</ol>`;
  });

  html = html.replace(/\n\n/g, "</p><p>");
  html = html.replace(/\n/g, "<br>");
  // Titoli, elenchi e blocchi hanno già i loro margini: niente a capo attorno.
  html = html.replace(/(?:<br>|<\/p><p>)*(<(?:h[2-4]|ul|ol|pre|blockquote|hr)>)/g, "$1");
  html = html.replace(/(<\/(?:h[2-4]|ul|ol|pre|blockquote)>|<hr>)(?:<br>|<\/p><p>)*/g, "$1");
  html = html.replace(/<pre>(\d+)<\/pre>/g, (_, i) => blocks[i]);

  if (!html.startsWith("<")) {
    html = `<p>${html}</p>`;
  }

  return `<div class="markdown">${html}</div>`;
}

function addMessage(role, text) {
  const container = $("chat-messages");
  if (!container) return;

  const div = document.createElement("div");
  div.className = role === "user" ? "msg msg-user" : "msg msg-ai";
  if (role === "user") {
    div.textContent = text;
  } else {
    div.innerHTML = renderMarkdown(text);
  }

  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  chatMessages.push({ role, content: text });
}

function addLoadingMessage() {
  const container = $("chat-messages");
  const div = document.createElement("div");
  div.className = "msg msg-loading";
  div.textContent = t("analysisInProgress");
  const dots = document.createElement("span");
  dots.className = "dots";
  div.appendChild(dots);
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return div;
}

function addStreamingMessage() {
  const container = $("chat-messages");
  const div = document.createElement("div");
  div.className = "msg msg-ai msg-streaming";
  div.dataset.raw = "";
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return {
    el: div,
    append(chunk) {
      div.dataset.raw += chunk;
      div.innerHTML = renderMarkdown(div.dataset.raw);
      container.scrollTop = container.scrollHeight;
    },
    finalize() {
      div.classList.remove("msg-streaming");
      const final = div.dataset.raw;
      div.innerHTML = renderMarkdown(final);
      return final;
    },
  };
}

function clearChat() {
  const container = $("chat-messages");
  if (container) container.innerHTML = "";
  chatMessages = [];
  lastAssistantReply = "";
}

let activeStream = null;

// Una sola risposta alla volta: una nuova richiesta interrompe la precedente,
// che non chiama più onDone né onError.
async function sendToAIStream(messages, onChunk, onDone, onError) {
  activeStream?.abort();
  const controller = new AbortController();
  activeStream = controller;
  const finish = (full) => (full.trim() ? onDone(full) : onError(t("errEmptyAnswer")));
  try {
    const res = await apiFetch("/chat", {
      method: "POST",
      body: JSON.stringify({ messages, stream: true, analysisType: currentMode }),
      signal: controller.signal,
    });

    if (!res.ok) {
      let data = {};
      try { data = await res.json(); } catch (_) {}
      onError(data.error || t("errAiStatus", String(res.status)));
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullContent = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const dataStr = trimmed.slice(5).trim();
        if (!dataStr || dataStr === "[DONE]") continue;
        try {
          const parsed = JSON.parse(dataStr);
          if (parsed.done) { finish(fullContent); return; }
          const chunk = parsed.content || parsed?.choices?.[0]?.delta?.content || "";
          if (chunk) { fullContent += chunk; onChunk(chunk); }
        } catch (_) {}
      }
    }
    finish(fullContent);
  } catch (err) {
    if (!controller.signal.aborted) onError(err.message || t("errStreaming"));
  }
}

let currentMode = "correction";
const MODE_HINTS = {
  correction: "modeHintCorrection",
  revision: "modeHintRevision",
  creation: "modeHintCreation",
};
function updateModeHint() {
  const hint = $("mode-hint");
  if (!hint) return;
  hint.textContent = MODE_HINTS[currentMode] ? t(MODE_HINTS[currentMode]) : "";
  hint.style.display = hint.textContent ? "block" : "none";
  const btn = $("analyze-btn");
  if (btn && !btn.disabled) {
    if (currentMode === "creation") btn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg> ' + escapeHtml(t("create"));
    else if (currentMode === "revision") btn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg> ' + escapeHtml(t("revise"));
    else btn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg> ' + escapeHtml(t("analyze"));
  }
}

let runAnalysis = null;

function initPlayground() {
  const analyzeBtn = $("analyze-btn");
  const chatInput = $("chat-input");
  const chatSend = $("chat-send");
  const modeSelect = $("mode-select");

  if (modeSelect) {
    try { const saved = localStorage.getItem("semplycode:mode"); if (saved) currentMode = saved; } catch(_) {}
    modeSelect.value = currentMode;
    updateModeHint();
    modeSelect.onchange = () => {
      currentMode = modeSelect.value;
      try { localStorage.setItem("semplycode:mode", currentMode); } catch(_) {}
      updateModeHint();
    };
  }

  if (!analyzeBtn) return;

  const saveNoteBtn = $("save-note-btn");
  if (saveNoteBtn) {
    saveNoteBtn.onclick = () => {
      if (!currentToken) {
        showToast(t("toastSignInToSave"));
        showAuth();
        return;
      }
      saveCurrentNote();
    };
  }

  const copyNoteBtn = $("copy-note-btn");
  if (copyNoteBtn) {
    copyNoteBtn.onclick = async () => {
      if (!lastAssistantReply) {
        showToast(t("toastNothingToCopy"));
        return;
      }
      try {
        await navigator.clipboard.writeText(lastAssistantReply);
        copyNoteBtn.textContent = t("copied");
        setTimeout(() => (copyNoteBtn.textContent = t("copy")), 1500);
      } catch (e) {
        showToast(t("toastCopyFailed", e.message));
      }
    };
  }

  function setBusy(on) {
    analyzeBtn.disabled = on;
    chatSend.disabled = on;
    if (on) analyzeBtn.textContent = t("analyzing");
    else updateModeHint();
  }

  runAnalysis = () => {
    const code = getEditorValue().trim();
    if (!code) { showToast(t("toastEnterCode")); return; }

    lastAnalyzedCode = code;
    storage.set({ draftCode: code });
    clearChat();
    const modeLabel = currentMode === 'creation' ? t("userMsgCreate") : currentMode === 'revision' ? t("userMsgRevise") : t("userMsgCorrect");
    addMessage("user", modeLabel);
    setBusy(true);

    // La risposta dell'AI segue la lingua del pannello.
    const systemPrompts = {
      correction: t("promptCorrection"),
      revision: t("promptRevision"),
      creation: t("promptCreation"),
    };
    const messages = [
      { role: "system", content: systemPrompts[currentMode] || systemPrompts.correction },
      { role: "user", content: `${t("promptModeLabel")}: ${currentMode}\n${t("promptCodeContextLabel")}:\n\`\`\`\n${code}\n\`\`\`` },
    ];

    const streaming = addStreamingMessage();
    sendToAIStream(
      messages,
      (chunk) => streaming.append(chunk),
      (full) => {
        lastAssistantReply = streaming.finalize();
        chatMessages.push({ role: "assistant", content: lastAssistantReply });
        setBusy(false);
      },
      (err) => {
        streaming.el.remove();
        addMessage("assistant", t("errorPrefix") + ": " + err);
        setBusy(false);
      }
    );
  };
  analyzeBtn.onclick = runAnalysis;

  const sendChat = async () => {
    const question = chatInput.value.trim();
    if (!question || chatSend.disabled) return;

    const code = getEditorValue().trim();
    addMessage("user", question);
    chatInput.value = "";
    setBusy(true);

    const systemCtx = code
      ? `${t("promptChatCodeIntro")}\n\`\`\`\n${code}\n\`\`\`\n${t("promptChatAnswer")}`
      : t("promptChatNoCode");

    const messages = [
      { role: "system", content: systemCtx },
      ...chatMessages.slice(-8),
    ];

    const streaming = addStreamingMessage();
    sendToAIStream(
      messages,
      (chunk) => streaming.append(chunk),
      (full) => {
        lastAssistantReply = streaming.finalize();
        chatMessages.push({ role: "assistant", content: lastAssistantReply });
        setBusy(false);
      },
      (err) => {
        streaming.el.remove();
        addMessage("assistant", t("errorPrefix") + ": " + err);
        setBusy(false);
      }
    );
  };

  setBusy(false); // dopo un'uscita a metà risposta
  chatSend.onclick = sendChat;
  chatInput.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendChat(); }
  };
}

// ===== Codice in arrivo dalla pagina =====

// Pagina da cui arriva l'ultimo codice, per il campo "fonte" della nota.
let lastSource = { code: "", url: "" };
let pendingQueue = Promise.resolve();

// In fila, così apertura del pannello e avviso di storage non leggono la
// stessa richiesta due volte (e l'analisi non consuma il doppio dei crediti).
function consumePendingAnalysis() {
  pendingQueue = pendingQueue
    .then(async () => {
      // Senza accesso la richiesta resta in attesa fino al login.
      if (!currentToken && !DEV_BYPASS_AUTH) return;
      const { pendingAnalysis } = await chrome.storage.session.get("pendingAnalysis");
      if (!pendingAnalysis) return;
      // Con più finestre aperte risponde solo il pannello di quella giusta.
      const win = await chrome.windows.getCurrent();
      if (pendingAnalysis.windowId !== win.id) return;
      await chrome.storage.session.remove("pendingAnalysis");

      lastSource = { code: pendingAnalysis.code, url: pendingAnalysis.url };
      document.querySelector('.nav-item[data-section="playground"]')?.click();
      setEditorValue(pendingAnalysis.code);
      runAnalysis();
    })
    .catch((err) => console.warn("[Semplycode] Codice selezionato non caricato:", err));
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "session" && changes.pendingAnalysis?.newValue) consumePendingAnalysis();
});

// ===== Notes (Cassetto) =====

async function saveCurrentNote() {
  const code = lastAnalyzedCode || getEditorValue().trim();
  const explanation = lastAssistantReply;
  if (!code || !explanation) {
    showToast(t("noteAnalyzeFirst"));
    return;
  }

  const sourceUrl = lastSource.code === code ? lastSource.url : await currentTabUrl();
  // Il linguaggio è quello del primo blocco di codice nella risposta.
  const language = explanation.match(/```(\w+)/)?.[1];
  try {
    const res = await apiFetch("/notes", {
      method: "POST",
      body: JSON.stringify({
        snippet_code: code,
        explanation,
        language,
        source_type: "extension",
        source_url: sourceUrl || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || t("noteErrSave"));

    apiFetch(`/notes/${data.note.id}/categorize`, { method: "POST" }).catch(() => {});
    lastAssistantReply = "";
    showToast(t("noteSaved"));
  } catch (err) {
    showToast(t("errorPrefix") + ": " + err.message);
  }
}

async function loadNotes() {
  const listEl = $("notes-list");
  const detailEl = $("notes-detail");
  const subtitle = $("notes-subtitle");
  if (!listEl) return;

  detailEl.style.display = "none";
  listEl.style.display = "flex";

  if (!currentToken) {
    listEl.innerHTML =
      `<div class="notes-empty">${escapeHtml(t("notesSignIn"))}<br/><button id="notes-login-prompt" class="btn btn-primary">${escapeHtml(t("notesSignInNow"))}</button></div>`;
    $("notes-login-prompt")?.addEventListener("click", () => {
      showAuth();
    });
    return;
  }

  listEl.innerHTML = `<div class="notes-loading">${escapeHtml(t("notesLoading"))}</div>`;

  try {
    const res = await apiFetch("/notes");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || t("notesErrLoad"));
    const notes = data.notes || [];
    if (subtitle) subtitle.textContent = t("notesCount", String(notes.length));

    apiFetch("/notes/categorize-pending", { method: "POST" }).catch(() => {});

    if (!notes.length) {
      listEl.innerHTML =
        `<div class="notes-empty">${escapeHtml(t("notesEmpty"))}<br/>${escapeHtml(t("notesEmptyHint"))}</div>`;
      return;
    }

    listEl.innerHTML = notes
      .map(
        (n) => `
      <div class="notes-item" data-note-id="${n.id}">
        <div class="notes-item-head">
          <span class="notes-item-title">${escapeHtml(n.title || t("noteDefaultTitle"))}</span>
          ${n.status === "pending" ? `<span class="notes-badge notes-badge-pending">${escapeHtml(t("notePending"))}</span>` : ""}
        </div>
        <div class="notes-item-meta">${escapeHtml(n.language)} · ${new Date(n.created_at).toLocaleDateString(t("dateLocale"))}</div>
        ${n.categories && n.categories.length ? `<div class="notes-item-cats">${n.categories.map((c) => `<span class="notes-chip">${escapeHtml(c.name)}</span>`).join("")}</div>` : ""}
      </div>`,
      )
      .join("");

    listEl.querySelectorAll(".notes-item").forEach((el) => {
      el.addEventListener("click", () => openNoteDetail(el.dataset.noteId));
    });
  } catch (err) {
    listEl.innerHTML = `<div class="notes-empty">${escapeHtml(t("errorPrefix"))}: ${escapeHtml(err.message)}</div>`;
  }
}

async function openNoteDetail(noteId) {
  const listEl = $("notes-list");
  const detailEl = $("notes-detail");
  if (!listEl || !detailEl) return;

  listEl.style.display = "none";
  detailEl.style.display = "block";
  detailEl.innerHTML = `<div class="notes-loading">${escapeHtml(t("noteLoading"))}</div>`;

  try {
    const res = await apiFetch(`/notes/${noteId}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || t("noteErrLoad"));
    const n = data.note;
    const sourceHost = n.source_url ? (() => { try { return new URL(n.source_url).hostname; } catch (e) { return ""; } })() : "";

    detailEl.innerHTML = `
      <button id="notes-back" class="btn btn-soft" style="width:auto; padding:6px 14px; font-size:12px; margin-bottom:12px;">${escapeHtml(t("noteBack"))}</button>
      <div class="notes-detail-card">
        <div class="note-title">${escapeHtml(n.title || t("noteDefaultTitle"))}</div>
        <div class="note-meta">${escapeHtml(n.language)} · ${new Date(n.created_at).toLocaleDateString(t("dateLocale"))}${sourceHost ? ` · ${escapeHtml(t("noteFrom", sourceHost))}` : ""}</div>
        ${(n.categories || []).length ? `<div class="notes-item-cats">${n.categories.map((c) => `<span class="notes-chip">${escapeHtml(c.name)}</span>`).join("")}</div>` : ""}
        <div class="notes-label">${escapeHtml(t("noteOriginalCode"))}</div>
        <pre class="notes-code">${escapeHtml(n.snippet_code)}</pre>
        <div class="notes-label">${escapeHtml(t("noteExplanation"))}</div>
        <div class="notes-explain">${renderMarkdown(n.explanation)}</div>
        ${n.related && n.related.length ? `<div class="notes-label">${escapeHtml(t("noteRelated"))}</div>${n.related.map((r) => `<div class="notes-related">${escapeHtml(r.title)}</div>`).join("")}` : ""}
        <div class="note-actions">
          <button id="notes-open-webapp" class="btn btn-primary">${escapeHtml(t("noteOpenWebapp"))}</button>
          <button id="notes-delete" class="btn btn-danger">${escapeHtml(t("noteDelete"))}</button>
        </div>
      </div>`;

    $("notes-back").addEventListener("click", () => {
      detailEl.style.display = "none";
      listEl.style.display = "flex";
      loadNotes();
    });
    $("notes-open-webapp").addEventListener("click", () => {
      chrome.tabs.create({ url: `${SITE_BASE()}/notes?note=${noteId}` });
    });
    $("notes-delete").addEventListener("click", async () => {
      if (!confirm(t("noteDeleteConfirm"))) return;
      const del = await apiFetch(`/notes/${noteId}`, { method: "DELETE" });
      if (del.ok) {
        detailEl.style.display = "none";
        listEl.style.display = "flex";
        loadNotes();
      }
    });
  } catch (err) {
    detailEl.innerHTML = `<div class="notes-empty">${escapeHtml(t("errorPrefix"))}: ${escapeHtml(err.message)}</div>`;
  }
}

// ===== Polling note =====

let notesRefreshTimer = null;

function startNotesPolling() {
  stopNotesPolling();
  notesRefreshTimer = setInterval(() => {
    const detailEl = $("notes-detail");
    if (detailEl && detailEl.style.display === "none") {
      loadNotes();
    }
  }, 30000);
}

function stopNotesPolling() {
  if (notesRefreshTimer) {
    clearInterval(notesRefreshTimer);
    notesRefreshTimer = null;
  }
}

// ===== Navigation =====

function initNavigation() {
  const navItems = document.querySelectorAll(".nav-item");
  const sections = {
    playground: $("section-playground"),
    notes: $("section-notes"),
    account: $("section-account"),
  };

  function activate(sectionName) {
    navItems.forEach((item) => {
      item.classList.toggle("active", item.dataset.section === sectionName);
    });

    Object.keys(sections).forEach((key) => {
      const el = sections[key];
      if (!el) return;
      el.classList.toggle("active", key === sectionName);
    });
  }

  navItems.forEach((item) => {
    // Theme/lang/tour hanno classe nav-item ma NON sono sezioni: non devono
    // sovrascrivere l'onclick impostato da initTheme()/initTour().
    if (!item.dataset.section) return;
    item.onclick = () => {
      const target = item.dataset.section;
      if (!target) return;
      activate(target);
      if (target === "playground") {
        if (!codeEditor && !$("code-editor-fallback")) {
          initCodeEditor();
        }
        requestAnimationFrame(() => {
          if (codeEditor?.requestMeasure) codeEditor.requestMeasure();
        });
      }
      if (target === "notes") {
        loadNotes();
        startNotesPolling();
      } else {
        stopNotesPolling();
      }
    };
  });

  const initial = document.querySelector(".nav-item.active") || navItems[0];
  if (initial) {
    activate(initial.dataset.section || "playground");
  }
}

// ===== Account =====

function populateAccount() {
  const chip = $("user-chip");
  const userEmailEl = $("user-email");
  const logoutBtn = $("logout-btn");

  if (chip) chip.style.display = "inline-flex";
  if (userEmailEl) userEmailEl.textContent = currentUser?.email || t("guest");
  if (chip) chip.title = currentUser?.email || "";
  document.querySelector('[data-action="login"]').hidden = !!currentUser;
  if (logoutBtn) logoutBtn.style.display = currentUser ? "inline-flex" : "none";

  updateAccountSummary();
}

function initSettings() {
  const logoutBtn = $("logout-btn");

  const logout = async () => {
    await storage.remove(["token", "user"]);
    currentToken = null;
    currentUser = null;
    activeStream?.abort();
    clearChat();
    populateAccount();
    showAuth();
  };

  if (logoutBtn) logoutBtn.onclick = logout;
}

// ===== Lingua del pannello =====

// Aggiorna tutti i testi: quelli fissi (data-i18n) e quelli generati dal codice.
function applyLanguage() {
  document.documentElement.lang = I18n.lang;
  I18n.apply(document);
  const label = $("lang-label");
  if (label) label.textContent = I18n.lang.toUpperCase();

  updateModeHint();
  renderPlans();
  populateAccount();
  if (tourActive) showTourStep();

  const notesSection = $("section-notes");
  const detailEl = $("notes-detail");
  if (notesSection?.classList.contains("active") && detailEl?.style.display === "none") {
    loadNotes();
  }
}

async function switchLanguage(lang) {
  if (!lang || lang === I18n.lang) return;
  await I18n.setLang(lang);
  applyLanguage();
}

async function initLanguage() {
  await I18n.setLang(await I18n.resolveLang(SITE_BASE()));
  applyLanguage();

  const toggle = $("lang-toggle");
  if (toggle) {
    toggle.onclick = async () => {
      const next = I18n.lang === "it" ? "en" : "it";
      // Scelta esplicita: il background aggiorna anche il menu contestuale.
      await storage.set({ language: next });
      switchLanguage(next);
    };
  }

  // Cambio arrivato dal background (per esempio lingua cambiata nella webapp).
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.resolvedLang) {
      switchLanguage(I18n.normalize(changes.resolvedLang.newValue));
    }
  });
}

// ===== Main init =====

async function enterApp() {
  showApp();
  initNavigation();
  initHubUi();
  initPlayground();
  initSettings();
  initTour();
  populateAccount();
  fetchAccountPlan();
  await initCodeEditor();
  consumePendingAnalysis();
}

async function init() {
  await initApiBase();
  await initLanguage();
  await initTheme();
  initAuth();

  if (DEV_BYPASS_AUTH) {
    currentUser = { email: "dev@local" };
    enterApp();
    return;
  }

  // Flusso auth-first: senza sessione salvata l'estensione resta sulla
  // schermata di accesso (login con codice email).
  const saved = await storage.get(["token", "user"]);
  if (saved.token && saved.user) {
    currentToken = saved.token;
    currentUser = saved.user;
    enterApp();
  }
}

init();