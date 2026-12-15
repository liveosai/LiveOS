/* LiveOS Teacher Pipeline.
   The teacher model is the currently active local Qwen model. The pipeline does
   not download a second model or switch between CPU/GPU backends.
   A separate deterministic verifier validates provenance and artifact structure;
   the active Qwen model also performs a second, explicitly recorded review pass.
*/
function cleanText(value, max = 1600) { return String(value ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ").trim().slice(0, max); }
function parseJSON(text) {
  const raw = String(text || "").replace(/\`\`\`(?:json)?/gi, "").replace(/\`\`\`/g, "").trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(raw.slice(start, end + 1)); } catch { return null; }
}
function asList(value, max = 8) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, max).map(item => cleanText(typeof item === "string" ? item : item?.text || item?.description || "", 650)).filter(Boolean);
}
function normalizeArtifact(raw, topic, teacherModel) {
  if (!raw || typeof raw !== "object") return null;
  return {
    title: cleanText(raw.title || topic, 140),
    topic: cleanText(raw.topic || topic, 220),
    summary: cleanText(raw.summary || raw.explanation || "", 1800),
    steps: asList(raw.steps, 10),
    examples: asList(raw.examples, 5),
    exercises: asList(raw.exercises, 6),
    codeExamples: Array.isArray(raw.codeExamples) ? raw.codeExamples.slice(0, 5).map(sample => ({ language:cleanText(sample?.language || "text", 40), code:cleanText(sample?.code || "", 6000) })).filter(sample => sample.code.length >= 5) : [],
    triggers: asList(raw.triggers || raw.keywords || [], 14),
    limitations: asList(raw.limitations || raw.caveats || [], 8),
    testPlan: asList(raw.testPlan || raw.tests || [], 8),
    sourceRefs: Array.isArray(raw.sourceRefs) ? raw.sourceRefs.map(Number).filter(Number.isInteger) : [],
    teacherModel
  };
}
function runIndependentChecks(artifact, sources) {
  const checks = [];
  const add = (name, passed, detail) => checks.push({ name, passed:Boolean(passed), detail });
  add("Titel und Thema vorhanden", Boolean(artifact.title && artifact.topic), "Der Wissensbaustein muss einen eindeutigen Titel und ein Thema besitzen.");
  add("Erklärung ausreichend", artifact.summary.length >= 60, "Die Erklärung muss mindestens 60 Zeichen umfassen.");
  add("Mehrere nachvollziehbare Schritte", artifact.steps.length >= 2, "Mindestens zwei Arbeitsschritte müssen vorhanden sein.");
  add("Beispiel vorhanden", artifact.examples.length >= 1, "Mindestens ein konkretes Beispiel muss enthalten sein.");
  add("Programmier-/Übungsaufgabe vorhanden", artifact.exercises.length >= 1, "Mindestens eine Aufgabe mit Lösungsweg muss vorhanden sein.");
  const programmingTopic = /\b(programm|javascript|python|html|css|code|skript|funktion|algorithmus|software)\b/i.test(artifact.topic);
  const javascriptSamples = artifact.codeExamples.filter(sample => ["javascript","js"].includes(sample.language.toLowerCase()));
  const syntaxChecks = javascriptSamples.map(sample => {
    try { new Function(sample.code); return true; } catch { return false; }
  });
  const codeCheckPassed = !programmingTopic || (artifact.codeExamples.length > 0 && syntaxChecks.every(Boolean));
  add("Codebeispiel und JavaScript-Syntax", codeCheckPassed, "Bei Programmier-Themen muss ein Codebeispiel vorhanden sein. Vorhandene JavaScript-Beispiele werden auf Syntax geprüft, aber niemals ausgeführt; andere Sprachen benötigen weiterhin eine spätere passende Testumgebung.");
  add("Abrufbegriffe vorhanden", artifact.triggers.length >= 2, "Mindestens zwei Begriffe müssen den späteren Wissensabruf ermöglichen.");
  add("Prüfkriterien vorhanden", artifact.testPlan.length >= 2, "Mindestens zwei konkrete Prüfkriterien müssen angegeben sein.");
  const validSourceRefs = artifact.sourceRefs.filter(index => index >= 1 && index <= sources.length);
  add("Quellen stammen aus LiveOS-Recherche", sources.length > 0 && validSourceRefs.length > 0, "Nur Quellen, die der Suchlauf tatsächlich zurückgegeben hat, dürfen übernommen werden.");
  add("Quellen-URLs sind gültig", validSourceRefs.every(index => /^https?:\/\//i.test(String(sources[index - 1]?.url || ""))), "Alle übernommenen Fundstellen müssen echte HTTP(S)-URLs besitzen.");
  const checksPassed = checks.filter(check => check.passed).length;
  return { checks, passed:checks.every(check => check.passed), score:Math.round(checksPassed / checks.length * 100), validSourceRefs };
}

export function createLiveOSTeacherPipeline({ knowledgeCore } = {}) {
  if (!knowledgeCore) throw new Error("Der lokale Knowledge Core fehlt.");
  async function teach({ userId, topic, aiClient, onProgress } = {}) {
    const cleanTopic = cleanText(topic, 220);
    if (!userId || !cleanTopic || cleanTopic.length < 5) throw new Error("Bitte gib ein Thema mit mindestens fünf Zeichen ein.");
    if (!aiClient?.ask || !aiClient?.reviewLocally) throw new Error("Die lokale Teacher-Engine ist nicht vollständig verfügbar.");
    const progress = (label, detail) => { try { onProgress?.({ label, detail }); } catch {} };

    progress("Teacher-Modell wird vorbereitet", "LiveOS verwendet das aktuell aktive lokale Qwen-Modell. Es wird kein zweites KI-Modell geladen.");
    // Continue from the existing verified Knowledge Core instead of teaching every topic from zero.
    const previousKnowledge = await knowledgeCore.findRelevant(userId, cleanTopic, 4);
    const teacherPrompt = [
      "Recherchiere das Thema: " + cleanTopic, 
      "Erarbeite daraus einen hochwertigen, wiederverwendbaren Wissensbaustein für LiveOS.",
      "Erkläre das Thema so, dass LiveOS die Fähigkeit später auch ohne das Teacher-Modell direkt aus einem lokalen Knowledge Core abrufen kann.",
      "Baue auf bereits vorhandenen, passenden Knowledge-Core-Bausteinen auf. Ergänze echte Wissenslücken, korrigiere klar belegte Fehler und vermeide redundante Duplikate.",
      "Nutze die mitgelieferten Rechercheauszüge. Erfinde keine Fundstellen. Verweise auf die echten Rechercheauszüge über sourceRefs als 1-basierte Nummern.",
      "Gib ausschließlich ein valides JSON-Objekt zurück, ohne Markdown-Codeblock, mit genau diesen Feldern:",
      "{",
      ' "title":"kurzer Titel",',
      ' "topic":"präzises Thema",',
      ' "summary":"verständliche Erklärung mit mindestens 60 Zeichen",',
      ' "steps":["konkreter Schritt 1","konkreter Schritt 2"],',
      ' "examples":["konkretes Beispiel"],',
      ' "exercises":["Aufgabe: ... | Lösungsweg: ..."],',
      ' "codeExamples":[{"language":"javascript","code":"function example() { return 1; }"}],',
      ' "triggers":["Suchbegriff 1","Suchbegriff 2"],',
      ' "limitations":["Grenzen, Bedingungen oder Unsicherheiten"],',
      ' "testPlan":["prüfbares Kriterium 1","prüfbares Kriterium 2"],',
      ' "sourceRefs":[1]',
      "}",
      "Die Fundstellen müssen den Inhalt tatsächlich stützen. Bei Programmier- oder Rechenaufgaben müssen die Schritte und Prüfkriterien konkret und überprüfbar sein. Erfinde keine Testergebnisse."
    ].join("\n");

    progress("Teacher Pipeline: Wissen wird erarbeitet", "Das aktuelle Modell erstellt Erklärung, Schritte, Beispiele und überprüfbare Kriterien.");
    const generated = await aiClient.ask(teacherPrompt, [], {
      replyStyle:"detailed",
      thinkingMode:"high",
      maxTokens:1200,
      knowledge:previousKnowledge
    });
    const teacherModel = cleanText(aiClient.getModelLabel?.() || generated?.model || "Aktives lokales Qwen-Modell", 160);
    const raw = parseJSON(generated?.text);
    if (!raw) {
      return { accepted:false, stage:"teacher", teacherModel, message:"Das Teacher-Modell hat kein gültiges strukturiertes Lernartefakt geliefert. Es wurde nichts übernommen.", checks:[] };
    }

    const sources = (Array.isArray(generated.sources) ? generated.sources : []).slice(0, 8);
    const artifact = normalizeArtifact(raw, cleanTopic, teacherModel);
    if (!artifact) return { accepted:false, stage:"teacher", teacherModel, message:"Das Lernartefakt konnte nicht gelesen werden.", checks:[] };

    progress("Unabhängige Prüfung", "Die Prüfregeln vergleichen die Struktur, Prüfkriterien und echten Recherche-Fundstellen.");
    const independent = runIndependentChecks(artifact, sources);
    if (!independent.passed) {
      const failed = independent.checks.filter(check => !check.passed).map(check => check.name);
      return {
        accepted:false, stage:"verification", teacherModel, checks:independent.checks,
        message:"Der Wissensbaustein wurde nicht freigegeben. Nicht bestanden: " + failed.join(", ") + ". Es wurde nichts gespeichert."
      };
    }

    const selectedSources = independent.validSourceRefs.map(index => sources[index - 1]).filter(Boolean);
    const reviewPrompt = [
      "Du bist die kritische zweite Prüfrunde der LiveOS Teacher Pipeline.",
      "Prüfe das folgende Lernartefakt streng. Achte auf fachliche Fehler, Widersprüche, unbelegte Behauptungen, unklare Schritte und ob die beigefügten echten Fundstellen das Thema plausibel stützen.",
      "Wenn du etwas nicht sicher beurteilen kannst, lehne ab. Erfinde keine zusätzliche Quelle.",
      'Gib ausschließlich valides JSON zurück: {"approved":true,"score":90,"issues":[],"reason":"..."}',
      "Ein Wert unter 80 bedeutet Ablehnung. approved darf nur true sein, wenn keine wesentlichen fachlichen oder logischen Fehler erkennbar sind.",
      "Lernartefakt: " + JSON.stringify(artifact),
      "Tatsächlich abgerufene Fundstellen: " + JSON.stringify(selectedSources.map(source => ({ title:source.title, url:source.url, summary:source.summary })))
    ].join("\n\n");
    progress("Zweite Gegenprüfung", "Das aktive Modell prüft seine Ausgabe nochmals. Die separate Code-Prüfung bleibt davon unabhängig.");
    const review = await aiClient.reviewLocally(reviewPrompt, { maxTokens:420 });
    const verdict = parseJSON(review?.text);
    if (!verdict || verdict.approved !== true || Number(verdict.score) < 80 || (Array.isArray(verdict.issues) && verdict.issues.length)) {
      return {
        accepted:false, stage:"review", teacherModel, reviewerModel:review?.model || teacherModel,
        checks:independent.checks,
        message:"Die zweite Prüfrunde hat den Wissensbaustein nicht freigegeben. Er bleibt außerhalb des Knowledge Core und wird nicht für automatische Antworten verwendet.",
        review:verdict || null
      };
    }

    const checkLabels = independent.checks.map(check => check.name + ": bestanden");
    checkLabels.push("Zweite Gegenprüfung: bestanden");
    const verified = await knowledgeCore.saveVerified(userId, {
      ...artifact,
      sources:selectedSources
    }, {
      passed:true,
      score:Math.min(independent.score, Number(verdict.score) || independent.score),
      reviewerModel:review?.model || teacherModel,
      checks:checkLabels,
      method:"Separate Struktur-/Quellenprüfungen plus zweite lokale Qwen-Gegenprüfung"
    });
    progress("In Knowledge Core übernommen", "Der geprüfte Wissensbaustein ist lokal gespeichert und kann später direkt abgerufen werden.");
    return { accepted:true, item:verified, teacherModel, reviewerModel:review?.model || teacherModel, checks:independent.checks, message:"Der Wissensbaustein hat die Prüfungen bestanden und wurde übernommen." };
  }
  return { teach };
}
