// Semplycode Extension Background Service Worker (Manifest V3)

importScripts("i18n.js");
const I18n = self.SemplycodeI18n;

// ===== Lingua (italiano / inglese) =====
// La lingua scelta viene risolta qui (vedi i18n.js) e salvata in
// chrome.storage.local: `resolvedLang` per il pannello e `uiStrings` con i
// testi del pulsante sulla pagina, che il content script legge da lì.

const PROD_SITE = "https://semplycode.vercel.app";
const CONTENT_SCRIPT_KEYS = ["floatAnalyze", "floatTitle", "floatOpening"];

async function siteBase() {
  try {
    const { apiBase } = await chrome.storage.local.get("apiBase");
    if (typeof apiBase === "string" && apiBase) return apiBase.replace(/\/api\/?$/, "");
  } catch (_) {}
  return PROD_SITE;
}

let menuQueue = Promise.resolve();

// Menu contestuale: ricreato a ogni cambio di lingua. Le chiamate sono messe
// in fila per non creare due volte lo stesso id.
function buildContextMenus() {
  menuQueue = menuQueue
    .then(async () => {
      await chrome.contextMenus.removeAll();
      const create = (props) =>
        new Promise((resolve) => {
          chrome.contextMenus.create(props, () => {
            if (chrome.runtime.lastError) {
              console.warn("[Semplycode] Menu contestuale:", chrome.runtime.lastError.message);
            }
            resolve();
          });
        });
      await create({ id: "explain-code", title: I18n.t("menuExplain"), contexts: ["selection"] });
    })
    .catch((err) => console.warn("[Semplycode] Menu contestuale non creato:", err));
  return menuQueue;
}

async function refreshLanguage() {
  const base = await siteBase();
  const { lastCookieLang } = await chrome.storage.local.get("lastCookieLang");
  if (!lastCookieLang) {
    // Primo avvio: il cookie attuale è il punto di partenza, non un cambio.
    const cookieLang = await I18n.cookieLang(base);
    if (cookieLang) await chrome.storage.local.set({ lastCookieLang: cookieLang });
  }
  const lang = await I18n.setLang(await I18n.resolveLang(base));
  const uiStrings = {};
  for (const key of CONTENT_SCRIPT_KEYS) uiStrings[key] = I18n.t(key);
  await chrome.storage.local.set({ resolvedLang: lang, uiStrings });
  await buildContextMenus();
}

chrome.runtime.onInstalled.addListener(() => {
  refreshLanguage();
});

chrome.runtime.onStartup.addListener(() => {
  refreshLanguage();
});

// Cambio lingua dal pannello o cambio del server configurato.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.language || changes.apiBase) refreshLanguage();
});

// Cambio lingua nella webapp. La webapp riscrive il cookie a ogni visita:
// conta solo quando il valore cambia davvero, e in quel caso vince sulla
// scelta fatta in precedenza nel pannello.
chrome.cookies.onChanged.addListener(async ({ cookie, removed }) => {
  if (removed || cookie.name !== "ui-lang") return;
  const host = cookie.domain.replace(/^\./, "");
  const sites = [await siteBase(), ...I18n.KNOWN_SITES];
  if (!sites.some((site) => { try { return new URL(site).hostname === host; } catch (_) { return false; } })) return;
  const lang = I18n.normalize(cookie.value);
  if (!lang) return;
  const { lastCookieLang, language } = await chrome.storage.local.get(["lastCookieLang", "language"]);
  if (lang === lastCookieLang) return;
  await chrome.storage.local.set({ lastCookieLang: lang });
  // Primo cookie visto (prima visita alla webapp): non è una scelta nuova,
  // la lingua scelta nel pannello resta.
  if (language && lastCookieLang) {
    await chrome.storage.local.remove("language"); // onChanged chiama refreshLanguage
  } else {
    refreshLanguage();
  }
});

// ===== Dalla pagina al pannello =====

// Va chiamata prima di qualsiasi await: Chrome apre il pannello solo durante
// il gesto dell'utente.
function openPanel(windowId) {
  chrome.sidePanel.open({ windowId }).catch((err) => {
    console.warn("[Semplycode] Impossibile aprire il pannello laterale:", err);
  });
}

// Unico passaggio verso il pannello, aperto o ancora da aprire: lui legge
// `pendingAnalysis` e lo cancella, così ogni richiesta parte una volta sola.
function queueAnalysis(code, url, windowId) {
  if (!code.trim()) return;
  chrome.storage.session.set({
    pendingAnalysis: { code: code.trim(), url: url || "", windowId },
  });
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "explain-code" || !info.selectionText || !tab) return;
  openPanel(tab.windowId);
  // selectionText perde gli a capo: il testo vero lo dà il content script,
  // che manca nelle pagine protette e nei PDF.
  const reply = await chrome.tabs
    .sendMessage(tab.id, { action: "get-selection" }, { frameId: info.frameId || 0 })
    .catch(() => null);
  queueAnalysis(reply?.text || info.selectionText, info.pageUrl, tab.windowId);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action !== "analyze-selection" || !message.code || !sender.tab) return;
  openPanel(sender.tab.windowId);
  queueAnalysis(message.code, sender.url, sender.tab.windowId);
  sendResponse({ ok: true });
});

// Configure side panel behavior to open when clicking the extension icon
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error(error));
