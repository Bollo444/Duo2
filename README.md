<p align="center">
  <img src="public/hero.gif" width="800" alt="DuoConnect animated UI preview">
</p>

# 💕 DuoConnect - Your Private Space

> A private, dedicated digital space for couples to stay connected 💑

**Last updated:** 2026-08-09 · **Branch:** `main` · **Runtime:** Node 22.19+ (tested on v24 and v26)

> Animated preview captured from the current running app. Regenerate it with `node scripts/screenshot-hero.mjs` after UI changes. The script requires `ffmpeg` on your `PATH` (or an `FFMPEG_PATH` environment variable).

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![GitHub issues](https://img.shields.io/github/issues/Bollo444/Duo2)](https://github.com/Bollo444/Duo2/issues)
[![GitHub stars](https://img.shields.io/github/stars/Bollo444/Duo2)](https://github.com/Bollo444/Duo2/stargazers)

**Live app:** [duo2.decouvertquatrieme.online](https://duo2.decouvertquatrieme.online)

DuoConnect is a private, dedicated digital space for couples. It allows partners to stay connected through chat, mood sharing, and shared memories, providing a distraction-free environment for your relationship. The UI is a cinematic, over-the-top romantic experience — cosmic 3D backgrounds, tilt-on-hover cards, confetti celebrations, and glassmorphism everywhere.

## ✨ Features

- **💑 Pairing System**: Connect securely with your partner using a unique couple code
- **💬 Real-time Chat**: Send text, photos, GIFs, and files instantly with Socket.IO
- **🎬 GIF Picker**: Category chips (Romance/Everyday/Celebrate/Spicy), live multi-API search, masonry grid, "recently sent" recents row, and full keyboard navigation (arrows + Enter)
- **😊 Mood Sharing**: Let your partner know how you're feeling with a single click
- **📸 Media Gallery**: A shared album of all your photos and videos exchanged in chat
- **👋 Nudge**: Send a gentle "nudge" (animation) to let them know you're thinking of them
- **⏳ Countdown**: Track time until your next visit or anniversary — with confetti bursts on 30-day / 100-day / 1-year milestones
- **📅 Shared Calendar**: Plan events and special moments together
- **📍 Location Sharing**: Share your real-time location temporarily
- **🎨 Customization**: Personalize your shared space with custom colors, fonts, and chat backgrounds
- **🔒 App Lock**: Optional PIN protection for extra privacy
- **❓ Daily Questions**: Answer fun questions together to learn more about each other
- **✅ Shared Todos**: Create and manage shared tasks and to-do lists
- **🎉 Message Reactions**: React to messages with emojis and heart pops
- **⏰ Scheduled Messages**: Schedule messages to send at a future time
- **📹 Video Calling**: One-on-one video calls with WebRTC signaling
- **💾 Memory Jar**: Star and save special messages for later
- **🔔 Push Notifications**: Browser push notifications for new messages and nudges (Web Push API with VAPID)
- **🤖 AI Features**: Memory stories, date planner, daily questions, image/video generation, and trivia (Google Gemini)
- **🌌 3D Experience**: Cosmic animated background, tilt-on-hover cards, 3D hero with rotating heart, full-bleed celebration screens with confetti
- **🎯 Quick-Access Top Bar**: Scrollable icon navigation for Daily Questions, Memory Jar, Todos, Nudge, and Sign Out

## 🚀 Quick Start

### Prerequisites

- Node.js 22.19+ (npm included)
- A Supabase account (free tier works)
- Git

### Installation

```bash
# Clone the repository
git clone https://github.com/Bollo444/Duo2.git
cd Duo2

# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Edit .env with your Supabase credentials
# (See Environment Configuration section below)

# Apply database migrations in the Supabase SQL Editor
# See supabase/migrations/ (20 migrations) — apply them in filename order
```

### Starting the Application

The app runs as **one combined server**: Express serves the API, Socket.IO, and AI workers, and mounts the Vite dev middleware so the frontend is served on the same port.

```bash
npm run dev
```

Visit `http://localhost:3000` to see your local app. The configured Cloudflare Zero Trust URL is [duo2.decouvertquatrieme.online](https://duo2.decouvertquatrieme.online).

- `npm run dev` — start the combined dev server (tsx, no file-watch)
- `npm run server:dev` — same, with hot reload (`tsx watch`)
- Health check: `curl http://localhost:3000/health`

### Single-Command Startup

`./start.sh` builds the app and runs the production server from the repository root (it no longer kills processes on a hard-coded port or runs `tsx` from another checkout).

### Production Mode (Single Binary)

The backend Express server serves the built frontend directly — one process, no separate Vite server:

```bash
# Build frontend (vite → dist/) + bundle server (esbuild → build/server.cjs)
npm run build

# Start the combined production server
npm run start
```

The Express server serves `dist/` as static files with an SPA fallback, handling all non-API routes through `index.html`. Ideal for production where you only need one process. The server bundle lives **outside** `dist/` (`build/server.cjs`) so it can never be downloaded as a static asset.

### Docker Alternative

`docker-compose.yml` spins up PostgreSQL (15), Redis (7), and the backend server, all health-checked:

```bash
npm run docker:up    # build + start postgres, redis, server
npm run docker:down  # stop services
npm run docker:logs  # tail logs
```

The containerized server is built from `Dockerfile.server` (Node 24-alpine, esbuild bundle, health-checked on `/health`).

---

## 📖 Documentation

| Document | Description |
|----------|-------------|
| **[README.md](README.md)** | Getting started and setup guide (this file) |
| **[CHANGELOG.md](CHANGELOG.md)** | What changed, grouped by date |
| **[CONTRIBUTING.md](CONTRIBUTING.md)** | How to contribute to the project |
| **[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)** | Community guidelines and conduct |
| **[SECURITY.md](SECURITY.md)** | Security policy and vulnerability reporting |
| **[WELCOME.md](WELCOME.md)** | Quick welcome guide |

---

## 🛠️ Tech Stack

### Frontend
- **Framework**: React 18, Vite, TypeScript
- **UI Library**: shadcn/ui (Radix UI primitives)
- **Styling**: Tailwind CSS
- **Animations**: Framer Motion (3D tilt cards, spring pop, animated backgrounds)
- **Icons**: Lucide React
- **State Management**: React Query (TanStack) + React Context
- **Routing**: Wouter (lightweight router)
- **Validation**: Zod

### Backend
- **Server**: Node.js + Express (single combined process)
- **Database**: Supabase PostgreSQL (with Row Level Security)
- **Authentication**: Supabase Auth
- **Real-time**: Socket.IO (WebSocket-only transport with origin validation)
- **Caching**: Redis (via ioredis; memory-only fallback when unconfigured)
- **Push Notifications**: Web Push API
- **AI/LLM**: Google Gemini (memory stories, date planner, daily questions, image/video, trivia)
- **GIF APIs**: Giphy, Tenor, Klipy, otakugifs (with server-side URL probing + TTL cache)

### PWA
- Vite PWA plugin with Workbox
- Service worker with caching strategies
- Web app manifest

---

## 🔧 Environment Configuration

All required environment variables are listed in `.env.example`. Copy it to `.env` and fill in your values.

### Server (Required)
```env
DATA_DIR=./data
ADMIN_EMAIL=you@example.com        # account allowed to use Settings -> Admin
CLIENT_URL=https://your-app.example
SOCKET_CORS_ORIGIN=https://your-app.example
TRUST_PROXY=1                      # behind a reverse proxy/tunnel
COOKIE_SECURE=true                 # TLS terminated upstream
```
The first account that signs up is also an admin. Pairing requires the other account to accept the
request. Password resets are admin-mediated (`Settings -> Admin -> Set Password`).

### Supabase (Optional)
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_secret_key
```
⚠️ **Never** expose `SUPABASE_SERVICE_ROLE_KEY` to the frontend — it's backend-only, and never commit it.
If your project ever used the old client-side emulator, treat any previously committed keys as leaked
and rotate them (plus purge them from git history).

### Server Configuration
```env
PORT=3000
NODE_ENV=development
CLIENT_URL=http://localhost:3000
SOCKET_CORS_ORIGIN=http://localhost:3000
DATABASE_URL=postgres://postgres:postgres@localhost:5432/duoconnect
```

### Redis (Optional for single-instance dev, recommended for production)
```env
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
```
Without Redis, the server runs in memory-only mode (logging a warning) and keeps working.

### Web Push Notifications (Optional)
```env
VITE_VAPID_PUBLIC_KEY=your_vapid_public_key
VAPID_PRIVATE_KEY=your_vapid_private_key
VAPID_SUBJECT=mailto:your-email@example.com
```
Generate VAPID keys: `npx web-push generate-vapid-keys`

### AI/LLM Integration (Optional)
```env
GEMINI_API_KEY=your_gemini_api_key
GROQ_API_KEY=your_groq_api_key
OPENAI_API_KEY=your_openai_api_key
```
`GEMINI_API_KEY` powers the AI features (memory stories, date planning, image/video generation, trivia). Groq/OpenAI keys are supported as alternates.

### GIF Search (Optional)
```env
GIPHY_API_KEY=your_giphy_key
TENOR_API_KEY=your_tenor_key
KLIPY_API_KEY=your_klipy_key
```
Without keys, the app falls back to the live otakugifs reaction search plus a curated local list.

### Maps (Optional)
```env
GOOGLE_MAPS_PLATFORM_KEY=your_maps_platform_key
```

---

## 🗄️ Database Schema

The running app persists through the authenticated JSON store in `DATA_DIR` (see `src/server/store.ts`
and `src/server/dataApi.ts`). The Supabase schema under `supabase/migrations/` remains supported for
deployments that use Postgres directly; it is RLS-enabled and includes the security-hardening migration
that must be applied last.

### Core Tables

| Table | Purpose |
|-------|---------|
| `profiles` | User profiles (onboarding status, mood, preferences) |
| `couples` | Couple relationships (pairing, customization, important dates, premium tier, love streak) |
| `messages` | Chat messages (text, media attachments, starred for memory jar) |
| `nudges` | Animated nudge signals between partners |
| `location_shares` | Temporary location sharing sessions |
| `calendar_events` | Shared calendar events |
| `couple_games` | Game-specific data and scores |
| `push_subscriptions` | Web push notification endpoints |
| `daily_questions` | Daily question prompts and user answers |
| `todo_lists` | Shared to-do list containers |
| `todo_items` | Individual tasks within to-do lists |
| `user_preferences` | Individual user settings and preferences |
| `message_reactions` | Emoji reactions to messages |
| `scheduled_messages` | Messages scheduled for future delivery |
| `webrtc_signals` | WebRTC signaling data for video calls |
| `memory_jar` | Starred messages saved to memory (implemented via `messages.is_starred` + toggle RPC) |

### Important Database Features

- **Profile Auto-creation**: Database trigger automatically creates a profile on user signup (`20260131120000_auto_create_profile.sql`)
- **RLS Policies**: All tables have Row Level Security policies that restrict access to the user's own couple only
- **Realtime**: Messages table is configured for real-time subscriptions
- **Storage**: Media attachments stored in Supabase Storage buckets
- **Extra RPCs**: Unpair, memory-jar star toggle, love-streak tracking, gallery PIN, search function

See `supabase/migrations/` for the complete schema definitions and all RLS policies.

---

## 🏗️ Project Structure

```
Duo2/
├── src/
│   ├── components/              # Feature-based React components
│   │   ├── ai/                  # AI feature UIs
│   │   ├── app-lock/            # PIN-based app lock screen
│   │   ├── auth/                # Authentication flows (login, signup)
│   │   ├── calendar/            # Shared calendar & events
│   │   ├── chat/                # Real-time messaging, GIF picker
│   │   ├── dashboard/           # Main dashboard layout
│   │   ├── export/              # Data export functionality
│   │   ├── gallery/             # Media gallery from chat
│   │   ├── games/               # Couple games (would-you-rather, truth-or-dare)
│   │   ├── location/            # Location sharing
│   │   ├── memories/            # Memory jar (starred messages)
│   │   ├── moments/             # Love moments tracker
│   │   ├── notifications/       # Notification center
│   │   ├── onboarding/          # Onboarding flow with 3D celebration screen
│   │   ├── pairing/             # Couple pairing UI
│   │   ├── pwa/                 # Service worker, install prompt
│   │   ├── questions/           # Daily questions feature
│   │   ├── reactions/           # Message reactions (nudges, emojis, heart pops)
│   │   ├── scheduling/          # Scheduled messages
│   │   ├── settings/            # App and profile settings
│   │   ├── todos/               # Shared to-do lists
│   │   ├── ui/                  # Reusable UI components (shadcn, SafeImage)
│   │   ├── video/               # Video calling interface
│   │   └── widgets/             # Dashboard widgets (countdown, moods)
│   ├── data/                    # Shared client/server config & data
│   │   ├── gifCategories.ts     # Single source of truth for GIF categories (picker + server)
│   │   └── game-questions.ts    # Game question banks
│   ├── hooks/                   # Custom React hooks
│   │   ├── useAuth.tsx          # Authentication state
│   │   ├── useSocket.tsx        # Socket.IO connection
│   │   ├── useTheme.tsx         # Theme & customization
│   │   └── [feature hooks]      # Calendar, questions, reactions, video, etc.
│   ├── pages/                   # Route-level pages
│   ├── lib/                     # Utilities (app-lock, crypto, service-worker, notifications)
│   ├── integrations/supabase/   # Supabase client, types, admin
│   ├── server/                  # Node.js backend (Express + Socket.IO + AI)
│   │   ├── server.ts            # Entry point
│   │   ├── app.ts               # Express app, API routes, security middleware, GIF search
│   │   ├── gifCache.ts          # In-memory TTL cache for verified GIF URLs & searches
│   │   ├── gemini.ts            # Gemini AI integrations
│   │   ├── notifications.ts     # Web push notification helpers
│   │   ├── redis.ts             # Redis adapter configuration
│   │   └── logger.ts            # Structured logger
│   └── test/                    # Test setup & utilities
├── supabase/
│   ├── migrations/              # Database schema migrations (20)
│   └── functions/               # Supabase Edge Functions
│       ├── send-push-notification
│       ├── send-scheduled-messages
│       ├── stripe-checkout
│       └── stripe-webhook
├── scripts/                     # Utility scripts
├── public/                      # Static assets (hero image, PWA icons, manifest)
├── .env.example                 # Environment variable template
├── docker-compose.yml           # Postgres + Redis + server dev environment
├── Dockerfile.server            # Backend server Docker image (Node 24)
├── vite.config.ts               # Vite config (port 8080 standalone, vendor chunk splitting)
├── tailwind.config.ts           # Tailwind CSS + shadcn themes
├── components.json              # shadcn/ui component registry
├── tsconfig*.json               # TypeScript configurations
└── package.json                 # Dependencies & npm scripts
```

---

## 🧪 Testing

Tests use **Vitest** — client tests in `src/`, server tests in `src/server/`.

```bash
npm run test          # Run everything
npm run test:watch    # Watch mode
npm run test:client   # Frontend tests (vitest run src)
npm run test:server   # Server tests (vitest --config vitest.server.config.ts)
```

Server tests currently cover the GIF TTL cache (`src/server/gifCache.test.ts`).

---

## 🧹 Linting & Code Quality

```bash
npm run lint
```

ESLint is configured in `eslint.config.js`.

---

## 🚢 Deployment

The production build is a **single combined binary** (`build/server.cjs`) that serves both the API and the built frontend:

```bash
npm run build   # vite build → dist/, esbuild server bundle → build/server.cjs
npm run start   # NODE_ENV=production node build/server.cjs
```

Deployable to Railway, Render, Fly.io, a VPS, or any Node-capable container host (see `Dockerfile.server`).

### Production Checklist

1. ✅ Build the combined server: `npm run build`
2. ✅ Set production environment variables (see Environment Configuration section)
3. ✅ Run all database migrations in your production Supabase project via the SQL Editor (in filename order)
4. ✅ Enable Realtime on the `messages` table in Supabase
5. ✅ Configure storage bucket policies for media uploads
6. ✅ Set up CORS and redirects in Supabase Auth:
   - Allowed redirect URLs: `https://yourdomain.com/*`
   - Trusted origins for CORS: your frontend origin
7. ✅ Enable SSL/HTTPS everywhere (mandatory for security)

### Android App

The `android/` project is a Capacitor shell that loads the deployed origin
(`https://duo2.decouvertquatrieme.online`), so the httpOnly session cookie stays
first-party and every feature works exactly as in the browser.

```bash
npm run android:sync   # build the web app and copy it into android/
npm run android:apk    # needs a JDK 21 + Android SDK locally
```

A debug APK is built by CI on every push that touches the app and published to
the rolling **`android-latest`** release:
`https://github.com/Bollo444/Duo2/releases/tag/android-latest`.

On the phone: open that link, download `app-debug.apk`, allow "install unknown
apps" for the browser, and install. The app updates itself with every deploy
(it loads the live site); reinstall only when the native shell changes.

Replace `PRODUCTION_URL` in `capacitor.config.ts` if you host the app elsewhere,
and set a release keystore before shipping to Play (the CI APK is debug-signed).

### Migrating an Existing Deployment

Versions before the auth rewrite had no real accounts: the browser kept the
"session", the server accepted every write, and data lived in
`src/server/db_storage/*.json`. To move that data onto the hardened server:

1. Stop the old service.
2. Copy the tables into the new data directory (keep the file names):
   `mkdir -p data && cp src/server/db_storage/*.json data/`
   Do **not** copy `duo2.db*` or any `*.log`.
3. Set `DATA_DIR`, `ADMIN_EMAIL`, `APP_ORIGIN` and `COOKIE_SECURE=true`, then
   start the new build (`npm run build && npm run start`).
4. Sign up once with `ADMIN_EMAIL`; that account becomes the admin.
5. In **Settings → Admin → Registered Users**, legacy profiles are marked with an
   amber key icon. Use it to create a login for each of them: the account is
   attached to the existing profile and user id, so couples, messages, memories
   and reactions stay attached. Hand each person their temporary password and ask
   them to change it in Settings.

CI: `.github/workflows/security.yml` runs typecheck, build, tests, `npm audit`
and gitleaks on every push and pull request.

Point the process manager at `build/server.cjs` (for example
`ExecStart=/usr/bin/node build/server.cjs` with `WorkingDirectory=/path/to/app`).
The old `dist/server.cjs` path no longer exists.

### Cloudflare Zero Trust Tunnel

The configured public URL is **https://duo2.decouvertquatrieme.online**. The Vite allowlist already permits the `decouvertquatrieme.online` hostname family; the tunnel forwards that hostname to the combined local server at `http://127.0.0.1:3000`.

For a local tunnel deployment, set the public origin explicitly so CORS and Socket.IO validation remain aligned:

```env
CLIENT_URL=https://duo2.decouvertquatrieme.online
SOCKET_CORS_ORIGIN=https://duo2.decouvertquatrieme.online
```

Keep the local `http://localhost:3000` values for ordinary development without the tunnel.

### Docker Deployment

```bash
docker build -f Dockerfile.server -t duoconnect-server .
# or
docker-compose up -d
```

---

## 🔒 Security & Privacy

- **Authentication**: first-party accounts on the app server — scrypt password hashes, httpOnly
  `SameSite=Strict` session cookies, login/signup rate limiting, admin-mediated password resets
- **Authorization**: every `/api/db/:table` read and write is scoped on the server to the caller's own
  profile and couple; table names are allowlisted, unknown tables 404, cross-couple rows are rejected
- **Sockets**: the Socket.IO handshake requires the same session cookie, and room membership is derived
  from the session (clients cannot join another couple's room or spoof sender ids)
- **Pairing**: two-sided — a request must be accepted by the other account; codes are crypto-random,
  8 characters, and search is exact-match only
- **Strict CSP**: Helmet-configured Content-Security-Policy (inline/eval only in dev for HMR), plus
  `no-store` on API responses and a static-file denylist (`.map`, `.cjs`, dotfiles) so the server bundle
  is never served
- **Rate Limiting**: per-user buckets on `/api/ai`, `/api/gifs`, all `/api/db` reads/writes, auth
  endpoints, pairing, and per-event socket budgets
- **WebSocket-only Socket.IO**: no polling fallback; origins validated against an allowlist
- **Data at rest**: the JSON store lives in `DATA_DIR` (default `./data`, git-ignored, `0600` files) —
  runtime records are never committed or served as static files
- **Supabase hardening**: `supabase/migrations/20260315000000_security_hardening.sql` removes the blanket
  profile-read policy, makes `couple-media` private with couple-scoped object policies, pins
  `search_path` on `SECURITY DEFINER` functions, revokes admin RPCs from `anon`/`authenticated`, and
  blocks client writes to premium/Stripe columns
- **Encryption**: optional client-side message encryption (per-couple random salt, PBKDF2-SHA-256 310k,
  AES-256-GCM). It is a privacy layer on top of server-side access control, not a replacement for it
- **App Lock**: optional device-local PIN (PBKDF2 210k + random salt, throttled attempts) or WebAuthn.
  It is a screen lock, not an account boundary — the server session remains authoritative
- **No world-readable data**: no public storage bucket, no unauthenticated data API, no client-supplied
  couple ids trusted for access control

Report security vulnerabilities via GitHub Security Advisories. See [SECURITY.md](SECURITY.md) for details.

---

## 🔧 Development Commands Reference

```bash
npm run dev          # Combined dev server (backend + Vite middleware) → http://localhost:3000
npm run server:dev   # Same, with hot reload (tsx watch)
npm run build        # Production build: vite build + esbuild server bundle
npm run start        # Run the production build (dist/server.cjs)
npm run server:build # Type-check & compile server with tsc
npm run server:start # Run tsc-compiled server (dist/server/server.js)
npm run test         # All tests
npm run test:watch   # Watch mode
npm run test:client  # Frontend tests only
npm run test:server  # Server tests only
npm run lint         # ESLint check
npm run docker:up    # Start Docker services
npm run docker:down  # Stop Docker services
npm run docker:logs  # View Docker logs
```

---

## 🧩 Component & Hook Guide

### Key Components

| Component | File | Purpose |
|-----------|------|---------|
| `Chat` | `src/components/chat/` | Real-time messaging UI + GIF picker |
| `GifPicker` | `src/components/chat/GifPicker.tsx` | Category chips, masonry grid, recents, keyboard navigation |
| `OnboardingFlow` | `src/components/onboarding/` | Onboarding with 3D celebration screen + confetti |
| `MediaGallery` | `src/components/gallery/` | Photo/video gallery |
| `Dashboard` | `src/components/dashboard/` | Main dashboard layout |
| `PairingUI` | `src/components/pairing/` | Couple code/pairing flow |
| `AppLock` | `src/components/app-lock/` | PIN protection |
| `CountdownWidget` | `src/components/widgets/` | Anniversary countdown + milestone confetti |
| `MoodWidget` | `src/components/widgets/` | Mood sharing |
| `VideoCallUI` | `src/components/video/` | Video call interface |
| `SafeImage` | `src/components/ui/SafeImage.tsx` | Image with graceful error fallback |
| `InstallPrompt` | `src/components/pwa/` | PWA install banner |

### Key Hooks

| Hook | File | Purpose |
|------|------|---------|
| `useAuth` | `src/hooks/useAuth.tsx` | Authentication state & methods |
| `useSocket` | `src/hooks/useSocket.tsx` | Socket.IO connection & events |
| `useTheme` | `src/hooks/useTheme.tsx` | Theme & customization |
| `useCalendarEvents` | `src/hooks/useCalendarEvents.ts` | CRUD for calendar events |
| `useDailyQuestion` | `src/hooks/useDailyQuestion.ts` | Daily question logic |
| `useVideoCall` | `src/hooks/useVideoCall.ts` | WebRTC video calls |

### Socket.IO Events

| Event | Direction | Purpose |
|-------|-----------|---------|
| `message:new` | Server → Client | New chat message received |
| `message:typing` | Both | Typing indicator |
| `nudge:received` | Server → Client | Nudge animation trigger |
| `location:shared` | Server → Client | Location share URL |
| `couple:updated` | Server → Client | Couple data changed |
| `video:invite` | Both | Video call invitation |
| `emoji-pop` | Both | Real-time heart/emoji pops |

---

## 📅 Changelog

Full history, itemised: **[CHANGELOG.md](CHANGELOG.md)**. Highlights:

### 2026-11-28 — Scanner watchdog
- `scripts/scanner-watchdog.mjs` counts scanner requests per IP and bans them permanently through a Cloudflare IP list, enforced by a WAF rule at position 1 — 3 distinct paths, or 10 hits on one path
- `replay <csv>` tunes the thresholds against an exported log, with no token and no writes

### 2026-11-18 — Security pass
- **Turnstile** on signup and login, verified server-side and failing closed
- **Nonce-based CSP** with `strict-dynamic` for the app shell
- **Session manager**: per-device sign-out and "sign out everywhere", each revoking live sockets
- **Relay integrity, storage quotas, brute-force lockout, AI caps, `security.txt`**, and a production-tree audit gate in CI

### 2026-11-15 — Deployment visibility
- `/health` reports the commit and build time of the running binary
- Android install and rebuild instructions

### 2026-11-14 — Accounts, presence, Android
- Server sessions replace mock auth and the unauthenticated data API
- Server-authoritative presence (online / last seen)
- Capacitor Android shell, with a CI-built APK on the rolling `android-latest` release
- Pairing lands in the app after accepting a request; static serving limited to an allowlist

### 2026-08-09 — UI/UX Overhaul, GIF Upgrade & Hardening
- **Cinematic 3D UI**: cosmic animated background, tilt-on-hover cards, 3D hero with rotating heart, full-bleed celebration screen with confetti, camera-drift parallax
- **GIF picker rebuilt**: shared category config (`src/data/gifCategories.ts`), masonry grid with hover pop, romantic no-results state, persisted "recently sent" row, full keyboard navigation (arrows, Enter, Home/End)
- **Server-side GIF reliability**: URL probing with in-memory TTL cache (`src/server/gifCache.ts`) — verified URLs skip re-probing, failed URLs cool down, repeat searches served instantly
- **Security hardening**: strict CSP via Helmet, rate limiting on `/api/ai`, `/api/gifs`, `/api/db`, WebSocket-only Socket.IO with origin validation, Vite `manualChunks` vendor splitting
- **Fixes**: overflow-safe text wrapping app-wide, `SafeImage` graceful image fallback
- **Infra**: Cloudflare Zero Trust tunnel support (`https://duo2.decouvertquatrieme.online`, `allowedHosts`), dev now runs as a single combined server on `:3000`
- **README preview**: Replaced the outdated static hero with a real animated UI capture (`public/hero.gif`); `public/hero.png` remains the static social-preview fallback

---

## 🤝 Contributing

We welcome contributions! Here's how you can help:

1. 🐛 **Report bugs** - Open an issue
2. ✨ **Suggest features** - Create a feature request
3. 💻 **Submit code** - Fix bugs or add features (fork & PR)
4. 📝 **Improve docs** - Enhance documentation

See our [Contributing Guide](CONTRIBUTING.md) for detailed guidelines.

### Code Style

- **Components**: Functional, TypeScript, PascalCase naming (`ChatInput.tsx`)
- **Hooks**: camelCase naming (`useAuth.tsx`)
- **Styling**: Tailwind CSS with shadcn/ui components
- **Dark mode**: Use `dark:` variants
- **Responsive**: Mobile-first with breakpoints
- **Imports**: Use `@/` alias for src root

Before submitting a PR:
- Ensure tests pass (`npm run test`)
- Run ESLint (`npm run lint`)
- Follow existing code patterns
- Update documentation if needed

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).

---

## 👏 Acknowledgments

- Built with [Vite](https://vitejs.dev/)
- UI components from [shadcn/ui](https://ui.shadcn.com/) (Radix UI)
- Icons by [Lucide](https://lucide.dev/)
- Backend by [Supabase](https://supabase.com/)
- Real-time by [Socket.IO](https://socket.io/)
- Animations by [Framer Motion](https://www.framer.com/motion/)

---

## 💬 Support

- 🐛 **Issues**: [GitHub Issues](https://github.com/Bollo444/Duo2/issues)
- 💖 Found this useful? Star the repo and share it with someone you love

---

**Made with ❤️ for couples everywhere**
