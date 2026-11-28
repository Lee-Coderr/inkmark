import type { LoggerPort } from '../../core/contracts/ports';

const PREFIX = '[inkmark]';

export class Logger implements LoggerPort {
  debug(_message: string, _context?: unknown): void {
    // Avoid console noise; keep the port for future diagnostics.
  }

  info(_message: string, _context?: unknown): void {
    // Avoid console noise in production reviews.
  }

  warn(message: string, context?: unknown): void {
    console.warn(PREFIX, message, context ?? '');
  }

  error(message: string, context?: unknown): void {
    console.error(PREFIX, message, context ?? '');
  }
}
