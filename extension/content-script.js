// Iniettato in tutte le pagine: mostra "Analizza con Semplycode" quando si
// seleziona del codice. Il riconoscimento sta in code-detect.js.

const MAX_SELECTION_LEN = 12000;

// Solo contenitori che esistono per mostrare codice. Classi generiche come
// "highlight" o l'attributo data-lang si trovano anche intorno alla prosa.
const CODE_CONTAINERS =
  'pre, code, kbd, samp, tt, .hljs, .cm-content, .cm-editor, .monaco-editor, .CodeMirror, .blob-code, .react-code-lines, .code-block';

let floatBtn = null;

// Testi del pulsante nella lingua dell'estensione: il background li salva in
// chrome.storage.local (`uiStrings`); prima di allora vale la lingua di Chrome.
let uiStrings = {};

function t(key) {
  return uiStrings[key] || chrome.i18n.getMessage(key) || key;
}

try {
  chrome.storage.local.get('uiStrings', (data) => {
    if (!chrome.runtime.lastError && data && data.uiStrings) uiStrings = data.uiStrings;
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.uiStrings) uiStrings = changes.uiStrings.newValue || {};
  });
} catch (_) {
  // Estensione ricaricata: il contesto del content script non è più valido.
}

function removeUi() {
  if (floatBtn) floatBtn.remove();
  floatBtn = null;
}

function closestCode(node) {
  const el = node && node.nodeType === Node.ELEMENT_NODE ? node : node && node.parentElement;
  return el ? el.closest(CODE_CONTAINERS) : null;
}

/** Testo selezionato, con gli a capo: { text, inCode, rect }. rect manca nei campi di testo. */
function readSelection() {
  // La vista codice di GitHub e molti editor usano una textarea trasparente:
  // lì window.getSelection() non dà né contenitore né posizione.
  const field = document.activeElement;
  if (field && field.tagName === 'TEXTAREA' && field.selectionStart !== field.selectionEnd) {
    return { text: field.value.slice(field.selectionStart, field.selectionEnd), inCode: false, rect: null };
  }

  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  const start = closestCode(range.startContainer);
  return {
    text: sel.toString(),
    // Il triplo clic su un <pre> estende la selezione all'elemento successivo.
    inCode: !!closestCode(range.commonAncestorContainer) || (!!start && start.tagName === 'PRE'),
    rect: range.getBoundingClientRect(),
  };
}

function showFloatButton(rect, text) {
  removeUi();

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'semplycode-float-analyze';
  btn.innerHTML = `
    <span class="semplycode-float-icon" aria-hidden="true">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4L2 12l6 8"/><path d="M16 4l6 8-6 8"/></svg>
    </span>
  `;
  btn.append(t('floatAnalyze'));
  btn.title = t('floatTitle');

  document.body.appendChild(btn);
  const top = Math.min(rect.bottom + 8, window.innerHeight - btn.offsetHeight - 8);
  const left = Math.min(rect.left + (rect.width - btn.offsetWidth) / 2, window.innerWidth - btn.offsetWidth - 8);
  btn.style.top = `${Math.max(8, top)}px`;
  btn.style.left = `${Math.max(8, left)}px`;

  // Il clic non deve togliere la selezione.
  btn.addEventListener('mousedown', (e) => e.preventDefault());
  btn.addEventListener('click', () => {
    btn.disabled = true;
    btn.textContent = t('floatOpening');
    setTimeout(() => btn.remove(), 1200);
    try {
      chrome.runtime.sendMessage({ action: 'analyze-selection', code: text.slice(0, MAX_SELECTION_LEN) }, () => {
        void chrome.runtime.lastError;
        btn.remove();
      });
    } catch (_) {
      btn.remove(); // estensione ricaricata: la pagina va aggiornata
    }
  });

  floatBtn = btn;
}

function onSelectionEnd(point) {
  const selection = readSelection();
  const text = selection ? selection.text.trim() : '';
  const isCode =
    !!text &&
    ((selection.inCode && text.length >= 8) ||
      self.SemplycodeDetect.looksLikeCode(text.slice(0, MAX_SELECTION_LEN)));
  if (!isCode) {
    removeUi();
    return;
  }
  const rect = selection.rect;
  const visible = rect && (rect.width || rect.height);
  showFloatButton(visible ? rect : { bottom: point.y, left: point.x, width: 0 }, selection.text);
}

document.addEventListener('mouseup', (e) => {
  // Il clic sul pulsante stesso non è una nuova selezione.
  if (floatBtn && floatBtn.contains(e.target)) return;
  const point = { x: e.clientX, y: e.clientY };
  setTimeout(() => onSelectionEnd(point), 10);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') removeUi();
});

document.addEventListener('scroll', removeUi, true);

// Menu contestuale: info.selectionText arriva senza gli a capo, quindi il
// background chiede qui il testo originale.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.action !== 'get-selection') return;
  const selection = readSelection();
  sendResponse({ text: selection ? selection.text.slice(0, MAX_SELECTION_LEN) : '' });
});
