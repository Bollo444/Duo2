/* eslint-disable @typescript-eslint/no-explicit-any */
import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { requestTracingMiddleware } from './middleware/requestTracing.middleware';
import { rateLimit } from './middleware/rateLimit.middleware';
import logger from './logger';
import { resolveReactions } from '../data/gifCategories';
import { gifCache } from './gifCache';
import path from 'path';
import fs from 'fs';

const distPath = path.resolve(process.cwd(), 'dist');

export class App {
  public app: Application;
  public httpServer: ReturnType<typeof createServer>;
  public io: SocketIOServer;

  constructor() {
    this.app = express();
    this.httpServer = createServer(this.app);
  }

  public async init(): Promise<void> {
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
            ? ["'self'", 'https://maps.googleapis.com', 'https://maps.gstatic.com']
            : ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'https://maps.googleapis.com', 'https://maps.gstatic.com'],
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
          frameSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }));

    // CORS
    this.app.use(cors({
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      credentials: true,
    }));

    // Request tracing with X-Request-ID
    this.app.use(requestTracingMiddleware());

    // Body parsing
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  }

  private async initializeStaticFiles(): Promise<void> {
    const isProduction = this.isProductionMode();

    if (isProduction) {
      logger.info('Serving static files from dist in production');
      // Serve Vite-built frontend
      this.app.use(express.static(distPath, {
        maxAge: '1d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.js') || filePath.endsWith('.css')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }));

      // SPA fallback - serve index.html for non-API routes
      this.app.get('*all', (req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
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
    // Rate limiting: protect external-API and DB-write endpoints from abuse.
    // Auth is handled client-side by Supabase, so these are the server attack surface.
    this.app.use('/api/ai', rateLimit({ windowMs: 60_000, max: 30 }));
    this.app.use('/api/gifs', rateLimit({ windowMs: 60_000, max: 60 }));

    // Health check endpoint
    this.app.get('/health', (req: Request, res: Response) => {
      req.logger.info('Health check requested');
      res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        requestId: req.requestId,
      });
    });

    // API root
    this.app.get('/api', (req: Request, res: Response) => {
      res.json({
        message: 'DuoConnect API Server',
        version: '1.0.0',
        requestId: req.requestId,
      });
    });

    // Simple backend file-based JSON DB storage to share state between partners!
    this.app.get('/api/db/:table', (req: Request, res: Response) => {
      const table = req.params.table;
      const dbPath = path.join(process.cwd(), 'src/server/db_storage');
      if (!fs.existsSync(dbPath)) {
        fs.mkdirSync(dbPath, { recursive: true });
      }
      const filePath = path.join(dbPath, `${table}.json`);
      if (fs.existsSync(filePath)) {
        try {
          const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
          res.json({ data, error: null });
          return;
        } catch (e) {
          req.logger.error(`Error reading ${table} db file:`, e);
        }
      }
      
      // Let the client know the table doesn't exist yet so it can seed it
      res.json({ not_found: true, data: [] });
    });

    this.app.post('/api/db/:table', rateLimit({ windowMs: 60_000, max: 120 }), (req: Request, res: Response) => {
      const table = req.params.table;
      const { data } = req.body;
      const dbPath = path.join(process.cwd(), 'src/server/db_storage');
      if (!fs.existsSync(dbPath)) {
        fs.mkdirSync(dbPath, { recursive: true });
      }
      const filePath = path.join(dbPath, `${table}.json`);
      try {
        fs.writeFileSync(filePath, JSON.stringify(data || [], null, 2), 'utf-8');
        res.json({ success: true });
      } catch (e) {
        req.logger.error(`Error writing ${table} db file:`, e);
        res.status(500).json({ error: 'Failed to write to database' });
      }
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
              const klipyData = await klipyRes.json();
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
              const giphyData = await giphyRes.json();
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
              const tenorData = await tenorRes.json();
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
              const data = await response.json();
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
        const { coupleId } = req.body;
        if (!coupleId) {
          res.status(400).json({ error: 'coupleId is required' });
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
        const { prompt, coupleId, options } = req.body;
        if (!prompt) {
          res.status(400).json({ error: 'prompt is required' });
          return;
        }
        if (!coupleId) {
          res.status(400).json({ error: 'coupleId is required' });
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
        const { operationName, coupleId } = req.body;
        if (!operationName) {
          res.status(400).json({ error: 'operationName is required' });
          return;
        }
        if (!coupleId) {
          res.status(400).json({ error: 'coupleId is required' });
          return;
        }

        const { getAIVideoStatus } = await import('./gemini');
        const { done, videoUri } = await getAIVideoStatus(operationName);

        if (!done || !videoUri) {
          res.status(400).json({ error: 'Video is not generated yet or URI is missing' });
          return;
        }

        const response = await fetch(videoUri, {
          headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY || '' },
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
        const { prompt } = req.body;
        if (!prompt) {
          res.status(400).json({ error: 'prompt is required' });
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
        const { category, type, count } = req.body;
        if (!category || !type) {
          res.status(400).json({ error: 'category and type are required' });
          return;
        }

        const { generateAITriviaQuestions } = await import('./gemini');
        const questions = await generateAITriviaQuestions(category, type, count || 5);
        res.json({ questions });
      } catch (err) {
        next(err);
      }
    });

    // AI Trivia Evaluate Route
    this.app.post('/api/ai/trivia-evaluate', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { question, actualAnswer, guessAnswer } = req.body;
        if (!question || !actualAnswer || !guessAnswer) {
          res.status(400).json({ error: 'question, actualAnswer, and guessAnswer are required' });
          return;
        }

        const { evaluateAITriviaGuess } = await import('./gemini');
        const evaluation = await evaluateAITriviaGuess(question, actualAnswer, guessAnswer);
        res.json({ evaluation });
      } catch (err) {
        next(err);
      }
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
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ]);

    this.io = new SocketIOServer(this.httpServer, {
      cors: {
        origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
          // Allow same-origin (no Origin header, e.g. curl / native clients) and known dev origins
          if (!origin || allowedOrigins.has(origin)) {
            callback(null, true);
          } else {
            callback(new Error('Origin not allowed by CORS'));
          }
        },
        methods: ['GET', 'POST'],
        credentials: true,
      },
      // WebSocket-only: eliminates polling fallback attack surface
      transports: ['websocket'],
      pingTimeout: 20000,
      pingInterval: 25000,
    });

    this.io.on('connection', (socket) => {
      logger.info(`Socket connected: ${socket.id}`, {
        metadata: {
          socketId: socket.id,
          ip: socket.handshake.address,
        },
      });

      // Join room for real-time updates
      socket.on('join-room', (roomId: string) => {
        socket.join(roomId);
        logger.info(`Socket ${socket.id} joined room: ${roomId}`);
        socket.to(roomId).emit('user-joined', { socketId: socket.id, roomId });
      });

      // Leave room
      socket.on('leave-room', (roomId: string) => {
        socket.leave(roomId);
        logger.info(`Socket ${socket.id} left room: ${roomId}`);
        socket.to(roomId).emit('user-left', { socketId: socket.id, roomId });
      });

      // Handle AI Memory Summary requested from chat
      socket.on('ai-memory-summary', async (coupleId: string) => {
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

              if (!error && fetchedMessages) {
                messages = fetchedMessages;
              }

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
              { content: 'Yes, and how you spilled your tea because you were nervous! ❤️', sender_id: 'user2', created_at: new Date().toISOString() },
              { content: 'Hey, that was a cute accident!', sender_id: 'user1', created_at: new Date().toISOString() },
              { content: 'I love you more every single day.', sender_id: 'user2', created_at: new Date().toISOString() }
            ];
          }

          const { generateMemoryStory } = await import('./gemini');
          const result = await generateMemoryStory(messages, u1Name, u2Name);

          socket.emit('ai-complete', {
            type: 'memory-summary',
            result: {
              summary: result.story,
              highlights: [result.title],
            },
          });
        } catch (err) {
          logger.error('Error in ai-memory-summary socket handler:', err);
          socket.emit('ai-error', { error: 'Failed to generate memories recap.' });
        }
      });

      // Push notification: new message
      socket.on('notify:message', async (data: { coupleId: string; senderId: string; senderName: string; preview: string }) => {
        try {
          const { notifyPartnerOfNewMessage } = await import('./notifications');
          await notifyPartnerOfNewMessage(data.coupleId, data.senderId, data.senderName, data.preview);
        } catch (err) {
          logger.error(`Failed to send push notification: ${err instanceof Error ? err.message : err}`);
        }
      });

      // Push notification: nudge
      socket.on('notify:nudge', async (data: { coupleId: string; senderId: string }) => {
        try {
          const { notifyPartnerOfNudge } = await import('./notifications');
          await notifyPartnerOfNudge(data.coupleId, data.senderId);
        } catch (err) {
          logger.error(`Failed to send nudge push: ${err instanceof Error ? err.message : err}`);
        }
      });

      // Real-time emoji pop synchronization
      socket.on('emoji-pop', (data: { coupleId: string; userId: string; userPops: number; emoji?: string; xRatio?: number; yRatio?: number; x?: number; y?: number }) => {
        if (data && data.coupleId) {
          socket.to(data.coupleId).emit('emoji-pop', data);
        }
      });

      socket.on('emoji-pop-reset', (data: { coupleId: string }) => {
        if (data && data.coupleId) {
          socket.to(data.coupleId).emit('emoji-pop-reset', data);
        }
      });

      // Handle disconnection
      socket.on('disconnect', () => {
        logger.info(`Socket disconnected: ${socket.id}`);
      });
    });
  }

  private initializeErrorHandling(): void {
    // Error handler
    this.app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
      req.logger.error(`Unhandled error: ${err.message}`, {
        metadata: {
          stack: err.stack,
          name: err.name,
        },
      });

      res.status(err instanceof HttpError ? err.statusCode : 500).json({
        error: err instanceof HttpError ? err.name : 'InternalServerError',
        message: err.message,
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
