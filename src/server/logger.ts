import winston from 'winston';

const { combine, timestamp, printf, colorize, errors } = winston.format;

// Custom format for production (JSON)
const jsonFormat = printf(({ level, message, timestamp, requestId, service, metadata, stack }) => {
  const logEntry: Record<string, unknown> = {
    level,
    message,
    timestamp,
    service: service || 'duoconnect-server',
  };

  if (requestId) {
    logEntry.requestId = requestId;
  }

  if (metadata && Object.keys(metadata).length > 0) {
    logEntry.metadata = metadata;
  }

  if (stack) {
    logEntry.stack = stack;
  }

  return JSON.stringify(logEntry);
});

// Custom format for development (readable)
const devFormat = printf(({ level, message, timestamp, requestId, service, metadata, stack }) => {
  const requestIdStr = requestId ? `[${requestId}] ` : '';
  const serviceStr = service ? `[${service}] ` : '';
  const metadataStr = metadata && Object.keys(metadata).length > 0 
    ? ` ${JSON.stringify(metadata)}` 
    : '';
  const stackStr = stack ? `\n${stack}` : '';
  
  return `${timestamp} ${level}: ${serviceStr}${requestIdStr}${message}${metadataStr}${stackStr}`;
});

// Create the logger instance
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: combine(
    errors({ stack: true }),
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
    winston.format.metadata({ fillExcept: ['message', 'level', 'timestamp', 'requestId'] })
  ),
  transports: [
    new winston.transports.Console({
      format: combine(
        process.env.NODE_ENV === 'production' 
          ? jsonFormat 
          : combine(colorize(), devFormat)
      ),
    }),
  ],
  defaultMeta: { service: 'duoconnect-server' },
});

// Add child logger method for creating request-specific loggers
export const createRequestLogger = (requestId: string) => {
  return logger.child({ requestId });
};

// Export types
export type Logger = winston.Logger;
export type LogLevel = 'error' | 'warn' | 'info' | 'http' | 'verbose' | 'debug' | 'silly';

export default logger;
