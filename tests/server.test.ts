import assert from 'node:assert/strict';
import test from 'node:test';

import { FileRegistry } from '../src/core/annotations/FileRegistry';
import { ThreadService } from '../src/core/annotations/ThreadService';
import { InkMarkService } from '../src/core/service/InkMarkService';
import { LocalHttpServer } from '../src/infra/transport/LocalHttpServer';
import type { InkMarkSettings } from '../src/core/contracts/types';
import { FakeDiff, MemoryDataStore, MemoryFiles, SimpleHash, SilentLogger } from './fakes';

const FILE = 'notes/article.md';
const CONTENT = '开头。关键结论：细节。结尾。';

async function setup() {
  const store = new MemoryDataStore();
  const files = new MemoryFiles(new Map([[FILE, CONTENT]]));
  const hash = new SimpleHash();
  const logger = new SilentLogger();
  const settings: InkMarkSettings = {
    serverEnabled: true,
    port: 0,
    basePath: '/inkmark/v1',
    token: 'test-token',
    defaultColor: 'yellow',
    underlineStyle: 'background',
    language: 'en',
    matchDistance: 1000,
    adaptThreshold: 0.6,
  };
  const registry = new FileRegistry(store, files, hash, logger);
  const threads = new ThreadService(store, registry, files, hash, new FakeDiff(), logger, () => settings);
  await registry.load();
  await threads.load();
  const service = new InkMarkService(threads, registry, files);
  const server = new LocalHttpServer(service, () => settings, logger);
  await server.start();
  return { service, server, port: server.getPort()!, settings };
}

test('health、鉴权与基础路由', async () => {
  const { server, port } = await setup();
  const base = `http://127.0.0.1:${port}/inkmark/v1`;
  try {
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);
    assert.equal((await health.json() as { ok: boolean }).ok, true);

    const unauthorized = await fetch(`${base}/annotations`);
    assert.equal(unauthorized.status, 401);

    const list = await fetch(`${base}/annotations`, { headers: { Authorization: 'Bearer test-token' } });
    assert.equal(list.status, 200);
    assert.deepEqual((await list.json() as { items: unknown[] }).items, []);

    const missing = await fetch(`${base}/nope`, { headers: { 'X-InkMark-Token': 'test-token' } });
    assert.equal(missing.status, 404);
  } finally {
    await server.stop();
  }
});

test('默认只返回非空开放评论，状态可回写', async () => {
  const { service, server, port } = await setup();
  const base = `http://127.0.0.1:${port}/inkmark/v1`;
  const headers = { Authorization: 'Bearer test-token' };
  const from = CONTENT.indexOf('关键结论');
  const empty = await service.create({ file: FILE, from, to: from + 4, quote: '关键结论', color: 'yellow' });
  const filled = await service.create({
    file: FILE,
    from,
    to: from + 4,
    quote: '关键结论',
    color: 'blue',
    comment: '请补充依据',
  });
  try {
    const list = await (await fetch(`${base}/annotations`, { headers })).json() as { items: Array<{ id: string }> };
    assert.deepEqual(list.items.map((item) => item.id), [filled.id]);

    const all = await (await fetch(`${base}/annotations?includeEmpty=true&status=open,done,invalid`, { headers })).json() as {
      items: unknown[];
    };
    assert.equal(all.items.length, 2);

    const updated = await fetch(`${base}/annotations/${empty.id}/status`, {
      method: 'PATCH',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'done' }),
    });
    assert.equal(updated.status, 200);
    assert.equal(((await updated.json()) as { status: string }).status, 'done');

    const done = await (await fetch(`${base}/annotations?status=done&includeEmpty=true`, { headers })).json() as {
      items: Array<{ id: string }>;
    };
    assert.deepEqual(done.items.map((item) => item.id), [empty.id]);

    const files = await (await fetch(`${base}/files`, { headers })).json() as { items: Array<{ path: string }> };
    assert.deepEqual(files.items.map((item) => item.path), [FILE]);
  } finally {
    await server.stop();
  }
});
