/* eslint-disable @typescript-eslint/no-explicit-any */
import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createServer } from 'http';
import { randomBytes } from 'crypto';
import { Server as SocketIOServer } from 'socket.io';
import { requestTracingMiddleware } from './middleware/requestTracing.middleware';
import { rateLimit } from './middleware/rateLimit.middleware';
import logger from './logger';
import { resolveReactions } from '../data/gifCategories';
import { gifCache } from './gifCache';
import path from 'path';
import fs from 'fs';
import { AuthService, AuthContext, createAuthRouter, requireAuth, requireSameOrigin, sessionMiddleware, parseCookies, SESSION_COOKIE } from './auth';
import { ALLOWED_TABLES, createDataRouter } from './dataApi';
import { PeopleService, createPeopleRouter } from './people';
import { store } from './store';
import { PresenceService } from './presence';

const distPath = process.env.DIST_DIR
  ? path.resolve(process.env.DIST_DIR)
  : path.resolve(process.cwd(), 'dist');

/** Commit this bundle was built from (see scripts/write-version.mjs). */
const buildInfo: { sha: string; built_at: string | null } = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, 'version.json'), 'utf8'));
  } catch {
    return { sha: process.env.GIT_SHA || 'unknown', built_at: null };
  }
})();

export class App {
  public app: Application;
  public httpServer: ReturnType<typeof createServer>;
  public io: SocketIOServer;
  public auth: AuthService;
  public people: PeopleService;
  public presence = new PresenceService();
  /** userId -> socket room, so presence updates can be routed to the couple. */
  private readonly presenceRooms = new Map<string, string>();

  constructor() {
    this.app = express();
    this.httpServer = createServer(this.app);
    this.auth = new AuthService(store);
    this.people = new PeopleService(this.auth, store);
  }

  public async init(): Promise<void> {
    await store.init();
    this.app.locals.authService = this.auth;
    this.initializeMiddleware();
    this.initializeRoutes();
    await this.initializeStaticFiles();
    this.initializeSocketIO();
    this.initializeErrorHandling();
  }

  /** True when serving the built dist bundle (prod mode), false in dev. */
  private isProductionMode(): boolean {
    const hasDist = fs.existsSync(path.join(distPath, 'index.html'));
    return process.env.NODE_ENV === 'production' || (hasDist && process.env.NODE_ENV !== 'development');
  }

