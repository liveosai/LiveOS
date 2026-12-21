import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const source = await readFile(new URL('../assets/liveos-hia-controller.js', import.meta.url), 'utf8');
const { createLiveOSHIAController } = await import(
  'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
);

let searchCalls = 0;
const bare = createLiveOSHIAController({
  searchCore: {
    search: async () => {
      searchCalls++;
      return {
        ok: true,
        results: [{
          title: 'Forschung',
          url: 'https://example.org/a',
          summary: 'Beispielinhalt',
          provider: 'public-web'
        }]
      };
    }
  },
  knowledgeCore: { findRelevant: async () => [] },
  memoryCore: { retrieve: async () => [] }
});
const prepared = await bare.process('Was ist neuronales Lernen?');
assert.equal(prepared.status, 'own-language-model-not-connected');
assert.equal(prepared.contextBundle.search.length, 1);
assert.equal(prepared.meta.answerGenerated, false);
assert.equal(searchCalls, 1);

const foreign = createLiveOSHIAController({
  languageModel: {
    kind: 'external-model',
    generate: async () => 'must never run'
  }
});
const foreignResult = await foreign.process('Hallo');
assert.equal(foreignResult.status, 'own-language-model-not-connected');

let strongSearchCalls = 0;
let ownModelCalled = false;
const local = createLiveOSHIAController({
  searchCore: {
    search: async () => {
      strongSearchCalls++;
      return { ok: true, results: [] };
    }
  },
  memoryCore: { retrieve: async () => [] },
  knowledgeCore: {
    findRelevant: async () => [{
      score: 0.91,
      item: {
        title: 'Photosynthese',
        summary: 'Pflanzen wandeln Lichtenergie in chemische Energie um.',
        sources: []
      }
    }]
  },
  languageModel: {
    kind: 'liveos-neural',
    generate: async ({ context }) => {
      ownModelCalled = true;
      assert.equal(context.knowledge.length, 1);
      return { text: 'Die lokale Wissensbasis erklärt die Photosynthese.' };
    },
    getModelInfo: () => ({ kind: 'liveos-neural', name: 'LIVEOS Testmodell' })
  }
});
const localResult = await local.process('Was ist Photosynthese?');
assert.equal(strongSearchCalls, 0);
assert.equal(ownModelCalled, true);
assert.equal(localResult.ok, true);
assert.equal(localResult.status, 'answered-by-liveos-neural-model');

let currentSearchCalls = 0;
const current = createLiveOSHIAController({
  searchCore: {
    search: async () => {
      currentSearchCalls++;
      return {
        ok: true,
        results: [{
          title: 'Heute',
          url: 'https://example.org/today',
          summary: 'Aktuelle Meldung',
          publishedAt: '2026-12-20'
        }]
      };
    }
  },
  knowledgeCore: {
    findRelevant: async () => [{ score: 0.99, item: { summary: 'Altes Wissen' } }]
  },
  languageModel: {
    kind: 'liveos-neural',
    generate: async () => 'Aktuelle Antwort mit Quelle.'
  }
});
const currentResult = await current.process('Was ist heute aktuell bei KI?');
assert.equal(currentSearchCalls, 1);
assert.equal(currentResult.sources.length, 1);

let mathCalled = false;
let mathSearchCalls = 0;
const math = createLiveOSHIAController({
  searchCore: {
    search: async () => {
      mathSearchCalls++;
      return { ok: true, results: [] };
    }
  },
  specialists: {
    math: {
      solve: async () => {
        mathCalled = true;
        return { result: '4', method: '2+2' };
      }
    }
  },
  languageModel: {
    kind: 'liveos-neural',
    generate: async ({ context }) => {
      assert.equal(context.specialists.math.result, '4');
      return 'Vier.';
    }
  }
});
const mathResult = await math.process('Was ist 2 + 2?');
assert.equal(mathCalled, true);
assert.equal(mathSearchCalls, 0);
assert.equal(mathResult.ok, true);
assert.equal(mathResult.analysis.intent, 'math');

let socialSearch = 0;
const social = createLiveOSHIAController({
  searchCore: {
    search: async () => {
      socialSearch++;
      return { ok: true, results: [] };
    }
  },
  languageModel: {
    kind: 'liveos-neural',
    generate: async () => 'Hallo!'
  }
});
await social.process('Hallo!');
assert.equal(socialSearch, 0);

assert.equal(local.getStatus().ownLanguageModelConnected, true);
assert.equal(foreign.getStatus().ownLanguageModelConnected, false);

console.log(
  'PASS 7 checks: context-only without own model; foreign model rejected; strong local knowledge skips web; current questions force search; math specialist routes without web; social message skips search; own-model status is explicit.'
);
