/* LiveOS Knowledge Core — verified, reusable learning artifacts.
   Separate from Personal Memory. Data is local to this browser and scoped by LiveOS user.
*/
const DB_NAME = "liveos_knowledge_core_v1";
const DB_VERSION = 1;
let databasePromise = null;

function makeId() {
  try { return crypto.randomUUID(); }
  catch { return "knowledge-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2); }
}
function nowISO() { return new Date().toISOString(); }
function cleanUserId(value) { return typeof value === "string" ? value.trim().slice(0, 100) : ""; }
function cleanText(value, max = 1800) { return String(value ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ").trim().slice(0, max); }
function normalize(value) {
  return String(value || "").toLocaleLowerCase("de-DE")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss").replace(/[^a-z0-9\s-]/g, " ")
    .replace(/-/g, " ").replace(/\s+/g, " ").trim();
}
const STOP = new Set("aber alle als also am an auch auf aus bei bis das dass dein deine dem den der des die dies diese du durch ein eine einem einen einer eines er es etwas für gegen hat hier ich im in ist ja kein keine können man mehr mein meine mit muss nach nicht noch nur oder sehr sein seine sich sie sind so über um und uns unser unter vom von vor war was weil wenn wer wie wir wird wo zu zum zur the and for with you your this that are was were have has had from".split(" "));
function stemWord(word) {
  if (word.length > 7 && /(ieren|iert|iere)$/.test(word)) return word.replace(/(ieren|iert|iere)$/, "");
  if (word.length > 6 && /(ern|en|er|es|e|s)$/.test(word)) return word.replace(/(ern|en|er|es|e|s)$/, "");
  return word;
}
function tokens(value) {
  return normalize(value).split(" ")
    .filter(word => word.length > 2 && !STOP.has(word))
    .map(stemWord)
    .filter(word => word.length > 2);
}
function openDatabase() {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in globalThis)) { reject(new Error("Dieser Browser unterstützt kein IndexedDB.")); return; }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("knowledge")) {
        const store = db.createObjectStore("knowledge", { keyPath: "id" });
        store.createIndex("userId", "userId", { unique: false });
        store.createIndex("status", "status", { unique: false });
        store.createIndex("updatedAt", "updatedAt", { unique: false });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); databasePromise = null; };
      resolve(db);
    };
    request.onerror = () => reject(request.error || new Error("Der lokale Knowledge Core konnte nicht geöffnet werden."));
    request.onblocked = () => reject(new Error("Ein anderes LiveOS-Fenster blockiert das Knowledge-Core-Update."));
  });
  return databasePromise;
}
function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB-Abfrage fehlgeschlagen."));
  });
}
function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("Knowledge-Core-Transaktion fehlgeschlagen."));
    tx.onabort = () => reject(tx.error || new Error("Knowledge-Core-Transaktion wurde abgebrochen."));
  });
}
async function readAll() {
  const db = await openDatabase();
  const tx = db.transaction("knowledge", "readonly");
  const done = transactionDone(tx);
  const rows = await requestResult(tx.objectStore("knowledge").getAll());
  await done;
  return rows || [];
}
async function writeRecord(record) {
  const db = await openDatabase();
  const tx = db.transaction("knowledge", "readwrite");
  const done = transactionDone(tx);
  tx.objectStore("knowledge").put(record);
  await done;
  return record;
}

function sanitizeList(value, maxItems = 8, maxLength = 500) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, maxItems).map(item => cleanText(typeof item === "string" ? item : item?.text || item?.description || "", maxLength)).filter(Boolean);
}
function sanitizeCodeExamples(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 5).map(item => ({
    language: cleanText(item?.language || "text", 40).toLowerCase(),
    code: cleanText(item?.code || item?.text || "", 6000)
  })).filter(item => item.code.length >= 5);
}
function similarity(query, item) {
  const queryTokens = [...new Set(tokens(query))];
  if (!queryTokens.length) return 0;
  const corpus = normalize([
    item.topic, item.title, item.summary,
    ...(item.triggers || []), ...(item.steps || []),
    ...(item.examples || []).map(example => typeof example === "string" ? example : [example.input, example.output].join(" ")),
    ...(item.tags || [])
  ].join(" "));
  const corpusTokens = new Set(tokens(corpus));
  let hits = 0;
  for (const word of queryTokens) if (corpusTokens.has(word)) hits++;
  const coverage = hits / queryTokens.length;
  const phrase = normalize(item.topic + " " + item.title).includes(normalize(query)) ? 0.18 : 0;
  return Math.min(1, coverage * 0.82 + phrase);
}

