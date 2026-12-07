# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

DungeonGPT-JS is a React web app for creating fantasy RPG characters and playing AI-narrated campaigns. It is the production rewrite of a Python prototype, deployed at dungeongpt.xyz on Cloudflare Pages + Workers backed by a self-hosted Postgres reached via Cloudflare Hyperdrive. `ROADMAP.md` is the high-level status; `docs/OUTSTANDING_ISSUES.md` is the master backlog; `docs/README.md` is the document map (index of every design doc); per-system design docs live in `docs/`.

## Commands

```bash
# Frontend (Create React App)
npm start                      # dev server on :3000
npm run build                  # CI=false react-scripts build -> build/ (deployed artifact)

# Local dev API server (Express + SQLite + direct LLM SDKs) — NOT used in production
node src/server.js             # serves on :5000 (REACT_APP_API_BASE_URL)

# Cloudflare Worker (production backend, cf-worker/)
cd cf-worker && npx wrangler dev     # worker on :8787 (REACT_APP_CF_WORKER_URL)
npm run deploy                       # build + wrangler deploy (run from repo root)
npm run preview                      # build + wrangler dev

# Tests
npm test                       # Jest (react-scripts) — *.test.js, watch mode
npm test -- --watchAll=false src/game/milestoneEngine   # single file, no watch
npm run test:e2e               # Playwright (all e2e specs in e2e/)
npm run test:e2e:headed        # Playwright headed
npm run test:e2e:supabase      # single spec: supabase-hero-save
npm run test:supabase          # scripts/test-supabase-local.sh
npm run test:worker            # cf-worker vitest suite (in-runtime; branch-gated premium tests included)
```

Unit tests are colocated (`src/**/*.test.js`), heaviest in `src/game/` and `src/utils/`. There is no separate lint script; ESLint runs through `react-scripts` (config: `react-app`, `react-app/jest`).

## The two-backend split (most important architectural fact)

There are **two separate backends** and they are not interchangeable:

