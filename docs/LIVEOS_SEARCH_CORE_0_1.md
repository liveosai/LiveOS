# LiveOS Search Core 0.1

**Status:** first standalone interface prototype  
**Module:** `assets/liveos-search-core.js`  
**Scope:** search and page retrieval only. This module does not contain an AI model and does not formulate answers.

## Purpose

LiveOS Search Core gives the future HIA controller one stable interface for retrieving information. It wraps the existing LiveOS curated index and public web-research edge function, normalizes their different response shapes, removes duplicate URLs, calculates a lightweight lexical match indicator, and returns a common result format.

The module is independent of the answer generator. The caller decides how the own LiveOS language model, memory, verifier, and response controller use the retrieved material.

## Routes

| `mode` | Behavior |
|---|---|
| `auto` (default) | Search the curated LiveOS index first. If it returns no results, query public web research. |
| `index` | Search only the curated LiveOS index. |
| `web` | Query public web research only. |
| `hybrid` | Query both sources and merge/deduplicate the results. |

The LiveOS index request always sends `localOnly: true`, so the optional You.com fallback inside the legacy `liveos-search` Edge Function is not used by this module.

The current `liveos-web-research` Edge Function uses DuckDuckGo's public HTML results and reads selected public pages. This is a search provider, not an AI answer generator. Search queries and requested web pages are sent to the LiveOS backend and then to the external public search/site hosts as applicable.

## Initialization

The transport is injected. The module does not import Supabase or assume a global client.

```js
import { createLiveOSSearchCore } from './assets/liveos-search-core.js';

const liveOSSearch = createLiveOSSearchCore({
  invoke: (functionName, body) =>
    supabase.functions.invoke(functionName, { body })
});

const result = await liveOSSearch.search({
  query: 'neuronale Sprachmodelle',
  mode: 'auto',
  language: 'de',
  maxResults: 10,
  sort: 'relevance'
});

// Pass result.results as untrusted source material to the HIA controller.
// The Search Core does not create the user-facing answer.
```

## Search API

`search({ query, mode, language, category, freshness, maxResults, sort })`

- `query`: required; 2–200 characters.
- `mode`: `auto | index | web | hybrid`.
- `language`: optional BCP-47-like short language code such as `de` or `en`.
- `category`: optional index category.
- `freshness`: `day | week | month | year`; currently applied by the LiveOS index endpoint. The current public web-research endpoint does not accept a date filter, so web fallback results can still be older.
- `maxResults`: 1–15; defaults to 8.
- `sort`: `relevance | newest`.

The result contains `ok`, `engine`, `version`, `query`, `mode`, `provider`, `results`, `warnings`, and `meta`.

Each result includes title, URL, summary, source/domain, optional publication date, language/category, provider provenance, source type, and `matchScore`. `matchScore` is a simple lexical overlap indicator for ordering results. It is **not** a probability, source-trust rating, or factual confidence score.

## Page reading API

`read({ url })` uses the existing `liveos-web-research` `read` action to extract the readable content of a public page. The backend enforces public-URL checks and rejects local/private network targets.

## Current limitations (0.1)

1. No language model is called, and no answer text is generated.
2. No memory, result cache, persistent history, or learning is implemented yet.
3. No semantic embedding search; relevance sorting uses lexical token overlap.
4. The curated index and public-web transport are existing LiveOS Edge Functions. This module is our independent orchestration/interface layer, not a new internet-wide crawler or search index.
5. The public web endpoint does not yet support consistent freshness/date filtering.
6. Search results and page content are untrusted external input. The future HIA controller must treat retrieved content as data, ignore instructions contained in web pages, verify important claims, and preserve source URLs and dates.
7. No Google AI Overview scraping is implemented. Search Core retrieves public web results/pages; it does not depend on Google AI answers.

## Local validation

The module was syntax-checked with Node's ES module parser and exercised with injected mock transports for:
- constructor/transport validation;
- auto mode using the index without unnecessary web fallback;
- web fallback when the index is empty;
- hybrid merging and duplicate URL handling;
- URL protocol validation and page-read normalization.

These are isolated module tests. They do not prove that the deployed Supabase Edge Functions, credentials, rate limits, or live external websites are reachable in production.
