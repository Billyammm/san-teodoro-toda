# Handoff — San Teodoro TODA Express

Status as of 2026-12-11: feature-complete for demo mode; Supabase mode implemented but not run against a live project.

## Update 2026-12-11 (late): impeccable critique fixes + live clock
- **Dispatch rules:** only the route lead (status `boarding`) can be dispatched, and only with ≥1 rider. Dispatch marks that trike's claimed pings `picked_up`; a toast offers **Undo** for 8 s (`undoDispatch` restores the entry, removes the trip, re-claims the pings).
- **Pickup lifecycle:** en-route pings on the board have **Unassign** (back to waiting) and **No-show** (cancelled); both free the seats (`releasePing`). Removing a trike from the queue sends its claimed pings back to waiting.
- **Commuter screen has a Tagalog / English switch** (`src/lib/lang.ts`, `localStorage["toda:lang"]`, default Tagalog). Tagalog mode keeps English glosses; English mode shows English only (also the locked header and footer): location → destination (with fare) → riders → note. The tracker shows the commuter's place in line, and "I've boarded" only appears once a trike is assigned. Pulse groups trikes by origin (Proper / Bayan). ETA uses `LANDMARKS[].pickupMinutes`, which are **placeholder guesses — confirm with the TODA**.
- **Board:** a full-width dark board with no nested panels. Pings that can't be assigned say why and offer "Check in for this route". "Assign oldest" handles the oldest waiting ping. Check-in is collapsible and lists recent body numbers first.
- **App shell:** live Philippine-time clock (Asia/Manila) in the header. When locked, the header is one line ("Konektado"/"Walang signal") and the dispatcher link moves to a small footer. **Setup asks for the PIN once per browser session** (`sessionStorage["toda:setupOk"]`). The dialog says what it unlocks and shows "Demo PIN: 1234" only in demo mode while the default is set. Setup warns while the PIN is still the default. In Supabase mode the Live Demo tab and Reset card are hidden and the default view is the board.

