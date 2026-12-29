import { WebGLLM } from "webgllm";

export const MODEL_ID = "LiquidAI/LFM3-1.7B-GGUF";
export const MODEL_INFO = Object.freeze({
  name: "LNI Neural Core · LFM3-1.7B",
  version: "LFM3-1.7B QAD Q4_0",
  runtime: "webgllm 0.4.3",
  device: "Lokal · WebGPU oder WebGL 2"
});

const CONTEXT_LENGTH = 8192;
const DEFAULT_MAX_TOKENS = 512;
let client = null;
let loadPromise = null;
let loaded = false;

function getClient() {
  if (!WebGLLM.isSupported()) {
    throw new Error("Dieser Browser unterstützt die lokale HIA-Laufzeit nicht. Benötigt werden WebGL 2, Float-Renderziele und OffscreenCanvas in Web Workern. Es wurde kein Server-Fallback gestartet.");
  }
  if (!client) {
    // All inference stays in this browser. WebGPU is preferred; WebGL 2 is the fallback.
    client = new WebGLLM({ contextLength: CONTEXT_LENGTH, webgpu: "auto" });
  }
  return client;
}

function notifyProgress(callback, value) {
  if (!value || typeof value !== "object") return;
  const progress = {
    phase: value.phase === "load" ? "load" : "download",
    progress: Number.isFinite(value.progress) ? Math.max(0, Math.min(1, value.progress)) : 0,
    cached: Boolean(value.cached)
  };
  if (typeof callback === "function") {
    try { callback(progress); } catch (error) { console.warn("LNI progress callback failed:", error); }
  }
}

async function ensureLoaded({ onProgress, signal } = {}) {
  const engine = getClient();
  if (loaded) {
    notifyProgress(onProgress, { phase: "load", progress: 1, cached: true });
    return engine;
  }
  if (!loadPromise) {
    loadPromise = (async () => {
      const wasDownloaded = await engine.models.downloaded(MODEL_ID);
      notifyProgress(onProgress, { phase: wasDownloaded ? "load" : "download", progress: 0, cached: wasDownloaded });
      await engine.loadModel(MODEL_ID, {
        contextLength: CONTEXT_LENGTH,
        keepLoaded: true,
        ...(signal ? { signal } : {}),
        onProgress: progress => notifyProgress(onProgress, progress)
      });
      loaded = true;
      notifyProgress(onProgress, { phase: "load", progress: 1, cached: wasDownloaded });
      return engine;
    })().catch(error => {
      loadPromise = null;
      loaded = false;
      throw error;
    });
  }
  await loadPromise;
  return engine;
}

function normalizeMessages(messages) {
  if (!Array.isArray(messages)) throw new TypeError("LNI erwartet eine Nachrichtenliste.");
  const allowed = new Set(["system", "developer", "user", "assistant"]);
  const normalized = messages
    .filter(message => message && allowed.has(message.role))
    .map(message => ({ role: message.role, content: String(message.content ?? message.text ?? "").slice(-6000) }))
    .filter(message => message.content.trim());
  if (!normalized.some(message => message.role === "user")) throw new Error("Die Unterhaltung enthält keine Nutzernachricht.");
  return normalized;
}

function clampNumber(value, fallback, min, max) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

export const localModelRuntime = Object.freeze({
  async generate(request = {}) {
    const engine = await ensureLoaded({ onProgress: request.onProgress, signal: request.signal });
    const messages = normalizeMessages(request.messages);
    const options = request.options && typeof request.options === "object" ? request.options : {};
    const stream = await engine.chat.completions.create({
      model: MODEL_ID,
      messages,
      stream: true,
      max_completion_tokens: clampNumber(options.maxTokens ?? options.max_completion_tokens, DEFAULT_MAX_TOKENS, 32, 1024),
      temperature: clampNumber(options.temperature, 0.1, 0, 1.5),
      top_k: 50,
      repetition_penalty: 1.1,
      reasoning_effort: "none",
      cache_prompt: true
    }, request.signal ? { signal: request.signal } : {});

    let text = "";
    for await (const chunk of stream) {
      const content = chunk?.choices?.[0]?.delta?.content;
      if (typeof content !== "string" || !content) continue;
      text += content;
      if (typeof request.onToken === "function") {
        try { request.onToken(content); } catch (error) { console.warn("LNI token callback failed:", error); }
      }
    }
    if (!text.trim()) throw new Error("Das lokale Modell hat keine Textantwort erzeugt.");
    return { text };
  },

  getStatus() {
    return Object.freeze({ ready: loaded, supported: WebGLLM.isSupported(), model: MODEL_ID, contextLength: CONTEXT_LENGTH, runtime: "webgllm 0.4.3" });
  },

  async unload() {
    if (client && loaded) await client.unloadModel(MODEL_ID);
    loaded = false;
    loadPromise = null;
  },

  async deleteLocalModel() {
    if (!client) return;
    if (loaded) await client.unloadModel(MODEL_ID);
    await client.models.delete(MODEL_ID);
    loaded = false;
    loadPromise = null;
  }
});
