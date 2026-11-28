import assert from 'node:assert/strict';
import test from 'node:test';

import { DiffAdapter } from '../src/infra/platform/DiffAdapter';

test('超长引文不会触发 diff-match-patch 的浏览器限制', () => {
  const adapter = new DiffAdapter();
  const pattern = '很长的引用内容'.repeat(200);
  assert.doesNotThrow(() => adapter.match(pattern, pattern, 0));
  assert.doesNotThrow(() => adapter.diff(pattern, `${pattern}补充`));
});
