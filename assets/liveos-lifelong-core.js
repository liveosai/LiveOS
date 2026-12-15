/* LiveOS LIFELONG Core — local, account-scoped memory.
   Personal memories and suggestions are stored only in this browser's IndexedDB.
   No memory content is sent to Supabase or to an external AI service.
*/
const DB_NAME = "liveos_lifelong_public_core";
const DB_VERSION = 1;
let databasePromise = null;

const TYPE_LABELS = {
  personal: "Persönliche Information",
  semantic: "Fakt / Wissen",
  procedural: "Fähigkeit / Vorgehen",
  episodic: "Ereignis / Gespräch"
};
const STOP_WORDS = new Set([
  "aber","alle","als","also","am","an","auch","auf","aus","bei","bin","bis","bist",
  "da","damit","dann","das","dass","dein","deine","dem","den","der","des","die",
  "dies","diese","diesem","diesen","du","durch","ein","eine","einem","einen","einer",
  "eines","er","es","etwas","euch","für","gegen","hat","hatte","hier","ich","ihm",
  "ihn","ihr","ihre","im","in","ist","ja","kein","keine","keinem","keinen","keiner",
  "können","man","mehr","mein","meine","mit","muss","nach","nicht","noch","nur",
  "oder","sehr","sein","seine","sich","sie","sind","so","über","um","und","uns",
  "unser","unsere","unter","vom","von","vor","war","waren","was","weil","welche",
  "welcher","wenn","wer","wie","wir","wird","wo","zu","zum","zur","the","and","for",
  "with","you","your","this","that","are","was","were","have","has","had","from"
]);
const CONCEPT_GROUPS = {
  project: ["projekt","projekte","vorhaben","ziel","ziele","planung","plan","forschungsprojekt","entwicklungsprojekt"],
  learning: ["lernen","lerne","gelernt","training","trainieren","verbessern","weiterentwickeln","entwickeln"],
  preference: ["vorliebe","mag","liebe","bevorzuge","stil","lieblings"],
  work: ["arbeite","beruf","arbeit","schule","studium","aufgabe"],
  memory: ["gedächtnis","erinnerung","merken","speichern","behalten","langzeitgedächtnis"],
  technology: ["ki","künstliche","intelligenz","sprachmodell","modell","qwen","liveos"]
};
const CONCEPT_LOOKUP = new Map();
for (const [concept, variants] of Object.entries(CONCEPT_GROUPS)) {
  for (const variant of variants) CONCEPT_LOOKUP.set(variant, concept);
}

