import { AppError } from '../../core/contracts/errors';
import type { CommentRole, ThreadQuery, ThreadStatus } from '../../core/contracts/types';
import type { InkMarkService } from '../../core/service/InkMarkService';

export interface RouteContext {
  method: string;
  path: string;
  params: URLSearchParams;
  body: unknown;
  service: InkMarkService;
}

export interface RouteResponse {
  status: number;
  body: unknown;
}

const STATUSES: ThreadStatus[] = ['open', 'done', 'invalid'];
const ROLES: CommentRole[] = ['user', 'ai'];

function parseValues<T extends string>(raw: string | null, allowed: T[]): T[] | undefined {
  if (raw === null) return undefined;
  const values = raw.split(',').map((item) => item.trim()).filter(Boolean);
  if (values.some((value) => !allowed.includes(value as T))) {
    throw new AppError('BAD_REQUEST', `invalid filter value: ${raw}`);
  }
  return values as T[];
}

function parseLimit(raw: string | null): number | undefined {
  if (raw === null) return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) throw new AppError('BAD_REQUEST', 'invalid limit');
  return value;
}

export async function route(context: RouteContext): Promise<RouteResponse> {
  const { method, path, params, body, service } = context;

  if (method === 'GET' && path === '/health') {
    return { status: 200, body: { ok: true, plugin: 'inkmark', version: '0.1.0' } };
  }

  if (method === 'GET' && path === '/annotations') {
    const query: ThreadQuery = {
      status: parseValues(params.get('status'), STATUSES),
      role: parseValues(params.get('role'), ROLES),
      includeEmpty: params.get('includeEmpty') === 'true',
      file: params.get('file') ?? undefined,
      q: params.get('q') ?? undefined,
      color: params.get('color') ?? undefined,
      limit: parseLimit(params.get('limit')),
    };
    const items = await service.listForApi(query);
    return { status: 200, body: { items, total: items.length } };
  }

  const statusMatch = /^\/annotations\/([^/]+)\/status$/.exec(path);
  if (method === 'PATCH' && statusMatch) {
    const id = decodeURIComponent(statusMatch[1]);
    if (!body || typeof body !== 'object' || !('status' in body)) {
      throw new AppError('BAD_REQUEST', 'status is required');
    }
    const status = (body as { status: string }).status;
    if (!STATUSES.includes(status as ThreadStatus)) throw new AppError('BAD_REQUEST', 'invalid status');
    const result = await service.updateStatus(id, status as ThreadStatus);
    return { status: 200, body: result };
  }

  const itemMatch = /^\/annotations\/([^/]+)$/.exec(path);
  if (method === 'GET' && itemMatch) {
    const result = await service.get(decodeURIComponent(itemMatch[1]));
    if (!result) throw new AppError('NOT_FOUND', 'thread not found');
    return { status: 200, body: result };
  }

  if (method === 'GET' && path === '/files') {
    return { status: 200, body: { items: service.listFiles() } };
  }

  throw new AppError('NOT_FOUND', 'route not found');
}
