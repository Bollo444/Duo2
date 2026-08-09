import dotenv from 'dotenv';
dotenv.config();

import { App } from './app';
import logger from './logger';
import { initializeRedis } from './redis';
import { startAIWorker } from './workers/ai.worker';

const PORT = 3000;
const HOST = process.env.HOST || '0.0.0.0';

async function bootstrap() {
  try {
    // Initialize Redis
    await initializeRedis();
    logger.info('Redis initialized successfully');

    // Create application instance
    const app = new App();
    await app.init();

    // Start AI worker (if enabled)
    if (process.env.AI_WORKER_ENABLED !== 'false') {
      await startAIWorker(app.getSocketIO());
      logger.info('AI worker started');
    }

    // Start HTTP server
    app.httpServer.listen(PORT, HOST, () => {
      logger.info(`🚀 Server is running on http://${HOST}:${PORT}`, {
        metadata: {
          environment: process.env.NODE_ENV || 'development',
          port: PORT,
          host: HOST,
        },
      });
    });

    // Graceful shutdown
    const gracefulShutdown = async (signal: string) => {
      logger.info(`Received ${signal}. Starting graceful shutdown...`);

      // Close HTTP server
      app.httpServer.close(async () => {
        logger.info('HTTP server closed');
        
        // Close Socket.IO connections
        app.io.close(() => {
          logger.info('Socket.IO connections closed');
        });

        // Close Redis connection
        await closeRedis();
        
        logger.info('Graceful shutdown completed');
        process.exit(0);
      });

      // Force shutdown after timeout
      setTimeout(() => {
        logger.error('Forced shutdown due to timeout');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  } catch (error) {
    logger.error('Failed to start server', {
      metadata: { error: error instanceof Error ? error.message : error },
    });
    process.exit(1);
  }
}

async function closeRedis(): Promise<void> {
  // Redis cleanup will be handled by the redis module
}

// Start the server
bootstrap();
