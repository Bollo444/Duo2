# Changelog

All notable changes to DuoConnect are documented here. The format follows
[Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/).

The project does not publish semantic version numbers yet, so entries are
grouped by the date the work landed on `main`. The one tagged artifact,
[`android-latest`](https://github.com/Bollo444/Duo2/releases/tag/android-latest),
is a rolling pre-release: the git tag stays on its first build, while the
attached APK is rebuilt from `main` on every Android-affecting push.

## [Unreleased]

Nothing yet.

## [2026-11-28]

### Added
- `scripts/scanner-watchdog.mjs` counts scanner requests per IP from Cloudflare
  analytics and bans offenders permanently through the account IP list
  `duo_scanner_ips`, enforced by a WAF rule at position 1. A ban trips at 3
  distinct host+path or 10 hits on a single path, keyed on path diversity
  rather than status codes because the SPA fallback answers 200 for every
  path. `replay <csv>` reproduces a decision from an exported log with no
  token and no writes.
- `.env.example` documents `CF_API_TOKEN`, `CF_ACCOUNT_ID` and `CF_ZONE_ID`
  for the watchdog.

### Build
- `mise.toml` sets `SHARP_IGNORE_GLOBAL_LIBVIPS=1` for this project so
  `npm install` uses sharp's prebuilt binary on machines with a system libvips.

## [2026-11-18]

### Added
- Cloudflare Turnstile on signup and login, verified server-side with action
  and hostname checks that fail closed. Enforced only when
  `TURNSTILE_SECRET_KEY` is configured.
- Nonce-based CSP with `strict-dynamic` for the app shell; the nonce is
  generated per request and propagated by the Turnstile loader.
- Session manager: sessions record the sign-in user agent, with endpoints to
  list sessions, sign out one device, and sign out everywhere. Every path
  revokes the user's live sockets.
- Storage quotas: 5,000 rows per table per couple and a 16MB per-table-file
  cap (413). Reads accept `?ids=` and `?limit`; writes return only the rows
  they touched.
- Brute-force protection: per-account lockout after 5 failures, doubling to
  24h and keyed by email hash so IP rotation does not help; a memoized timing
  equalizer; and a denylist of common and repeated-character passwords.
- Per-user websocket cap of 10 concurrent sockets.
- AI limits: 2,048-character prompts, at most 50 trivia items, and 200 calls
  per user per day.
- `/.well-known/security.txt` and a `Permissions-Policy` header.
- Dependabot for npm and GitHub Actions, weekly.

### Changed
- Production log level defaults to `warn`; `LOG_LEVEL=info` restores verbose
  logging.
- Build-only packages moved to `devDependencies` so the shipped dependency
  tree is the one that is audited.
- Admin is granted only by `ADMIN_EMAIL` match; the first signup on a fresh
  install is no longer admin automatically.
- Rate-limit buckets are namespaced per endpoint, so database reads no longer
  consume the AI or GIF budget.
- Unpair purges all couple-scoped rows instead of orphaning them; one profile
  row per account; partner search no longer returns `couple_code`.
- End-to-end encryption is presented as opt-in.

### Fixed
- The Turnstile widget rendered inside the forgot-password branch, so the main
  login and signup form never showed it and every login failed the bot check.
- Siteverify skips the action check only when Cloudflare reports a testing key.
- Stray nonce text no longer renders above the app shell.
- Malformed percent-encoding in a URL returns 400 instead of a 500 with a
  stack trace in the log.

### Security
- Socket relay integrity: rows are relayed only for sessions that can prove
  ownership of them, batches are size-bounded, and receivers verify relayed
  rows against `GET /api/db/:table?ids=` before applying them, so a peer
  cannot conjure or spoof rows into the partner's app.

### CI
- The dependency audit gates the production tree; dev-toolchain advisories are
  reported but do not block.

## [2026-11-15]

### Added
- `/health` reports the commit and build time the running binary came from
  (`{version:{sha,built_at}}`), so a deployment can be checked against `main`
  instead of by matching asset hashes.

### Documentation
- How to install and rebuild the Android app.

## [2026-11-14]

### Added
- Capacitor Android shell that loads the production origin, plus an APK built
  in GitHub Actions and published to the `android-latest` pre-release.
- Server-authoritative presence: online status and last seen.
- Server sessions replacing mock auth and the unauthenticated data API.

### Fixed
- Pairing with 8-character codes now lands in the app after accepting a
  request, instead of the onboarding success screen.
- Static serving uses an allowlist of app files rather than the whole build
  directory.

### CI
- The Android job uses the runner's preinstalled SDK and regenerates Capacitor
  plugin scaffolding with `cap sync`.
- Security workflow enabled on GitHub Actions; Node 24 and the engines field
  aligned with the test toolchain.

## [2026-08-09]

### Added
- Cosmic UI overhaul, with an animated README preview.
- Cloudflare public app URL documented.

### Changed
- Removed the intrusive install prompt card and suppressed the native PWA
  install inquiry.

### Initial
- Project scaffold, configuration, and documentation.
