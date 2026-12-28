import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFilesPrompt } from '../src/lib/analysisPrompts';

test('il prompt contiene il contenuto di ogni file, con il suo percorso', () => {
  const prompt = buildFilesPrompt(
    [
      { name: 'a.py', path: 'src/a.py', content: 'print(1)', language: 'python' },
      { name: 'b.ts', content: 'let b = 2', language: 'typescript' },
    ],
    false,
  );
  assert.match(prompt, /src\/a\.py\n````python\nprint\(1\)\n````/);
  assert.match(prompt, /b\.ts\n````typescript\nlet b = 2\n````/);
});
