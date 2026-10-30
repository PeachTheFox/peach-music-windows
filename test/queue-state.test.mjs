import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QueueState } from '../src/renderer/queue-state.mjs';
const [a, b, c, d] = [1, 2, 3, 4].map(i => i.toString(16).repeat(64));

test('shuffle traversal, drag and toggling preserve the exact duplicate occurrence', () => {
  const q = new QueueState(); q.reset([a, b, a, c, d], 2);
  const current = q.current;
  q.setShuffle(true, () => 0);
  assert.deepEqual(q.ids, [a, b, c, d, a]); assert.equal(q.index, 0);
  q.reorder([1, 2, 3, 4, 0]);
  assert.equal(q.index, 4); assert.equal(q.current, current);
  q.setShuffle(false); assert.deepEqual(q.ids, [a, b, a, c, d]); assert.equal(q.index, 2);
  q.reorder([2, 0, 1, 3, 4]); q.setShuffle(true); q.setShuffle(false);
  assert.equal(q.index, 0); assert.equal(q.current, current);
});
test('Play next, append, remove and clearing upcoming use the displayed order', () => {
  const q = new QueueState(); q.reset([a, b, c], 1, true);
  q.append([d, a], true); assert.deepEqual(q.ids.slice(0, 3), [b, d, a]);
  q.append([c]); assert.equal(q.ids.at(-1), c);
  q.select(2); const current = q.current; q.remove(1); assert.equal(q.current, current); assert.equal(q.index, 1);
  q.clearUpcoming(); assert.deepEqual(q.ids, [b, a]);
  q.remove(1); assert.equal(q.index, -1); assert.deepEqual(q.ids, [b]);
});
test('restart restores the exact shuffle permutation and drops only missing identities', () => {
  const q = new QueueState(); q.reset([a, b, a, c, d], 2, true); q.reorder([3, 4, 2, 0, 1]);
  const saved = structuredClone(q.serialize()), restored = new QueueState();
  assert.equal(restored.restore(saved, () => true), true); assert.deepEqual(restored.serialize(), saved);
  assert.equal(restored.restore(saved, id => id !== c), true);
  assert.deepEqual(restored.ids, q.ids.filter(id => id !== c)); assert.equal(restored.current, q.current);
  restored.append([d]); assert.equal(new Set(restored.order).size, restored.order.length);
});
test('invalid persisted permutations and invalid reorder requests leave the queue intact', () => {
  const q = new QueueState(); q.reset([a, b]); const before = structuredClone(q.serialize());
  for (const saved of [null, { ...before, order: [1, 1] }, { ...before, current: 99 }, { ...before, entries: [{ key: 1, id: '../bad' }, before.entries[1]] }, { ...before, order: [2, 1] }]) {
    assert.equal(q.restore(saved, () => true), false); assert.deepEqual(q.serialize(), before);
  }
  assert.throws(() => q.reorder([1, 1])); assert.deepEqual(q.serialize(), before);
});
