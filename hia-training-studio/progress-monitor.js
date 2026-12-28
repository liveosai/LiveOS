(() => {
  "use strict";
  if (window.__hiaProgressMonitorInstalled) return;
  window.__hiaProgressMonitorInstalled = true;

  function install() {
    if (!document.body || document.getElementById("hia-live-monitor")) return;

    const style = document.createElement("style");
    style.textContent = `
      #hia-live-monitor {
        position: fixed; z-index: 2147483000;
        left: 10px; right: 10px;
        bottom: calc(10px + env(safe-area-inset-bottom));
        max-width: 680px; margin: 0 auto;
        padding: 12px 14px; color: #eef4ff;
        background: rgba(5,16,34,.97);
        border: 1px solid #31547e; border-radius: 16px;
        box-shadow: 0 8px 36px #0009;
        font: 13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
      }
      #hia-live-monitor .hia-head {
        display:flex; align-items:center; justify-content:space-between;
        gap:8px; margin-bottom:7px;
      }
      #hia-live-monitor .hia-brand {
        font-weight:800; letter-spacing:.08em; color:#91bdff; font-size:10px;
      }
      #hia-live-monitor .hia-state { font-weight:700; text-align:right; }
      #hia-live-monitor progress {
        display:block; width:100%; height:12px; margin:5px 0 7px;
        accent-color:#58a2ff;
      }
      #hia-live-monitor .hia-meta {
        display:flex; justify-content:space-between; gap:8px;
        color:#b8c9df; font-variant-numeric:tabular-nums;
      }
      #hia-live-monitor .hia-detail { color:#a8bdd8; margin-top:5px; font-size:12px; }
      #hia-live-monitor .hia-toggle {
        border:1px solid #47688e; border-radius:8px;
        background:#142b49; color:#eaf3ff; padding:5px 9px; font:inherit;
      }
      #hia-live-monitor.hia-collapsed .hia-body { display:none; }
      #hia-live-monitor.hia-error { border-color:#c45c6b; }
      #hia-live-monitor.hia-done { border-color:#3b9875; }
      body { padding-bottom:105px !important; }
      @media(max-width:520px) {
        #hia-live-monitor { left:7px; right:7px; bottom:calc(7px + env(safe-area-inset-bottom)); padding:10px 11px; }
      }
    `;
    document.head.appendChild(style);

    const panel = document.createElement("section");
    panel.id = "hia-live-monitor";
    panel.setAttribute("aria-live", "polite");
    panel.innerHTML = `
      <div class="hia-head">
        <span class="hia-brand">HIA TRAINING MONITOR</span>
        <span class="hia-state" id="hia-monitor-state">Studio bereit</span>
        <button class="hia-toggle" id="hia-monitor-toggle" type="button">Minimieren</button>
      </div>
      <div class="hia-body">
        <progress id="hia-monitor-progress" max="100" value="0"></progress>
        <div class="hia-meta">
          <span id="hia-monitor-step">Optimierung: —</span>
          <span id="hia-monitor-tokens">Quell-Tokens: —</span>
        </div>
        <div class="hia-detail" id="hia-monitor-detail">
          Lade zuerst deinen gültigen .hia21w-Checkpoint. Danach Datensatz auswählen und Training starten.
        </div>
      </div>`;
    document.body.appendChild(panel);

    const state = document.getElementById("hia-monitor-state");
    const bar = document.getElementById("hia-monitor-progress");
    const stepLabel = document.getElementById("hia-monitor-step");
    const tokenLabel = document.getElementById("hia-monitor-tokens");
    const detail = document.getElementById("hia-monitor-detail");

    document.getElementById("hia-monitor-toggle").addEventListener("click", function () {
      panel.classList.toggle("hia-collapsed");
      this.textContent = panel.classList.contains("hia-collapsed") ? "Anzeigen" : "Minimieren";
    });

    let previousText = "";
    const parseCount = value => Number(String(value || "").replace(/\./g, "").replace(/,/g, "")) || 0;

    function readStudioText() {
      const pageText = Array.from(document.body.children)
        .filter(node => node.id !== "hia-live-monitor")
        .map(node => node.innerText || node.textContent || "")
        .join("\n");
      const values = Array.from(document.querySelectorAll("textarea,input,[role='log'],pre"))
        .filter(node => !node.closest("#hia-live-monitor"))
        .map(node => ("value" in node ? node.value : node.innerText || node.textContent || ""))
        .filter(Boolean).join("\n");
      return (pageText + "\n" + values).slice(-60000);
    }

    function scan() {
      const text = readStudioText();
      if (text === previousText) return;
      previousText = text;

      const invalidAt = text.lastIndexOf("Datei ist kein HIA-2.1-Gewichtscheckpoint");
      const requiredAt = text.lastIndexOf("Bitte zuerst den vorhandenen HIA-Checkpoint laden");
      const checkpointLoadedAt = text.lastIndexOf("Checkpoint geladen");
      const trainingStartedAt = text.lastIndexOf("CPU-Training gestartet");
      const checkpointErrorAt = Math.max(invalidAt, requiredAt);

      const tokenMatch = text.match(/Train-Tokens gelesen:\s*([0-9.,]+)/i)
        || text.match(/neu gepuffert Train\s*([0-9.,]+)/i);
      tokenLabel.textContent = "Quell-Tokens: " + (tokenMatch ? tokenMatch[1] : "—");

      if (checkpointErrorAt > checkpointLoadedAt && checkpointErrorAt > trainingStartedAt) {
        panel.classList.add("hia-error");
        panel.classList.remove("hia-done");
        state.textContent = "Checkpoint fehlt / ungültig";
        bar.value = 0;
        stepLabel.textContent = "Optimierung: nicht gestartet";
        detail.textContent =
          "Der Import wurde abgewiesen. Wähle die tatsächlich exportierte Datei „LiveOS_HIA_2_1_step_10.hia21w“ oder deinen letzten .hia21w-Checkpoint – nicht die HTML-Studio-Datei oder einen Hugging-Face-Datensatz. Erst wenn im Protokoll „Checkpoint geladen“ steht, ist dein bisheriger Modellstand übernommen. Ohne diesen Schritt würde ein neues Modell mit Zufallsgewichten beginnen.";
        return;
      }

      if (trainingStartedAt >= 0) {
        const sessionText = text.slice(trainingStartedAt);
        const startMatch = sessionText.match(/CPU-Training gestartet:\s*(\d+)\s*Schritte/i);
        const total = startMatch ? Number(startMatch[1]) : 0;
        const stepMatches = Array.from(sessionText.matchAll(/Schritt\s+(\d+)\s*:\s*Loss\s+([0-9.]+)/gi));
        const current = stepMatches.length ? Number(stepMatches[stepMatches.length - 1][1]) : 0;
        const finishMatch = sessionText.match(/Fertig:\s*Schritt\s+(\d+)/i);
        const paused = /Training pausiert|Lauf beendet\/pausiert/i.test(sessionText);

        panel.classList.remove("hia-error");
        stepLabel.textContent = total
          ? "Optimierung: " + current + " / " + total + " Schritte"
          : "Optimierung: " + (current || "gestartet");
        if (finishMatch) {
          bar.value = 100;
          state.textContent = "Training abgeschlossen";
          panel.classList.add("hia-done");
          detail.textContent = "Der Trainingslauf meldet einen Abschluss. Prüfe Trainings- und Validierungs-Loss und exportiere danach den Gewichtscheckpoint.";
        } else if (paused) {
          bar.value = total ? Math.min(99, 100 * current / total) : 0;
          state.textContent = "Training pausiert";
          detail.textContent = "Der Lauf ist pausiert. Du kannst im Studio fortsetzen. Lass die Seite geöffnet, damit der aktuelle Sitzungszustand erhalten bleibt.";
        } else if (current > 0) {
          bar.value = total ? Math.min(99, 100 * current / total) : 0;
          state.textContent = "Training läuft · " + Math.round(bar.value) + "%";
          detail.textContent = "Optimierungsschritte werden ausgeführt. Lass Safari geöffnet und das iPad möglichst am Ladegerät.";
        } else {
          bar.value = 0;
          state.textContent = "Training gestartet";
          detail.textContent = "Der Trainingsworker wurde gestartet. Warte auf den ersten protokollierten Optimierungsschritt.";
        }
        return;
      }

      if (checkpointLoadedAt >= 0) {
        panel.classList.remove("hia-error");
        state.textContent = "Checkpoint geladen";
        stepLabel.textContent = "Optimierung: noch nicht gestartet";
        bar.value = 0;
        detail.textContent = "Dein bisheriger Modellstand ist übernommen. Wähle jetzt den Datensatz und starte das Training.";
      } else if (/Parquet-Streaming|HF-Streaming|Hugging Face-Datensatz geladen/i.test(text)) {
        state.textContent = "Datensatz / Import";
        stepLabel.textContent = "Optimierung: noch nicht gestartet";
        bar.value = 0;
        detail.textContent = "Die Datenquelle ist verbunden. Das ist noch kein Training. Prüfe zuerst, dass im Protokoll „Checkpoint geladen“ erscheint und danach „CPU-Training gestartet“.";
      }
    }

    const observer = new MutationObserver(scan);
    observer.observe(document.body, {subtree:true, childList:true, characterData:true, attributes:true});
    scan();
    window.setInterval(scan, 800);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", install, {once:true});
  } else {
    install();
  }
})();