import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../extension/code-detect.js';

const { looksLikeCode } = globalThis.SemplycodeDetect;

const CODE = {
  'chiamata singola': 'user.save(data)',
  'chiamata con stringa': 'print("ciao a tutti quanti voi")',
  'return singolo': 'return x + 1;',
  'incremento': 'counter++;',
  'assegnazione python': 'total = price * qty',
  'selezione parziale con graffa aperta': 'if (user.isAdmin) {\n  grant(user)',
  'python senza graffe': 'def media(valori):\n    if not valori:\n        return 0\n    return sum(valori) / len(valori)',
  'python con docstring': 'def f(x):\n    """Restituisce il doppio del valore passato come argomento."""\n    return x * 2',
  'python for': 'for item in items:\n    print(item)',
  'commenti lunghi in italiano': '// Calcola il totale del carrello partendo dai prezzi\nlet totale = 0;',
  'sql': 'SELECT name, email FROM users WHERE age > 18',
  'sql minuscolo': 'select * from orders where id = 3',
  'html': '<div class="card"><p>Benvenuto nella nostra pagina</p></div>',
  'jsx': '<Button onClick={save} />',
  'css': '.card { color: red; }',
  'css proprietà': 'color: red;\npadding: 4px;',
  'json': '"name": "semplycode",\n"version": "1.0.0"',
  'shell npm': 'npm install react',
  'shell git': 'git commit -m "fix: corregge il totale"',
  'java': 'public static void main(String[] args) {\n    System.out.println("Hi");\n}',
  'rust': 'fn main() {\n    let x = 5;\n}',
  'go': 'func add(a int, b int) int {\n\treturn a + b\n}',
  'php': '$user = $repo->find($id);',
  'c include': '#include <stdio.h>',
  'import js': "import React from 'react';",
  'import python': 'from os import path',
  'arrow': 'const f = (a) => a * 2',
  'ruby': 'class User < Model\n  def name\n    @name = "x"\n  end\nend',
  'typescript interface': 'interface User {\n  id: number;\n  name: string;\n}',
};

const PROSE = {
  'frase italiana': "L'utente può scegliere il piano che preferisce e cambiarlo in qualsiasi momento.",
  'frase inglese': 'I never knew that you could import so many things from this country.',
  'parole ambigue': 'Please select an option from the list below and update your profile.',
  'frase breve': 'Let me know if this works.',
  'elenco con punto e virgola': 'il primo punto della lista;\nil secondo punto della lista;',
  'parentesi': 'Carica uno o più file (anche compressi) e attendi la fine del processo.',
  'plurale': 'Seleziona il/i file(s) da caricare',
  'frecce di menu': 'Impostazioni -> Privacy -> Cookie',
  'due punti': 'Nota: la funzione è disponibile solo per gli utenti registrati.',
  'url': 'https://example.com/a?b=c&d=e',
  'data e prezzo': 'Lunedì 12 gennaio, 19.99 €',
  'citazione': '"Il codice è poesia", disse il professore alla classe.',
  'note wikipedia': 'Python è un linguaggio di programmazione[1] ad alto livello.[2]',
  'articolo con una funzione': 'The map() function is used to transform every item of an array.\nIt returns a new array and leaves the original one unchanged.',
  'markdown titolo ed elenco': 'Cosa imparerai\nLe basi del linguaggio\nCome funzionano le classi',
};

for (const [name, text] of Object.entries(CODE)) test(`codice: ${name}`, () => assert.equal(looksLikeCode(text), true));
for (const [name, text] of Object.entries(PROSE)) test(`prosa: ${name}`, () => assert.equal(looksLikeCode(text), false));
export { CODE, PROSE };
