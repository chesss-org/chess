import { Injectable } from '@nestjs/common';
import * as winston from 'winston';

const { combine, timestamp, json, colorize, printf, errors } = winston.format;

const pretty = combine(
  timestamp(),
  colorize(),
  printf((info) => {
    const { timestamp, level, message, context, stack } = info as Record<
      string,
      string
    >;
    return `${timestamp} [${context}] ${level}: ${message}${
      stack ? `\n${stack}` : ''
    }`;
  }),
);

const structured = combine(errors({ stack: true }), timestamp(), json());

@Injectable()
export class LoggerService {
  private readonly logger: winston.Logger;

  constructor() {
    this.logger = winston.createLogger({
      level: process.env.LOG_LEVEL ?? 'info',
      defaultMeta: { 'service.name': process.env.OTEL_SERVICE_NAME },
      format: process.env.LOG_FORMAT === 'pretty' ? pretty : structured,
      transports: [new winston.transports.Console()],
    });
  }

  log(message: string, context?: string) {
    this.logger.info(message, { context });
  }

  error(message: string, stack?: string, context?: string) {
    this.logger.error(message, { context, stack: stack || undefined });
  }

  warn(message: string, context?: string) {
    this.logger.warn(message, { context });
  }

  debug(message: string, context?: string) {
    this.logger.debug(message, { context });
  }
}
