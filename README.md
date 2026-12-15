# Party-Fun

A browser-based collection of casual party games for groups of friends, built to start quickly with no accounts or sign-up.

Personal project · 2026 · Solo · In progress

Live demo: [party-fun-mu.vercel.app](https://party-fun-mu.vercel.app)

## Problem and purpose

Most party game sites require accounts, app downloads, or cluttered setup screens before a group can start playing. Party-Fun provides a lightweight web hub where each game has its own layout and mechanics while sharing minimal navigation and instant browser access.

**What it does**
- **Drinking Games (single device):** Pass-and-play mode with a Player Selector Wheel for Punishment Mode, group prompts for Relation Mode, a Drinking / Non-Alcoholic toggle, a one-time 18+ confirmation gate for mature categories, and a single-screen card manager with `localStorage` persistence and JSON backup export/import.
- **Scavenger Hunt (multiplayer):** Real-time lobbies joined via 4-letter room code or QR code, Permanent Leader and Alternating Leader modes, in-app camera capture or photo upload with an explicit Save photo download action, anonymous player voting or leader judging, server-side speed bonuses, and automatic temporary photo deletion.
- **Modular hub:** New games can be added as lazy-loaded modules registered in `src/platform/gameRegistry.ts`.

## Tech stack

| Area | Technology | Notes |
|---|---|---|
| Frontend | React 19, Vite 6, TypeScript 5.8, Tailwind CSS 4 | Static SPA with lazy-loaded game routes |
| Backend | Cloudflare Workers + Durable Objects | SQLite-backed `ScavengerRoom` DO with WebSocket Hibernation and Alarms |
| Storage | `localStorage` (Drinking Games) · DO SQLite (Scavenger Hunt) | Custom prompts persist locally; Scavenger Hunt photos are temporary and room-scoped |
| Auth | None (room session tokens only) | No user accounts; opaque per-room bearer tokens isolate multiplayer photo access |
| Hosting | Vercel (frontend) · Cloudflare Workers (backend) | Free-tier deployment |
| Testing | Vitest 3 | Unit tests for deck shuffler, backup validation, room rotation, voting, and scoring |

## Architecture overview

```mermaid
flowchart LR
  Browser["React SPA (Vercel)"] --> DG["Drinking Games (localStorage)"]
  Browser -- "WebSocket & HTTPS" --> Worker["Cloudflare Worker"]
  Worker --> DO["ScavengerRoom Durable Object (SQLite + Alarms)"]
```

- **Landing Hub (`src/platform/`):** Game registry, shared `TopBar`, `PixelModal`, and routing.
- **Drinking Games (`src/games/drinking/`):** Fully client-side engine with anti-repetition deck shuffling, Zod-validated `localStorage` persistence, and canvas-based Player Selector Wheel.
- **Scavenger Hunt UI (`src/games/scavenger/`):** Lobby/QR interface, WebSocket client with auto-reconnect, and `<canvas>` image compression that strips EXIF metadata before upload.
- **Scavenger Hunt Worker (`worker/src/`):** Routes room codes to isolated `ScavengerRoom` Durable Objects that enforce timers, turn rotation, voting rules, scoring, and automatic photo deletion.

**Key flow: Scavenger Hunt round & temporary photo lifecycle**
1. The round leader enters an objective (or picks a random suggestion) and the Durable Object starts the round timer alarm.
2. Players capture or upload a photo; the browser resizes and compresses it under 380 KB via `<canvas>` (stripping EXIF metadata) and offers an explicit Save photo download.
3. Submitted bytes are validated by image magic bytes and stored only inside that room's Durable Object SQLite table, served with `Cache-Control: no-store, private` to authenticated players in the same room.
4. Players vote anonymously (no self-voting; ties broken by earliest server timestamp) or the leader selects the winner, and the server awards winner and speed bonus points.
5. Advancing to the next round wipes the finished round's photos; closing the room or hitting an idle alarm deletes all room state and remaining photos.

**Folder map**
```text
src/platform/          Landing hub, game registry, shared TopBar and modal
src/games/drinking/    Drinking Games UI, wheel, card manager, deck and storage logic
src/games/scavenger/   Scavenger Hunt UI, camera capture, QR code, and API client
src/styles/            8-bit pixel design tokens and theme overrides
worker/src/            Cloudflare Worker router, ScavengerRoom Durable Object, and engine tests
```

## Getting started

### Prerequisites
- Node.js 20+ and npm

### Install
```bash
npm install
cd worker && npm install
```

### Configure
Copy `.env.example` to `.env.local` if you want to point the frontend at a deployed Worker (defaults to `http://localhost:8787` locally):
```bash
cp .env.example .env.local
```

### Run
Start the Cloudflare Worker (port `8787`) and the Vite dev server (port `5173`) in separate terminals:
```bash
# Terminal 1: multiplayer backend
cd worker
npm run dev

# Terminal 2: frontend
npm run dev
```

### Test
```bash
# Frontend tests
npm test

# Worker tests and typecheck
cd worker
npm test
npm run typecheck
```

### Build
```bash
npm run build
```

## Key design decisions and trade-offs

**Client-side `localStorage` for Drinking Games.** Custom cards, categories, and 18+ preferences live entirely in the browser with JSON export/import.
*Why:* Keeps the game instant, offline-capable, and free of user accounts or backend databases.
*Trade-off:* Custom decks do not sync automatically across devices; I considered a cloud database, which would have required authentication.

**Cloudflare Durable Objects instead of a stateless Vercel API for Scavenger Hunt.** Each lobby runs in its own SQLite-backed Durable Object with native WebSockets and Alarms.
*Why:* Vercel's free tier does not support persistent WebSockets or stateful room timers, and Durable Objects provide single-threaded room consistency with zero cold starts at no hobby cost.
*Trade-off:* Splits hosting across two platforms (Vercel + Cloudflare) instead of one.

**Room-scoped temporary photo storage instead of an object bucket.** Compressed photos are stored only inside the room's Durable Object SQLite table and wiped on round change, room close, or idle alarm.
*Why:* Guarantees no permanent public URLs and eliminates orphaned files when rooms are abandoned or workers restart.
*Trade-off:* Caps photo size at 400 KB and limits lobbies to casual group sizes (up to 16 players).

**Lightweight game registry instead of a shared game engine.** Games share only navigation, modal primitives, and CSS tokens.
*Why:* Drinking Games (offline pass-and-play) and Scavenger Hunt (real-time multiplayer) have completely different mechanics; forcing them into one framework adds unnecessary abstraction.
*Trade-off:* Shared multiplayer abstractions are deferred until a second multiplayer game needs them.

## What I'd improve with more time
- **Real-device mobile QA:** Verify iOS Safari camera permissions, keyboard focus behavior, and touch targets across narrow phone viewports.
- **Host moderation controls:** Add a kick-player action and lobby lock toggle in Scavenger Hunt so hosts can manage unexpected guests.
- **Optional bonus tags in Scavenger Hunt:** Allow hosts to award configurable bonus points (for example, most creative photo) alongside automatic speed bonuses.
- **Shareable Drinking Games decks:** Encode small custom card packs into shareable links or QR codes so friends can import them without exchanging JSON files.

## License
<!-- confirm: license -->

## Acknowledgements
- Visual styling adapted from the [Pixel Quest 8-Bit Design System](https://ggprompts.com/styles/pixel-art.html) using Google Fonts (`Press Start 2P` and `VT323`).

Weyd-IE · [github.com/Weyd-IE](https://github.com/Weyd-IE)
