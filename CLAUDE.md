# CLAUDE.md — San Teodoro TODA Express

## Query the graph first
A knowledge graph of this repo lives in `graphify-out/`. Before searching files for "where is X / what calls Y / how does Z flow", run `/graphify query …` (or read `graphify-out/GRAPH_REPORT.md`). Re-index after big changes with `/graphify . --update`.

## Architecture map
```
index.html → src/main.tsx → src/App.tsx            header, live Manila clock, sync badge, view switcher (?view=split|commuter|board|setup), commuter lock + PIN dialog, toasts
  src/components/CommuterView.tsx                 Live Terminal Pulse, 2-tap "I'm Waiting" form, Active Request Tracker
  src/components/TerminalBoard.tsx                incoming pings feed (+ chime), check-in bar, FIFO queue cards
  src/components/SetupView.tsx                    daily summary + CSV, QR poster (print), route editor, reset
  src/components/ui.tsx                           SeatDots, ChoiceChip (native radio/checkbox), button classes
src/lib/todaLogic.ts       PURE state transitions + seed data + summary/CSV (all business rules live here)
src/lib/dispatcherLock.ts  device PIN (default 1234), commuter lock and wrong-PIN counter in localStorage; App gates board/setup on it (Setup also once per session via sessionStorage)
src/lib/useToda.ts         useToda() store hook, run(action) → commit + toast, useNow(), toasts
src/lib/lang.ts            commuter language (tl/en) store, useT(tl, en)
src/lib/audio.ts           playDispatchChime() (Web Audio)
src/services/syncEngine.ts getSyncEngine(): demo (localStorage + BroadcastChannel) or Supabase (Postgres + Realtime)
src/types/toda.ts          RouteOption, QueueEntry, CommuterPing, TripLog, TodaState, ActionResult
supabase/schema.sql        tables (quoted camelCase columns), realtime publication, RLS
```

## Core rules
- **Every state change is a pure function in `todaLogic.ts`** returning `ActionResult` (`{state}` or `{error}`). Components call `run((s) => action(s, …))`; never mutate state or call `engine.commit` from a component directly (reset is the one exception).
- The sync engine is chosen once by env: `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` → Supabase, else demo. Both expose the same `SyncEngine` interface; the UI only uses `mode` for labels.
- Supabase writes are row diffs (`diffRows`) of prev→next state, so a new field in a type needs a matching column in `supabase/schema.sql`.
- Queue invariants (enforced by `normalizeQueue`): active entries have positions 1..n in FIFO order; the first entry of each route is `boarding`, others `waiting`; `seatsFilled` is clamped 0..`maxSeats` (4).
- UI follows `.claude/skills/ui-ux-pro-max`: ≥44px targets (we use 48px+), visible focus rings (sky-600 outline, works on light and dark), labels on every input, Lucide icons only (no emoji), `aria-hidden` on decorative icons, `prefers-reduced-motion` respected, semantic tokens in `src/index.css` @theme (paper/ink/muted/line for light surfaces, board/panel/raised/edge/dim for the dark board, signal/go/stop accents); Barlow + Barlow Condensed fonts.
- Dispatch is lead-only and undoable (`undoDispatch`); claimed pings close on dispatch and reopen on remove/unassign (`releasePing`).
- Tests: `npm test` (Vitest). Add a test in `src/lib/todaLogic.test.ts` for any new rule.

## Commands
`npm run dev` · `npm test` · `npm run typecheck` · `npm run build`