function makeId() {
  try { return crypto.randomUUID(); }
  catch { return "mem-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2); }
}
function nowISO() { return new Date().toISOString(); }
function cleanUserId(value) { return typeof value === "string" ? value.trim().slice(0, 100) : ""; }
function normalizeText(value) {
  return String(value || "").toLocaleLowerCase("de-DE")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss").replace(/[^a-z0-9\s-]/g, " ")
    .replace(/-/g, " ").replace(/\s+/g, " ").trim();
}
function tokens(value) {
  return normalizeText(value).split(" ").filter(token => token.length > 2 && !STOP_WORDS.has(token));
}
function features(value) {
  const result = new Set();
  for (const token of tokens(value)) {
    result.add(token);
    const concept = CONCEPT_LOOKUP.get(token);
    if (concept) result.add("@" + concept);
    for (const [group, variants] of Object.entries(CONCEPT_GROUPS)) {
      if (variants.some(variant => token.length > 5 && variant.length > 4 && token.includes(variant))) {
        result.add("@" + group);
      }
    }
  }
  return result;
}
function scoreMemory(query, memory) {
  const queryFeatures = features(query);
  const memoryFeatures = features(String(memory.content || "") + " " + (memory.tags || []).join(" "));
  if (!queryFeatures.size || !memoryFeatures.size) return 0;
  let matched = 0;
  for (const feature of queryFeatures) if (memoryFeatures.has(feature)) matched++;
  const coverage = matched / queryFeatures.size;
  const precision = matched / Math.max(1, memoryFeatures.size);
  const phrase = normalizeText(memory.content).includes(normalizeText(query)) ? 0.1 : 0;
  return Math.min(1, coverage * 0.78 + precision * 0.12 + phrase + Math.min(0.1, matched * 0.015));
}
function rankBonus(memory) {
  const importance = memory.userPriority === "high" ? 1 : (Number(memory.importanceScore) || 50) / 100;
  const durability = (Number(memory.durabilityScore) || 50) / 100;
  return importance * 0.025 + durability * 0.015;
}
function inferType(content) {
  if (/\b(ich|mein|meine|mir|mich|wohne|heisse|heiße|bin|besitze)\b/i.test(content)) return "personal";
  if (/\b(immer|normalerweise|methode|vorgehen|arbeitsweise|ich nutze|ich verwende)\b/i.test(content)) return "procedural";
  if (/\b(gestern|heute|damals|letzte woche|vor kurzem)\b/i.test(content)) return "episodic";
  return "semantic";
}
function isQuestion(value) {
  return /\?\s*$/.test(value) || /^(wer|was|wie|warum|wieso|weshalb|wann|wo|welche|kannst du|könntest du|erkläre|zeige|suche)\b/i.test(value.trim());
}
function requestIsPersonalMemory(value) {
  return /\b(was weißt du über mich|was weisst du über mich|was hast du dir über mich gemerkt|was ist über mich gespeichert|erinnerst du dich an mich|was weißt du noch von mir|was habe ich dir erzählt)\b/i.test(value);
}
function getMemoryQuery(value) {
  return String(value || "")
    .replace(/^\s*(?:was weißt du über|was weisst du über|was weißt du noch von|was weisst du noch von|was hast du dir über|erinnerst du dich an|was habe ich dir über|was habe ich dir erzählt|was ist über mich gespeichert)\s*/i, "")
    .replace(/\b(über mich|ueber mich|von mir|an mich|mich|mir|persönlich|personlich)\b/ig, " ")
    .replace(/\?+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function openDatabase() {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in globalThis)) {
      reject(new Error("Dieser Browser unterstützt kein IndexedDB."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("memories")) {
        const store = db.createObjectStore("memories", { keyPath: "id" });
        store.createIndex("userId", "userId", { unique: false });
        store.createIndex("status", "status", { unique: false });
        store.createIndex("updatedAt", "updatedAt", { unique: false });
      }
      if (!db.objectStoreNames.contains("suggestions")) {
        const store = db.createObjectStore("suggestions", { keyPath: "id" });
        store.createIndex("userId", "userId", { unique: false });
        store.createIndex("status", "status", { unique: false });
        store.createIndex("createdAt", "createdAt", { unique: false });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); databasePromise = null; };
      resolve(db);
    };
    request.onerror = () => reject(request.error || new Error("Lokales Gedächtnis konnte nicht geöffnet werden."));
    request.onblocked = () => reject(new Error("Ein anderes LiveOS-Fenster blockiert das Gedächtnis-Update."));
  });
  return databasePromise;
}
function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB-Anfrage fehlgeschlagen."));
  });
}
function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("IndexedDB-Transaktion fehlgeschlagen."));
    transaction.onabort = () => reject(transaction.error || new Error("IndexedDB-Transaktion wurde abgebrochen."));
  });
}
async function readAll(storeName) {
  const db = await openDatabase();
  const tx = db.transaction(storeName, "readonly");
  const done = transactionDone(tx);
  const rows = await requestResult(tx.objectStore(storeName).getAll());
  await done;
  return rows || [];
}
async function writeRecord(storeName, record) {
  const db = await openDatabase();
  const tx = db.transaction(storeName, "readwrite");
  const done = transactionDone(tx);
  tx.objectStore(storeName).put(record);
  await done;
  return record;
}

