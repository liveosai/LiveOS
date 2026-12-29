/* LiveOS HIA 2.1 – live CPU training progress monitor.
   Injected synchronously before the Studio creates its Worker.
   Forces one progress event per optimizer update for streaming runs. */
(() => {
  'use strict';
  if (window.__HIA_LIVE_PROGRESS_V2__) return;
  window.__HIA_LIVE_PROGRESS_V2__ = true;

  const s = {
    phase: 'ready', runStep: 0, totalRunSteps: 0, globalStep: 0,
    readTokens: null, targetTokens: null, processedPositions: 0,
    loss: null, valLoss: null, error: '', detail: 'Warte auf Trainingsstart …'
  };
  const n = v => {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v !== 'string') return null;
    const x = Number(v.trim().replace(/\s/g, '').replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.'));
    return Number.isFinite(x) ? x : null;
  };
  const fmt = v => v == null ? '–' : Math.round(v).toLocaleString('de-DE');

  const style = document.createElement('style');
  style.textContent = `
    #hia-live-progress{position:fixed;z-index:2147483647;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));max-width:680px;margin:0 auto;padding:12px 14px;background:rgba(5,16,34,.97);border:1px solid #31547e;border-radius:16px;box-shadow:0 8px 36px #0009;color:#eef4ff;font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
    #hia-live-progress *{box-sizing:border-box}#hia-live-progress .hrow{display:flex;align-items:center;justify-content:space-between;gap:8px}
    #hia-live-progress .hbrand{font-size:10px;font-weight:800;letter-spacing:.1em;color:#91bdff}
    #hia-live-progress .hstate{font-weight:750;text-align:right}
    #hia-live-progress .hlabel{display:flex;justify-content:space-between;gap:8px;margin-top:8px;color:#c5d5ec}
    #hia-live-progress progress{display:block;width:100%;height:10px;margin:4px 0 3px;accent-color:#58a2ff}
    #hia-live-progress .hmeta{margin-top:5px;color:#b5c7df;font-size:12px;font-variant-numeric:tabular-nums}
    #hia-live-progress .hdetail{margin-top:4px;color:#91a9c8;font-size:11px}
    #hia-live-progress button{border:1px solid #47688e;border-radius:8px;background:#142b49;color:#eaf3ff;padding:4px 9px;font:inherit}
    #hia-live-progress.hcollapsed .hbody{display:none}
    #hia-live-progress.herror{border-color:#b65b69}#hia-live-progress.herror .hstate{color:#ffaaa5}
    #hia-live-progress.hdone{border-color:#3b9875}#hia-live-progress.hdone .hstate{color:#86e2b4}
    #hia-live-progress.hpaused .hstate{color:#ffd27b}
    body{padding-bottom:118px!important}
    @media(max-width:520px){#hia-live-progress{left:7px;right:7px;bottom:calc(7px + env(safe-area-inset-bottom,0px));padding:10px 11px}}
  `;
  function mount() {
    if (!document.head || !document.body || document.getElementById('hia-live-progress')) return;
    document.head.appendChild(style);
    const panel = document.createElement('aside');
    panel.id = 'hia-live-progress';
    panel.innerHTML = `
      <div class="hrow"><span class="hbrand">LIVEOS · HIA 2.1 TRAINING</span><span class="hstate" id="hia-lp-state">Bereit</span><button id="hia-lp-toggle" type="button">Minimieren</button></div>
      <div class="hbody">
        <div class="hlabel"><span>Datenstream (eingelesen)</span><b id="hia-lp-data">–</b></div>
        <progress id="hia-lp-data-bar"></progress>
        <div class="hlabel"><span>Optimizer-Updates (dieser Abschnitt)</span><b id="hia-lp-steps">0 / –</b></div>
        <progress id="hia-lp-step-bar"></progress>
        <div class="hmeta" id="hia-lp-meta">Train-Loss: – · Val-Loss: –</div>
        <div class="hdetail" id="hia-lp-detail">Gelesene Quell-Tokens und echte Gewichtsupdates werden getrennt angezeigt.</div>
      </div>`;
    document.body.appendChild(panel);
    panel.querySelector('#hia-lp-toggle').addEventListener('click', () => {
      panel.classList.toggle('hcollapsed');
      panel.querySelector('#hia-lp-toggle').textContent = panel.classList.contains('hcollapsed') ? 'Anzeigen' : 'Minimieren';
    });
    render();
  }

  function consumeWorkerMessage(m) {
    if (!m || typeof m !== 'object') return;
    if (m.type === 'run-start') {
      s.phase = 'running'; s.runStep = 0; s.totalRunSteps = n(m.steps) || 0;
      s.globalStep = n(m.startStep) || s.globalStep; s.loss = null; s.valLoss = null;
      s.error = ''; s.detail = 'CPU-Worker gestartet. Warte auf Optimizer-Updates …';
    } else if (m.type === 'progress') {
      s.phase = 'running';
      s.runStep = n(m.runStep) ?? s.runStep;
      s.totalRunSteps = n(m.requestedSteps) ?? s.totalRunSteps;
      s.globalStep = n(m.step) ?? s.globalStep;
      s.loss = n(m.loss) ?? s.loss;
      s.valLoss = n(m.validationLoss) ?? s.valLoss;
      s.processedPositions += n(m.batchSize) * (n(m.sequenceLength) || 0);
      s.detail = 'Letzte Gewichtsaktualisierung: Schritt ' + fmt(s.globalStep) + '.';
      s.error = '';
    } else if (m.type === 'run-complete') {
      s.phase = m.status === 'paused' ? 'paused' : 'done';
      s.runStep = n(m.stepsThisRun) ?? s.runStep;
      s.totalRunSteps = n(m.requestedSteps) ?? s.totalRunSteps;
      s.globalStep = n(m.step) ?? s.globalStep;
      s.loss = n(m.lastTrainingLoss) ?? s.loss;
      s.valLoss = n(m.validationLoss) ?? s.valLoss;
      s.detail = m.status === 'paused' ? 'Pausiert. Du kannst den Streaming-Lauf fortsetzen.' : 'Lauf beendet. Jetzt Testsplit auswerten und Gewichtscheckpoint exportieren.';
    } else if (m.type === 'checkpoint-loaded') {
      s.globalStep = n(m.step) ?? s.globalStep;
      s.detail = 'Checkpoint-Gewichte wurden übernommen.';
    } else if (m.type === 'error') {
      s.phase = 'error';
      s.error = String(m.message || 'Unbekannter Worker-Fehler').split('\n')[0].slice(0, 220);
      s.detail = 'Training wurde wegen eines Fehlers gestoppt.';
    } else if (m.type === 'stream-data-ready') {
      const t = m.totalTokens || m.tokens || {};
      s.readTokens = n(t.total) ?? s.readTokens;
      s.detail = 'Neues Datenpaket wurde in den Streaming-Puffer übernommen.';
    }
    render();
  }

  function scanVisiblePage() {
    if (!document.body) return;
    const bits = [document.body.innerText || ''];
    for (const el of document.querySelectorAll('textarea,input,[role="log"],pre,code,[contenteditable="true"]')) {
      const v = 'value' in el ? el.value : (el.innerText || el.textContent || '');
      if (v) bits.push(String(v));
    }
    const t = bits.join('\n').slice(-50000);
    let m = t.match(/Train-Tokens gelesen:\s*([\d.,]+)/i);
    if (m) s.readTokens = n(m[1]) ?? s.readTokens;
    m = t.match(/(?:Ziel|Target|Train-Tokens)\s*[:=]\s*([\d.,]+)\s*(?:Quell-)?Tokens?/i);
    if (m) s.targetTokens = n(m[1]) ?? s.targetTokens;
    if (/Datei ist kein HIA-2\.1-Gewichtscheckpoint|Bitte zuerst den vorhandenen HIA-Checkpoint laden/i.test(t)) {
      s.phase = 'error'; s.error = 'Checkpoint fehlt oder wurde abgelehnt – Training hat nicht begonnen.';
      s.detail = 'Bitte eine gültige .hia21w-Gewichtsdatei laden. Die Studio-HTML-Datei ist kein Modellcheckpoint.';
    } else if (/Fertig:\s*Schritt|Lauf abgeschlossen|Training abgeschlossen/i.test(t) && s.phase !== 'error') {
      if (s.phase !== 'paused') s.phase = 'done';
    } else if (/Pausiert:\s*Schritt/i.test(t) && s.phase !== 'error') {
      s.phase = 'paused';
    }
    render();
  }

  function render() {
    if (!document.getElementById('hia-live-progress')) mount();
    const p = document.getElementById('hia-live-progress');
    if (!p) return;
    p.classList.toggle('herror', s.phase === 'error');
    p.classList.toggle('hdone', s.phase === 'done');
    p.classList.toggle('hpaused', s.phase === 'paused');
    const state = p.querySelector('#hia-lp-state');
    state.textContent = s.phase === 'error' ? 'Fehler' :
      s.phase === 'done' ? 'Abgeschlossen' :
      s.phase === 'paused' ? 'Pausiert' :
      s.phase === 'running' ? 'Training läuft' :
      'Bereit';
    p.querySelector('#hia-lp-data').textContent =
      (s.readTokens == null ? '–' : fmt(s.readTokens)) + (s.targetTokens ? ' / ' + fmt(s.targetTokens) : ' Tokens');
    const dataBar = p.querySelector('#hia-lp-data-bar');
    if (s.targetTokens && s.readTokens != null) {
      dataBar.max = 100; dataBar.value = Math.max(0, Math.min(100, s.readTokens / s.targetTokens * 100));
    } else dataBar.removeAttribute('value');
    p.querySelector('#hia-lp-steps').textContent = fmt(s.runStep) + ' / ' + (s.totalRunSteps ? fmt(s.totalRunSteps) : '–');
    const stepBar = p.querySelector('#hia-lp-step-bar');
    if (s.totalRunSteps) {
      stepBar.max = 100; stepBar.value = Math.max(0, Math.min(100, s.runStep / s.totalRunSteps * 100));
    } else stepBar.removeAttribute('value');
    p.querySelector('#hia-lp-meta').textContent =
      'Modellschritt: ' + fmt(s.globalStep) + ' · Train-Loss: ' + (s.loss == null ? '–' : s.loss.toFixed(4)) +
      ' · Val-Loss: ' + (s.valLoss == null ? '–' : s.valLoss.toFixed(4)) +
      (s.processedPositions ? ' · Positionen: ' + fmt(s.processedPositions) : '');
    p.querySelector('#hia-lp-detail').textContent = s.error || s.detail;
  }

  try {
    const NativeWorker = window.Worker;
    if (NativeWorker) {
      window.Worker = new Proxy(NativeWorker, {
        construct(target, args, newTarget) {
          const w = Reflect.construct(target, args, newTarget);
          w.addEventListener('message', e => consumeWorkerMessage(e.data));
          const send = w.postMessage.bind(w);
          w.postMessage = (message, transfer) => {
            if (message && message.type === 'stream-train' && message.options) {
              message = {...message, options: {...message.options, reportEvery: 5}};
            }
            return transfer === undefined ? send(message) : send(message, transfer);
          };
          return w;
        }
      });
    }
  } catch (e) {
    s.phase = 'error'; s.error = 'Worker-Monitor konnte nicht aktiviert werden: ' + String(e).slice(0, 140);
  }

  const start = () => {
    mount();
    if (document.body) {
      const observer = new MutationObserver(scanVisiblePage);
      observer.observe(document.body, {subtree:true, childList:true, characterData:true});
      scanVisiblePage();
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
  else start();
  setInterval(scanVisiblePage, 1200);
})();