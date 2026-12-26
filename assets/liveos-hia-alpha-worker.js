/* LiveOS HIA 2.0 Alpha — local, experimental browser inference worker.
 * Supports the trained 2.0-alpha-qa-ft-0.2 checkpoint only.
 * No network calls, external model APIs, or server-side uploads.
 */
'use strict';

let MODEL = null;
let W = null;
let TOKENIZER = null;
let encoder = null;
let decoder = null;
let mergeRank = null;
const PRETOKEN_RE = /\s+|[\p{L}\p{M}\p{N}_]+|[^\s\p{L}\p{M}\p{N}_]+/gu;
const PAIR_BASE = 8192;

function send(type, payload) {
  self.postMessage(Object.assign({ type }, payload || {}));
}
function yieldToWorker() { return new Promise(resolve => setTimeout(resolve, 0)); }

async function blobToText(blob) {
  if (!(blob instanceof Blob)) throw new Error('Die Modelldatei konnte nicht gelesen werden.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    if (typeof DecompressionStream !== 'function') {
      throw new Error('Dieser Browser kann GZIP nicht direkt entpacken. Bitte die unkomprimierte JSON-Modell-Datei auswählen.');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).text();
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function expectShape(name, shape, expected) {
  if (!Array.isArray(shape) || shape.length !== expected.length || shape.some((n, i) => n !== expected[i])) {
    throw new Error('Ungültige Tensorform: ' + name);
  }
}

function loadModelObject(raw) {
  if (!raw || raw.type !== 'byte-level-bpe-decoder-transformer-preln') {
    throw new Error('Diese Datei ist kein unterstütztes HIA-Neural-Transformer-Modell.');
  }
  if (raw.version !== '2.0-alpha-qa-ft-0.2') {
    throw new Error('Unterstützt wird derzeit nur HIA 2.0 Alpha QA Fine-Tuning 0.2.');
  }
  const c = raw.config || {};
  const tok = raw.tokenizer || {};
  if (c.vocab !== 5648 || c.context !== 128 || c.dimension !== 128 || c.feedForward !== 512 || c.heads !== 4 || c.layers !== 2) {
    throw new Error('Die Modellarchitektur stimmt nicht mit dem getesteten Alpha-Runtimeprofil überein.');
  }
  if (tok.format !== 'liveos-byte-level-bpe' || tok.vocabSize !== c.vocab || !Array.isArray(tok.merges) || tok.merges.length !== 5390 || tok.bosId !== 5646 || tok.eosId !== 5647) {
    throw new Error('Tokenizer und Modell passen nicht zusammen.');
  }
  const D = c.dimension, FF = c.feedForward, V = c.vocab, CTX = c.context;
  const shapes = {
    'token_embedding.weight': [V, D],
    'position_embedding.weight': [CTX, D],
    'blocks.0.ln1.weight': [D], 'blocks.0.ln1.bias': [D],
    'blocks.0.attn.qkv.weight': [3 * D, D], 'blocks.0.attn.qkv.bias': [3 * D],
    'blocks.0.attn.proj.weight': [D, D], 'blocks.0.attn.proj.bias': [D],
    'blocks.0.ln2.weight': [D], 'blocks.0.ln2.bias': [D],
    'blocks.0.fc1.weight': [FF, D], 'blocks.0.fc1.bias': [FF],
    'blocks.0.fc2.weight': [D, FF], 'blocks.0.fc2.bias': [D],
    'blocks.1.ln1.weight': [D], 'blocks.1.ln1.bias': [D],
    'blocks.1.attn.qkv.weight': [3 * D, D], 'blocks.1.attn.qkv.bias': [3 * D],
    'blocks.1.attn.proj.weight': [D, D], 'blocks.1.attn.proj.bias': [D],
    'blocks.1.ln2.weight': [D], 'blocks.1.ln2.bias': [D],
    'blocks.1.fc1.weight': [FF, D], 'blocks.1.fc1.bias': [FF],
    'blocks.1.fc2.weight': [D, FF], 'blocks.1.fc2.bias': [D],
    'final_norm.weight': [D], 'final_norm.bias': [D],
    'lm_head.weight': [V, D], 'lm_head.bias': [V]
  };
  const source = raw.parameters || {};
  const names = Object.keys(shapes);
  if (Object.keys(source).length !== names.length) throw new Error('Das Modell enthält nicht die erwartete Anzahl an Gewichtstensoren.');
  const weights = Object.create(null);
  let parameterCount = 0;
  for (const name of names) {
    const item = source[name];
    if (!item || !Array.isArray(item.values)) throw new Error('Gewichte fehlen: ' + name);
    expectShape(name, item.shape, shapes[name]);
    const expectedSize = shapes[name].reduce((a, b) => a * b, 1);
    if (item.values.length !== expectedSize) throw new Error('Falsche Gewichtslänge: ' + name);
    const values = Float32Array.from(item.values);
    for (let i = 0; i < values.length; i++) {
      if (!Number.isFinite(values[i])) throw new Error('Ungültiger Zahlenwert in ' + name);
    }
    weights[name] = values;
    parameterCount += values.length;
  }
  if (parameterCount !== 1864720 || (raw.parameterCount && raw.parameterCount !== parameterCount)) {
    throw new Error('Die Parameteranzahl ist nicht konsistent.');
  }
  for (let i = 0; i < tok.merges.length; i++) {
    const pair = tok.merges[i];
    if (!Array.isArray(pair) || pair.length !== 2 || !Number.isInteger(pair[0]) || !Number.isInteger(pair[1]) || pair[0] < 0 || pair[1] < 0 || pair[0] >= 256 + i || pair[1] >= 256 + i) {
      throw new Error('Ungültige BPE-Merge-Regel bei Index ' + i);
    }
  }
  MODEL = { config: c, version: raw.version, name: raw.name || 'LiveOS HIA 2.0 Alpha' };
  W = weights;
  TOKENIZER = tok;
  encoder = new TextEncoder();
  decoder = new TextDecoder('utf-8', { fatal: false });
  mergeRank = new Map();
  for (let i = 0; i < tok.merges.length; i++) {
    const pair = tok.merges[i];
    mergeRank.set(pair[0] * PAIR_BASE + pair[1], i);
  }
  return {
    name: MODEL.name, version: MODEL.version,
    runtime: 'LiveOS Local Worker · JavaScript FP32',
    context: c.context, vocab: c.vocab, parameters: parameterCount,
    tokenizerMerges: tok.merges.length, experimental: true
  };
}

function encodeText(text) {
  const out = [];
  PRETOKEN_RE.lastIndex = 0;
  let match;
  while ((match = PRETOKEN_RE.exec(String(text))) !== null) {
    let ids = Array.from(encoder.encode(match[0]));
    while (ids.length > 1) {
      let bestRank = Infinity, bestIndex = -1;
      for (let i = 0; i < ids.length - 1; i++) {
        const rank = mergeRank.get(ids[i] * PAIR_BASE + ids[i + 1]);
        if (rank !== undefined && rank < bestRank) { bestRank = rank; bestIndex = i; }
      }
      if (bestIndex < 0) break;
      ids.splice(bestIndex, 2, 256 + bestRank);
    }
    out.push(...ids);
  }
  return out;
}

function decodeTokens(ids) {
  const bytes = [], stack = [];
  for (const id of ids) {
    if (id === TOKENIZER.bosId || id === TOKENIZER.eosId) continue;
    if (!Number.isInteger(id) || id < 0 || id >= 256 + TOKENIZER.merges.length) continue;
    stack.push(id);
    while (stack.length) {
      const token = stack.pop();
      if (token < 256) bytes.push(token);
      else {
        const pair = TOKENIZER.merges[token - 256];
        stack.push(pair[1], pair[0]);
      }
    }
  }
  return decoder.decode(new Uint8Array(bytes));
}

function layerNorm(input, time, dim, gamma, beta) {
  const out = new Float32Array(input.length);
  for (let t = 0; t < time; t++) {
    const base = t * dim;
    let mean = 0;
    for (let i = 0; i < dim; i++) mean += input[base + i];
    mean /= dim;
    let variance = 0;
    for (let i = 0; i < dim; i++) { const d = input[base + i] - mean; variance += d * d; }
    variance /= dim;
    const inv = 1 / Math.sqrt(variance + 1e-5);
    for (let i = 0; i < dim; i++) out[base + i] = (input[base + i] - mean) * inv * gamma[i] + beta[i];
  }
  return out;
}

function linear(input, time, inDim, outDim, weight, bias) {
  const out = new Float32Array(time * outDim);
  for (let t = 0; t < time; t++) {
    const inBase = t * inDim, outBase = t * outDim;
    for (let o = 0; o < outDim; o++) {
      const row = o * inDim;
      let sum = bias ? bias[o] : 0;
      for (let i = 0; i < inDim; i++) sum += input[inBase + i] * weight[row + i];
      out[outBase + o] = sum;
    }
  }
  return out;
}

function erf(x) {
  const sign = x < 0 ? -1 : 1, a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return sign * y;
}
function gelu(x) { return 0.5 * x * (1 + erf(x * 0.7071067811865476)); }

function transformerBlock(x, time, layerIndex) {
  const c = MODEL.config, D = c.dimension, FF = c.feedForward, heads = c.heads, hd = D / heads;
  const prefix = 'blocks.' + layerIndex + '.';
  const n1 = layerNorm(x, time, D, W[prefix + 'ln1.weight'], W[prefix + 'ln1.bias']);
  const qkv = linear(n1, time, D, 3 * D, W[prefix + 'attn.qkv.weight'], W[prefix + 'attn.qkv.bias']);
  const attended = new Float32Array(time * D), scale = 1 / Math.sqrt(hd), scores = new Float64Array(time);
  for (let h = 0; h < heads; h++) {
    const hBase = h * hd;
    for (let t = 0; t < time; t++) {
      let maxScore = -Infinity;
      for (let j = 0; j <= t; j++) {
        const qBase = t * 3 * D + hBase, kBase = j * 3 * D + D + hBase;
        let dot = 0;
        for (let k = 0; k < hd; k++) dot += qkv[qBase + k] * qkv[kBase + k];
        const score = dot * scale;
        scores[j] = score;
        if (score > maxScore) maxScore = score;
      }
      let denom = 0;
      for (let j = 0; j <= t; j++) { const value = Math.exp(scores[j] - maxScore); scores[j] = value; denom += value; }
      const outBase = t * D + hBase;
      for (let j = 0; j <= t; j++) {
        const probability = scores[j] / denom, vBase = j * 3 * D + 2 * D + hBase;
        for (let k = 0; k < hd; k++) attended[outBase + k] += probability * qkv[vBase + k];
      }
    }
  }
  const projected = linear(attended, time, D, D, W[prefix + 'attn.proj.weight'], W[prefix + 'attn.proj.bias']);
  for (let i = 0; i < x.length; i++) x[i] += projected[i];
  const n2 = layerNorm(x, time, D, W[prefix + 'ln2.weight'], W[prefix + 'ln2.bias']);
  const hidden = linear(n2, time, D, FF, W[prefix + 'fc1.weight'], W[prefix + 'fc1.bias']);
  for (let i = 0; i < hidden.length; i++) hidden[i] = gelu(hidden[i]);
  const mlp = linear(hidden, time, FF, D, W[prefix + 'fc2.weight'], W[prefix + 'fc2.bias']);
  for (let i = 0; i < x.length; i++) x[i] += mlp[i];
  return x;
}

function forwardLast(ids) {
  const c = MODEL.config, D = c.dimension, V = c.vocab, CTX = c.context;
  const seq = ids.length > CTX ? ids.slice(ids.length - CTX) : ids, time = seq.length;
  const x = new Float32Array(time * D), emb = W['token_embedding.weight'], pos = W['position_embedding.weight'];
  for (let t = 0; t < time; t++) {
    const token = seq[t];
    if (!Number.isInteger(token) || token < 0 || token >= V) throw new Error('Ungültige Token-ID in Eingabesequenz.');
    const target = t * D, tokenBase = token * D, posBase = t * D;
    for (let d = 0; d < D; d++) x[target + d] = emb[tokenBase + d] + pos[posBase + d];
  }
  let hidden = x;
  for (let layer = 0; layer < c.layers; layer++) hidden = transformerBlock(hidden, time, layer);
  const last = hidden.subarray((time - 1) * D, time * D);
  const gamma = W['final_norm.weight'], beta = W['final_norm.bias'];
  let mean = 0;
  for (let d = 0; d < D; d++) mean += last[d];
  mean /= D;
  let variance = 0;
  for (let d = 0; d < D; d++) { const z = last[d] - mean; variance += z * z; }
  variance /= D;
  const inv = 1 / Math.sqrt(variance + 1e-5), norm = new Float32Array(D);
  for (let d = 0; d < D; d++) norm[d] = (last[d] - mean) * inv * gamma[d] + beta[d];
  const outW = W['lm_head.weight'], outB = W['lm_head.bias'], logits = new Float32Array(V);
  for (let v = 0; v < V; v++) {
    const row = v * D;
    let sum = outB[v];
    for (let d = 0; d < D; d++) sum += norm[d] * outW[row + d];
    logits[v] = sum;
  }
  return logits;
}

function chooseToken(logits, options) {
  const temperature = Number.isFinite(options.temperature) ? Math.max(0, Math.min(1.5, options.temperature)) : 0;
  logits[TOKENIZER.bosId] = -Infinity;
  if (temperature <= 0.001) {
    let best = 0;
    for (let i = 1; i < logits.length; i++) if (logits[i] > logits[best]) best = i;
    return best;
  }
  const topK = Math.max(1, Math.min(64, Number(options.topK) || 24)), items = [];
  for (let i = 0; i < logits.length; i++) if (i !== TOKENIZER.bosId) items.push({ id: i, score: logits[i] / temperature });
  items.sort((a, b) => b.score - a.score);
  const selected = items.slice(0, topK), max = selected[0].score;
  let total = 0;
  for (const item of selected) { item.p = Math.exp(item.score - max); total += item.p; }
  let roll = Math.random() * total;
  for (const item of selected) { roll -= item.p; if (roll <= 0) return item.id; }
  return selected[0].id;
}

async function generate(payload) {
  if (!MODEL || !W || !TOKENIZER) throw new Error('HIA Alpha ist nicht geladen.');
  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  let question = '';
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i] && messages[i].role === 'user') { question = String(messages[i].content || '').trim(); break; }
  }
  if (!question) throw new Error('Keine Nutzernachricht gefunden.');
  const prompt = '### Nutzer\n' + question + '\n\n### LiveOS\n';
  const ids = [TOKENIZER.bosId, ...encodeText(prompt)];
  if (ids.length > MODEL.config.context) ids.splice(1, ids.length - MODEL.config.context);
  const options = payload.options || {};
  const maxNew = Math.max(1, Math.min(64, Number(options.maxNewTokens) || 48));
  const generated = [];
  for (let step = 0; step < maxNew; step++) {
    const logits = forwardLast(ids), next = chooseToken(logits, options);
    if (next === TOKENIZER.eosId) break;
    generated.push(next);
    ids.push(next);
    if (ids.length > MODEL.config.context) ids.splice(1, ids.length - MODEL.config.context);
    if (step % 2 === 1) {
      send('generation-progress', { generated: step + 1, total: maxNew });
      await yieldToWorker();
    }
  }
  return { text: decodeTokens(generated).trim(), tokensGenerated: generated.length, modelVersion: MODEL.version, experimental: true };
}

self.onmessage = async function (event) {
  const message = event.data || {};
  try {
    if (message.type === 'load') {
      send('status', { status: 'loading', message: 'Modell-Datei wird lokal geprüft und geladen …' });
      const text = await blobToText(message.blob);
      send('status', { status: 'parsing', message: 'Gewichte und Tokenizer werden validiert …' });
      const raw = JSON.parse(text);
      const info = loadModelObject(raw);
      send('loaded', { requestId: message.requestId, modelInfo: info });
      return;
    }
    if (message.type === 'generate') {
      const result = await generate(message.payload || {});
      send('generated', { requestId: message.requestId, result });
      return;
    }
    if (message.type === 'unload') {
      MODEL = null; W = null; TOKENIZER = null; encoder = null; decoder = null; mergeRank = null;
      send('unloaded');
    }
  } catch (error) {
    const detail = error && error.message ? error.message : 'Unbekannter Laufzeitfehler.';
    send(message.type === 'generate' ? 'generation-error' : 'load-error', { requestId: message.requestId, error: detail });
  }
};
