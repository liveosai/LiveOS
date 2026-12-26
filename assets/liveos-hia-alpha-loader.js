/* LiveOS HIA Alpha loader: local-only model import + IndexedDB persistence. */
(function (global) {
  'use strict';
  const DB_NAME = 'LiveOSHIAAlphaLocal';
  const DB_VERSION = 1;
  const STORE = 'models';
  const loaderScriptUrl = document.currentScript && document.currentScript.src
    ? document.currentScript.src : new URL('./assets/liveos-hia-alpha-loader.js', location.href).href;
  const workerUrl = new URL('./liveos-hia-alpha-worker.js', loaderScriptUrl);
  let worker = null;
  let nextId = 1;
  let activeLoad = null;
  const pending = new Map();

  function setStatus(message, kind) {
    const node = document.getElementById('hiaAlphaStatus');
    if (!node) return;
    node.textContent = String(message || '');
    node.dataset.state = kind || 'info';
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in global)) return reject(new Error('Lokaler Modellspeicher wird von diesem Browser nicht unterstützt.'));
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Lokaler Modellspeicher konnte nicht geöffnet werden.'));
    });
  }

  async function dbGet(key) {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
  }

  async function dbPut(key, value) {
    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE, 'readwrite');
        transaction.objectStore(STORE).put(value, key);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error || new Error('Speichern abgebrochen.'));
      });
    } finally { db.close(); }
  }

  function getWorker() {
    if (worker) return worker;
    if (!('Worker' in global)) throw new Error('Web Worker werden von diesem Browser nicht unterstützt.');
    worker = new Worker(workerUrl);
    worker.onmessage = handleWorkerMessage;
    worker.onerror = function (event) {
      setStatus('HIA Alpha Laufzeitfehler: ' + (event.message || 'Worker konnte nicht gestartet werden.'), 'error');
      pending.forEach(item => item.reject(new Error(event.message || 'HIA Worker Fehler.')));
      pending.clear();
      if (activeLoad) { activeLoad.reject(new Error(event.message || 'HIA Worker Fehler.')); activeLoad = null; }
    };
    return worker;
  }

  function handleWorkerMessage(event) {
    const data = event.data || {};
    if (data.type === 'status') {
      setStatus(data.message || 'HIA Alpha lädt …', 'loading');
      return;
    }
    if (data.type === 'generation-progress') {
      const node = document.getElementById('hiaAlphaStatus');
      if (node) node.textContent = 'HIA Alpha generiert lokal … ' + data.generated + '/' + data.total + ' Token';
      return;
    }
    if (data.type === 'loaded') {
      const info = data.modelInfo || {};
      const proxy = {
        generate: function (payload) {
          return requestWorker('generate', {
            payload: Object.assign({}, payload, {
              options: Object.assign({}, payload.options, {
                temperature: 0,
                maxNewTokens: Math.min(48, Number(payload.options && payload.options.maxNewTokens) || 48)
              })
            })
          });
        }
      };
      global.LiveOSHIA.connect(proxy, {
        name: info.name || 'LiveOS HIA 2.0 Alpha',
        version: info.version || '2.0-alpha-qa-ft-0.2',
        runtime: info.runtime || 'LiveOS Local Worker · JavaScript FP32',
        device: 'Dieses Gerät · lokal'
      });
      setStatus('HIA 2.0 Alpha geladen · ' + (info.parameters || 0).toLocaleString('de-DE') + ' Parameter · lokal auf diesem Gerät. Antworten sind experimentell.', 'ready');
      if (activeLoad) {
        activeLoad.resolve(info);
        activeLoad = null;
      }
      return;
    }
    if (data.type === 'load-error') {
      const error = new Error(data.error || 'Das Modell konnte nicht geladen werden.');
      setStatus(error.message, 'error');
      if (activeLoad) { activeLoad.reject(error); activeLoad = null; }
      return;
    }
    if (data.type === 'generated') {
      const item = pending.get(data.requestId);
      if (item) { pending.delete(data.requestId); item.resolve(data.result); }
      return;
    }
    if (data.type === 'generation-error') {
      const item = pending.get(data.requestId);
      if (item) { pending.delete(data.requestId); item.reject(new Error(data.error || 'Generierung fehlgeschlagen.')); }
    }
  }

  function requestWorker(type, payload) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      getWorker().postMessage(Object.assign({ type: type, requestId: id }, payload || {}));
    });
  }

  async function loadBlob(blob, name, persist) {
    if (!blob || typeof blob.size !== 'number') throw new TypeError('Bitte eine JSON- oder JSON.GZ-Modell-Datei auswählen.');
    if (blob.size > 120 * 1024 * 1024) throw new Error('Die Modelldatei ist größer als 120 MB.');
    if (activeLoad) throw new Error('Ein Modell wird bereits geladen.');
    setStatus('Modell wird lokal geladen: ' + (name || 'Modell-Datei'), 'loading');
    const id = nextId++;
    const promise = new Promise((resolve, reject) => { activeLoad = { id, resolve, reject }; });
    getWorker().postMessage({ type: 'load', requestId: id, blob: blob });
    const info = await promise;
    if (persist) {
      try {
        await dbPut('active-model', { blob: blob, name: name || 'HIA Alpha Modell', savedAt: Date.now() });
        setStatus('HIA 2.0 Alpha geladen und lokal gespeichert. Beim nächsten Besuch wird es automatisch geladen.', 'ready');
      } catch (error) {
        setStatus('Modell geladen, aber nicht dauerhaft gespeichert: ' + error.message, 'warning');
      }
    }
    return info;
  }

  async function loadFile(file) {
    return loadBlob(file, file && file.name, true);
  }

  async function restore() {
    try {
      const record = await dbGet('active-model');
      if (!record || !record.blob) {
        setStatus('Noch kein lokales HIA-Modell geladen. Wähle die Datei QA_FT_0_2_Model.json.gz aus.', 'info');
        return false;
      }
      await loadBlob(record.blob, record.name || 'Gespeichertes HIA Alpha Modell', false);
      return true;
    } catch (error) {
      setStatus('Gespeichertes Modell konnte nicht geladen werden: ' + error.message, 'error');
      return false;
    }
  }

  async function clearLocalModel() {
    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const request = db.transaction(STORE, 'readwrite').objectStore(STORE).delete('active-model');
        request.onsuccess = resolve;
        request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
    if (worker) worker.postMessage({ type: 'unload' });
    if (global.LiveOSHIA) global.LiveOSHIA.disconnect('Lokales HIA Alpha Modell wurde entfernt.');
    setStatus('Das lokal gespeicherte Modell wurde von diesem Gerät entfernt.', 'info');
  }

  global.LiveOSHIAAlpha = Object.freeze({ loadFile: loadFile, restore: restore, clearLocalModel: clearLocalModel });

  function bindUi() {
    const button = document.getElementById('hiaAlphaLoadButton');
    const input = document.getElementById('hiaAlphaFileInput');
    if (button && input) {
      button.addEventListener('click', () => input.click());
      input.addEventListener('change', async () => {
        const file = input.files && input.files[0];
        if (!file) return;
        button.disabled = true;
        try { await loadFile(file); }
        catch (error) { setStatus(error.message, 'error'); }
        finally { button.disabled = false; input.value = ''; }
      });
    }
    const clearButton = document.getElementById('hiaAlphaClearButton');
    if (clearButton) clearButton.addEventListener('click', async () => {
      clearButton.disabled = true;
      try { await clearLocalModel(); }
      catch (error) { setStatus(error.message, 'error'); }
      finally { clearButton.disabled = false; }
    });
    restore();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindUi, { once: true });
  else bindUi();
})(window);
