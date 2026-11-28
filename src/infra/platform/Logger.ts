import type { LoggerPort } from '../../core/contracts/ports';

const PREFIX = '[inkmark]';

export class Logger implements LoggerPort {
  debug(message: string, context?: unknown): void {
    console.debug(PREFIX, message, context ?? '');
  }

  info(message: string, context?: unknown): void {
    console.info(PREFIX, message, context ?? '');
  }

  warn(message: string, context?: unknown): void {
    console.warn(PREFIX, message, context ?? '');
  }

  error(message: string, context?: unknown): void {
    console.error(PREFIX, message, context ?? '');
  }
}
