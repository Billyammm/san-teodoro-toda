# San Teodoro TODA Express

**Live tricycle terminal queue & commuter ping system for Barangay San Teodoro, Mabini, Batangas.**

Residents scan a QR sticker at the waiting shed, tap where they are, and the terminal dispatcher sees the request instantly — with the next tricycle, seats left, and a one-tap "Assign to #1 Driver". No app install, no login.

**Live demo: [san-teodoro-toda.vercel.app](https://san-teodoro-toda.vercel.app)**

![Split-screen live demo: commuter phone on the left, dispatch board on the right](docs/screenshots/split-view.png)

## Try it in 60 seconds
1. Open the [live demo](https://san-teodoro-toda.vercel.app). The **Live Demo** tab shows the commuter's phone and the dispatch board side by side.
2. On the phone, tap a pickup point (e.g. **Guitisan**), then **Tawagin ang tricycle**.
3. On the board, the ping appears with a chime. Tap **Assign to #1 Driver**: seats fill and the phone's tracker shows which tricycle is coming.
4. Tap **Dispatch** on the #1 tricycle: the trip is logged and #2 moves up. **Undo** is offered for 8 seconds.
5. Open the site in a **second tab**: every change syncs between tabs live.

The dispatcher PIN for the demo is **`1234`**. Setup → **Reset Demo Data** restores the starting queue.

| Commuter phone (QR link) | Dispatch board (terminal tablet) |
| --- | --- |
| <img src="docs/screenshots/commuter-phone.png" alt="Commuter screen: pick location and number of riders, then call a tricycle" width="280"> | <img src="docs/screenshots/board.png" alt="Dispatch board: incoming pings with wait timers and the FIFO tricycle queue with seat counts" width="560"> |

## Routes and pickup points
Seeded from the real San Teodoro TODA workflow (fares and travel times are editable in Setup):

| Route | Seed fare | ~Minutes |
| --- | --- | --- |
| San Teodoro → Bayan ng Mabini (Poblacion) — picks up at Proper, Balanoy, Guitisan, Aguada | ₱20 | 15 |
| Bayan ng Mabini → San Teodoro (Sitios) — return to Proper, Balanoy, Guitisan, Aguada | ₱20 | 15 |
| Intra-Barangay: Proper ↔ Balanoy / Guitisan / Aguada | ₱15 | 6 |
| Special Trip (Charter — San Teodoro / Mabini) | ₱80 | 20 |

Commuter quick-tap chips: **Proper (Terminal) · Balanoy · Guitisan · Aguada · Bayan ng Mabini (Waiting Area)**, plus a custom landmark (e.g. "Near San Teodoro Chapel", "Balanoy Crossing") with a route picker.

## Dispatcher PIN lock
Opening `?view=commuter` (the URL on the printed waiting-shed QR poster) or tapping **Commuter** locks that device to the commuter screen. Switching to the Board or Setup (and opening Setup at all, once per browser session) needs the **4-digit dispatcher PIN — default `1234`**, changeable in Setup. The PIN and the lock are stored in that device's `localStorage`. After 5 wrong tries, PIN entry pauses for 30 seconds; each further 5 misses doubles the pause (up to 15 minutes), and the count survives a reload. It keeps curious commuters off a shared phone; it is **not** security (clearing site data removes it).

## Features
| For commuters (mobile) | For the terminal (shared tablet / TV) |
| --- | --- |
| Live Terminal Pulse: who's boarding per route, seats filled, "Leaving soon" | Incoming pings oldest-first with live wait timers and a gentle chime (mutable) |
| 2-tap "I'm Waiting" ping: location chip → Notify (pax + tags optional) | 1-tap check-in grid ST-001…ST-020, or custom body number + driver |
| Live tracker: "Tricycle ST-001 is on the way to Balanoy! (~15 mins)" | FIFO queue: #1 Next to depart, big ±Seat buttons, seat dots, green when full |
| I've Boarded / Cancel (cancelling frees the seats) | Dispatch Trip → trip log, #2 promoted to #1 |

Plus: Tagalog / English switch on the commuter screen, daily summary (trips, passengers, trips per body number), CSV export, printable waiting-shed QR poster (Filipino + English), editable routes and fares, dispatcher PIN, live Philippine-time clock, Undo after Dispatch, and Reset Demo Data (demo mode only).

## Tech
React 19 + Vite + TypeScript + Tailwind CSS 4 · `lucide-react` · `qrcode.react` · Barlow / Barlow Condensed (self-hosted via `@fontsource`) · Web Audio API · Vitest

**Dual-mode real-time sync** (`src/services/syncEngine.ts`)
- **Live Demo Sync (default):** `localStorage` + `BroadcastChannel` — zero config, perfect for a static Vercel demo.
- **Supabase Realtime:** set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` and the same UI runs on Postgres + Realtime across devices.

All business rules (FIFO promotion, seat clamping 0–4, ping assignment) are pure functions in `src/lib/todaLogic.ts`, unit-tested and shared by both modes.

## Run locally
```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run build      # type-check + production build
```

### Use Supabase (optional)
1. Create a Supabase project and run `supabase/schema.sql` in the SQL editor.
2. Copy `.env.example` to `.env.local` and fill in the URL and anon key.
3. Restart `npm run dev` — the header badge switches to **Supabase Realtime**. The first launch seeds the barangay defaults.

⚠️ The included policies let the anon key write every table (commuters have no login). Add dispatcher auth before a real rollout — see `HANDOFF.md`.

## Deploy (Vercel)
Import the repo, framework preset **Vite**, build `npm run build`, output `dist`. `vercel.json` adds the SPA fallback. Add the two Supabase env vars only if you want production mode.

## Accessibility
Built to the `ui-ux-pro-max` rules: two surfaces — a light "paper" commuter screen readable in daylight and a dark signage-style dispatch board — with semantic colour tokens in `src/index.css`, 44px+ tap targets, WCAG AA contrast, native radios/checkboxes behind the chips, visible focus rings, labelled inputs, screen-reader announcements for new pings, skip link, and reduced-motion support.

## Project map
```
src/types/toda.ts           data models
src/lib/todaLogic.ts        routes, landmarks, queue / ping / trip rules, PIN format (+ tests)
src/lib/dispatcherLock.ts   device PIN + commuter lock (localStorage)
src/services/syncEngine.ts  demo + Supabase sync (+ tests)
src/components/             CommuterView, TerminalBoard, SetupView, ui
supabase/schema.sql         production schema
```
