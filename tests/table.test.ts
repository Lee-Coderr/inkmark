import assert from 'node:assert/strict';
import test from 'node:test';

import {
  classifySourceSelection,
  mapCellFragments,
  normalizeFragment,
  parseTableCells,
  normalizeWithMap,
  inferCellAnchors,
} from '../src/core/annotations/anchors/TableSelection';

const SOURCE = '# 标题\n\n| 名称 | 说明 |\n| --- | --- |\n| 甲 | **这是说明** |\n';
const LINE_START = SOURCE.indexOf('| 名称');
const LINE_END = SOURCE.lastIndexOf('| 甲');

test('表格源码解析为行列单元格，偏移可直接切出原文', () => {
  const cells = parseTableCells(SOURCE, LINE_START, LINE_END);
  assert.equal(cells.length, 4);
  for (const cell of cells) {
    assert.equal(SOURCE.slice(cell.from, cell.to), cell.text);
  }
  assert.deepEqual(
    cells.map((cell) => `${cell.row}:${cell.col}=${cell.text}`),
    ['0:0=名称', '0:1=说明', '1:0=甲', '1:1=**这是说明**'],
  );
});

test('源码选区按是否包含分隔符区分单元格内与跨单元格', () => {
  const line = '| 甲 | 这是说明 |';
  assert.deepEqual(classifySourceSelection('这是说明', line), {
    kind: 'table-cell',
    fragments: ['这是说明'],
  });
  assert.deepEqual(classifySourceSelection('甲 | 这是说明', line), {
    kind: 'table-cross-cell',
    fragments: ['甲', '这是说明'],
  });
  assert.deepEqual(classifySourceSelection('普通文字', '普通文字'), {
    kind: 'text',
    fragments: [],
  });
});

test('单元格片段按行列映射回源偏移，跨单元格取首尾覆盖区间', () => {
  const cells = parseTableCells(SOURCE, LINE_START, LINE_END);
  const single = mapCellFragments(cells, [{ row: 1, col: 1, text: '**这是说明**' }]);
  assert.equal(SOURCE.slice(single!.from, single!.to), '**这是说明**');

  const cross = mapCellFragments(cells, [
    { row: 1, col: 0, text: '甲' },
    { row: 1, col: 1, text: '**这是说明**' },
  ]);
  assert.equal(SOURCE.slice(cross!.from, cross!.to), '甲 | **这是说明**');
  assert.deepEqual(cross!.fragments, ['甲', '**这是说明**']);
});

test('复杂 Markdown 标记归一化后可兜底匹配，找不到则返回 null', () => {
  assert.equal(normalizeFragment('**这是说明**'), '这是说明');
  const cells = parseTableCells(SOURCE, LINE_START, LINE_END);
  const fallback = mapCellFragments(cells, [{ row: 99, col: 99, text: '**这是说明**' }]);
  assert.ok(fallback);
  assert.equal(SOURCE.slice(fallback!.from, fallback!.to), '**这是说明**');
  assert.equal(mapCellFragments(cells, [{ row: 99, col: 99, text: '不存在的文字' }]), null);
});

test('旧数据可按源偏移推断单元格坐标', () => {
  const cell = parseTableCells(SOURCE, LINE_START, LINE_END).find((item) => item.text === '**这是说明**')!;
  const anchors = inferCellAnchors(SOURCE, cell.from + 2, cell.from + 6)!;
  assert.equal(anchors.length, 1);
  assert.equal(anchors[0].row, 1);
  assert.equal(anchors[0].col, 1);
  assert.equal(anchors[0].text, '**这是说明**');
});

test('归一化索引映射可把片段位置还原到原始文本', () => {
  const raw = '前缀 **这是说明** 后缀';
  const { text, map } = normalizeWithMap(raw);
  assert.equal(text, '前缀 这是说明 后缀');
  const start = text.indexOf('这是说明');
  assert.equal(raw.slice(map[start], map[start + 3] + 1), '这是说明');
});
