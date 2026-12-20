/**
 * LiveOS Search Core 0.1
 *
 * Standalone search/retrieval module for LiveOS HIA.
 * It does not call, host, or depend on an AI model and never generates answers.
 * The caller injects a transport adapter (for example Supabase functions.invoke).
 *
 * Supported routes:
 *   auto   - query the curated LiveOS index first; use public web research on zero hits
 *   index  - query only the curated LiveOS index
 *   web    - query public web research only
 *   hybrid - query both providers and merge the results
 *
 * Example:
 *   import { createLiveOSSearchCore } from './assets/liveos-search-core.js';
 *   const search = createLiveOSSearchCore({
 *     invoke: (name, body) => supabase.functions.invoke(name, { body })
 *   });
 *   const result = await search.search({ query: 'neuronale Sprachmodelle', mode: 'auto' });
 */

const VERSION = '0.1.0';
const INDEX_FUNCTION = 'liveos-search';
const WEB_FUNCTION = 'liveos-web-research';
const MAX_QUERY_LENGTH = 200;
const MAX_RESULTS = 15;

const VALID_MODES = new Set(['auto', 'index', 'web', 'hybrid']);
const VALID_FRESHNESS = new Set(['day', 'week', 'month', 'year']);
const STOP_WORDS = new Set([
  'aber','alle','als','also','am','an','auch','auf','aus','bei','bin','bis','bist','da','damit',
  'dann','das','dass','dein','deine','dem','den','der','des','die','dies','diese','durch','du',
  'ein','eine','einem','einen','einer','eines','er','es','etwas','euch','euer','für','gegen','hat',
  'hatte','hier','ich','ihm','ihn','ihr','ihre','im','in','ist','ja','kein','keine','können','man',
  'mehr','mein','meine','mit','muss','nach','nicht','noch','nur','oder','sehr','sein','seine','sich',
  'sie','sind','so','über','um','und','uns','unser','unsere','unter','vom','von','vor','war','waren',
  'was','weil','welche','welcher','wenn','wer','wie','wir','wird','wo','zu','zum','zur',
  'the','and','for','are','you','your','this','that','with','from','what','when','where','which'
]);

function cleanText(value, maxLength = 4000) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function normalizeQuery(value) {
  const query = cleanText(value, MAX_QUERY_LENGTH);
  if (query.length < 2) {
    throw new TypeError('Die Suchanfrage muss mindestens zwei Zeichen enthalten.');
  }
  return query;
}

function queryTokens(value) {
  return cleanText(value, 5000)
    .toLocaleLowerCase('de-DE')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .match(/[a-z0-9]{2,}/g)
    ?.filter(token => !STOP_WORDS.has(token)) || [];
}

function matchScore(query, title, summary) {
  const queryTerms = [...new Set(queryTokens(query))];
  if (!queryTerms.length) return 0;
  const titleTerms = new Set(queryTokens(title));
  const bodyTerms = new Set(queryTokens(summary));
  let titleHits = 0;
  let bodyHits = 0;
  for (const term of queryTerms) {
    if (titleTerms.has(term)) titleHits++;
    if (bodyTerms.has(term)) bodyHits++;
  }
  const titleCoverage = titleHits / queryTerms.length;
  const bodyCoverage = bodyHits / queryTerms.length;
  const exactPhrase = `${title} ${summary}`.toLocaleLowerCase('de-DE').includes(query.toLocaleLowerCase('de-DE'));
  // This is a lexical match indicator, not a probability or fact-confidence score.
  return Math.min(1, titleCoverage * 0.68 + bodyCoverage * 0.32 + (exactPhrase ? 0.12 : 0));
}

function canonicalUrl(value) {
  if (typeof value !== 'string' || value.length > 2000) return null;
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid|mc_cid|mc_eid)$/i.test(key)) url.searchParams.delete(key);
    }
    return url.toString();
  } catch {
    return null;
  }
}