  /**
   * Serve the app shell with a per-request nonce.
   *
   * Cloudflare Turnstile's loader injects its own bootstrap script; under a
   * nonce-based CSP the nonce must be on the api.js tag so Turnstile propagates
   * it to everything it injects (see Cloudflare's Turnstile CSP reference).
   * `strict-dynamic` lets our own nonce'd script tags pull their dependency
   * chunks, while the host list stays as a fallback for older browsers.
   */
  private sendIndexHtml(res: Response): void {
    const indexFile = path.join(distPath, 'index.html');
    if (!fs.existsSync(indexFile)) {
      res.status(404).send('Frontend build not found');
      return;
    }
    const nonce = randomBytes(16).toString('base64');
    let html = fs.readFileSync(indexFile, 'utf8');
    html = html.replace(/<script(?![^>]*\bnonce=)/g, `nonce="${nonce}"><script`);
    // every <script ...> needs the nonce attribute INSIDE the tag
    html = html.replace(/<script(?![^>]*\bnonce=)([^>]*)>/g, `<script$1 nonce="${nonce}">`);
    const csp = [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://maps.googleapis.com https://maps.gstatic.com https://challenges.cloudflare.com`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://maps.googleapis.com https://challenges.cloudflare.com",
      "media-src 'self' blob: data: https:",
      "worker-src 'self' blob:",
      "frame-src 'self' https://challenges.cloudflare.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; ');
    res.setHeader('Content-Security-Policy', csp);
    res.setHeader('Cache-Control', 'no-cache');
    res.send(html);
  }

  private initializeMiddleware(): void {
    // Security headers with a strict-but-compatible CSP
    // (dev allows inline/eval for the Vite HMR + react-refresh preamble)
    const isProd = this.isProductionMode();

    this.app.use(helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: isProd
            ? ["'self'", 'https://maps.googleapis.com', 'https://maps.gstatic.com', 'https://challenges.cloudflare.com']
            : ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'https://maps.googleapis.com', 'https://maps.gstatic.com', 'https://challenges.cloudflare.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          connectSrc: [
            "'self'",
            'https://*.supabase.co',
            'wss://*.supabase.co',
            'https://maps.googleapis.com',
            ...(isProd ? [] : ['ws:', 'wss:']),
          ],
          mediaSrc: ["'self'", 'blob:', 'data:', 'https:'],
          workerSrc: ["'self'", 'blob:'],
          frameSrc: ["'self'", 'https://challenges.cloudflare.com'],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }));

    // Feature policy: mic/camera stay available to the app (voice messages,
    // calls), everything sensitive is denied to embeds and third parties.
    this.app.use((_req: Request, res: Response, _next: NextFunction) => {
      res.setHeader(
        'Permissions-Policy',
        'camera=(self), microphone=(self), display-capture=(self), geolocation=(self), payment=(), usb=(), interest-cohort=()',
      );
      _next();
    });

    // CORS
    this.app.use(cors({
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      credentials: true,
    }));

    // Request tracing with X-Request-ID
    this.app.use(requestTracingMiddleware());

    // Body parsing. The data API accepts local-first snapshots, which can carry
    // image data URLs; every other API stays small.
    const smallJson = express.json({ limit: '1mb' });
    const snapshotJson = express.json({ limit: '12mb' });
    const smallForm = express.urlencoded({ extended: true, limit: '1mb' });
    this.app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/db/')) {
        snapshotJson(req, res, next);
        return;
      }
      smallForm(req, res, () => smallJson(req, res, next));
    });

    // Authenticated APIs are private and must never be cached by intermediaries.
    this.app.use('/api', (_req, res, next) => {
      res.setHeader('Cache-Control', 'no-store');
      next();
    });

    // Session cookie -> req.auth for every request (cheap when absent).
    this.app.use(sessionMiddleware(this.auth));

    // CSRF defence in depth for state-changing API calls.
    this.app.use('/api', requireSameOrigin);
  }

  private async initializeStaticFiles(): Promise<void> {
    const isProduction = this.isProductionMode();

    if (isProduction) {
      logger.info('Serving static files from dist in production');
      // Never serve build artifacts, source maps, or dotfiles. The server bundle
      // is emitted to build/ (see package.json) and is not inside dist; this
      // blocklist is a second line of defence.
      this.app.use((req: Request, res: Response, next: NextFunction) => {
        let lowered: string;
        try {
          lowered = decodeURIComponent(req.path).toLowerCase();
        } catch {
          // Malformed percent-encoding used to become a 500 with a full stack
          // trace in the log — a cheap error/log-flood vector.
          res.status(400).send('Bad request');
          return;
        }
        if (
          lowered.endsWith('.map') ||
          lowered.endsWith('.cjs') ||
          lowered.endsWith('.mjs') ||
          lowered.endsWith('.ts') ||
          lowered.endsWith('.tsx') ||
          lowered.endsWith('.sql') ||
          lowered.endsWith('.log') ||
          lowered.endsWith('.env') ||
          lowered.includes('/.') ||
          lowered.includes('server.cjs')
        ) {
          res.status(404).send('Not found');
          return;
        }
        next();
      });

      // Serve only what the app actually ships. An allowlist (rather than
      // express.static over the whole directory) keeps docs, package.json,
      // lockfiles and scripts that sit next to the build out of the public site.
      const rootFiles = new Set([
        'index.html',
        'favicon.ico',
        'favicon.png',
        'icon-192.png',
        'icon-512.png',
        'icon-maskable.png',
        'icon.svg',
        'manifest.json',
        'robots.txt',
        'sw.js',
        'hero.gif',
        'hero.png',
        'placeholder.svg',
        'suppress-install-prompt.js',
      ]);

      this.app.use('/assets', express.static(path.join(distPath, 'assets'), {
        index: false,
        dotfiles: 'deny',
        maxAge: '1y',
        immutable: true,
      }));

      this.app.get(/^\/[^/]+$/, (req: Request, res: Response, next: NextFunction) => {
        const name = req.path.slice(1);
        if (!rootFiles.has(name)) {
          next();
          return;
        }
        const noStore = name === 'index.html' || name === 'sw.js';
        if (name === 'index.html') {
          this.sendIndexHtml(res);
          return;
        }
        res.sendFile(path.join(distPath, name), {
          headers: noStore
            ? { 'Cache-Control': 'no-cache' }
            : { 'Cache-Control': 'public, max-age=86400' },
        });
      });

      // SPA fallback: only extension-less navigations get the app shell; a
      // missing asset is a 404 rather than a page of HTML.
      this.app.get('*all', (req: Request, res: Response) => {
        if (path.extname(req.path)) {
          res.status(404).send('Not found');
          return;
        }
        const indexFile = path.join(distPath, 'index.html');
        if (!fs.existsSync(indexFile)) {
          res.status(404).send('Frontend build not found');
          return;
        }
        this.sendIndexHtml(res);
      });
    } else {
      logger.info('Initializing Vite middleware for development...');
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      this.app.use(vite.middlewares);
    }
  }

  private initializeRoutes(): void {
    // Authentication and per-couple data APIs.
    this.app.use('/api/auth', createAuthRouter(this.auth));
    this.app.use('/api/db', requireAuth, createDataRouter(this.auth, store));
    this.app.use('/api', createPeopleRouter(this.auth, this.people));

    // Expensive/external endpoints require a session and are rate limited per user.
    this.app.use('/api/ai', requireAuth, rateLimit({ windowMs: 60_000, max: 30, name: 'ai' }));
    this.app.use('/api/gifs', requireAuth, rateLimit({ windowMs: 60_000, max: 60, name: 'gifs' }));

    // Daily per-user AI budget, so one account cannot burn provider credits
    // all day (resets at UTC midnight; in-memory, so a restart is a fresh day).
    const aiDaily = new Map<string, { day: string; count: number }>();
    const AI_DAILY_LIMIT = 200;
    this.app.use('/api/ai', (req: Request, res: Response, next: NextFunction) => {
      const day = new Date().toISOString().slice(0, 10);
      const entry = aiDaily.get(req.auth!.user.id);
      if (!entry || entry.day !== day) {
        aiDaily.set(req.auth!.user.id, { day, count: 1 });
        return next();
      }
      entry.count += 1;
      if (entry.count > AI_DAILY_LIMIT) {
        res.setHeader('Retry-After', String(3600));
        res.status(429).json({ error: 'Daily AI limit reached. Try again tomorrow.' });
        return;
      }
      next();
    });

    /** Bounds client-controlled AI input: length caps, no silent type junk. */
    const readAiPrompt = (value: unknown, max = 2048): string | null =>
      typeof value === 'string' && value.trim().length > 0 && value.length <= max ? value : null;

    // Security contact policy for good-faith researchers.
    this.app.get('/.well-known/security.txt', (_req: Request, res: Response) => {
      const file = path.join(distPath, '.well-known', 'security.txt');
      if (fs.existsSync(file)) {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.send(fs.readFileSync(file, 'utf8'));
        return;
      }
      res.status(404).send('Not found');
    });

    // Health check endpoint
    this.app.get('/health', (req: Request, res: Response) => {
      req.logger.info('Health check requested');
      res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        requestId: req.requestId,
        version: buildInfo,
      });
    });

    // API root
    // Presence fallback: initial state for the chat header and clients whose
    // websocket is unavailable.
    this.app.get('/api/presence', requireAuth, rateLimit({ windowMs: 60_000, max: 120, name: 'presence' }), async (req: Request, res: Response, next: NextFunction) => {
      try {
        const userId = req.auth!.user.id;
        const couples = await store.read<{ user1_id: string; user2_id: string }>('couples');
        const couple = couples.find((c) => c.user1_id === userId || c.user2_id === userId);
        const partnerId = couple ? (couple.user1_id === userId ? couple.user2_id : couple.user1_id) : null;
        const state = this.presence.state(partnerId);

        let lastSeen = state.last_seen_at;
        if (!lastSeen && partnerId) {
          const profiles = await store.read<{ user_id: string; last_seen_at?: string }>('profiles');
          lastSeen = profiles.find((p) => p.user_id === partnerId)?.last_seen_at ?? null;
          this.presence.seedLastSeen(partnerId, lastSeen);
        }

        res.json({ partner_id: partnerId, online: state.online, last_seen_at: lastSeen });
      } catch (err) {
        next(err);
      }
    });

    this.app.get('/api', (req: Request, res: Response) => {
      res.json({
        message: 'DuoConnect API Server',
        version: '1.0.0',
        requestId: req.requestId,
      });
    });

    // Live GIF Search Endpoint across live GIF servers and APIs
    this.app.get('/api/gifs/search', async (req: Request, res: Response) => {
      try {
        const query = String(req.query.q || '').trim().toLowerCase();
        const limit = Math.min(Number(req.query.limit) || 12, 24);
        const cacheKey = `${query}|${limit}`;

        // Serve identical repeat queries straight from the in-memory cache:
        // no upstream fetch, no CDN probing, no latency.
        const cached = gifCache.getSearch(cacheKey);
        if (cached) {
          res.json({ ...cached, cached: true });
          return;
        }

        // 1. If KLIPY_API_KEY is available, use KLIPY API
        if (process.env.KLIPY_API_KEY) {
          try {
            const klipyApiKey = process.env.KLIPY_API_KEY;
            let klipyRes = await fetch(
              `https://api.klipy.com/api/v1/${klipyApiKey}/gifs/search?q=${encodeURIComponent(query || 'love')}&limit=${limit}`
            );
            
            if (!klipyRes.ok) {
              klipyRes = await fetch(
                `https://api.klipy.com/v2/search?q=${encodeURIComponent(query || 'love')}&key=${klipyApiKey}&limit=${limit}`
              );
            }

            if (klipyRes.ok) {
              const klipyData: any = await klipyRes.json();
              const items = klipyData?.results || klipyData?.data || klipyData?.gifs || [];
              if (Array.isArray(items) && items.length > 0) {
                const results = items.map((item: any) => ({
                  id: `klipy-${item.id || Math.random()}`,
                  title: item.title || item.name || query || 'KLIPY GIF',
                  url: item.images?.original?.url || item.url || item.gif_url || item.media?.gif?.url,
                  preview: item.images?.preview?.url || item.preview_url || item.images?.fixed_height?.url || item.url || item.gif_url,
                  tags: [query]
                })).filter((item: any) => item.url);

                if (results.length > 0) {
                  res.json({ results, source: 'klipy' });
                  return;
                }
              }
            }
          } catch (err) {
            req.logger.warn('KLIPY API fetch error:', err);
          }
        }

        // 2. If GIPHY_API_KEY is available, use Giphy Official API
        if (process.env.GIPHY_API_KEY) {
          try {
            const giphyRes = await fetch(
              `https://api.giphy.com/v1/gifs/search?api_key=${process.env.GIPHY_API_KEY}&q=${encodeURIComponent(query || 'love')}&limit=${limit}&rating=g`
            );
            if (giphyRes.ok) {
              const giphyData: any = await giphyRes.json();
              if (giphyData?.data && Array.isArray(giphyData.data) && giphyData.data.length > 0) {
                const results = giphyData.data.map((item: any) => ({
                  id: `giphy-${item.id}`,
                  title: item.title || query || 'GIF',
                  url: item.images?.downsized_medium?.url || item.images?.original?.url,
                  preview: item.images?.fixed_height?.url || item.images?.fixed_width?.url || item.images?.original?.url,
                  tags: [query]
                })).filter((item: any) => item.url);
                
                res.json({ results, source: 'giphy' });
                return;
              }
            }
          } catch (err) {
            req.logger.warn('Giphy API fetch error:', err);
          }
        }

        // 2. If TENOR_API_KEY is available, use Tenor v2 API
        if (process.env.TENOR_API_KEY) {
          try {
            const tenorRes = await fetch(
              `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(query || 'love')}&key=${process.env.TENOR_API_KEY}&limit=${limit}&media_filter=gif`
            );
            if (tenorRes.ok) {
              const tenorData: any = await tenorRes.json();
              if (tenorData?.results && Array.isArray(tenorData.results) && tenorData.results.length > 0) {
                const results = tenorData.results.map((item: any) => ({
                  id: `tenor-${item.id}`,
                  title: item.title || item.content_description || query || 'GIF',
                  url: item.media_formats?.gif?.url || item.media_formats?.mediumgif?.url,
                  preview: item.media_formats?.tinygif?.url || item.media_formats?.gif?.url,
                  tags: [query]
                })).filter((item: any) => item.url);

                res.json({ results, source: 'tenor' });
                return;
              }
            }
          } catch (err) {
            req.logger.warn('Tenor API fetch error:', err);
          }
        }

        // 3. Multi-source live GIF server search
        // Reaction mapping lives in the shared src/data/gifCategories config,
        // which the client picker also imports — categories stay in sync.
        const matchedReactions = resolveReactions(query);

        const fetchCount = Math.min(limit, 12);
        const fetchPromises = Array.from({ length: fetchCount }).map(async (_, idx) => {
          const reaction = matchedReactions[idx % matchedReactions.length];
          try {
            const response = await fetch(`https://api.otakugifs.xyz/gif?reaction=${encodeURIComponent(reaction)}`);
            if (response.ok) {
              const data: any = await response.json();
              if (data?.url) {
                return {
                  id: `live-${reaction}-${Date.now()}-${Math.random()}`,
                  title: `${reaction.toUpperCase()} GIF`,
                  url: data.url,
                  preview: data.url,
                  tags: [reaction, query]
                };
              }
            }
          } catch (e) {
            // Ignore single fetch error
          }
          return null;
        });

        const liveFetched = (await Promise.all(fetchPromises)).filter(Boolean) as any[];

        // otakugifs' API can return URLs that are dead or hang (observed with
        // love/* links stalling in the browser while the CDN is unreachable).
        // Probe each candidate before returning it so the picker never shows
        // broken tiles. Verification results are cached: URLs that already
        // passed (verifiedUrls) skip re-probing, and URLs that just failed
        // (failedUrls) are skipped until their short cooldown lets the CDN
        // recover — so a probe that passed but then failed in the browser
        // doesn't get re-offered for a few minutes.
        const verified: any[] = [];
        await Promise.all(
          liveFetched.map(async (item) => {
            // Warm URL — already probed recently, reuse without re-checking
            if (gifCache.isVerified(item.url)) {
              verified.push(item);
              return;
            }
            // Recent failure — let the CDN cool down before we try again
            if (gifCache.isFailed(item.url)) {
              return;
            }
            try {
              const controller = new AbortController();
              const timer = setTimeout(() => controller.abort(), 4000);
              const probe = await fetch(item.url, {
                method: 'GET',
                headers: { Range: 'bytes=0-0' },
                signal: controller.signal,
              });
              clearTimeout(timer);
              if (probe.ok) {
                gifCache.markVerified(item.url);
                verified.push(item);
              } else {
                gifCache.markFailed(item.url);
              }
            } catch {
              // Unreachable or timed out - remember the failure, skip the GIF
              gifCache.markFailed(item.url);
            }
          })
        );

        const payload = {
          results: verified,
          source: 'live_gif_server',
          query,
        };
        // Never cache an empty result set: it could mask a transient CDN
        // recovery, so let the next request re-probe and self-heal.
        if (verified.length > 0) {
          gifCache.setSearch(cacheKey, payload);
        }
        res.json({ ...payload, cached: false });
      } catch (err: any) {
        req.logger.error('Error in /api/gifs/search:', err);
        res.status(500).json({ error: 'Failed to search GIFs' });
      }
    });

    // AI Memory Story generator route
    this.app.post('/api/ai/memory-story', async (req: Request, res: Response, next: NextFunction) => {
      try {
        // Never trust a client-supplied couple id: the session decides.
        const coupleId = req.auth?.couple?.id;
        if (!coupleId) {
          res.status(403).json({ error: 'You must be paired to use this feature' });
          return;
        }

        let messages: any[] = [];
        let u1Name = 'Alex';
        let u2Name = 'Sam';

        try {
          const supabaseUrl = process.env.VITE_SUPABASE_URL;
          const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
          if (supabaseUrl && serviceRoleKey) {
            const { createClient } = await import('@supabase/supabase-js');
            const supabaseServer = createClient(supabaseUrl, serviceRoleKey);

            // Fetch starred messages for this couple
            const { data: fetchedMessages, error } = await supabaseServer
              .from('messages')
              .select('content, created_at, sender_id')
              .eq('couple_id', coupleId)
              .eq('is_starred', true)
              .order('created_at', { ascending: false })
              .limit(20);

            if (!error && fetchedMessages) {
              messages = fetchedMessages;
            }

            // Fetch display names
            const { data: couple } = await supabaseServer
              .from('couples')
              .select('user1_id, user2_id')
              .eq('id', coupleId)
              .single();

            if (couple) {
              const { data: p1 } = await supabaseServer.from('profiles').select('display_name').eq('user_id', couple.user1_id).single();
              const { data: p2 } = await supabaseServer.from('profiles').select('display_name').eq('user_id', couple.user2_id).single();
              if (p1?.display_name) u1Name = p1.display_name;
              if (p2?.display_name) u2Name = p2.display_name;
            }
          }
        } catch (dbErr) {
          logger.warn('Could not query Supabase for memory story, falling back to local memory simulation', { error: dbErr });
        }

        if (messages.length === 0) {
          // Provide sweet dummy messages so the AI can always generate a lovely story!
          messages = [
            { content: 'Do you remember our first date at the coffee shop?', sender_id: 'user-alex-123' },
            { content: 'Yes, and how you spilled your tea because you were nervous! ❤️', sender_id: 'user-sam-456' },
            { content: 'Hey, that was a cute accident!', sender_id: 'user-alex-123' },
            { content: 'I love you more every single day.', sender_id: 'user-sam-456' }
          ];
        }

        const { generateMemoryStory } = await import('./gemini');
        const result = await generateMemoryStory(messages, u1Name, u2Name);
        res.json(result);
      } catch (err) {
        next(err);
      }
    });

    // AI Date Planner route
    this.app.post('/api/ai/date-planner', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { vibe, budget, location, customPreferences } = req.body;
        const { generateDatePlan } = await import('./gemini');
        const result = await generateDatePlan({ vibe, budget, location, customPreferences });
        res.json(result);
      } catch (err) {
        next(err);
      }
    });

    // AI Daily Question generator route
    this.app.post('/api/ai/daily-question', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { category, mood } = req.body;
        const { generateDailyQuestion } = await import('./gemini');
        const result = await generateDailyQuestion(category || 'deep', mood || 'cozy and happy');
        res.json(result);
      } catch (err) {
        next(err);
      }
    });

    // AI Cute Pop Message route
    this.app.post('/api/ai/cute-pop-message', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { emoji, depth } = req.body;
        const { generatePopMessage } = await import('./gemini');
        const message = await generatePopMessage(emoji || '❤️', depth || 'mid');
        res.json({ message });
      } catch (err) {
        next(err);
      }
    });

    // AI Generate Image Route
    this.app.post('/api/ai/generate-image', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { prompt, options } = req.body;
        if (typeof prompt !== 'string' || prompt.trim().length === 0 || prompt.length > 4000) {
          res.status(400).json({ error: 'prompt is required (max 4000 characters)' });
          return;
        }
        const coupleId = req.auth?.couple?.id;
        if (!coupleId) {
          res.status(403).json({ error: 'You must be paired to use this feature' });
          return;
        }

        const { generateAIImage } = await import('./gemini');
        const { base64Data, mimeType } = await generateAIImage(prompt, options);

        let publicUrl = `data:${mimeType};base64,${base64Data}`;

        try {
          const supabaseUrl = process.env.VITE_SUPABASE_URL;
          const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
          if (supabaseUrl && serviceRoleKey) {
            // Upload to Supabase Storage
            const { createClient } = await import('@supabase/supabase-js');
            const supabaseServer = createClient(supabaseUrl, serviceRoleKey);

            const buffer = Buffer.from(base64Data, 'base64');
            const fileExt = mimeType.split('/')[1] || 'png';
            const fileName = `ai-generations/${coupleId}/${Date.now()}.${fileExt}`;

            const { error: uploadError } = await supabaseServer.storage
              .from('couple-media')
              .upload(fileName, buffer, {
                contentType: mimeType,
              });

            if (!uploadError) {
              const { data: urlData } = supabaseServer.storage
                .from('couple-media')
                .getPublicUrl(fileName);
              publicUrl = urlData.publicUrl;
            }
          }
        } catch (storageErr) {
          logger.warn('Could not upload generated image to Supabase storage, using base64 data URL directly', { error: storageErr });
        }

        res.json({ publicUrl });
      } catch (err) {
        next(err);
      }
    });

    // AI Generate Video Route
    this.app.post('/api/ai/generate-video', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { prompt, options } = req.body;
        const { generateAIVideo } = await import('./gemini');
        const result = await generateAIVideo(prompt, options);
        res.json(result);
      } catch (err) {
        next(err);
      }
    });

    // AI Poll Video Status Route
    this.app.post('/api/ai/video-status', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { operationName } = req.body;
        if (!operationName) {
          res.status(400).json({ error: 'operationName is required' });
          return;
        }

        const { getAIVideoStatus } = await import('./gemini');
        const result = await getAIVideoStatus(operationName);
        res.json(result);
      } catch (err) {
        next(err);
      }
    });

    // AI Video Download & Upload Route
    this.app.post('/api/ai/video-download', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { operationName } = req.body;
        if (typeof operationName !== 'string' || !/^[A-Za-z0-9/_.:-]{3,300}$/.test(operationName)) {
          res.status(400).json({ error: 'operationName is invalid' });
          return;
        }
        const coupleId = req.auth?.couple?.id;
        if (!coupleId) {
          res.status(403).json({ error: 'You must be paired to use this feature' });
          return;
        }

        const { getAIVideoStatus } = await import('./gemini');
        const { done, videoUri } = await getAIVideoStatus(operationName);

        if (!done || !videoUri) {
          res.status(400).json({ error: 'Video is not generated yet or URI is missing' });
          return;
        }

        // Only fetch the provider-generated file URI: never an arbitrary URL.
        let providerUrl: URL;
        try {
          providerUrl = new URL(videoUri);
        } catch {
          throw new HttpError(502, 'Invalid video URI returned by provider');
        }
        const providerHost = providerUrl.hostname.toLowerCase();
        const providerAllowed =
          providerUrl.protocol === 'https:' &&
          (providerHost === 'generativelanguage.googleapis.com' ||
            providerHost.endsWith('.googleapis.com') ||
            providerHost.endsWith('.googleusercontent.com'));
        if (!providerAllowed) {
          throw new HttpError(502, 'Refusing to fetch video from an unexpected host');
        }

        const response: any = await fetch(providerUrl, {
          headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY || '' },
          redirect: 'error',
        });

        if (!response.ok) {
          throw new Error(`Failed to fetch video from Gemini: ${response.statusText}`);
        }

        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

        if (supabaseUrl && serviceRoleKey) {
          const { createClient } = await import('@supabase/supabase-js');
          const supabaseServer = createClient(supabaseUrl, serviceRoleKey);
          const fileName = `ai-generations/${coupleId}/${Date.now()}.mp4`;

          const { error: uploadError } = await supabaseServer.storage
            .from('couple-media')
            .upload(fileName, buffer, {
              contentType: 'video/mp4',
            });

          if (uploadError) throw uploadError;

          const { data: urlData } = supabaseServer.storage
            .from('couple-media')
            .getPublicUrl(fileName);

          res.json({ publicUrl: urlData.publicUrl });
        } else {
          // Fallback: Return data URI if Supabase storage is not configured
          const base64Video = buffer.toString('base64');
          res.json({ publicUrl: `data:video/mp4;base64,${base64Video}` });
        }
      } catch (err) {
        next(err);
      }
    });

    // AI Grounded Ask Route
    this.app.post('/api/ai/grounded-ask', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const prompt = readAiPrompt(req.body?.prompt);
        if (!prompt) {
          res.status(400).json({ error: 'prompt is required (max 2048 characters)' });
          return;
        }

        const { generateGroundedAnswer } = await import('./gemini');
        const answer = await generateGroundedAnswer(prompt);
        res.json({ answer });
      } catch (err) {
        next(err);
      }
    });

    // AI Trivia Generate Route
    this.app.post('/api/ai/trivia-generate', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const category = readAiPrompt(req.body?.category, 200);
        const type = readAiPrompt(req.body?.type, 100);
        const countRaw = Number(req.body?.count);
        const count = Number.isFinite(countRaw) ? Math.min(Math.max(Math.floor(countRaw), 1), 50) : 5;
        if (!category || !type) {
          res.status(400).json({ error: 'category and type are required' });
          return;
        }

        const { generateAITriviaQuestions } = await import('./gemini');
        const questions = await generateAITriviaQuestions(
          category,
          type === 'open_ended' ? 'open_ended' : 'multiple_choice',
          count,
        );
        res.json({ questions });
      } catch (err) {
        next(err);
      }
    });

    // AI Trivia Evaluate Route
    this.app.post('/api/ai/trivia-evaluate', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const question = readAiPrompt(req.body?.question, 2048);
        const actualAnswer = readAiPrompt(req.body?.actualAnswer, 2048);
        const guessAnswer = readAiPrompt(req.body?.guessAnswer, 2048);
        if (!question || !actualAnswer || !guessAnswer) {
          res.status(400).json({ error: 'question, actualAnswer, and guessAnswer are required (max 2048 chars each)' });
          return;
        }

        const { evaluateAITriviaGuess } = await import('./gemini');
        const evaluation = await evaluateAITriviaGuess(question, actualAnswer, guessAnswer);
        res.json({ evaluation });
      } catch (err) {
        next(err);
      }
    });

    // Unknown API routes are not SPA routes. Keep this last so every API route
    // above stays reachable.
    this.app.use('/api', (_req: Request, res: Response) => {
      res.status(404).json({ error: 'Not found' });
    });
  }

  private initializeSocketIO(): void {
    const corsOrigin = process.env.SOCKET_CORS_ORIGIN || process.env.CLIENT_URL || 'http://localhost:5173';

    const allowedOrigins = new Set<string>([
      corsOrigin,
      // Public Cloudflare Zero Trust hostname for the live tunnel deployment.
      'https://duo2.decouvertquatrieme.online',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:3200',
      'http://127.0.0.1:3200',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ]);

    this.io = new SocketIOServer(this.httpServer, {
      cors: {
        origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
          if (!origin || allowedOrigins.has(origin)) {
            callback(null, true);
          } else {
            callback(new Error('Origin not allowed by CORS'));
          }
        },
        methods: ['GET', 'POST'],
        credentials: true,
      },
      transports: ['websocket'],
      pingTimeout: 20000,
      pingInterval: 25000,
    });

    // Sockets authenticate with the same httpOnly session cookie as the API.
    this.app.locals.socketIO = this.io;
    // Bound concurrent sockets per user (a logged-in account is otherwise
    // able to open unlimited websocket connections).
    const MAX_SOCKETS_PER_USER = 10;
    const userSocketCount = new Map<string, number>();
    this.io.use(async (socket, next) => {
      try {
        const cookies = parseCookies(socket.handshake.headers.cookie);
        const ctx = await this.auth.resolveSession(cookies[SESSION_COOKIE]);
        if (!ctx) {
          next(new Error('Unauthorized'));
          return;
        }
        const count = userSocketCount.get(ctx.user.id) ?? 0;
        if (count >= MAX_SOCKETS_PER_USER) {
          next(new Error('Too many connections'));
          return;
        }
        userSocketCount.set(ctx.user.id, count + 1);
        socket.data.auth = ctx;
        socket.on('disconnect', () => {
          const c = userSocketCount.get(ctx.user.id) ?? 1;
          if (c <= 1) userSocketCount.delete(ctx.user.id);
          else userSocketCount.set(ctx.user.id, c - 1);
        });
        next();
      } catch (err) {
        logger.warn(`Socket authentication failed: ${(err as Error).message}`);
        next(new Error('Unauthorized'));
      }
    });

    // Presence: online while at least one authenticated socket exists. Updates
    // are pushed to the couple room and stored as last_seen_at on disconnect.
    this.presence.onChange = (userId, state) => {
      const room = this.presenceRooms.get(userId);
      if (room) this.io.to(room).emit('presence:update', { user_id: userId, ...state });
    };

    this.io.on('connection', (socket) => {
      const ctx = socket.data.auth as AuthContext;
      // Room membership is derived from the session; clients cannot choose it.
      const room = ctx.couple ? `couple:${ctx.couple.id}` : `user:${ctx.user.id}`;
      void socket.join(room);

      const partnerId = ctx.couple
        ? ctx.couple.user1_id === ctx.user.id
          ? ctx.couple.user2_id
          : ctx.couple.user1_id
        : null;
      if (ctx.couple) this.presenceRooms.set(ctx.user.id, room);
      this.presence.connect(ctx.user.id, socket.id);
      if (partnerId) {
        socket.emit('presence:update', { user_id: partnerId, ...this.presence.state(partnerId) });
      }

      logger.info(`Socket connected: ${socket.id}`, {
        metadata: { socketId: socket.id, room, userId: ctx.user.id },
      });

      const budget = new Map<string, { count: number; resetAt: number }>();
      const allow = (event: string, max: number, windowMs = 60_000): boolean => {
        const now = Date.now();
        const entry = budget.get(event);
        if (!entry || entry.resetAt <= now) {
          budget.set(event, { count: 1, resetAt: now + windowMs });
          return true;
        }
        entry.count += 1;
        return entry.count <= max;
      };

      const isString = (value: unknown, max = 256): value is string =>
        typeof value === 'string' && value.length > 0 && value.length <= max;

      // Kept for client compatibility: clients may ask to join, the server
      // simply re-joins the session's own room.
      socket.on('join-room', () => {
        void socket.join(room);
      });

      socket.on('leave-room', () => {
        // Leaving would silently detach a client from its own couple; ignore.
      });

      socket.on('db-update', (payload: { table?: unknown; type?: unknown; data?: unknown }) => {
        if (!allow('db-update', 120)) return;
        if (!payload || !isString(payload.table) || !ALLOWED_TABLES.includes(payload.table)) return;
        if (payload.type !== 'INSERT' && payload.type !== 'UPDATE' && payload.type !== 'DELETE') return;
        if (!Array.isArray(payload.data) || payload.data.length > 200) return;
        // Receiving clients apply relayed rows to their local cache, so never
        // relay rows the emitting session cannot prove ownership of. Rows are
        // also size-bounded so one socket cannot pump megabytes to its partner.
        let bytes = 0;
        for (const row of payload.data) {
          if (!row || typeof row !== 'object') return;
          const rec = row as Record<string, unknown>;
          const owned =
            payload.table === 'couples'
              ? rec.id === ctx.couple?.id
              : payload.table === 'profiles' || payload.table === 'push_subscriptions'
                ? rec.user_id === ctx.user.id
                : ctx.couple
                  ? rec.couple_id === ctx.couple.id
                  : rec.user_id === ctx.user.id;
          if (!owned) return;
          bytes += JSON.stringify(rec).length;
          if (bytes > 256 * 1024) return;
        }
        socket.to(room).emit('db-update', { table: payload.table, type: payload.type, data: payload.data });
      });

      socket.on('broadcast', (payload: { channelName?: unknown; event?: unknown; payload?: unknown }) => {
        if (!allow('broadcast', 60)) return;
        if (!payload || !isString(payload.channelName, 64) || !/^[A-Za-z0-9:_-]+$/.test(payload.channelName)) return;
        if (!isString(payload.event, 64)) return;
        socket.to(room).emit('broadcast', {
          channelName: payload.channelName,
          event: payload.event,
          payload: payload.payload,
        });
      });

      // Real-time emoji pop synchronization (identity comes from the session).
      socket.on('emoji-pop', (data: Record<string, unknown>) => {
        if (!allow('emoji-pop', 120) || !data) return;
        socket.to(room).emit('emoji-pop', {
          ...data,
          userId: ctx.user.id,
          coupleId: ctx.couple?.id ?? null,
        });
      });

      socket.on('emoji-pop-reset', () => {
        if (!allow('emoji-pop-reset', 30)) return;
        socket.to(room).emit('emoji-pop-reset', { coupleId: ctx.couple?.id ?? null });
      });

      // Push notifications: the caller can only notify their own partner, and
      // the notification text is bounded. No client-supplied ids are trusted.
      socket.on('notify:message', async (data: { preview?: unknown }) => {
        if (!allow('notify', 10)) return;
        const coupleId = ctx.couple?.id;
        if (!coupleId) return;
        const preview = typeof data?.preview === 'string' ? data.preview.slice(0, 120) : 'New message';
        try {
          const { notifyPartnerOfNewMessage } = await import('./notifications');
          const senderName = ctx.profile?.display_name || ctx.profile?.username || 'Your partner';
          await notifyPartnerOfNewMessage(coupleId, ctx.user.id, senderName, preview);
        } catch (err) {
          logger.error(`Failed to send push notification: ${(err as Error).message}`);
        }
      });

      socket.on('notify:nudge', async () => {
        if (!allow('notify', 10)) return;
        const coupleId = ctx.couple?.id;
        if (!coupleId) return;
        try {
          const { notifyPartnerOfNudge } = await import('./notifications');
          await notifyPartnerOfNudge(coupleId, ctx.user.id);
        } catch (err) {
          logger.error(`Failed to send nudge push: ${(err as Error).message}`);
        }
      });

      socket.on('ai-memory-summary', async () => {
        if (!allow('ai-memory-summary', 5)) return;
        const coupleId = ctx.couple?.id;
        if (!coupleId) {
          socket.emit('ai-error', { error: 'Pair with your partner first.' });
          return;
        }
        try {
          logger.info(`AI Memory Summary requested for couple: ${coupleId}`);
          socket.emit('ai-thinking', { type: 'memory-summary' });

          let messages: any[] = [];
          let u1Name = 'Partner 1';
          let u2Name = 'Partner 2';

          const supabaseUrl = process.env.VITE_SUPABASE_URL;
          const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

          if (supabaseUrl && serviceRoleKey && supabaseUrl.startsWith('http')) {
            try {
              const { createClient } = await import('@supabase/supabase-js');
              const supabaseServer = createClient(supabaseUrl, serviceRoleKey);

              const { data: fetchedMessages, error } = await supabaseServer
                .from('messages')
                .select('content, created_at, sender_id')
                .eq('couple_id', coupleId)
                .eq('is_starred', true)
                .order('created_at', { ascending: false })
                .limit(15);

              if (!error && fetchedMessages) messages = fetchedMessages;

              const { data: couple } = await supabaseServer
                .from('couples')
                .select('user1_id, user2_id')
                .eq('id', coupleId)
                .single();

              if (couple) {
                const { data: p1 } = await supabaseServer.from('profiles').select('display_name').eq('user_id', couple.user1_id).single();
                const { data: p2 } = await supabaseServer.from('profiles').select('display_name').eq('user_id', couple.user2_id).single();
                if (p1?.display_name) u1Name = p1.display_name;
                if (p2?.display_name) u2Name = p2.display_name;
              }
            } catch (dbErr) {
              logger.warn('Could not query Supabase in socket handler, falling back to local memory simulation', dbErr);
            }
          }

          if (messages.length === 0) {
            messages = [
              { content: 'Do you remember our first date at the coffee shop?', sender_id: 'user1', created_at: new Date().toISOString() },
              { content: 'Yes, and how you spilled your tea because you were nervous!', sender_id: 'user2', created_at: new Date().toISOString() },
              { content: 'Hey, that was a cute accident!', sender_id: 'user1', created_at: new Date().toISOString() },
              { content: 'I love you more every single day.', sender_id: 'user2', created_at: new Date().toISOString() },
            ];
          }

          const { generateMemoryStory } = await import('./gemini');
          const result = await generateMemoryStory(messages, u1Name, u2Name);

          socket.emit('ai-complete', {
            type: 'memory-summary',
            result: { summary: result.story, highlights: [result.title] },
          });
        } catch (err) {
          logger.error('Error in ai-memory-summary socket handler:', err);
          socket.emit('ai-error', { error: 'Failed to generate memories recap.' });
        }
      });

      socket.on('disconnect', () => {
        logger.info(`Socket disconnected: ${socket.id}`);
        this.presence.disconnect(ctx.user.id, socket.id, (userId, lastSeen) => {
          void store.mutate('profiles', (rows) => ({
            rows: rows.map((row: Record<string, any>) =>
              row.user_id === userId ? { ...row, last_seen_at: lastSeen } : row,
            ),
            result: null,
          }));
        });
      });
    });
  }

  private initializeErrorHandling(): void {
    // Error handler
    this.app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
      const isHttpError = err instanceof HttpError;
      req.logger.error(`Unhandled error: ${err.message}`, {
        metadata: {
          stack: err.stack,
          name: err.name,
        },
      });

      res.status(isHttpError ? err.statusCode : 500).json({
        error: isHttpError ? err.name : 'InternalServerError',
        message: isHttpError ? err.message : 'Internal server error',
        requestId: req.requestId,
      });
    });
  }

  public getSocketIO(): SocketIOServer {
    return this.io;
  }
}

// Custom HTTP Error class
export class HttpError extends Error {
  statusCode: number;
  
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'HttpError';
  }
}
