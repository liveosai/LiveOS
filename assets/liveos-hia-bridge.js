/* LiveOS HIA Runtime Bridge
 * Stable interface between the chat surface and the actual HIA inference runtime.
 * This file does not contain a model, weights, tokenizer, or fallback model.
 */
(function (global) {
  "use strict";

  let engine = null;
  let modelInfo = null;
  let lastError = "";
  const listeners = new Set();

  function safeInfo(value) {
    if (!value || typeof value !== "object") return {};
    return {
      name: typeof value.name === "string" ? value.name.slice(0, 100) : "LiveOS HIA",
      version: typeof value.version === "string" ? value.version.slice(0, 40) : "",
      runtime: typeof value.runtime === "string" ? value.runtime.slice(0, 80) : "",
      device: typeof value.device === "string" ? value.device.slice(0, 80) : ""
    };
  }

  function getStatus() {
    return Object.freeze({
      ready: Boolean(engine),
      name: modelInfo && modelInfo.name ? modelInfo.name : "LiveOS HIA",
      version: modelInfo && modelInfo.version ? modelInfo.version : "",
      runtime: modelInfo && modelInfo.runtime ? modelInfo.runtime : "",
      device: modelInfo && modelInfo.device ? modelInfo.device : "",
      error: lastError
    });
  }

  function emit() {
    const status = getStatus();
    listeners.forEach(function (listener) {
      try { listener(status); } catch (error) { console.error("HIA status listener failed:", error); }
    });
  }

  function connect(nextEngine, nextModelInfo) {
    if (!nextEngine || typeof nextEngine.generate !== "function") {
      throw new TypeError("Der HIA-Adapter muss eine generate(payload)-Funktion bereitstellen.");
    }
    engine = nextEngine;
    modelInfo = safeInfo(nextModelInfo);
    lastError = "";
    emit();
    return getStatus();
  }

  function disconnect(reason) {
    engine = null;
    modelInfo = null;
    lastError = typeof reason === "string" ? reason.slice(0, 300) : "";
    emit();
  }

  function subscribe(listener) {
    if (typeof listener !== "function") throw new TypeError("Listener muss eine Funktion sein.");
    listeners.add(listener);
    listener(getStatus());
    return function unsubscribe() { listeners.delete(listener); };
  }

  async function generate(payload) {
    if (!engine) throw new Error("Das LiveOS-HIA-Modell ist noch nicht verbunden.");
    if (!payload || !Array.isArray(payload.messages)) {
      throw new TypeError("HIA erwartet payload.messages als Nachrichtenliste.");
    }
    try {
      const result = await engine.generate({
        messages: payload.messages,
        options: payload.options && typeof payload.options === "object" ? payload.options : {},
        onToken: typeof payload.onToken === "function" ? payload.onToken : undefined,
        onProgress: typeof payload.onProgress === "function" ? payload.onProgress : undefined,
        signal: payload.signal
      });
      if (typeof result === "string") return result;
      if (result && typeof result.text === "string") return result;
      throw new Error("Der HIA-Adapter hat keine Textantwort zurückgegeben.");
    } catch (error) {
      lastError = error && error.message ? String(error.message).slice(0, 300) : "Unbekannter HIA-Laufzeitfehler.";
      emit();
      throw error;
    }
  }

  const api = Object.freeze({
    connect: connect,
    disconnect: disconnect,
    subscribe: subscribe,
    getStatus: getStatus,
    isReady: function () { return Boolean(engine); },
    generate: generate
  });

  Object.defineProperty(global, "LiveOSHIA", {
    configurable: false,
    enumerable: true,
    writable: false,
    value: api
  });
})(window);
