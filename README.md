<p align="center">
  <img src="public/hero.png" width="800" alt="DuoConnect Hero Image">
</p>

# 💕 DuoConnect - Your Private Space

> A private, dedicated digital space for couples to stay connected 💑

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![GitHub issues](https://img.shields.io/github/issues/Bollo444/duoconnect)](https://github.com/Bollo444/duoconnect/issues)
[![GitHub stars](https://img.shields.io/github/stars/Bollo444/duoconnect)](https://github.com/Bollo444/duoconnect/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/Bollo444/duoconnect)](https://github.com/Bollo444/duoconnect/network)

DuoConnect is a private, dedicated digital space for couples. It allows partners to stay connected through chat, mood sharing, and shared memories, providing a distraction-free environment for your relationship.

## ✨ Features

- **💑 Pairing System**: Connect securely with your partner using a unique couple code
- **💬 Real-time Chat**: Send text, photos, and files instantly with Socket.IO
- **😊 Mood Sharing**: Let your partner know how you're feeling with a single click
- **📸 Media Gallery**: A shared album of all your photos and videos exchanged in chat
- **👋 Nudge**: Send a gentle "nudge" (animation) to let them know you're thinking of them
- **⏳ Countdown**: Track time until your next visit or anniversary
- **📅 Shared Calendar**: Plan events and special moments together
- **📍 Location Sharing**: Share your real-time location temporarily
- **🎨 Customization**: Personalize your shared space with custom colors, fonts, and chat backgrounds
- **🔒 App Lock**: Optional PIN protection for extra privacy
- **❓ Daily Questions**: Answer fun questions together to learn more about each other
- **✅ Shared Todos**: Create and manage shared tasks and to-do lists
- **🎉 Message Reactions**: React to messages with emojis
- **⏰ Scheduled Messages**: Schedule messages to send at a future time
- **📹 Video Calling**: One-on-one video calls with WebRTC signaling
- **💾 Memory Jar**: Star and save special messages for later
- **🔔 Push Notifications**: Browser push notifications for new messages and nudges (Web Push API with VAPID)
- **🎯 Quick-Access Top Bar**: Scrollable icon navigation for Daily Questions, Memory Jar, Todos, Nudge, and Sign Out

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- npm or yarn
- Supabase account (free tier works)
- Git

### Installation

```bash
# Clone the repository
git clone https://github.com/Bollo444/duoconnect.git
cd duoconnect

# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Edit .env with your Supabase credentials
# (See Environment Configuration section below)

# Run database migrations in Supabase SQL Editor
# See supabase/migrations/ for all migrations to apply
```

### Starting the Application

**Important:** The app requires **both frontend and backend servers** to run.

```bash
# Terminal 1: Start the backend server (Socket.IO, API, AI workers)
npm run server:dev

# Terminal 2: Start the frontend development server
npm run dev
```

Visit `http://localhost:8080` to see your app!

#### Single-Command Startup

A convenience script is provided to start both servers with one command:

```bash
./start.sh
```

This launches the backend on port 3000 and frontend on port 8080 simultaneously.

### Production Mode (Single Binary)

The backend Express server can serve the built frontend directly, eliminating the need for a separate Vite dev server:

```bash
# Build frontend
npm run build

# Start the combined server (backend + static frontend on same port)
npm run server:start
```

The Express server serves `dist/` as static files with an SPA fallback, handling all non-API routes through `index.html`. This is ideal for production deployments where you only need one process.

### Docker Alternative

```bash
# Start all services (PostgreSQL, Redis, backend) with Docker Compose
npm run docker:up

# In another terminal, start frontend
npm run dev
```

---

## 📖 Documentation

| Document | Description |
|----------|-------------|
| **[README.md](README.md)** | Getting started and setup guide |
| **[CONTRIBUTING.md](docs/CONTRIBUTING.md)** | How to contribute to the project |
| **[CODE_OF_CONDUCT.md](docs/CODE_OF_CONDUCT.md)** | Community guidelines and conduct |
| **[SECURITY.md](docs/SECURITY.md)** | Security policy and vulnerability reporting |
| **[WELCOME.md](docs/WELCOME.md)** | Quick welcome guide for contributors |
| **[CLAUDE.md](docs/CLAUDE.md)** | Comprehensive development reference |

---

## 🛠️ Tech Stack

### Frontend
- **Framework**: React 18, Vite, TypeScript
- **UI Library**: shadcn/ui (Radix UI primitives)
- **Styling**: Tailwind CSS
- **Animations**: Framer Motion
- **Icons**: Lucide React
- **State Management**: React Query (TanStack) + React Context
- **Routing**: Wouter (lightweight router)
- **Validation**: Zod

### Backend
- **Database**: Supabase PostgreSQL
- **Authentication**: Supabase Auth
- **Real-time**: Socket.IO
- **Caching**: Redis (via ioredis)
- **Push Notifications**: Web Push API
- **AI/LLM**: Groq, OpenAI (optional)
- **Server**: Node.js + Express

### PWA
- Vite PWA plugin with Workbox
- Service worker with caching strategies
- Web app manifest

---

## 🔧 Environment Configuration

All required environment variables are listed below. Copy `.env.example` and fill in your values.

### Supabase (Required)
```env
VITE_SUPABASE_PROJECT_ID=your_project_id
VITE_SUPABASE_PUBLISHABLE_KEY=your_publishable_key
VITE_SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_service_role_secret_key
```
⚠️ **Never** expose `SUPABASE_SERVICE_ROLE_KEY` to the frontend—it's backend-only.

### Server Configuration
```env
PORT=3000
NODE_ENV=development
CLIENT_URL=http://localhost:8080
SOCKET_CORS_ORIGIN=http://localhost:8080
```

### Redis (Optional for single-instance dev, Required for production)
```env
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
```
Redis is used for Socket.IO adapter in multi-instance deployments.

### Database (Local Development)
```env
DATABASE_URL=postgres://postgres:postgres@localhost:5432/duoconnect
```
Only needed if running local PostgreSQL for development.

### Web Push Notifications (Optional)
```env
VITE_VAPID_PUBLIC_KEY=your_vapid_public_key
VAPID_PRIVATE_KEY=your_vapid_private_key
VAPID_SUBJECT=mailto:your-email@example.com
```
Generate VAPID keys: `npx web-push generate-vapid-keys`

### AI/LLM Integration (Optional)
```env
GROQ_API_KEY=your_groq_api_key
OPENAI_API_KEY=your_openai_api_key
```
These are used by the AI worker for memory summaries and chat assistance.

---

## 🗄️ Database Schema

DuoConnect uses Supabase PostgreSQL with Row Level Security (RLS) enabled on all tables.

### Core Tables

| Table | Purpose |
|-------|---------|
| `profiles` | User profiles (onboarding status, mood, preferences) |
| `couples` | Couple relationships (pairing, customization, important dates) |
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
| `memory_jar` | Starred messages saved to memory (implemented via `messages.is_starred`) |

### Important Database Features

- **Profile Auto-creation**: Database trigger automatically creates profile on user signup (see `supabase/migrations/20260131120000_auto_create_profile.sql`)
- **RLS Policies**: All tables have Row Level Security policies that restrict access to the user's own couple only
- **Realtime**: Messages table is configured for real-time subscriptions
- **Storage**: Media attachments stored in Supabase Storage buckets

See `supabase/migrations/` for the complete schema definitions and all RLS policies.

---

## 🏗️ Project Structure

```
duoconnect/
├── src/
│   ├── components/              # Feature-based React components
│   │   ├── app-lock/            # PIN-based app lock screen
│   │   ├── auth/                # Authentication flows (login, signup)
│   │   ├── calendar/            # Shared calendar & events
│   │   ├── chat/                # Real-time messaging interface
│   │   ├── dashboard/           # Main dashboard layout
│   │   ├── export/              # Data export functionality
│   │   ├── gallery/             # Media gallery from chat
│   │   ├── games/               # Couple games (memory, quiz)
│   │   ├── location/            # Location sharing
│   │   ├── memories/            # Memory jar (starred messages)
│   │   ├── onboarding/          # 4-step user onboarding flow
│   │   ├── pairing/             # Couple pairing UI
│   │   ├── pwa/                 # Service worker, install prompt
│   │   ├── questions/           # Daily questions feature
│   │   ├── reactions/           # Message reactions (nudges, emojis)
│   │   ├── scheduling/          # Scheduled messages
│   │   ├── settings/            # App and profile settings
│   │   ├── todos/               # Shared to-do lists
│   │   ├── ui/                  # Reusable UI components (shadcn)
│   │   ├── video/               # Video calling interface
│   │   └── widgets/             # Dashboard widgets (countdown, moods)
│   ├── hooks/                   # Custom React hooks
│   │   ├── useAuth.tsx          # Authentication state
│   │   ├── useSocket.tsx        # Socket.IO connection
│   │   ├── useTheme.tsx         # Theme & customization
│   │   ├── useCalendarEvents.ts # Calendar management
│   │   ├── useDailyQuestion.ts  # Daily question logic
│   │   ├── useReactions.ts      # Message reactions
│   │   ├── useScheduledMessages.ts # Scheduled messages
│   │   ├── useVideoCall.ts      # Video calling WebRTC
│   │   ├── useServiceWorker.ts  # PWA service worker
│   │   └── [other hooks]
│   ├── pages/                   # Route-level pages
│   │   ├── Index.tsx            # Home/dashboard page
│   │   ├── NotFound.tsx         # 404 page
│   │   ├── Todos.tsx            # Todos list page
│   │   └── StoryViewPage.tsx    # Media story viewer (unused)
│   ├── lib/                     # Utilities
│   │   ├── app-lock.ts          # PIN storage & verification
│   │   ├── crypto.ts            # Encryption utilities
│   │   ├── service-worker.ts    # Service worker registration
│   │   ├── utils.ts             # Common helpers
│   │   └── notifications.ts     # Push notification utils
│   ├── integrations/            # Third-party service clients
│   │   └── supabase/
│   │       ├── client.ts        # Supabase client singleton
│   │       ├── types.ts         # TypeScript database types
│   │       └── admin.ts         # Admin client (service role)
│   ├── server/                  # Node.js backend server
│   │   ├── server.ts            # Socket.IO server setup
│   │   ├── app.ts               # Express app & API routes
│   │   ├── redis.ts             # Redis adapter configuration
│   │   └── workers/             # Background workers
│   │       ├── ai.worker.ts     # AI memory summaries (placeholder)
│   │       └── notification.worker.ts # Push notification sender
│   └── test/                    # Test setup & utilities
│       ├── setup.ts             # Vitest configuration
│       ├── server-setup.ts      # Server test helpers
│       └── mocks/               # Test mocks (supabase.ts, etc.)
├── supabase/
│   ├── migrations/              # Database schema migrations (21 migrations)
│   └── functions/               # Supabase Edge Functions
│       ├── send-push-notification
│       ├── send-scheduled-messages
│       ├── stripe-checkout
│       └── stripe-webhook
├── scripts/                     # Utility shell scripts
│   ├── generate-migration.sh
│   ├── backup-db.sh
│   ├── cleanup-logs.sh
│   └── deploy.sh
├── public/                      # Static assets
│   ├── manifest.json            # PWA manifest
│   └── icons/                   # App icons for PWA
├── .env.example                 # Environment variable template
├── docker-compose.yml           # Dev environment containers
├── Dockerfile.server            # Backend server Docker image
├── vite.config.ts               # Vite + PWA configuration
├── tailwind.config.js           # Tailwind CSS + shadcn themes
├── components.json              # shadcn/ui component registry
├── tsconfig.json                # TypeScript configuration
├── package.json                 # Dependencies & npm scripts
└── index.html                   # App entry point
```

---

## 🧪 Testing

```bash
# Run all tests (frontend)
npm run test

# Run tests in watch mode
npm run test:watch

# Run only frontend tests
npm run test:client

# Run only server tests (if any)
npm run test:server
```

Tests use **Vitest** with React Testing Library. Test setup is in `src/test/setup.ts`.

---

## 🧹 Linting & Code Quality

```bash
# ESLint (configured in eslint.config.js)
npm run lint
```

---

## 🚢 Deployment

DuoConnect is designed to be deployed as two separate services:
1. **Frontend**: Static build hosted on Vercel, Netlify, or Cloudflare Pages
2. **Backend**: Node.js server on Railway, Render, Fly.io, or cloud VPS

### Production Checklist

1. ✅ Build both frontend and server
   ```bash
   npm run build
   npm run server:build
   ```

2. ✅ Set production environment variables (see Environment Configuration section)

3. ✅ Deploy frontend to hosting service (set VITE_* env vars there)

4. ✅ Deploy backend server to hosting service (set service role keys and other server env vars)

5. ✅ Run all database migrations in production Supabase project via SQL Editor

6. ✅ Enable Realtime on `messages` table in Supabase

7. ✅ Configure storage bucket policies for media uploads

8. ✅ Set up CORS and redirects in Supabase Auth:
   - Allowed redirect URLs: `https://yourdomain.com/*`
   - Trusted origins for CORS: frontend origin

9. ✅ Configure custom domain in Supabase Auth

10. ✅ Enable SSL/HTTPS everywhere (mandatory for security)

### Docker Deployment

```bash
# Build production images
docker build -f Dockerfile.server -t duoconnect-server .

# Or use docker-compose
docker-compose up -d
```

---

## 🔒 Security & Privacy

- **Authentication**: Supabase Auth (email/password) with email confirmation
- **Data Isolation**: Row Level Security (RLS) on all tables ensures users only see their couple's data
- **Encryption**: Client-side encryption available for sensitive app lock data
- **Service Role Key**: Never exposed to frontend, backend-only
- **CORS**: Strictly configured for trusted origins only
- **RLS Policies**: See `supabase/migrations/` for policy definitions
- **App Lock**: Optional PIN protection (stored encrypted in localStorage)
- **Private by Default**: No public content; all data scoped to paired couples

Report security vulnerabilities via GitHub Security Advisories. See [SECURITY.md](docs/SECURITY.md) for details.

---

## 🔧 Development Commands Reference

### Frontend
```bash
npm run dev          # Start Vite dev server (http://localhost:8080)
npm run build        # Build for production (dist/)
npm run preview      # Preview production build locally
npm run test         # Run all tests
npm run test:watch   # Tests in watch mode
npm run test:client  # Frontend tests only
npm run test:server  # Server tests only
npm run lint         # ESLint check
```

### Backend Server
```bash
npm run server:dev   # Start backend with hot reload (http://localhost:3000)
npm run server:build # Build server for production
npm run server:start # Start production server
```

### Docker
```bash
npm run docker:up    # Start all services
npm run docker:down  # Stop services
npm run docker:logs  # View logs
```

---

## 🧩 Component & Hook Guide

### Key Components

| Component | File | Purpose |
|-----------|------|---------|
| `Chat` | `src/components/chat/Chat.tsx` | Real-time messaging UI |
| `OnboardingFlow` | `src/components/onboarding/` | 4-step onboarding |
| `MediaGallery` | `src/components/gallery/MediaGallery.tsx` | Photo/video gallery |
| `Dashboard` | `src/components/dashboard/Dashboard.tsx` | Main dashboard layout |
| `PairingUI` | `src/components/pairing/` | Couple code/pairing flow |
| `AppLock` | `src/components/app-lock/PinLockScreen.tsx` | PIN protection |
| `CountdownWidget` | `src/components/widgets/CountdownWidget.tsx` | Date countdown |
| `MoodWidget` | `src/components/widgets/MoodWidget.tsx` | Mood sharing |
| `LocationView` | `src/components/location/LocationView.tsx` | Location sharing |
| `VideoCallUI` | `src/components/video/VideoCallUI.tsx` | Video call interface |
| `InstallPrompt` | `src/components/pwa/InstallPrompt.tsx` | PWA install banner |

### Key Hooks

| Hook | File | Purpose |
|------|------|---------|
| `useAuth` | `src/hooks/useAuth.tsx` | Authentication state & methods |
| `useSocket` | `src/hooks/useSocket.tsx` | Socket.IO connection & events |
| `useQueryClient` | `src/hooks/useQueryClient.ts` | React Query client |
| `useCalendarEvents` | `src/hooks/useCalendarEvents.ts` | CRUD for calendar events |
| `useDailyQuestion` | `src/hooks/useDailyQuestion.ts` | Daily question logic |
| `useReactions` | `src/hooks/useReactions.ts` | Message reactions |
| `useScheduledMessages` | `src/hooks/useScheduledMessages.ts` | Scheduled messages |
| `useVideoCall` | `src/hooks/useVideoCall.ts` | WebRTC video calls |
| `useServiceWorker` | `src/hooks/useServiceWorker.tsx` | PWA registration |

### Socket.IO Events

| Event | Direction | Purpose |
|-------|-----------|---------|
| `message:new` | Server → Client | New chat message received |
| `message:typing` | Both | Typing indicator |
| `nudge:received` | Server → Client | Nudge animation trigger |
| `location:shared` | Server → Client | Location share URL |
| `couple:updated` | Server → Client | Couple data changed |
| `video:invite` | Both | Video call invitation |

---

## 🤝 Contributing

We welcome contributions! Here's how you can help:

1. 🐛 **Report bugs** - Open an issue
2. ✨ **Suggest features** - Create a feature request
3. 💻 **Submit code** - Fix bugs or add features (fork & PR)
4. 📝 **Improve docs** - Enhance documentation

See our [Contributing Guide](docs/CONTRIBUTING.md) for detailed guidelines.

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

- 💬 **Discussions**: [GitHub Discussions](https://github.com/Bollo444/duoconnect/discussions)
- 🐛 **Issues**: [GitHub Issues](https://github.com/Bollo444/duoconnect/issues)
- 📖 **Docs**: See `docs/CLAUDE.md` for comprehensive developer reference

---

**Made with ❤️ for couples everywhere**
