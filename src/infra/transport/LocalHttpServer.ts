import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { AppError, HTTP_STATUS } from '../../core/contracts/errors';
import type { LoggerPort } from '../../core/contracts/ports';
import type { InkMarkSettings } from '../../core/contracts/types';
import type { InkMarkService } from '../../core/service/InkMarkService';
import { route } from './routes';

const MAX_BODY = 1024 * 1024;

export class LocalHttpServer {
  private server: Server | undefined;

  constructor(
    private readonly service: InkMarkService,
    private readonly settings: () => InkMarkSettings,
    private readonly logger: LoggerPort,
  ) {}

  private basePath(): string {
    const raw = this.settings().basePath || '/inkmark/v1';
    const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
    return withSlash.length > 1 && withSlash.endsWith('/') ? withSlash.slice(0, -1) : withSlash;
  }

  async start(): Promise<void> {
    if (this.server) return;
    const server = createServer((request, response) => {
      void this.handle(request, response);
    });
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(this.settings().port, '127.0.0.1', () => {
        server.off('error', reject);
        resolve();
      });
    });
    this.server = server;
    this.logger.info(`local service listening on ${this.basePath()}`);
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    const server = this.server;
    this.server = undefined;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  getPort(): number | null {
    if (!this.server) return null;
    const address = this.server.address() as AddressInfo | null;
    return address?.port ?? null;
  }

  private send(response: ServerResponse, status: number, body: unknown): void {
    response.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    response.end(JSON.stringify(body));
  }

  private authorized(request: IncomingMessage): boolean {
    const configured = this.settings().token;
    const header = request.headers.authorization;
    if (header?.startsWith('Bearer ')) return header.slice(7) === configured;
    return request.headers['x-inkmark-token'] === configured;
  }

  private async readBody(request: IncomingMessage): Promise<unknown> {
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string);
      size += buffer.length;
      if (size > MAX_BODY) throw new AppError('PAYLOAD_TOO_LARGE', 'request body too large');
      chunks.push(buffer);
    }
    if (size === 0) return undefined;
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw new AppError('BAD_REQUEST', 'invalid JSON body');
    }
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    try {
      const url = new URL(request.url ?? '/', 'http://127.0.0.1');
      const base = this.basePath();
      if (!url.pathname.startsWith(base)) throw new AppError('NOT_FOUND', 'route not found');
      const path = url.pathname.slice(base.length) || '/';
      const method = (request.method ?? 'GET').toUpperCase();

      if (path !== '/health' && !this.authorized(request)) {
        throw new AppError('UNAUTHORIZED', 'invalid token');
      }
      const body = method === 'PATCH' || method === 'POST' ? await this.readBody(request) : undefined;
      const result = await route({ method, path, params: url.searchParams, body, service: this.service });
      this.send(response, result.status, result.body);
    } catch (error) {
      const appError =
        error instanceof AppError ? error : new AppError('INTERNAL', error instanceof Error ? error.message : 'internal error');
      if (!(error instanceof AppError)) this.logger.error('request failed', error);
      this.send(response, HTTP_STATUS[appError.code], {
        error: { code: appError.code, message: appError.message },
      });
    }
  }
}
