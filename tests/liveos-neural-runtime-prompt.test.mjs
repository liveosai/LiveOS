import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const source = await readFile(new URL('../assets/liveos-neural-runtime.js', import.meta.url), 'utf8');
const {
  buildLiveOSDefaultPrompt,
  normalizeLiveOSPrompt
} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

const simplePrompt = buildLiveOSDefaultPrompt({
  question: 'Was ist ein Token?',
  context: {},
  instructions: []
});
assert.equal(simplePrompt, 'Frage: Was ist ein Token?\nAntwort: ');

const normalized = normalizeLiveOSPrompt('Frage: Was ist ein Token?\r\nAntwort: ');
assert.equal(normalized, 'Frage: Was ist ein Token?\nAntwort: ');

const contextPrompt = buildLiveOSDefaultPrompt({
  question: 'Was ist ein Token?',
  context: {
    memory: [{ content: 'Der Nutzer arbeitet an LIVEOS HIA.' }],
    knowledge: [{ title: 'Token', summary: 'Ein Textbaustein.' }]
  },
  instructions: ['Antworte verständlich.']
});
assert.ok(contextPrompt.includes('LIVEOS-Antwortregeln: Antworte verständlich.'));
assert.ok(contextPrompt.includes('Persönlicher Kontext: Der Nutzer arbeitet an LIVEOS HIA.'));
assert.ok(contextPrompt.includes('Gespeichertes Wissen: Token: Ein Textbaustein.'));
assert.ok(contextPrompt.endsWith('Frage: Was ist ein Token?\nAntwort: '));

const normalizedContextPrompt = normalizeLiveOSPrompt(contextPrompt);
assert.ok(normalizedContextPrompt.endsWith('Frage: Was ist ein Token?\nAntwort: '));
assert.ok(normalizedContextPrompt.includes('\n\nFrage:'));

console.log('PASS 8 checks: Q&A delimiter, CRLF normalization, context blocks and preserved newlines.');
