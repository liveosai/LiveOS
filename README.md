# LiveOS HIA – Neural Transformer

LiveOS is being prepared as a focused chat interface for the in-house Hybrid Intelligence Architecture (HIA). The long-term goal is for the HIA Neural Core to be the sole answer-generation system.

- Website: https://liveosai.github.io/LiveOS/
- Repository: https://github.com/liveosai/LiveOS
- Supabase project: `hwopliqwicmzpeuvzvlk` (EU Central / Frankfurt)
- Current working branch: `hia-only-cleanup`
- Publishing: this branch is not yet merged into `main`.

## Active HIA surface

- `index.html` – responsive HIA chat interface, account sign-in, private conversation history, chat actions, PIN-gated chat views and a future model selector.
- `assets/liveos-hia-bridge.js` – stable interface between the chat surface and the future HIA inference adapter. It contains no model weights and does not train a model.
- `assets/liveos-knowledge-core.js` and `assets/liveos-lifelong-core.js` – reusable knowledge and memory components reserved for future HIA integration.
- `sw.js` – offline cache for the HIA surface only.
- `rechtliches.html` – current data-protection and legal information for the active surface.
- `LNI-NEURAL-ROADMAP.md` – separate architecture and research roadmap.
- `training/` – separate HIA training environment. It is not part of this interface cleanup.

## Conversations and chat controls

- Authentication and private conversation synchronization use Supabase Auth and `public.liveos_ai_conversations`.
- Row-Level Security is enabled. Each conversation belongs to its authenticated account.
- Finishing replies in other chats can appear as a temporary notification at the top-right.
- Long-press, right-click or the action control on a chat opens its actions: pin, lock or delete.
- The sidebar separates pinned, regular and locked chats.
- PINs are four digits. The browser derives a PBKDF2-SHA-256 hash with a random salt; the plaintext PIN is never stored. PIN preferences sync through the account-scoped `public.liveos_user_preferences` row.
- The chat PIN is an additional interface gate only. It does not encrypt conversation contents and does not replace account authentication or database Row-Level Security.

## Future model selection and payments

The yellow lightning control opens a model catalogue for planned HIA specializations (general, code, reasoning/math and language). At this stage the catalogue is a preview and lets the user save a preferred model for later. No listed model is currently connected or available through this picker.

PayPal is a possible future payment channel only. There is no active checkout, subscription, payment processing, model store or price list in this version.

## HIA integration status

The HIA bridge contract remains the chat surface API:

- `LiveOSHIA.connect(engine, modelInfo)`
- `LiveOSHIA.generate({ messages, options })`
- `LiveOSHIA.getStatus()`
- `LiveOSHIA.subscribe(listener)`

An experimental local runtime is now included:

- `assets/liveos-hia-alpha-loader.js` – local model import, status and IndexedDB persistence.
- `assets/liveos-hia-alpha-worker.js` – JavaScript FP32 inference in a Web Worker.
- The user selects `LiveOS_HIA_2_0_Alpha_QA_FT_0_2_Model.json.gz` (or its JSON equivalent) in the model picker. The compressed file is decompressed in the browser, validated, and cached locally in IndexedDB. Model weights are not uploaded to a server and are not committed to this repository.
- The runtime only accepts the trained `2.0-alpha-qa-ft-0.2` checkpoint: 1,864,720 parameters, 5,390 BPE merges, 5,648 token IDs and a 128-token context.
- The experimental checkpoint can generate text, but its current answer quality is poor and repetitive. It is not production-ready and must not be presented as a reliable assistant.
- The separate 512-token context-expanded checkpoint is initialized but not yet trained for 512-token sequences; it is deliberately not loaded by this runtime.

The model runs locally in the browser. There is no external AI fallback or third-party answer-generation service. The message composer remains disabled until a compatible local model is loaded.

## Data and privacy

The active interface uses Supabase for authentication, private conversations and account-scoped interface preferences. The PIN hash/salt and preferred-model marker are stored in the user's preferences; chat messages remain protected by the existing account-based RLS policies and are not encrypted with the chat PIN.

Before connecting the HIA runtime, review and update the privacy information for the actual model execution location, stored artifacts, model files and any data recipients.

The public frontend contains only the Supabase publishable key. Never put a Supabase secret or service-role key in browser code.

## Development checks

The HIA UI workflow checks embedded JavaScript syntax, the HIA bridge, service worker, manifest and key UI invariants. A successful static check does not replace visual testing on mobile and desktop browsers.

## Historical database migrations

Earlier migration files are retained as immutable migration history so existing project history remains reproducible. The latest HIA cleanup migration removes the retired tables, schedules and routines from the live database. These historical scripts do not represent active product features.