export function createLiveOSKnowledgeCore() {
  async function list(userId, limit = 50) {
    const owner = cleanUserId(userId);
    if (!owner) return [];
    return (await readAll())
      .filter(item => item.userId === owner && item.status === "verified")
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
      .slice(0, Math.max(1, Math.min(Number(limit) || 50, 100)));
  }

  async function count(userId) { return (await list(userId, 100)).length; }

  async function findRelevant(userId, query, limit = 4) {
    const rows = await list(userId, 100);
    return rows.map(item => ({ item, score: similarity(query, item) }))
      .filter(row => row.score >= 0.28)
      .sort((a, b) => b.score - a.score || String(b.item.updatedAt).localeCompare(String(a.item.updatedAt)))
      .slice(0, Math.max(1, Math.min(Number(limit) || 4, 8)));
  }

  async function getDirectAnswer(userId, query) {
    const results = await findRelevant(userId, query, 3);
    const top = results[0];
    if (!top || top.score < 0.78) return null;
    return { ...top, answer: formatAnswer(top.item) };
  }

  function formatAnswer(item) {
    const parts = [item.summary];
    if (item.steps?.length) parts.push("Vorgehen:\n" + item.steps.map((step, index) => (index + 1) + ". " + step).join("\n"));
    if (item.exercises?.length) parts.push("Aufgaben und Lösungswege:\n" + item.exercises.map(value => "• " + value).join("\n"));
    if (item.codeExamples?.length) parts.push("Codebeispiele:\n" + item.codeExamples.map(sample => "«" + sample.language + "»\n" + sample.code).join("\n\n"));
    if (item.examples?.length) {
      parts.push("Beispiele:\n" + item.examples.map(example => typeof example === "string" ? "• " + example : "• " + [example.input, example.output].filter(Boolean).join(" → ")).join("\n"));
    }
    if (item.limitations?.length) parts.push("Wichtige Grenzen:\n" + item.limitations.map(value => "• " + value).join("\n"));
    if (item.sources?.length) parts.push("Geprüfte Fundstellen:\n" + item.sources.map((source, index) => (index + 1) + ". " + source.title + " — " + source.url).join("\n"));
    parts.push("Dieses Wissen stammt aus einem gespeicherten Teacher-Lernlauf und wurde durch den LiveOS-Prüfprozess freigegeben.");
    return parts.filter(Boolean).join("\n\n");
  }

  async function saveVerified(userId, artifact, verification) {
    const owner = cleanUserId(userId);
    if (!owner) throw new Error("Das LiveOS-Konto für den Knowledge Core fehlt.");
    if (!verification?.passed || verification.score < 80) throw new Error("Der Prüfprozess hat den Wissensbaustein nicht freigegeben.");
    const sources = (Array.isArray(artifact?.sources) ? artifact.sources : []).slice(0, 8).map(source => {
      let url = "";
      try {
        const parsed = new URL(String(source.url || ""));
        if (parsed.protocol === "https:" || parsed.protocol === "http:") url = parsed.href;
      } catch {}
      return url ? { title: cleanText(source.title || "Fundstelle", 180), url, source: cleanText(source.source || "", 100), publishedAt: cleanText(source.publishedAt || "", 60) } : null;
    }).filter(Boolean);
    if (!sources.length) throw new Error("Es wurde keine echte, verwendbare Fundstelle mitgeliefert. Der Baustein bleibt ungeprüft.");
    const title = cleanText(artifact.title, 140);
    const topic = cleanText(artifact.topic, 220);
    const summary = cleanText(artifact.summary, 1800);
    const steps = sanitizeList(artifact.steps, 10, 650);
    const examples = sanitizeList(artifact.examples, 5, 650);
    const exercises = sanitizeList(artifact.exercises, 6, 800);
    const codeExamples = sanitizeCodeExamples(artifact.codeExamples);
    const triggers = sanitizeList(artifact.triggers, 14, 100);
    const limitations = sanitizeList(artifact.limitations, 8, 400);
    const testPlan = sanitizeList(artifact.testPlan, 8, 400);
    if (!title || !topic || summary.length < 60 || steps.length < 2 || examples.length < 1 || exercises.length < 1 || triggers.length < 2 || testPlan.length < 2) {
      throw new Error("Der Wissensbaustein erfüllt die Mindestanforderungen an Struktur, Beispiele und Prüfkriterien nicht.");
    }
    const now = nowISO();
    const tags = [...new Set(tokens([topic, title, ...triggers].join(" ")))].slice(0, 24);
    const existing = (await list(owner, 100)).find(item => normalize(item.topic) === normalize(topic) && item.status === "verified");
    const record = {
      id: existing?.id || makeId(),
      userId: owner,
      title, topic, summary, steps, examples, exercises, codeExamples, triggers, limitations, testPlan, tags, sources,
      status: "verified",
      teacherModel: cleanText(artifact.teacherModel || "Aktives LiveOS-Modell", 160),
      reviewerModel: cleanText(verification.reviewerModel || "LiveOS Prüfmodul", 160),
      verification: {
        passed: true,
        score: Math.max(80, Math.min(100, Number(verification.score) || 80)),
        checks: sanitizeList(verification.checks, 12, 240),
        method: cleanText(verification.method || "Struktur-, Quellen- und Gegenprüfung", 180),
        reviewedAt: now
      },
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      usageCount: existing?.usageCount || 0
    };
    await writeRecord(record);
    return record;
  }

  async function archive(userId, id) {
    const owner = cleanUserId(userId);
    const rows = (await readAll()).filter(item => item.userId === owner && item.id === id);
    if (!rows.length) return false;
    const record = rows[0];
    record.status = "archived";
    record.updatedAt = nowISO();
    await writeRecord(record);
    return true;
  }

  async function markUsed(userId, id) {
    const owner = cleanUserId(userId);
    const rows = (await readAll()).filter(item => item.userId === owner && item.id === id && item.status === "verified");
    if (!rows.length) return false;
    rows[0].usageCount = (Number(rows[0].usageCount) || 0) + 1;
    rows[0].lastUsedAt = nowISO();
    await writeRecord(rows[0]);
    return true;
  }

  return { list, count, findRelevant, getDirectAnswer, formatAnswer, saveVerified, archive, markUsed };
}
