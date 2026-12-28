/* LiveOS HIA 2.1 – Training monitor overlay. Reads only visible progress and Worker messages. */
(() => {
  'use strict';
  if (window.__HIA_TRAINING_MONITOR__) return;
  window.__HIA_TRAINING_MONITOR__ = true;

  const state = {
    step: null, totalSteps: null, readTokens: null, targetTokens: null,
    processedTokens: null, trainLoss: null, valLoss: null,
    started: false, completed: false, paused: false, error: '',
    detail: 'Warte auf Trainingsstart …'
  };
  const fmt = n => Number.isFinite(n) ? Math.round(n).toLocaleString('de-DE') : '–';
  const parseNum = value => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value !== 'string') return null;
    const s = value.trim().replace(/\s/g, '').replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.');
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };

  const panel = document.createElement('aside');
  panel.id = 'hia-training-monitor';
  panel.innerHTML = `
    <div class="hia-m-head"><strong>HIA 2.1 · Trainingsmonitor</strong><button type="button" id="hia-m-toggle" aria-label="Monitor einklappen">−</button></div>
    <div id="hia-m-body">
      <div id="hia-m-state">Bereit · Warte auf Trainingsstart</div>
      <div class="hia-m-label"><span>Datenstream</span><b id="hia-m-data">–</b></div>
      <progress id="hia-m-data-bar"></progress>
      <div class="hia-m-label"><span>Optimierung</span><b id="hia-m-steps">0 Schritte</b></div>
      <progress id="hia-m-step-bar"></progress>
      <div class="hia-m-meta" id="hia-m-meta">Train-Loss: – · Val-Loss: –</div>
      <div class="hia-m-detail" id="hia-m-detail">Die Anzeige unterscheidet gelesene Daten von tatsächlich ausgeführten Gewichtsupdates.</div>
    </div>`;
  const style = document.createElement('style');
  style.textContent = `
    #hia-training-monitor{position:fixed;z-index:2147483647;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));width:min(360px,calc(100vw - 24px));padding:12px 14px;background:#0b1930;border:1px solid #42658f;border-radius:14px;box-shadow:0 10px 36px #0009;color:#eef4ff;font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;box-sizing:border-box}
    #hia-training-monitor *{box-sizing:border-box}#hia-training-monitor .hia-m-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px;font-size:14px}
    #hia-training-monitor button{border:1px solid #44658c;border-radius:8px;background:#18365b;color:#fff;padding:3px 9px;font-size:16px}
    #hia-m-state{margin:4px 0 9px;color:#b9d5ff;font-weight:650}#hia-training-monitor .hia-m-label{display:flex;justify-content:space-between;gap:8px;margin-top:8px;color:#c5d5ec}
    #hia-training-monitor progress{display:block;width:100%;height:9px;margin:4px 0 7px;accent-color:#69a8ff}
    #hia-training-monitor .hia-m-meta{margin-top:5px;color:#9eb5d4;font-size:12px}
    #hia-training-monitor .hia-m-detail{margin-top:5px;color:#9eb5d4;font-size:11px}
    #hia-training-monitor[data-state="error"] #hia-m-state{color:#ffaaa5}#hia-training-monitor[data-state="done"] #hia-m-state{color:#86e2b4}
    #hia-training-monitor[data-state="paused"] #hia-m-state{color:#ffd27b}
    @media(max-width:520px){#hia-training-monitor{right:8px;bottom:calc(8px + env(safe-area-inset-bottom,0px));width:calc(100vw - 16px);}}
  `;
  const mount = () => {
    if (!document.body || panel.isConnected) return;
    document.head.appendChild(style);
    document.body.appendChild(panel);
    panel.querySelector('#hia-m-toggle').addEventListener('click', () => {
      const body = panel.querySelector('#hia-m-body');
      const hidden = body.hidden;
      body.hidden = !hidden;
      panel.querySelector('#hia-m-toggle').textContent = hidden ? '−' : '+';
    });
    render();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();

  function updateFromText(text) {
    if (!text || typeof text !== 'string') return;
    const s = text.slice(-30000);
    let m;
    if ((m = s.match(/CPU-Training gestartet:\s*([\d.,]+)\s*Schritte/i))) {
      state.totalSteps = parseNum(m[1]); state.started = true; state.error = '';
    }
    const stepMatches = [...s.matchAll(/(?:Schritt|Step)\s*[:#]?\s*(\d+)(?:\s*\/\s*(\d+))?/gi)];
    if (stepMatches.length) {
      const last = stepMatches[stepMatches.length - 1];
      state.step = Number(last[1]);
      if (last[2]) state.totalSteps = Number(last[2]);
      state.started = true;
    }
    if ((m = s.match(/Train-Tokens gelesen:\s*([\d.,]+)/i))) state.readTokens = parseNum(m[1]);
    if ((m = s.match(/(?:Ziel|Target|Train-Tokens)\s*[:=]\s*([\d.,]+)\s*(?:Quell-)?Tokens?/i))) state.targetTokens = parseNum(m[1]);
    if ((m = s.match(/(?:tatsächlich verarbeitet|verarbeitete Tokenpositionen|processed tokens)\s*[:=]\s*([\d.,]+)/i))) state.processedTokens = parseNum(m[1]);
    const trainLosses = [...s.matchAll(/(?:Train(?:ings)?-Loss|Loss)\s*[:=]?\s*([\d]+(?:[.,]\d+)?)/gi)];
    if (trainLosses.length) state.trainLoss = trainLosses[trainLosses.length - 1][1];
    const valLosses = [...s.matchAll(/(?:Val(?:idation)?-Loss|Validierungs-Loss)\s*[:=]?\s*([\d]+(?:[.,]\d+)?)/gi)];
    if (valLosses.length) state.valLoss = valLosses[valLosses.length - 1][1];
    if (/Datei ist kein HIA-2\.1-Gewichtscheckpoint|Bitte zuerst den vorhandenen HIA-Checkpoint laden/i.test(s)) {
      state.error = 'Checkpoint fehlt oder wurde abgelehnt – Training hat nicht begonnen.';
      state.detail = 'Bitte eine gültige .hia21w-Datei laden und die Fehlermeldung prüfen.';
    } else if (/FEHLER:|Error:/i.test(s)) {
      const err = s.match(/(?:FEHLER:|Error:)\s*([^\n]+)/i);
      if (err) { state.error = err[1].slice(0, 180); state.detail = 'Der letzte Trainingslauf ist mit einem Fehler gestoppt.'; }
    }
    if (/Fertig:|Training abgeschlossen|Abgeschlossen\s*[·:]|completed successfully/i.test(s)) {
      state.completed = true; state.started = true; state.paused = false; state.error = '';
    } else if (/Streaming-Lauf beendet\/pausiert|pausiert/i.test(s) && state.started) {
      state.paused = true;
    }
    if (/CPU-Training gestartet|Streaming starten|Training gestartet/i.test(s)) state.started = true;
    const stepTotals = [...s.matchAll(/(?:Optimierungsschritte insgesamt|Optimierungsschritte)\s*[:=]?\s*([\d.,]+)/gi)];
    if (stepTotals.length && state.step === null) state.step = parseNum(stepTotals[stepTotals.length - 1][1]);
    render();
  }

  function updateFromObject(data, depth = 0) {
    if (depth > 4 || data == null) return;
    if (typeof data === 'string') { updateFromText(data); return; }
    if (typeof data !== 'object') return;
    const entries = Array.isArray(data) ? data.map((v, i) => [String(i), v]) : Object.entries(data);
    for (const [rawKey, value] of entries.slice(0, 100)) {
      const key = String(rawKey).toLowerCase().replace(/[^a-z0-9]/g, '');
      const n = parseNum(value);
      if (n !== null) {
        if (/^(step|globalstep|optimizerstep|completedsteps|currentstep)$/.test(key)) { state.step = n; state.started = true; }
        if (/^(totalsteps|maxsteps|plannedsteps|targetsteps|numsteps)$/.test(key)) state.totalSteps = n;
        if (/^(traintokensread|sourcetokensread|tokensread|readtokens)$/.test(key)) state.readTokens = n;
        if (/^(targettokens|totaltokens|maxtokens|sourcetokentarget)$/.test(key)) state.targetTokens = n;
        if (/^(processedtokens|trainedtokens|tokenpositions|tokensprocessed)$/.test(key)) state.processedTokens = n;
        if (/^(trainloss|loss)$/.test(key)) state.trainLoss = String(value);
        if (/^(valloss|validationloss)$/.test(key)) state.valLoss = String(value);
      }
      if (typeof value === 'string') {
        if (/error|fehler/i.test(key)) { state.error = value.slice(0, 180); state.detail = 'Worker meldet einen Fehler.'; }
        if (/status|message|log|type|event/i.test(key)) updateFromText(value);
      } else if (value && typeof value === 'object') updateFromObject(value, depth + 1);
    }
    if (state.step !== null || state.readTokens !== null) state.started = true;
    render();
  }

  function scanVisiblePage() {
    if (!document.body) return;
    const chunks = [document.body.innerText || ''];
    for (const el of document.querySelectorAll('textarea,input,[role="log"],pre,code,[contenteditable="true"]')) {
      const value = 'value' in el ? el.value : (el.innerText || el.textContent || '');
      if (value) chunks.push(String(value));
    }
    const text = chunks.join('\\n').slice(-50000);
    updateFromText(text);
    for (const input of document.querySelectorAll('input')) {
      const label = [input.getAttribute('aria-label') || '', input.labels ? [...input.labels].map(x => x.innerText).join(' ') : '', input.parentElement ? input.parentElement.innerText : ''].join(' ');
      if (/train.?tokens|quell.?tokens|tokenziel/i.test(label)) {
        const n = parseNum(input.value);
        if (n !== null && n > 0) { state.targetTokens = n; break; }
      }
    }
  }

  try {
    const NativeWorker = window.Worker;
    if (NativeWorker) {
      window.Worker = new Proxy(NativeWorker, {
        construct(target, args, newTarget) {
          const worker = Reflect.construct(target, args, newTarget);
          worker.addEventListener('message', event => updateFromObject(event.data));
          const originalPostMessage = worker.postMessage.bind(worker);
          worker.postMessage = (message, transfer) => {
            updateFromObject(message);
            return transfer === undefined ? originalPostMessage(message) : originalPostMessage(message, transfer);
          };
          return worker;
        }
      });
    }
  } catch (_) {}

  const observer = new MutationObserver(records => {
    if (records.every(record => panel.contains(record.target) || (record.target.parentNode && panel.contains(record.target.parentNode)))) return;
    scanVisiblePage();
  });
  const startObserver = () => {
    if (document.body) observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    scanVisiblePage();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  else startObserver();
  setInterval(scanVisiblePage, 1200);

  function render() {
    if (!panel.isConnected) mount();
    const stateEl = panel.querySelector('#hia-m-state');
    const dataEl = panel.querySelector('#hia-m-data');
    const stepEl = panel.querySelector('#hia-m-steps');
    const dataBar = panel.querySelector('#hia-m-data-bar');
    const stepBar = panel.querySelector('#hia-m-step-bar');
    const metaEl = panel.querySelector('#hia-m-meta');
    const detailEl = panel.querySelector('#hia-m-detail');
    if (!stateEl) return;
    panel.dataset.state = state.error ? 'error' : state.completed ? 'done' : state.paused ? 'paused' : 'active';
    if (state.error) stateEl.textContent = 'Fehler · Training nicht gestartet / gestoppt';
    else if (state.completed) stateEl.textContent = 'Abgeschlossen · Trainingslauf beendet';
    else if (state.paused) stateEl.textContent = 'Pausiert · innerhalb dieser Sitzung fortsetzbar';
    else if (state.started) stateEl.textContent = 'Training läuft · Live-Fortschritt';
    else stateEl.textContent = 'Bereit · Warte auf Trainingsstart';
    dataEl.textContent = state.readTokens !== null ? fmt(state.readTokens) + (state.targetTokens ? ' / ' + fmt(state.targetTokens) : ' Tokens') : 'Noch keine Daten erkannt';
    if (state.targetTokens && state.readTokens !== null) {
      dataBar.max = 100; dataBar.value = Math.max(0, Math.min(100, state.readTokens / state.targetTokens * 100));
    } else { dataBar.removeAttribute('value'); }
    stepEl.textContent = (state.step === null ? '0' : fmt(state.step)) + (state.totalSteps ? ' / ' + fmt(state.totalSteps) : '') + ' Schritte';
    if (state.totalSteps && state.step !== null) { stepBar.max = 100; stepBar.value = Math.max(0, Math.min(100, state.step / state.totalSteps * 100)); }
    else if (state.completed) { stepBar.max = 100; stepBar.value = 100; }
    else { stepBar.removeAttribute('value'); }
    metaEl.textContent = 'Train-Loss: ' + (state.trainLoss ?? '–') + ' · Val-Loss: ' + (state.valLoss ?? '–') + (state.processedTokens !== null ? ' · Positionen: ' + fmt(state.processedTokens) : '');
    detailEl.textContent = state.error || (state.completed ? 'Ergebnisse und Checkpoint sichern.' : state.paused ? 'Training wurde angehalten.' : state.started ? 'Quell-Tokens und Optimierungsschritte werden getrennt angezeigt.' : 'Die Anzeige unterscheidet gelesene Daten von tatsächlich ausgeführten Gewichtsupdates.');
  }
})();