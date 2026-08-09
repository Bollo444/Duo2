import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { createRequestLogger, Logger } from '../logger';

// Custom request interface with tracing properties
interface TracingRequest extends Request {
  requestId: string;
  logger: Logger;
  startTime: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any; // Allow additional Express Request properties
}

/**
 * Request Tracing Middleware
 *
 * - Assigns a unique X-Request-ID to each request
 * - Creates a child logger with the request ID
 * - Logs request arrival and completion with duration
 */
export function requestTracingMiddleware() {
  return (req: TracingRequest, res: Response, next: NextFunction) => {
    // Generate or extract request ID
    const requestId = req.headers['x-request-id']?.toString() || uuidv4();

    // Attach to request object
    req.requestId = requestId;
    req.startTime = Date.now();

    // Create request-specific logger
    req.logger = createRequestLogger(requestId);

    // Set response header for client tracing
    res.setHeader('X-Request-ID', requestId);

    // Log request arrival
    req.logger.info(`${req.method} ${req.originalUrl} - Request received`);

    // Log response completion
    res.on('finish', () => {
      const duration = Date.now() - req.startTime;
      const status = res.statusCode;
      const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';

      req.logger[level](`${req.method} ${req.originalUrl} - ${status} ${statusText(status)} - ${duration}ms`, {
        metadata: {
          method: req.method,
          url: req.originalUrl,
          status,
          duration,
          userAgent: req.get('user-agent'),
          ip: req.ip,
        },
      });
    });

    next();
  };
}

function statusText(status: number): string {
  if (status >= 500) return 'Server Error';
  if (status >= 400) return 'Client Error';
  if (status >= 300) return 'Redirect';
  if (status >= 200) return 'Success';
  return 'Information';
}