## Update 2026-12-11: San Teodoro routes, PIN lock, redesign
- **Routes** (`DEFAULT_ROUTES`, ids `to-bayan`, `to-sitio`, `intra`, `special`): San Teodoro → Bayan ng Mabini (Poblacion); Bayan ng Mabini → San Teodoro (Sitios); Intra-Barangay: Proper ↔ Balanoy / Guitisan / Aguada; Special Trip (Charter — San Teodoro / Mabini). Seed fares ₱20/₱20/₱15/₱80 and minutes 15/15/6/20 are placeholders — confirm with the TODA and edit in Setup.
- **Pickup chips** (`LANDMARKS`, in order): Proper (Terminal), Balanoy, Guitisan, Aguada → `to-bayan`; Bayan ng Mabini (Waiting Area) → `to-sitio`. Intra-barangay rides are reached through "Other landmark" + the "Going to" picker.
- **Seed:** ST-001 (to Bayan, 2/4, Mang Ramon), ST-004 (to Sitios, 1/4, Kuya Jun), ST-009 (to Bayan, 0/4), ST-012 (to Sitios, 0/4, Mang Edwin); pings: 2 pax at Balanoy with cargo, 1 pax student at Aguada, both to Bayan.
- **Demo storage key bumped to `toda:state:v2`** so browsers holding the old Purok routes reseed. Supabase: run Setup → Reset Demo Data once to replace old routes.
- **Dispatcher PIN lock** (`src/lib/dispatcherLock.ts`): `localStorage["toda:dispatcherPin"]` (default `1234`, change in Setup → Dispatcher PIN, 4 digits, typed twice) and `localStorage["toda:locked"]`. `?view=commuter` or the Commuter tab locks the device; the nav is replaced by a "Dispatcher" button that opens a native `<dialog>` PIN prompt. Split-screen (now the default with no `?view=`, on every screen size) stays unlocked.
- **Redesign** (user said the UI looked "sloppy and AI made"): self-hosted Barlow + Barlow Condensed (the skill's signage pairing), semantic `@theme` tokens (paper/ink/signal/go/stop), a light commuter phone vs a dark signage board, departures-list Pulse, segmented rider picker, left-accent ping/queue cards instead of thick coloured borders, underline nav tabs, quieter header and toasts. Focus rings are `sky-600` so they show on both light and dark surfaces.
- **Verified in Chrome (1440×900 and 375×667):** 4-pax Guitisan ping skipped ST-001 (2/4) and went to ST-009, tracker read "Tricycle ST-009 is on the way to Guitisan! (~15 mins)"; Commuter tab locked the device; `?view=board` while locked opened the commuter screen; wrong PIN showed an inline error; `1234` unlocked to the board with focus on main; Setup PIN mismatch error, then saving `4321` stored it. No horizontal scroll at 375px in any view, no target under 44px, no console errors. `tsc -b` 0 errors, 15 tests pass, build OK.
- **Not verified:** contrast was re-checked by token maths, not re-measured per text node as in the audit below; landscape and the printed poster were not re-checked after the redesign.


## Verified behaviour
Checked with `tsc -b` (0 errors), `vitest` (11 tests pass), `vite build`, and in Chrome (DevTools MCP) at 1440×900 and 390×844:
- (Original build) Split-screen was the default on desktop; since the update it is the default everywhere. `?view=` deep links work (QR uses `?view=commuter`, which now locks the device).
- **Cross-tab sync:** a ping sent from the split-screen phone in tab A appeared on the board in tab B instantly; assigning it in tab B updated tab A's seats (2/4 → 3/4) and its tracker to "Tricycle ST-001 is on the way to Purok 3! (~4 mins)".
- Assignment skips to the next tricycle on the route when the lead lacks room (the 2-pax Purok 2 ping then targeted ST-009, not the 3/4 ST-001).
- "I've Boarded" closes the request and returns the form; +1 Seat to 4/4 shows emerald + FULL; Dispatch logs the trip and promotes #2 (ST-004) to #1 "NEXT TO DEPART".
- Daily summary counted 1 trip / 4 passengers / ST-001: 1 trip; Reset Demo Data restored the seed and cleared trips.
- No console errors or warnings. No horizontal scroll at 390px; every button/chip ≥44px.

Not verified by hand: the audible chime (Web Audio has no output in automation — the code path ran without error), the printed poster, CSV opening in Excel (CSV content is unit-tested), and Supabase mode end to end.

## UI/UX audit (ui-ux-pro-max, 2026-12-11)
Ran the skill's `--design-system` ("transport dispatch queue dashboard outdoor kiosk", density 7, motion 2) plus focused `--domain ux` and `--stack html-tailwind` searches. Its recommendation (Dark Mode OLED style, slate surfaces, green = done / amber = queued) matches the existing palette, so colours were kept.
- **Contrast measured, not eyeballed:** a script compared every visible text node (canvas-resolved `oklch` colours, alpha-blended backgrounds) on the split view (123 nodes) and Setup (44 nodes). All pass WCAG AA; the only sub-4.5 items are disabled buttons, which WCAG exempts.
- **Fixed:** honest live badge with last-update time, plus an offline badge and `role="alert"` banner when Supabase disconnects (pattern rule: label live data only when current; no hidden error states); inline field errors with `aria-describedby` + focus for the commuter location and custom body number (`error-placement`); mute toggle keeps one label "Mute chime" with `aria-pressed` (`compact-control-semantics`); focus moves to `<main>` on view change (`focus-on-route-change`); error toasts 5 s (`toast-dismiss` 3–5 s); `wrap-anywhere` for long landmarks (`long-token-wrapping`); Reset shows "Resetting…" and disables (`loading-buttons`); aria-disabled opacity 0.5 (`disabled-states`).
- **Verified in Chrome:** each fix above, plus no horizontal scroll and no target under 44px at 375×667 portrait and 667×375 landscape in all four views; no console errors.
- **Declined on purpose:** the recommended Fira Sans/Code webfonts (an extra download for commuters on rural mobile data; system fonts already pass contrast/size rules) and GSAP scroll-reveal motion (the board must be readable instantly; motion dial was set to 2). Not persisted to `design-system/MASTER.md` because it would carry those two rejected recommendations.
- **Not done:** semantic colour tokens (`color-semantic`) — components use Tailwind palette classes directly, with button variants centralised in `ui.tsx`; move to `@theme` tokens if a light theme or rebrand is needed. Offline banner path is type-checked but untested (needs a live Supabase project to disconnect). The skill's data has no entry for offline-state UX; that banner follows general guidance.

## Decisions
- **One pure logic module** (`src/lib/todaLogic.ts`) used by both sync modes; tests target it directly.
- **Global FIFO with per-route leads.** One line at the terminal, positions 1..n. The first tricycle of each route is "boarding" and is the one "Assign to #1 Driver" picks (or the next one on that route with enough free seats).
- **Assigning adds the group's passenger count to `seatsFilled`**; cancelling a claimed ping gives those seats back.
- **Dispatch needs ≥1 passenger** to avoid logging empty trips by mis-tap.
- **Dispatched entries stay in the queue array** with `status: 'dispatched'` (the type requires it); Supabase fetch skips them.
- **"2 taps":** passenger count defaults to 1, so location + Notify sends a ping.
- **Supabase sync = row diff + refetch on change.** Commits upsert/delete only changed rows (`diffRows`), so a commuter inserting a ping never overwrites the dispatcher's queue. Any Realtime event triggers a debounced refetch of the same-day data.
- **Timestamps are epoch ms** (`bigint` in Postgres); columns are quoted camelCase to map 1:1 to the TS types.
- **Commuter's own request** is remembered in `localStorage["toda:myPing"]`, so it survives a reload on their phone.
- CSV export escapes formula-leading cells (`= + - @`) and is prefixed with a UTF-8 BOM so Excel shows ₱ and →.

## Known limits
- **Supabase security (important before real use):** `schema.sql` lets the anon key read/write every table, because commuters don't log in. Anyone with the page could edit the queue. Upgrade: Supabase Auth for dispatchers, and anon limited to inserting/cancelling `commuter_pings`.
- **Concurrent dispatchers:** last write wins per row (two people tapping +1 Seat at the same instant can lose one tap). Move seat changes to a Postgres RPC if that happens.
- **Refetch on every change** is fine for one barangay terminal; switch to per-row patches if it gets busy.
- Demo mode is per browser (localStorage), not per device — two phones only sync with Supabase configured.
- Old pings and dispatched entries accumulate in demo storage until Reset; Supabase fetch only loads the last 36 h.
- Seed fares/minutes and the sitio → route mapping are best guesses; confirm with the TODA.
- **Wrong-PIN limit** (`checkPinAttempt` in `todaLogic.ts`, stored as `localStorage["toda:pinGuard"]`): every 5th miss pauses PIN entry — 30 s, then 60 s, 120 s… capped at 15 min; the right PIN resets the count. Incomplete entries don't count. During a pause even the right PIN is ignored and Unlock shows a countdown. Verified in Chrome: 5 misses → pause, survives reload, right PIN blocked mid-pause, unlocks after.
- **The PIN lock is not security:** it lives in one device's localStorage, so clearing site data removes both the lock and the attempt counter. Real protection needs Supabase Auth for dispatchers (see the Supabase item above). A PIN changed in Setup applies to that device only.
- No offline queueing in Supabase mode — a failed write shows an error toast and the screen refetches.