function normalizePublishedAt(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function normalizeResult(item, query, provider) {
  if (!item || typeof item !== 'object') return null;
  const url = canonicalUrl(item.url || item.canonical_url || item.link);
  if (!url) return null;

  const title = cleanText(item.title || item.name || new URL(url).hostname, 240);
  const summary = cleanText(item.summary || item.content || item.snippet || item.description, 5200);
  const domain = new URL(url).hostname.replace(/^www\./i, '');
  const source = cleanText(item.source || item.source_name || domain, 140);

  return {
    id: `${provider}:${url}`,
    title,
    url,
    summary,
    source,
    domain,
    publishedAt: normalizePublishedAt(item.publishedAt || item.published_at || item.date),
    language: cleanText(item.language || '', 12) || null,
    category: cleanText(item.category || '', 48) || null,
    provider,
    sourceType: provider === 'liveos-index' ? 'curated-index' : 'public-web',
    matchScore: matchScore(query, title, summary)
  };
}

function resultDate(value) {
  return value.publishedAt ? Date.parse(value.publishedAt) : 0;
}

function mergeResults(groups, query, maxResults, sort) {
  const byUrl = new Map();
  for (const group of groups) {
    for (const item of group) {
      const existing = byUrl.get(item.url);
      if (!existing) {
        byUrl.set(item.url, item);
        continue;
      }
      // Prefer the richer record while preserving provider provenance.
      const preferred = item.summary.length > existing.summary.length ? item : existing;
      const other = preferred === item ? existing : item;
      byUrl.set(item.url, {
        ...preferred,
        summary: preferred.summary || other.summary,
        providers: [...new Set([...(existing.providers || [existing.provider]), ...(item.providers || [item.provider])])]
      });
    }
  }

  const results = [...byUrl.values()];
  results.sort((a, b) => {
    if (sort === 'newest') return resultDate(b) - resultDate(a) || b.matchScore - a.matchScore;
    return b.matchScore - a.matchScore || resultDate(b) - resultDate(a);
  });
  return results.slice(0, maxResults);
}

function errorMessage(error) {
  return cleanText(error?.message || error || 'Unbekannter Recherchefehler.', 360);
}

/**
 * Creates an isolated Search Core instance.
 * @param {{invoke: (functionName: string, body: object) => Promise<{data?: any,error?: any}>}} options
 */
export function createLiveOSSearchCore(options = {}) {
  const invoke = options.invoke;
  if (typeof invoke !== 'function') {
    throw new TypeError('LiveOS Search Core benötigt eine invoke-Schnittstelle.');
  }

  async function callFunction(name, body) {
    const response = await invoke(name, body);
    if (response?.error) throw new Error(errorMessage(response.error));
    if (!response || !Object.prototype.hasOwnProperty.call(response, 'data')) {
      throw new Error('Die Recherche-Schnittstelle hat keine gültige Antwort geliefert.');
    }
    return response.data;
  }

  async function search(input = {}) {
    const startedAt = Date.now();
    const query = normalizeQuery(input.query);
    const mode = VALID_MODES.has(input.mode) ? input.mode : 'auto';
    const maxResults = Math.max(1, Math.min(Number(input.maxResults) || 8, MAX_RESULTS));
    const language = typeof input.language === 'string' && /^[a-z]{2,8}$/i.test(input.language)
      ? input.language.toLowerCase()
      : null;
    const category = typeof input.category === 'string' && /^[a-z0-9_-]{2,40}$/i.test(input.category)
      ? input.category.toLowerCase()
      : null;
    const freshness = VALID_FRESHNESS.has(input.freshness) ? input.freshness : null;
    const sort = input.sort === 'newest' ? 'newest' : 'relevance';
    const warnings = [];
    const paths = [];
    let indexResults = [];
    let webResults = [];

    const useIndex = mode !== 'web';
    const useWeb = mode === 'web' || mode === 'hybrid';

    async function runIndex() {
      paths.push('liveos-index');
      try {
        const data = await callFunction(INDEX_FUNCTION, {
          action: 'search',
          query,
          limit: maxResults,
          language,
          category,
          freshness,
          localOnly: true
        });
        if (data?.ok === false) throw new Error(data.error || 'Der LiveOS-Index hat die Anfrage abgelehnt.');
        indexResults = (Array.isArray(data?.results) ? data.results : [])
          .map(item => normalizeResult(item, query, 'liveos-index'))
          .filter(Boolean);
      } catch (error) {
        warnings.push({ source: 'liveos-index', message: errorMessage(error) });
      }
    }

    async function runWeb() {
      paths.push('public-web-research');
      try {
        const data = await callFunction(WEB_FUNCTION, {
          action: 'search',
          query,
          mode: 'web'
        });
        if (data?.ok === false) throw new Error(data.error || 'Die Web-Recherche hat die Anfrage abgelehnt.');
        webResults = (Array.isArray(data?.results) ? data.results : [])
          .map(item => normalizeResult(item, query, 'public-web'))
          .filter(Boolean);
      } catch (error) {
        warnings.push({ source: 'public-web-research', message: errorMessage(error) });
      }
    }

    if (mode === 'hybrid') {
      await Promise.all([runIndex(), runWeb()]);
    } else {
      if (useIndex) await runIndex();
      if (useWeb || (mode === 'auto' && indexResults.length === 0)) await runWeb();
    }

    const results = mergeResults([indexResults, webResults], query, maxResults, sort);
    const provider = indexResults.length && webResults.length
      ? 'hybrid'
      : indexResults.length
        ? 'liveos-index'
        : webResults.length
          ? 'public-web'
          : 'none';

    if (!results.length && warnings.length === 0) {
      warnings.push({ source: 'search-core', message: 'Keine passenden Rechercheergebnisse gefunden.' });
    }

    return {
      ok: results.length > 0,
      engine: 'LIVEOS_SEARCH_CORE',
      version: VERSION,
      query,
      mode,
      provider,
      results,
      warnings,
      meta: {
        indexResultCount: indexResults.length,
        webResultCount: webResults.length,
        resultCount: results.length,
        searchPaths: paths,
        durationMs: Date.now() - startedAt,
        sort,
        freshnessRequested: freshness
      }
    };
  }

  async function read(input = {}) {
    const url = canonicalUrl(input.url);
    if (!url) throw new TypeError('Die Lese-Schnittstelle benötigt eine öffentliche HTTP- oder HTTPS-URL.');
    const startedAt = Date.now();
    const data = await callFunction(WEB_FUNCTION, { action: 'read', url });
    const raw = Array.isArray(data?.results) ? data.results[0] : null;
    const result = normalizeResult(raw, raw?.title || url, 'public-web');
    if (!result) throw new Error('Die Webseite lieferte keinen verwertbaren Inhalt.');
    return {
      ok: true,
      engine: 'LIVEOS_SEARCH_CORE',
      version: VERSION,
      action: 'read',
      result: {
        ...result,
        content: cleanText(raw.content || raw.snippet || raw.description || raw.summary, 8000)
      },
      meta: { durationMs: Date.now() - startedAt }
    };
  }

  return Object.freeze({
    version: VERSION,
    search,
    read
  });
}

export const LIVEOS_SEARCH_CORE_VERSION = VERSION;
