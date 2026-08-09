import { createClient, RedisClientType } from 'redis';
import logger from './logger';

let redisClient: RedisClientType | null = null;

export async function initializeRedis(): Promise<void> {
  const redisHost = process.env.REDIS_HOST;
  const redisUrl = process.env.REDIS_URL;

  // If Redis is not explicitly configured, fall back to memory-only mode cleanly
  if (!redisHost && !redisUrl) {
    logger.info('No REDIS_HOST or REDIS_URL configured, operating in memory-only mode');
    return;
  }

  const host = redisHost || 'localhost';
  const redisPort = process.env.REDIS_PORT || '6379';
  const redisPassword = process.env.REDIS_PASSWORD;

  try {
    const clientOptions: { 
      url?: string;
      socket?: { 
        host: string; 
        port: number; 
        reconnectStrategy: (retries: number) => number | Error;
      }; 
      password?: string; 
    } = redisUrl ? { url: redisUrl } : {
      socket: {
        host: host,
        port: parseInt(redisPort, 10),
        reconnectStrategy: (retries) => {
          if (retries > 2) {
            return new Error('Redis connection attempts exceeded');
          }
          return 500;
        },
      },
    };

    if (redisPassword) {
      clientOptions.password = redisPassword;
    }

    let hasConnectedOnce = false;

    redisClient = createClient(clientOptions);

    redisClient.on('error', (err) => {
      if (redisClient) {
        if (!hasConnectedOnce) {
          logger.debug('Redis Client Connection Error (Falling back to memory mode)', {
            metadata: { error: err.message },
          });
        } else {
          logger.error('Redis Client Error', {
            metadata: { error: err.message },
          });
        }
      }
    });

    redisClient.on('connect', () => {
      hasConnectedOnce = true;
      logger.info('Redis client connected');
    });

    redisClient.on('reconnecting', () => {
      logger.info('Redis client reconnecting');
    });

    await redisClient.connect();
    logger.info('Redis connection established', {
      metadata: { host: redisHost, port: redisPort },
    });
  } catch (error) {
    logger.warn('Failed to connect to Redis, falling back to memory-only mode', {
      metadata: { 
        error: error instanceof Error ? error.message : error,
        host: redisHost,
        port: redisPort,
      },
    });
    if (redisClient) {
      try {
        await redisClient.disconnect();
      } catch (disconnectError) {
        // ignore
      }
      redisClient = null;
    }
  }
}

export function getRedisClient(): RedisClientType | null {
  return redisClient;
}

export async function closeRedis(): Promise<void> {
  if (redisClient && redisClient.isOpen) {
    await redisClient.quit();
    logger.info('Redis connection closed');
    redisClient = null;
  }
}