1. **`src/server.js`** — local-dev-only Express server. SQLite persistence (`src/game.db`) and **direct** LLM SDK calls (`src/llm/llmBackend.js` → OpenAI / Gemini / Claude using server-side env keys). This is a convenience harness for local development; **it is not deployed**.
2. **`cf-worker/`** — the real production backend. Hono + TypeScript on Cloudflare Workers (`dungeongpt-api`). Entry `cf-worker/src/index.ts` mounts route groups: `/api/ai` (text gen via Workers AI binding), `/api/embed` (768-dim BGE embeddings), `/api/image`, `/api/db/*` (Postgres CRUD proxy over the `HYPERDRIVE` binding, the only authed-by-default group), `/api/entitlements`, `/api/marketing` (proxy to the hub's marketing email preference, forwarding the user's JWT), and `/api/events` (anonymous product-analytics ingestion, #86 — the Worker's only unauthenticated route; protected instead by the CORS origin allowlist, a server-side event-name allowlist, a 1KB props cap, and an IP-keyed rate limit over `request_counters`, see `cf-worker/src/routes/events.ts`). Free-pool AI runs on the `[ai]` Workers AI binding — curated open-weights models (GPT-OSS, Llama, Gemma); **no API keys** needed for free text/embeddings. A member+ premium text pool (`cf-worker/src/services/openrouter.ts`, requested via `pool: 'premium'`) calls OpenRouter and needs the `OPENROUTER_API_KEY` secret; it falls back to the free pool on any failure.

The frontend chooses at request time: provider `cf-workers` routes to `CF_WORKER_URL` (`src/services/llmService.js`); other providers route to `API_BASE_URL` (the Express server). In production only `cf-workers` is wired up. When changing AI behavior, know which path you're touching — `cf-worker/src/services/ai.ts` (prod) vs `src/llm/llmBackend.js` (dev) are independent implementations that must be kept in sync conceptually.

**Data never goes frontend→Postgres directly.** All DB access is proxied through `/api/db/*` so the Worker can enforce row-level ownership (the data Postgres is self-hosted, migrated off Supabase, and reached via Cloudflare Hyperdrive). Auth is an **Octonion hub** (octonion.io) issuing Supabase-format JWTs; `cf-worker/src/middleware/auth.ts` verifies them via JWKS (10-min cache), checking expiry/issuer/`role:authenticated` and extracting `sub` as `userId`. Locally the Worker fails closed unless `ALLOW_UNAUTHENTICATED_DEV=true`.

## Frontend architecture

State is layered through React Context providers (`src/contexts/`): `AuthContext`, `SettingsContext` (LLM provider/model selection, theme), `HeroContext`, `ApiKeysContext`, and `ModalContext`. `src/App.js` wires routing (React Router) and lazy-loads `DebugRoutes`. Debug pages (`/debug/*`, gated by `NODE_ENV !== production || REACT_APP_ENABLE_DEBUG_ROUTES`) are isolated test harnesses for individual systems — `src/pages/*Test.js` / `*Debug.js`.

Game logic is split:
- **`src/game/`** — controllers and pure engines: `milestoneEngine.js`, `milestoneSpawner.js`, `encounterController.js`, `movementController.js` / `worldMoveController.js`, `saveController.js`, `promptComposer.js`, `ragEngine.js`, `questEngine.js` / `questHints.js` (side quests, load-time backfill, derived hints; `pickOfferableSideQuest` shares one offer path + guardrails between the rumour flow and the town Quest Board), `campaignLauncher.js` / `campaignChain.js` / `prologueComposer.js` (in-save campaign continuation), `codexEngine.js` (discovered-only bestiary/items), `sitePopulator.js` (explorable-site content + loot), `mobMovement.js` (roaming site mobs that chase and force combat), `threat.js` (relative-threat tiers for the site ring + combat badge), `tileWalk.js` (BFS walk-to-any-tile driver for towns/sites), `skillCheck.js` (engine-rolled social/narrative skill checks, #83: parses the model's `[CHECK: skill, tier, target?]` proposal, rolls with the combat modifier stack, and keeps the persisted failed-check lock ledger), `balanceSim.js` (Monte-Carlo balance harness), `heroInvariants.js` / `heroLedger.js` (load-time mechanics healing + append-only grant ledger).
- **`src/hooks/`** — orchestration hooks: `useGameSession`, `useGameMap`, `useGameInteraction` (drives AI generation + narrative detection), `useGamePersistence`, `useRagSync`.
- **`src/utils/`** — stateless helpers: `mapGenerator.js` (seeded procedural world), `townMapGenerator.js`, `dice.js`, `healthSystem.js`, `inventorySystem.js`, `progressionSystem.js`, `promptBuilder.js`, `pathfinding.js`, `encounterResolver.js` / `multiRoundEncounter.js` (deterministic d20 resolution; multi-round boss fights with Lead + Support).
- **`src/llm/`** — provider abstraction: `modelResolver.js` (resolve provider+model, validate against available list), `llm_constants.js` (`AVAILABLE_MODELS`/`DEFAULT_MODELS`), plus a CLI-provider `runner/` for codex/claude-cli/gemini-cli.

## Milestone system (active development area)

The campaign-progression system spans many files; treat it as one subsystem:
- **`milestoneEngine.js`** — pure functions (`checkMilestoneCompletion`, `completeNarrativeMilestone`, `getCampaignProgress`, `getMilestoneEncounter`, `getMilestoneLocationNames`, `getSpawnRequirements`, …).
- **`milestoneSpawner.js`** — `spawnWorldMapEntities()` (at map-gen time) and `injectQuestBuildings()` (lazy town gen).
- **`Game.js`** — `checkMilestoneEvent()` fires on movement, combat, and item acquisition.
- **`useGameInteraction.js`** — builds the milestone prompt context (Active/Completed/Locked with type tags) and strips any leaked completion marker from responses.

All milestones are engine-refereed (#76 Phase 1, 2026-07-19: "engine referees, LLM narrates", see `docs/AI_NARRATION_CONTRACT.md`): the four types (item/combat/location/talk) complete on engine events only, the AI narrates outcomes and never adjudicates them. The old AI-judged `narrative` type and its `[COMPLETE_MILESTONE]`/`[COMPLETE_CAMPAIGN]` marker path are retired; legacy saves' `narrative` milestones are converted to engine types on load (`migrateNarrativeMilestones`, healed in `Game.js`). The `talk` type completes through a "Talk" button on the milestone NPC (`npc_talked` event); authored milestone NPCs (e.g. Captain Ulric) are placed into their quest building by `populateTown` via `getMilestoneNpcsForTown`, and milestone boss fights launch from the POI arrival modal via `getMilestoneBossForTile`. Milestone POI names are injected into the map generator via `customNames` (entries may be size-tagged: `{ name, size }` pins the settlement size), and POIs stay hidden until prerequisites are met (`visibleMilestonePois`). Story templates carrying `customNames` + `milestones` live in `src/data/storyTemplates.js`; premium templates are gated through `src/game/entitlements.js` (tier ladder free < member < premium < elite, fetched once per session from the worker's entitlements endpoint; templates may carry a per-template `minTier`), and server-delivered premium templates are fetched per session via `src/services/premiumContentApi.js` and registered idempotently alongside built-ins.

**Story-template authoring invariants (these fail SILENTLY at runtime, so respect them when adding or editing any campaign in `storyTemplates.js`):**

1. **Quest-item ids must be unique and must never appear in a loot table.** `item` milestones complete purely on `event.itemId === trigger.item` with no location scope (`doesEventMatchTrigger` in `milestoneEngine.js`), so any drop of that id anywhere completes the milestone. Do not reuse a generic id like `map_fragment` for a quest item, and grep the encounter loot tables (`src/data/encounters/*.js`) to confirm the id is not a random drop. A colliding id lets a stray loot drop complete a milestone in the wrong town and permanently skip the authored building scene.
2. **Every milestone POI needs art or it renders as a bare generic flag with no arrival image.** `poiSprite` (`worldTileArt.js`) only has distinctive sprites for a handful of ids; unknown `poi` ids fall through to the shared `milestone()` pennant, and the POI arrival modal shows no image unless the id has a key in `POI_IMAGES` (`worldMoveController.js`). When adding a `type: 'poi'` spawn, either add a sprite case + `POI_IMAGES` entry or explicitly accept the generic art. **Never let a new location ship without deciding this** — flag it to the user.
3. **A milestone's `requires` gates both its POI reveal and its Talk/boss affordances** (`areRequirementsMet` / `computeVisibleMilestonePois`). Empty `requires: []` on a second milestone makes it co-active from turn 1 (this can be intentional parallel objectives; confirm intent rather than assuming a bug). The AI opening only grounds the current town + current milestone, so co-active milestones no longer leak into the opening scene.

A validation test over `STORY_TEMPLATES` should enforce 1 and 2 (unique quest-item ids not present in loot tables; every POI id has registered art or an explicit generic-allowlist entry) so a new campaign cannot regress these silently.

## AI prompt system

`src/data/prompts.js` defines `DM_PROTOCOL` (strict Dungeon Master rules) which wraps every AI prompt; `useGameInteraction.js`'s `generateResponse()` prepends it. `promptComposer.js` builds movement/location narratives. Both backends sanitize responses to strip leaked prompt markers (`[STRICT DUNGEON MASTER PROTOCOL]`, `[TASK]`, etc.) — see `sanitizeResponse` in `src/services/llmService.js` and the equivalent in `cf-worker/src/services/ai.ts`. Milestone context is passed to the model as Active/Completed/Locked with `[item/combat/location/talk]` type tags, and the model is told all outcomes are the engine's: narrate, never adjudicate, emit no completion markers (both sanitize passes plus the client's `cleanAIResponse` strip any leaked `[COMPLETE_...]` marker as defense in depth); active NPC objectives are grounded with the authored NPC's name/venue/personality, and the location context lists the NPCs actually present with a do-not-invent-names instruction. Social/narrative skill checks follow the same contract (#83): the model proposes `[CHECK: skill, tier, target?]` and stops, the engine rolls immediately (`src/game/skillCheck.js`, same modifier stack as combat) and injects the result into the next prompt as `[CHECK RESULT: ...]` fact; failed checks lock per (location, target, skill) in `settings.checkLocks` (cleared by a long rest or entering a different town/site), with spent approaches injected as steering context and re-proposals of a locked check blocked without a roll.

## CF Worker model handling

`cf-worker/src/services/models.ts` holds `MODEL_REGISTRY` and `DEFAULT_MODEL_ID`; there is no hand-maintained fallback map, `getFallbackCandidates()` derives the chain from registry order. Unknown model IDs silently fall back to the default; on generation failure `ai.ts` retries down that chain. The premium pool has a parallel registry in `cf-worker/src/services/openrouter.ts` (`PREMIUM_MODEL_REGISTRY`, `DEFAULT_PREMIUM_MODEL_ID`). Reasoning models need special handling. Model test harnesses: `scripts/test-cf-models*.mjs` (incl. a 10-turn multi-turn scenario) and `scripts/test-cf-worker-auth.mjs`. `docs/CF_WORKER_GUIDE.md` is the detailed reference (code wins over the doc when they disagree).

## Environment

Copy `.env.example` to `.env`. Frontend keys are `REACT_APP_*` (notably `REACT_APP_API_BASE_URL`, `REACT_APP_CF_WORKER_URL`, `REACT_APP_OCTONION_SUPABASE_URL`/`_ANON_KEY` for the auth hub, `REACT_APP_ENABLE_DEBUG_ROUTES`). Server-side keys (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`) are only consumed by the local Express server. Worker secrets (`CF_API_TOKEN`) are set via `wrangler secret put` / `.dev.vars`, never `.env`; the data Postgres is reached through the `HYPERDRIVE` binding (local dev tunnels to the box and sets `WRANGLER_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE`, see `cf-worker/wrangler.toml`). The worker's `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` vars are legacy, kept only for rollback.

## Procedural maps, tile art & backwards compatibility

Two strictly separated layers — keep them separate:

- **Map data** (the generated grids) is **persisted in saves**: the world map lives in the
  conversation row (`worldMap` → `world_map`); town maps are generated lazily on first
  visit and cached in `sub_maps.townMapsCache`. Maps are generated **once and never
  regenerated** — on load they come straight from the save.
- **Tile art** is a pure **view layer** over that data: `src/utils/townTileArt.js`
  (town tiles, autotiled walls, building shapes) and `src/utils/worldTileArt.js`
  (biomes + POI sprites). Both emit programmatic **SVG `url(data:image/svg+xml,...)`**
  backgrounds — no raster assets — keyed only by tile fields, memoised, and
  deterministic per coordinate (seed from `x,y`). Generators: `townMapGenerator.js`
  (`generateTownMap`, hub-and-spoke path network), `mapGenerator.js` (`generateMapData`,
  currently fixed 10×10 in production; a chunk-assembly prototype for larger worlds,
  `worldAssembler.js`, is debug-only behind `/debug/large-world`).
  Preview/iterate at `/debug/tileset` (towns) and `/debug/world-map-art` (world) before
  touching the live `TownMapDisplay` / `WorldMapDisplay`.

**The backwards-compatibility rules (do not break these):**

1. **Art changes are retroactive and safe.** Because art is a pure view, improving
   `townTileArt`/`worldTileArt` re-skins every existing save with no data migration.
2. **Generation changes are going-forward-only.** Changing a generator (dimensions,
   density, lake size, layout) affects **new** maps only; existing saves keep their
   stored grid. Never mutate/regenerate a loaded map in place.
3. **Renderers must tolerate missing/unknown fields** — always fall back (unknown biome
   → plains, no POI → null, etc.) so older saves lacking a newer field still render.
4. **Always leave room for future upgrades.** When a generation change adds/relies on a
   new tile field, stamp new maps with a `mapVersion` (on the save payload / game
   settings, *not* inside the bare map array) so future code can detect old maps and
   branch-render or run a one-time migration. Prefer additive, optional fields.

## Conventions

- Contributions require DCO sign-off (`git commit -s`) and signed commits (see `CONTRIBUTING.md`).
- Retired docs move to `docs/archive/` rather than being deleted. Business-sensitive planning docs (pricing, monetization strategy, revenue) go in `docs/private/` — both are gitignored, local-only. Technical design docs stay public.
- Styling is feature-based modular CSS under `src/styles/`; modals go through `src/contexts/ModalContext.js` + `ModalShell.js` (migration from boolean modal state is in progress).
