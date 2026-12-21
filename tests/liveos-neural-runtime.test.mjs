import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const source = await readFile(new URL('../assets/liveos-neural-runtime.js', import.meta.url), 'utf8');
const { createLiveOSNeuralRuntime } = await import(
  'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
);

const vocab = 354;
const sizes = {
  E: vocab * 32,
  P: 192 * 32,
  Wq: 32 * 32,
  Wk: 32 * 32,
  Wv: 32 * 32,
  Wo: 32 * 32,
  W1: 32 * 64,
  W2: 64 * 32,
  Wout: 32 * vocab,
  b1: 64,
  b2: 32,
  bout: vocab,
  ln1g: 32,
  ln1b: 32,
  ln2g: 32,
  ln2b: 32
};

function zeroParameters() {
  const parameters = {};
  for (const [key, size] of Object.entries(sizes)) parameters[key] = Array(size).fill(0);
  parameters.ln1g.fill(1);
  parameters.ln2g.fill(1);
  parameters.bout[32] = 2;
  return parameters;
}

const variants = {};
for (const key of ['fp32', 'qat05', 'qat07', 'qat09', 'qatStaged', 'qatRamp']) {
  variants[key] = zeroParameters();
}

const merges = Array.from({ length: 96 }, (_, index) => [index, index]);
const exportObject = {
  name: 'LIVEOS Neural Transformer 1.4 test fixture',
  type: 'byte-level-bpe-decoder-transformer-preln',
  version: 14,
  config: {
    vocab,
    context: 192,
    dimension: 32,
    feedForward: 64,
    heads: 1,
    layers: 1,
    tokenizer: 'byte-level-bpe',
    bpeMergeCount: 96,
    layerNorm: 'pre-layernorm'
  },
  tokenizer: { merges },
  metrics: { fp32: { test: 1.23 } },
  models: { variants }
};

const runtime = createLiveOSNeuralRuntime(exportObject, {
  variant: 'fp32',
  maxNewTokens: 4
});

assert.equal(runtime.kind, 'liveos-neural');
assert.equal(runtime.getModelInfo().exportVersion, 14);
assert.equal(runtime.getModelInfo().parameterCount, 37570);
assert.equal(runtime.getAvailableVariants().length, 6);

const sample = 'Ärger über Grüße – UTF-8 ✓';
const encoded = runtime.encode(sample);
assert.equal(runtime.decode(encoded), sample);

const generated = await runtime.generate({
  question: 'Test',
  options: { maxNewTokens: 1, temperature: 0, topK: 1, seed: 123 }
});
assert.equal(generated.text, ' ');
assert.equal(generated.usage.generatedTokens, 1);

assert.equal(runtime.selectVariant('qat07').variant, 'qat07');
const qatGenerated = await runtime.generate({
  question: 'Test',
  options: { maxNewTokens: 1, temperature: 0, topK: 1, seed: 123 }
});
assert.equal(qatGenerated.text, ' ');

let rejected = false;
try {
  createLiveOSNeuralRuntime({ type: 'third-party-model', version: 14 });
} catch {
  rejected = true;
}
assert.equal(rejected, true);

console.log('PASS 7 checks: own runtime identity; 37,570 parameter shape; six variants; BPE UTF-8 round-trip; FP32/QAT inference paths; incompatible export rejection.');
