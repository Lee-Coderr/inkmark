import assert from 'node:assert/strict';
import test from 'node:test';

import { FileRegistry } from '../src/core/annotations/FileRegistry';
import { ThreadService } from '../src/core/annotations/ThreadService';
import { InkMarkService } from '../src/core/service/InkMarkService';
import type { InkMarkSettings } from '../src/core/contracts/types';
import { FakeDiff, MemoryDataStore, MemoryFiles, SimpleHash, SilentLogger } from './fakes';

const FILE = 'notes/article.md';
const CONTENT = '开头。关键结论：细节。结尾。';
const settings: InkMarkSettings = {
  serverEnabled: false,
  port: 8765,
  basePath: '/inkmark/v1',
  token: 'test-token',
  defaultColor: 'yellow',
  underlineStyle: 'background',
  language: 'en',
  matchDistance: 1000,
  adaptThreshold: 0.6,
};

async function setup() {
  const store = new MemoryDataStore();
  const files = new MemoryFiles(new Map([[FILE, CONTENT]]));
  const hash = new SimpleHash();
  const diff = new FakeDiff();
  const logger = new SilentLogger();
  const registry = new FileRegistry(store, files, hash, logger);
  const threads = new ThreadService(store, registry, files, hash, diff, logger, () => settings);
  await registry.load();
  await threads.load();
  return { store, files, registry, threads, service: new InkMarkService(threads, registry, files) };
}

test('空评论与题干评论：外部默认只取非空开放评论', async () => {
  const { service } = await setup();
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

  const api = await service.listForApi({});
  assert.deepEqual(api.map((item) => item.id), [filled.id]);
  const all = await service.list({ includeEmpty: true });
  assert.equal(all.length, 2);
  assert.equal(all[0].entries[0].text, '');
  assert.equal(empty.status, 'open');
});

test('追评、角色与状态回写', async () => {
  const { service } = await setup();
  const from = CONTENT.indexOf('关键结论');
  const thread = await service.create({
    file: FILE,
    from,
    to: from + 4,
    quote: '关键结论',
    color: 'yellow',
    comment: '用户评论',
  });
  await service.append(thread.id, 'AI 回复', 'ai');
  await service.updateStatus(thread.id, 'done');

  const result = await service.get(thread.id);
  assert.equal(result?.entries.length, 2);
  assert.equal(result?.role, 'user');
  assert.equal(result?.status, 'done');
  assert.deepEqual((await service.listForApi({ status: ['done'], role: ['ai'] })).map((item) => item.id), [thread.id]);
});

test('文件重命名后 fileId 不变，评论跟随', async () => {
  const { files, registry, service } = await setup();
  const from = CONTENT.indexOf('关键结论');
  const thread = await service.create({ file: FILE, from, to: from + 4, quote: '关键结论', color: 'yellow' });
  const ref = registry.getByPath(FILE)!;

  await files.renameFile(FILE, 'notes/renamed.md');
  await registry.rename(FILE, 'notes/renamed.md');
  await files.deleteFile(FILE);

  assert.equal(registry.getById(ref.id)?.path, 'notes/renamed.md');
  assert.equal((await service.get(thread.id))?.path, 'notes/renamed.md');
});

test('前方插入：偏移平移且仍为开放状态', async () => {
  const { files, threads, service } = await setup();
  const from = CONTENT.indexOf('关键结论');
  const thread = await service.create({ file: FILE, from, to: from + 4, quote: '关键结论', color: 'yellow' });
  const changed = `插入。${CONTENT}`;
  files.files.set(FILE, changed);

  await threads.relocate(FILE, changed);
  const result = await service.get(thread.id);
  assert.equal(changed.slice(result!.from, result!.to), '关键结论');
  assert.equal(result?.status, 'open');
  assert.equal(result?.orphaned, false);
});

test('大段改写：评论保留但标记失效', async () => {
  const { files, threads, service } = await setup();
  const from = CONTENT.indexOf('关键结论');
  const thread = await service.create({ file: FILE, from, to: from + 4, quote: '关键结论', color: 'yellow' });
  const changed = '完全无关的全新内容，原来的句子都被替换掉了。';
  files.files.set(FILE, changed);

  await threads.relocate(FILE, changed);
  const result = await service.get(thread.id);
  assert.equal(result?.status, 'invalid');
  assert.equal(result?.orphaned, true);
  assert.equal(result?.entries[0].text, '');
});

test('并发创建 20 条评论不丢失', async () => {
  const { service } = await setup();
  const requests = Array.from({ length: 20 }, (_, index) =>
    service.create({
      file: FILE,
      from: 0,
      to: 2,
      quote: '开头',
      color: 'yellow',
      comment: `评论 ${index}`,
    }),
  );
  const created = await Promise.all(requests);
  assert.equal(created.length, 20);
  assert.equal((await service.list({ includeEmpty: true })).length, 20);
});
