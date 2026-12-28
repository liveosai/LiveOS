(() => {
  'use strict';
  if (window.HIALoading) return;

  let current = null;
  let hideTimer = 0;
  let networkCount = 0;
  let networkLabel = 'Lade Daten';
  let panel, titleEl, stateEl, detailEl, barEl, percentEl;

  function mount() {
    if (panel || !document.body || !document.head) return;
    const style = document.createElement('style');
    style.textContent =
      '#hia-operation-status{position:fixed;z-index:2147483646;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));max-width:720px;margin:0 auto;padding:12px 14px;border:1px solid #294969;border-radius:15px;background:rgba(5,16,34,.97);box-shadow:0 10px 34px #0008;color:#eef4ff;font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;opacity:0;transform:translateY(12px);pointer-events:none;transition:opacity .2s,transform .2s}' +
      '#hia-operation-status.visible{opacity:1;transform:translateY(0)}' +
      '#hia-operation-status .hia-head{display:flex;align-items:center;justify-content:space-between;gap:12px}' +
      '#hia-operation-status .hia-title{font-weight:750;min-width:0;overflow-wrap:anywhere}' +
      '#hia-operation-status .hia-state{font-size:11px;color:#a8bdd8;white-space:nowrap}' +
      '#hia-operation-status .hia-detail{font-size:11px;color:#a8bdd8;margin-top:4px;overflow-wrap:anywhere}' +
      '#hia-operation-status .hia-track{height:5px;border-radius:99px;background:#233b58;margin-top:9px;overflow:hidden}' +
      '#hia-operation-status .hia-fill{height:100%;width:0;background:#69aaff;border-radius:99px;transition:width .18s ease}' +
      '#hia-operation-status.indeterminate .hia-fill{width:32%;animation:hia-slide 1.15s ease-in-out infinite}' +
      '#hia-operation-status.done{border-color:#328b6b}#hia-operation-status.done .hia-state{color:#8ce0b7}' +
      '#hia-operation-status.error{border-color:#ad5967}#hia-operation-status.error .hia-state{color:#ffaaa5}' +
      '@keyframes hia-slide{0%{transform:translateX(-110%)}100%{transform:translateX(330%)}}' +
      'body.hia-operation-visible{padding-bottom:112px!important}' +
      '@media(max-width:520px){#hia-operation-status{left:7px;right:7px;bottom:calc(7px + env(safe-area-inset-bottom,0px));padding:10px 12px}}';
    document.head.appendChild(style);

    panel = document.createElement('aside');
    panel.id = 'hia-operation-status';
    panel.setAttribute('role', 'status');
    panel.setAttribute('aria-live', 'polite');
    panel.innerHTML =
      '<div class="hia-head"><span class="hia-title"></span><span class="hia-state">Wird ausgeführt</span></div>' +
      '<div class="hia-track"><div class="hia-fill"></div></div><div class="hia-detail"></div>';
    document.body.appendChild(panel);
    titleEl = panel.querySelector('.hia-title');
    stateEl = panel.querySelector('.hia-state');
    detailEl = panel.querySelector('.hia-detail');
    barEl = panel.querySelector('.hia-fill');
    percentEl = panel.querySelector('.hia-track');
  }

  function render() {
    mount();
    if (!panel) return;
    if (!current) {
      panel.classList.remove('visible', 'indeterminate', 'done', 'error');
      document.body.classList.remove('hia-operation-visible');
      return;
    }
    panel.classList.add('visible');
    document.body.classList.add('hia-operation-visible');
    panel.classList.toggle('done', current.phase === 'done');
    panel.classList.toggle('error', current.phase === 'error');
    panel.classList.toggle('indeterminate', current.phase === 'busy' && current.percent == null);
    titleEl.textContent = current.label;
    stateEl.textContent = current.phase === 'done' ? 'Abgeschlossen' :
      current.phase === 'error' ? 'Fehler' :
      current.phase === 'busy' ? (current.percent == null ? 'Wird verarbeitet' : Math.round(current.percent) + ' %') : 'Bereit';
    detailEl.textContent = current.detail || '';
    if (current.phase === 'busy' && current.percent == null) {
      barEl.style.width = '32%';
    } else {
      barEl.style.width = (current.percent == null ? 0 : Math.max(0, Math.min(100, current.percent))) + '%';
    }
  }

  function begin(id, label, detail, percent) {
    clearTimeout(hideTimer);
    if (current && current.id === id) {
      current.label = label || current.label;
      current.detail = detail || current.detail;
      current.percent = percent === undefined ? current.percent : percent;
      current.phase = 'busy';
    } else {
      current = { id, label, detail: detail || 'Bitte geöffnet lassen, bis der Vorgang abgeschlossen ist.', percent: percent == null ? null : percent, phase: 'busy' };
    }
    render();
  }

  function update(id, label, detail, percent) {
    if (!current || current.id !== id) begin(id, label, detail, percent);
    else {
      if (label) current.label = label;
      if (detail) current.detail = detail;
      if (percent !== undefined) current.percent = percent;
      current.phase = 'busy';
      clearTimeout(hideTimer);
      render();
    }
  }

  function finish(id, detail) {
    if (!current || current.id !== id) return;
    current.phase = 'done';
    current.percent = 100;
    current.detail = detail || 'Der Vorgang wurde erfolgreich abgeschlossen.';
    render();
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (current && current.id === id && current.phase === 'done') {
        current = null;
        render();
      }
    }, 2300);
  }

  function fail(id, detail) {
    if (!current || (id && current.id !== id)) {
      if (id) begin(id, 'Vorgang fehlgeschlagen', detail || 'Unbekannter Fehler.', 0);
    }
    if (!current) return;
    current.phase = 'error';
    current.percent = 0;
    current.detail = detail || 'Der Vorgang konnte nicht abgeschlossen werden.';
    render();
    clearTimeout(hideTimer);
    const failedId = current.id;
    hideTimer = setTimeout(() => {
      if (current && current.id === failedId && current.phase === 'error') {
        current = null;
        render();
      }
    }, 6500);
  }

  const workerOps = {
    init: ['model-init', 'Modell initialisieren', 'Gewichte und Trainingsspeicher werden vorbereitet.'],
    'load-checkpoint': ['checkpoint', 'Checkpoint laden', 'Checkpoint-Datei wird geprüft und in das Modell übernommen.'],
    'load-data': ['data-import', 'Trainingsdaten importieren', 'Dokumente werden eingelesen und tokenisiert.'],
    export: ['checkpoint-export', 'Checkpoint exportieren', 'Gewichtsdatei wird vorbereitet.'],
    'evaluate-test': ['test-eval', 'Testsplit auswerten', 'Das Modell wird auf den zurückgehaltenen Testdaten geprüft.'],
    'stream-reset': ['stream-reset', 'Streaming-Puffer vorbereiten', 'Der Datenpuffer wird zurückgesetzt.'],
    'stream-append': ['stream-append', 'Datenpaket verarbeiten', 'Dokumente werden tokenisiert und in die Puffer übernommen.'],
    train: ['training', 'CPU-Training', 'Warte auf den ersten Optimierungsschritt.'],
    'stream-train': ['training', 'CPU-Streaming-Training', 'Warte auf den ersten Optimierungsschritt.'],
    selftest: ['selftest', 'Gewichtstest durchführen', 'Der kurze interne Selbsttest läuft.']
  };

  function onWorkerRequest(message) {
    if (!message || !message.type || !workerOps[message.type]) return;
    const op = workerOps[message.type];
    begin(op[0], op[1], op[2], null);
  }

  function onWorkerMessage(message) {
    if (!message || !message.type) return;
    if (message.type === 'error') {
      fail(current && current.id, String(message.message || 'Worker-Fehler').split('\n')[0]);
      return;
    }
    if (message.type === 'run-start') {
      update('training', 'CPU-Training läuft', 'Optimierungsschritte werden ausgeführt.', 0);
      if (message.steps) current.detail = '0 von ' + Number(message.steps).toLocaleString('de-DE') + ' Optimierungsschritten.';
      render();
      return;
    }
    if (message.type === 'progress' && current && current.id === 'training') {
      const total = Number(message.requestedSteps) || 0;
      const done = Number(message.runStep) || 0;
      const pct = total > 0 ? Math.min(100, done / total * 100) : null;
      update('training', 'CPU-Training läuft', total ? done.toLocaleString('de-DE') + ' von ' + total.toLocaleString('de-DE') + ' Optimierungsschritten.' : 'Optimierung läuft.', pct);
      return;
    }
    if (message.type === 'run-complete') {
      finish('training', (message.status === 'paused' ? 'Training pausiert' : 'Training abgeschlossen') +
        ' · Schritt ' + (Number(message.step) || 0).toLocaleString('de-DE') + '.');
      return;
    }
    const completions = {
      ready: ['model-init', 'Modell wurde initialisiert.'],
      'checkpoint-loaded': ['checkpoint', 'Checkpoint erfolgreich übernommen · Schritt ' + (Number(message.step) || 0).toLocaleString('de-DE') + '.'],
      'data-ready': ['data-import', 'Trainingsdaten wurden eingelesen und tokenisiert.'],
      'checkpoint-ready': ['checkpoint-export', 'Checkpoint wurde erstellt; der Dateidownload wurde gestartet.'],
      'test-result': ['test-eval', 'Testauswertung abgeschlossen.'],
      'stream-reset-done': ['stream-reset', 'Streaming-Puffer ist bereit.'],
      'stream-data-ready': ['stream-append', 'Datenpaket wurde verarbeitet und gepuffert.'],
      'selftest-result': ['selftest', 'Selbsttest abgeschlossen.']
    };
    const done = completions[message.type];
    if (done) finish(done[0], done[1]);
  }

  function readFile(file, label) {
    return new Promise((resolve, reject) => {
      if (!file) {
        const err = new Error('Keine Datei ausgewählt.');
        fail('checkpoint', err.message);
        reject(err);
        return;
      }
      begin('checkpoint', label || 'Checkpoint-Datei lesen', 'Datei wird eingelesen.', 0);
      const reader = new FileReader();
      reader.addEventListener('progress', event => {
        if (event.lengthComputable && event.total > 0) {
          const pct = 8 + (event.loaded / event.total) * 67;
          update('checkpoint', 'Checkpoint-Datei lesen', 'Datei wird eingelesen · ' +
            Math.round(event.loaded / 1048576 * 10) / 10 + ' von ' +
            Math.round(event.total / 1048576 * 10) / 10 + ' MiB.', pct);
        }
      });
      reader.addEventListener('error', () => {
        const err = reader.error || new Error('Datei konnte nicht gelesen werden.');
        fail('checkpoint', err.message);
        reject(err);
      });
      reader.addEventListener('load', () => {
        update('checkpoint', 'Checkpoint übernehmen', 'Datei gelesen. Der CPU-Worker prüft jetzt Format, Architektur und Gewichte.', null);
        resolve(reader.result);
      });
      reader.readAsArrayBuffer(file);
    });
  }

  const buttonActions = {
    initBtn: ['model-init', 'Modell initialisieren', 'Das Modell wird auf der CPU aufgebaut.'],
    loadCheckpointBtn: ['checkpoint', 'Checkpoint laden', 'Die Datei wird eingelesen und anschließend geprüft.'],
    importBtn: ['data-import', 'Trainingsdaten importieren', 'Die ausgewählten Dokumente werden vorbereitet.'],
    hfCommitBtn: ['data-import', 'Trainingsdaten übernehmen', 'Die ausgewählten Dataset-Dokumente werden vorbereitet.'],
    testBtn: ['test-eval', 'Testsplit auswerten', 'Die Testdaten werden ausgewertet.'],
    exportBtn: ['checkpoint-export', 'Checkpoint exportieren', 'Die Gewichte werden für den Download verpackt.'],
    startBtn: ['training', 'CPU-Training starten', 'Der Trainingsworker wird gestartet.']
  };

  function closestButton(target) {
    let node = target;
    while (node && node !== document) {
      if (node.tagName === 'BUTTON') return node;
      node = node.parentNode;
    }
    return null;
  }

  document.addEventListener('click', event => {
    const button = closestButton(event.target);
    if (!button || !button.id || !buttonActions[button.id]) return;
    const a = buttonActions[button.id];
    begin(a[0], a[1], a[2], null);
  }, true);

  const nativePostMessage = window.Worker && Worker.prototype.postMessage;
  if (nativePostMessage) {
    try {
      Worker.prototype.postMessage = function(message) {
        try { onWorkerRequest(message); } catch (e) {}
        if (arguments.length > 1) return nativePostMessage.apply(this, arguments);
        return nativePostMessage.call(this, message);
      };
    } catch (e) {
      // If the browser protects the prototype, the rest of the Studio remains usable.
    }
  }

  let localFileReads = 0;
  function trackLocalFileRead(file, promise) {
    if (typeof File === 'undefined' || !(file instanceof File)) return promise;
    localFileReads++;
    begin('local-file-read', 'Lokale Datei lesen', 'Datei wird für den Import eingelesen: ' + (file.name || 'Datei') + '.', null);
    return Promise.resolve(promise).then(value => {
      localFileReads = Math.max(0, localFileReads - 1);
      if (localFileReads === 0) finish('local-file-read', 'Lokale Datei(en) wurden eingelesen.');
      return value;
    }, error => {
      localFileReads = Math.max(0, localFileReads - 1);
      if (localFileReads === 0) fail('local-file-read', error && error.message);
      throw error;
    });
  }

  if (window.Blob && Blob.prototype.text) {
    const nativeBlobText = Blob.prototype.text;
    Blob.prototype.text = function() {
      return trackLocalFileRead(this, nativeBlobText.call(this));
    };
  }
  if (window.Blob && Blob.prototype.arrayBuffer) {
    const nativeBlobArrayBuffer = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = function() {
      return trackLocalFileRead(this, nativeBlobArrayBuffer.call(this));
    };
  }

  if (typeof window.fetch === 'function') {
    const nativeFetch = window.fetch;
    window.fetch = function(input) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const label = /huggingface\.co/i.test(url) ? 'Lade Daten von Hugging Face' : 'Lade Daten';
      networkCount++;
      networkLabel = label;
      if (!current || current.id === 'network') {
        begin('network', label, 'Netzwerkverbindung wird aufgebaut.', null);
      } else {
        current.detail = 'Zusätzliche Datenabfrage läuft.';
        render();
      }
      let request;
      try { request = nativeFetch.apply(this, arguments); }
      catch (error) {
        networkCount = Math.max(0, networkCount - 1);
        if (current && current.id === 'network') fail('network', error.message);
        throw error;
      }
      return Promise.resolve(request).then(response => {
        if (!response.ok && current && current.id === 'network') {
          fail('network', 'Serverantwort: HTTP ' + response.status + '.');
        }
        return response;
      }, error => {
        if (current && current.id === 'network') fail('network', error && error.message);
        throw error;
      }).finally(() => {
        networkCount = Math.max(0, networkCount - 1);
        if (networkCount === 0 && current && current.id === 'network' && current.phase === 'busy') {
          finish('network', 'Serverantwort empfangen.');
        }
      });
    };
  }

  window.HIALoading = {
    readFile,
    workerMessage: onWorkerMessage,
    fail
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();