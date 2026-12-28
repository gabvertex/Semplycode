// Riconosce se un testo selezionato è codice. Caricato prima di content-script.js.
//
// Lavora riga per riga: una riga è codice se ha una forma che la prosa non ha
// (assegnazione, chiamata, tag, parentesi graffa...), è prosa se contiene cinque
// parole di fila o si chiude come una frase. Vince il tipo di riga più frequente.

(function (g) {
  "use strict";

  const URLS = /\bhttps?:\/\/\S+/g;
  const BLOCK_TEXT = /"""[\s\S]*?"""|'''[\s\S]*?'''|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g;
  // L'apostrofo dentro una parola (l'utente, don't) non apre una stringa.
  const STRINGS = /"(?:\\.|[^"\\\n])*"|(?<![\p{L}\d])'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/gu;
  const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*(?:\s|\/|$)|#(?!\s*(?:include|define|if|endif|pragma)\b)(?:\s|!|$)|--\s)/;

  const PROSE_RUN = /(?:\p{L}{2,}[,:;]?\s+){4}\p{L}{2,}/u;
  const SENTENCE = /^\s*\p{Lu}[\p{L}'’]*\s.*[\p{L})][.!?…]$/u;

  const SQL =
    /\bSELECT\b[\s\S]+\bFROM\b|\bINSERT\s+INTO\b|\bDELETE\s+FROM\b|\bUPDATE\s+\S+\s+SET\b|\b(?:CREATE|ALTER|DROP)\s+(?:TABLE|INDEX|VIEW|DATABASE|FUNCTION|TRIGGER)\b/;
  const SQL_LOWER =
    /^\s*(?:select\s+(?:\*|[\w.]+(?:\s*,\s*[\w.]+)*|\w+\(.*\))\s+from\s+[\w."]+\s*(?:;|$|where\b|join\b|order\b|limit\b|left\b|inner\b|group\b)|insert\s+into\s+\w+\s*(?:\(|values)|delete\s+from\s+\w+\s*(?:;|$|where\b)|update\s+\w+\s+set\s+\w+\s*=|(?:create|alter|drop)\s+table\s+(?:if\s+(?:not\s+)?exists\s+)?[\w."]+\s*(?:\(|;|$))/im;

  const CODE_LINE = [
    // assegnazione, anche con tipo o operatore: x = 1, let a: number = 2, n += 1
    /(?:^|[\s({[,;*&])[\w$@.\])>[]+\s*(?::\s*[\w<>[\]|.]+\s*)?(?:\*\*|<<|>>|[-+*/%|&^?:])?=(?![=>])\s*\S/,
    /===|!==|[\w)\]"]\s*(?:==|!=)\s*\S|&&|\|\||\w::\w|\+\+|\?\?|\w\?\.\w/,
    /[\w)]\s*=>|\w->\w|\)\s*->/,
    // chiamate; file(s) e simili sono prosa
    /[\w$\])]\.[\w$]+\(|\b[\w$]{2,}\((?!(?:s|es|e|i|a|o|n)\))/,
    /\bfunction\s*\*?\s*[\w$]*\s*\(|\b(?:def|fn|func|fun)\s+[\w$]+\s*[<(]/,
    /^\s*(?:[a-z]+\s+){0,3}(?:class|interface|enum|struct|trait|impl|namespace|record)\s+[A-Za-z_][\w<>, ]*(?:\s+(?:extends|implements|for)\s+[\w<>., ]+)?(?:\([\w., ]*\))?\s*[{:]?$/,
    /^\s*import\s+(?:""|.*\bfrom\s+"")|^\s*(?:import|package|using|use)\s+[\w.*:\\]+(?:\s+as\s+\w+)?\s*;?\s*$|^\s*from\s+[\w.]+\s+import\b/,
    /^\s*export\s+(?:default|const|function|class|type|interface|async|\{|\*)/,
    /^\s*#\s*(?:include|define|ifdef|ifndef|if|endif|pragma)\b/,
    /^\s*(?:const|let|var|val)\s+[\w${[]+.*(?:;|=)/,
    /^\s*(?:(?:public|private|protected|static|final|readonly|abstract)\s+)+[\w<>[\]?]+\s+[\w$]+\s*(?:[;={(]|$)/,
    /<\/[a-zA-Z][\w.:-]*\s*>|<!DOCTYPE|<[a-zA-Z][\w.:-]*(?:\s+[\w:@.-]+(?:=(?:""|\{[^}]*\}))?)*\s*\/?>/,
    /^\s*(?:\}\s*)?(?:else\s+)?(?:if|for|while|switch|catch|foreach|until)\s*\(/,
    /^\s*(?:else|try|finally|except(?:\s+[\w.]+(?:\s+as\s+\w+)?)?)\s*:$|^\s*(?:async\s+)?for\s+[\w\s,()]+\s+in\s+.+:$|^\s*(?:if|elif|while)\s+.*(?:[<>=.([%]|\b(?:not|in|is)\b).*:$/,
    /^\s+return\b|^\s*(?:return|throw|yield|break|continue|goto|raise)\b[^;]*;\s*$/,
    /\{\s*$|^\s*[}\])]|\{[^{}]*[:;][^{}]*\}/,
    /^\s*def\s+[\w.]+[?!]?\s*$|^\s*end;?$/,
    /[\w)\]"]\s*;\s*$(?<=[()[\]=.+\-*/<>"$].*)/,
    /^\s*(?:--)?[a-z-]+\s*:\s*[^;:]+;\s*$/,
    /^\s*""\s*:\s*(?:""|[\d[{]|true|false|null)/,
    /^\s*(?:\$\s+)?(?:sudo\s+)?(?:npm|npx|pnpm|yarn|git|docker|kubectl|pip3?|brew|apt(?:-get)?|curl|wget|cargo|composer|conda|ssh|chmod|mkdir|python3?|node|go)\s+(?:-{1,2}\w|[\w@./:-]+)/,
  ];

  const MIN_LENGTH = 8;

  function looksLikeCode(text) {
    const source = String(text || "").replace(URLS, " ").trim();
    if (source.length < MIN_LENGTH) return false;
    if (SQL.test(source) || SQL_LOWER.test(source)) return true;

    const lines = source
      .replace(BLOCK_TEXT, " ")
      .replace(STRINGS, '""')
      .split("\n")
      .filter((line) => line.trim() && !COMMENT_LINE.test(line));
    // Solo commenti: nella prosa non si scrive così.
    if (!lines.length) return true;

    let code = 0;
    let prose = 0;
    for (const raw of lines) {
      const line = raw.replace(/\s(?:\/\/|#)\s.*$/, "").trimEnd();
      if (PROSE_RUN.test(line) || SENTENCE.test(line)) prose += 1;
      else if (CODE_LINE.some((re) => re.test(line))) code += 1;
    }
    return code > 0 && code >= prose && code * 4 >= lines.length;
  }

  g.SemplycodeDetect = { looksLikeCode };
})(typeof globalThis !== "undefined" ? globalThis : self);
