import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const exportPath = process.argv[2];
if (!exportPath) {
  console.error('Usage: node tests/liveos-neural-runtime-real-export.test.mjs <path-to-LiveOS_NeuralTransformer_1_4.json>');
  process.exit(2);
}

const runtimeSource = await readFile(new URL('../assets/liveos-neural-runtime.js', import.meta.url), 'utf8');
const { createLiveOSNeuralRuntime } = await import(
  'data:text/javascript;base64,' + Buffer.from(runtimeSource).toString('base64')
);
const model = JSON.parse(await readFile(exportPath, 'utf8'));

const runtime = createLiveOSNeuralRuntime(model, { variant: 'fp32', maxNewTokens: 12 });
assert.equal(runtime.kind, 'liveos-neural');
assert.equal(runtime.getModelInfo().parameterCount, 37570);
assert.deepEqual(
  runtime.getAvailableVariants().sort(),
  ['fp32', 'qat05', 'qat07', 'qat09', 'qatRamp', 'qatStaged'].sort()
);

const sample = 'Ärger über Grüße – UTF-8 ✓';
assert.equal(runtime.decode(runtime.encode(sample)), sample);

const results = [];
for (const variant of runtime.getAvailableVariants()) {
  runtime.selectVariant(variant);
  const output = await runtime.generate({
    question: 'Was ist ein neuronales Sprachmodell?',
    options: { maxNewTokens: 12, temperature: 0.82, topK: 24, seed: 20261221 }
  });
  assert.equal(typeof output.text, 'string');
  assert.equal(output.model.variant, variant);
  assert.ok(Number.isFinite(output.durationMs));
  results.push({
    variant,
    generatedTokens: output.usage.generatedTokens,
    finishReason: output.finishReason,
    preview: output.text.slice(0, 100)
  });
}

console.log(JSON.stringify({
  status: 'real-export-import-and-inference-smoke-passed',
  model: runtime.getModelInfo(),
  tokenizerRoundTrip: 'passed',
  variantsTested: results.length,
  results,
  note: 'This checks runtime execution and output structure only. It does not grade answer quality or factual correctness.'
}, null, 2));
