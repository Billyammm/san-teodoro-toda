# Graph Report - project2  (2026-12-11)

## Corpus Check
- 7 files · ~12,469 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 262 nodes · 514 edges · 22 communities (10 shown, 12 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 25 edges (avg confidence: 0.84)
- Token cost: 74,956 input · 0 output

## Community Hubs (Navigation)
- Supabase Row-Diff Sync
- Queue & Trip Rules
- Commuter Phone View
- App Shell & PIN Lock
- Setup View
- Supabase Realtime Engine
- Seed Data & Demo Engine
- Package Dependencies
- Vercel SPA Config
- TypeScript Config
- CSV Export Rules
- Commuter Request Tracker
- HTML Entry
- Project Identity & Stack
- Cross-Tab Sync Check
- Handoff Status
- Signage Redesign

## God Nodes (most connected - your core abstractions)
1. `createSupabaseEngine()` - 15 edges
2. `compilerOptions` - 14 edges
3. `TerminalBoard()` - 12 edges
4. `createDemoEngine()` - 12 edges
5. `activeQueue()` - 11 edges
6. `seedState()` - 11 edges
7. `CommuterView()` - 11 edges
8. `SetupView()` - 9 edges
9. `react` - 9 edges
10. `dispatchTrip()` - 8 edges

## Surprising Connections (you probably didn't know these)
- `Queue Invariants` --rationale_for--> `normalizeQueue()`  [EXTRACTED]
  CLAUDE.md → src/lib/todaLogic.ts
- `Supabase Sync = Row Diff + Debounced Refetch` --references--> `diffRows()`  [EXTRACTED]
  HANDOFF.md → src/services/syncEngine.ts
- `Wrong-PIN Attempt Limit (toda:pinGuard, backoff)` --references--> `checkPinAttempt()`  [EXTRACTED]
  HANDOFF.md → src/lib/todaLogic.ts
- `diffRows()` --shares_data_with--> `supabase/schema.sql`  [EXTRACTED]
  src/services/syncEngine.ts → CLAUDE.md
- `Routes and Pickup Points` --semantically_similar_to--> `San Teodoro Routes + Pickup Chips (DEFAULT_ROUTES, LANDMARKS)`  [INFERRED] [semantically similar]
  README.md → HANDOFF.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Dual-mode sync (demo vs Supabase)** — claude_sync_engine_env_selection, readme_live_demo_sync, readme_supabase_realtime_mode, handoff_supabase_row_diff_refetch, src_services_syncengine [INFERRED 0.85]
- **Device PIN lock and wrong-PIN backoff** — handoff_dispatcher_pin_lock, handoff_wrong_pin_limit, src_lib_todalogic_checkpinattempt, src_lib_dispatcherlock, readme_dispatcher_pin_lock, handoff_pin_lock_not_security [INFERRED 0.85]
- **Queue business rules in todaLogic** — claude_queue_invariants, handoff_global_fifo_per_route_leads, handoff_seat_assignment_rule, handoff_dispatch_min_one_passenger, handoff_dispatched_entries_retained, src_lib_todalogic [INFERRED 0.85]

## Communities (22 total, 12 thin omitted)

### Community 2 - "Supabase Row-Diff Sync"
Cohesion: 0.07
Nodes (19): SyncEngine, Row, SyncMode, SyncStatus, diffRows(), vitest@^5.1.2, EMPTY, TABLES (+11 more)

### Community 0 - "Queue & Trip Rules"
Cohesion: 0.08
Nodes (36): CommuterPing, QueueEntry, PingInput, ActionResult, PingStatus, QueueStatus, RouteOption, TodaState (+28 more)

### Community 3 - "Commuter Phone View"
Cohesion: 0.13
Nodes (27): Tone, CommuterView(), close(), send(), readMyPing(), saveMyPing(), Step(), PanelTitle() (+19 more)

### Community 4 - "App Shell & PIN Lock"
Cohesion: 0.19
Nodes (21): View, PinGuard, App(), go(), show(), unlock(), initialView(), PinDialog() (+13 more)

### Community 5 - "Setup View"
Cohesion: 0.16
Nodes (19): Toast, Card(), commuterUrl(), PinEditor(), RouteEditor(), SetupView(), reset(), savePin() (+11 more)

### Community 7 - "Supabase Realtime Engine"
Cohesion: 0.24
Nodes (8): createSupabaseEngine(), apply(), emit(), fetchAll(), goOffline(), push(), refresh(), stripNulls()

### Community 8 - "Seed Data & Demo Engine"
Cohesion: 0.29
Nodes (6): createDemoEngine(), apply(), commit(), read(), write(), isState()

### Community 1 - "Package Dependencies"
Cohesion: 0.06
Nodes (40): dependencies, @fontsource/barlow@^5.3.1, @fontsource/barlow-condensed@^5.3.1, lucide-react@^1.90.0, qrcode.react@^4.2.0, react@^19.3.1, react-dom@^19.3.1, @supabase/supabase-js@^2.120.0 (+32 more)

### Community 6 - "TypeScript Config"
Cohesion: 0.12
Nodes (15): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+7 more)

### Community 9 - "Signage Redesign"
Cohesion: 0.67
Nodes (3): Signage Redesign (Barlow, paper/board surfaces), Accessibility (two surfaces, WCAG AA), UI/UX Audit (ui-ux-pro-max)

## Knowledge Gaps
- **15 isolated node(s):** `Seed Queue and Pings (ST-001/004/009/012)`, `Live Terminal Pulse`, `Routes and Pickup Points`, `Daily Summary + CSV Export`, `Live Request Tracker` (+10 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 90 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `createSupabaseEngine()` connect `Supabase Realtime Engine` to `Queue & Trip Rules`, `Supabase Row-Diff Sync`, `Setup View`?**
  _High betweenness centrality (0.065) - this node is a cross-community bridge._
- **What connects `Seed Queue and Pings (ST-001/004/009/012)`, `Live Terminal Pulse`, `Routes and Pickup Points` to the rest of the system?**
  _15 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Supabase Row-Diff Sync` be split into smaller, more focused modules?**
  _Cohesion score 0.0677361853832442 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Package Dependencies` to `Commuter Phone View`, `App Shell & PIN Lock`, `Setup View`?**
  _High betweenness centrality (0.063) - this node is a cross-community bridge._
- **Should `Queue & Trip Rules` be split into smaller, more focused modules?**
  _Cohesion score 0.07777777777777778 - nodes in this community are weakly interconnected._
- **Why does `@supabase/supabase-js` connect `Package Dependencies` to `Supabase Row-Diff Sync`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **Should `Commuter Phone View` be split into smaller, more focused modules?**
  _Cohesion score 0.1268939393939394 - nodes in this community are weakly interconnected._