export function createLiveOSLifelongCore() {
  async function listMemories(userId, includeArchived = false) {
    const owner = cleanUserId(userId);
    if (!owner) return [];
    return (await readAll("memories"))
      .filter(item => item.userId === owner && (includeArchived || item.status === "active"))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }

  async function listSuggestions(userId) {
    const owner = cleanUserId(userId);
    if (!owner) return [];
    return (await readAll("suggestions"))
      .filter(item => item.userId === owner && item.status === "pending")
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  async function retrieve(userId, query, limit = 4) {
    const memories = await listMemories(userId);
    const q = String(query || "").trim();
    if (!q) return [];
    return memories.map(memory => {
      const score = scoreMemory(q, memory);
      return { memory, score, rankScore: score + rankBonus(memory) };
    }).filter(row => row.score >= 0.12)
      .sort((a, b) => b.rankScore - a.rankScore || String(b.memory.updatedAt).localeCompare(String(a.memory.updatedAt)))
      .slice(0, Math.max(1, Math.min(Number(limit) || 4, 8)));
  }

  async function saveMemory(userId, content, sourceLabel = "Manuell gespeichert", requestedType = "") {
    const owner = cleanUserId(userId);
    const value = String(content || "").replace(/\s+/g, " ").trim().slice(0, 1200);
    if (!owner) throw new Error("Das Konto für das lokale Gedächtnis fehlt.");
    if (value.length < 5) throw new Error("Eine Erinnerung sollte mindestens fünf Zeichen enthalten.");
    const existing = await listMemories(owner, true);
    const normalized = normalizeText(value);
    const duplicate = existing.find(item => normalizeText(item.content) === normalized && item.status === "active");
    if (duplicate) return { memory: duplicate, duplicate: true };

    const record = {
      id: makeId(),
      userId: owner,
      type: Object.prototype.hasOwnProperty.call(TYPE_LABELS, requestedType) ? requestedType : inferType(value),
      content: value,
      tags: [...new Set(tokens(value).slice(0, 12))],
      status: "active",
      sourceLabel: String(sourceLabel || "Manuell gespeichert").slice(0, 120),
      origin: sourceLabel === "Direkte Chatangabe" ? "explicit_user" : "user_confirmed",
      createdAt: nowISO(),
      updatedAt: nowISO(),
      importanceScore: /\b(wichtig|sehr wichtig|mein ziel|langfristig|immer)\b/i.test(value) ? 78 : 55,
      durabilityScore: /\b(langfristig|dauerhaft|immer|normalerweise|grundsätzlich|lebenslang)\b/i.test(value) ? 82 : 58,
      userPriority: "normal",
      version: 1,
      history: []
    };
    await writeRecord("memories", record);
    return { memory: record, duplicate: false };
  }

  async function archiveMemory(userId, memoryId) {
    const owner = cleanUserId(userId);
    const rows = await listMemories(owner, true);
    const target = rows.find(item => item.id === memoryId);
    if (!target || target.userId !== owner) return false;
    target.status = "archived";
    target.updatedAt = nowISO();
    await writeRecord("memories", target);
    return true;
  }

  async function proposeFromMessage(userId, text, sourceMessageId = "") {
    const owner = cleanUserId(userId);
    const value = String(text || "").replace(/\s+/g, " ").trim();
    if (!owner || value.length < 28 || value.length > 360 || isQuestion(value)) return null;
    if (/^\s*(merke dir|vergiss erinnerung|korrigiere erinnerung)\s*:/i.test(value)) return null;
    const hasPersonal = /\b(ich|mein|meine|meiner|meinem|mir|mich|wir|unser|unsere)\b/i.test(value);
    const hasDurableSignal = /\b(langfrist\w*|projekt\w*|ziel\w*|vorhaben\w*|entwickel\w*|baue\w*|arbeite\w*|lerne\w*|nutze\w*|verwende\w*|bevorzug\w*|liebe\w*|mag\w*|wohne\w*|beruf\w*|schule\w*|studium\w*|immer|normalerweise|grundsätzlich|hobby\w*)/i.test(value);
    const temporaryOnly = /\b(heute|gestern|gerade eben|vorhin)\b/i.test(value) && !/\b(langfrist|immer|normalerweise|grundsätzlich)\b/i.test(value);
    if (!hasPersonal || !hasDurableSignal || temporaryOnly) return null;

    const existing = await listMemories(owner, true);
    if (existing.some(item => item.status === "active" && scoreMemory(value, item) > 0.82)) return null;
    const suggestions = await listSuggestions(owner);
    if (suggestions.some(item => normalizeText(item.content) === normalizeText(value))) return null;

    const record = {
      id: makeId(),
      userId: owner,
      content: value,
      type: inferType(value),
      status: "pending",
      sourceMessageId: String(sourceMessageId || "").slice(0, 120),
      createdAt: nowISO()
    };
    await writeRecord("suggestions", record);
    return record;
  }

  async function confirmSuggestion(userId, suggestionId) {
    const owner = cleanUserId(userId);
    const rows = await listSuggestions(owner);
    const target = rows.find(item => item.id === suggestionId);
    if (!target || target.userId !== owner) return false;
    const saved = await saveMemory(owner, target.content, "Nach Prüfung bestätigt", target.type);
    target.status = "confirmed";
    target.confirmedAt = nowISO();
    await writeRecord("suggestions", target);
    return saved;
  }

  async function rejectSuggestion(userId, suggestionId) {
    const owner = cleanUserId(userId);
    const rows = await listSuggestions(owner);
    const target = rows.find(item => item.id === suggestionId);
    if (!target || target.userId !== owner) return false;
    target.status = "rejected";
    target.rejectedAt = nowISO();
    await writeRecord("suggestions", target);
    return true;
  }

  async function handleCommand(userId, text) {
    const value = String(text || "").trim();
    let match = value.match(/^merke dir\s*:\s*([\s\S]+)$/i);
    if (match) {
      const saved = await saveMemory(userId, match[1], "Direkte Chatangabe");
      return {
        handled: true,
        answer: saved.duplicate
          ? "Diese Information ist bereits in meinem lokalen Langzeitgedächtnis gespeichert."
          : "Gespeichert. Ich werde diese Information bei passenden zukünftigen Fragen berücksichtigen. Du kannst sie jederzeit in den Einstellungen prüfen oder archivieren."
      };
    }

    match = value.match(/^vergiss erinnerung\s*:\s*([\s\S]+)$/i);
    if (match) {
      const found = await retrieve(userId, match[1], 1);
      if (!found.length) return { handled: true, answer: "Ich habe keine passende aktive Erinnerung gefunden." };
      await archiveMemory(userId, found[0].memory.id);
      return { handled: true, answer: "Die passendste Erinnerung wurde aus meinem aktiven Gedächtnis genommen. Sie bleibt im lokalen Archiv und kann später wieder aktiviert werden." };
    }

    match = value.match(/^korrigiere erinnerung\s*:\s*([\s\S]+?)\s*(?:->|=>)\s*([\s\S]+)$/i);
    if (match) {
      const found = await retrieve(userId, match[1], 1);
      if (!found.length) return { handled: true, answer: "Ich habe keine passende aktive Erinnerung gefunden. Du kannst die neue Angabe stattdessen mit „Merke dir: …“ speichern." };
      const previous = found[0].memory;
      const replacementText = String(match[2] || "").replace(/\s+/g, " ").trim();
      if (replacementText.length < 5) {
        return { handled: true, answer: "Die korrigierte Erinnerung ist zu kurz. Die bisherige Erinnerung bleibt unverändert gespeichert." };
      }
      if (normalizeText(replacementText) === normalizeText(previous.content)) {
        return { handled: true, answer: "Diese Information ist bereits in der aktuellen Erinnerung enthalten. Es war keine Änderung nötig." };
      }
      // Persist the replacement first. Never archive the valid original until the new
      // record exists (or an equivalent active record was found).
      const saved = await saveMemory(userId, replacementText, "Korrektur einer älteren Erinnerung", previous.type);
      if (!saved?.memory?.id) {
        return { handled: true, answer: "Die neue Erinnerung konnte nicht sicher gespeichert werden. Die bisherige Erinnerung bleibt aktiv." };
      }
      const archived = await archiveMemory(userId, previous.id);
      if (!archived) {
        return {
          handled: true,
          answer: "Die neue Fassung wurde gespeichert. Die alte Fassung konnte noch nicht archiviert werden; prüfe die Erinnerungen bitte in den Einstellungen."
        };
      }
      return {
        handled: true,
        answer: saved.duplicate
          ? "Die korrigierte Information war bereits als aktive Erinnerung vorhanden. Die ältere Fassung wurde archiviert."
          : "Korrektur übernommen. Die alte Fassung bleibt im lokalen Archiv; die neue Angabe ist jetzt aktiv."
      };
    }

    if (requestIsPersonalMemory(value)) {
      const query = getMemoryQuery(value);
      const found = query
        ? await retrieve(userId, query, 8)
        : (await listMemories(userId)).slice(0, 8).map(memory => ({ memory, score: 0.5 }));
      if (!found.length) {
        return { handled: true, answer: "Ich habe noch keine persönlichen Informationen in meinem lokalen Langzeitgedächtnis gespeichert. Du kannst etwas mit „Merke dir: …“ festhalten." };
      }
      return {
        handled: true,
        answer: "Das habe ich in meinem lokalen Langzeitgedächtnis gefunden:\n\n" +
          found.map((row, index) => (index + 1) + ". " + row.memory.content + " (" + (TYPE_LABELS[row.memory.type] || row.memory.type) + ")").join("\n\n") +
          "\n\nIch zeige nur gespeicherte Angaben und leite daraus keine zusätzlichen persönlichen Fakten ab."
      };
    }
    return { handled: false };
  }

  return {
    listMemories,
    listSuggestions,
    retrieve,
    saveMemory,
    archiveMemory,
    proposeFromMessage,
    confirmSuggestion,
    rejectSuggestion,
    handleCommand
  };
}
