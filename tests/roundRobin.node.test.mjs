import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoundRobinState, scheduleNextTurn } from '../src/chat/roundRobin.ts';

test('cycles through configured agents and preserves monotonic sequence', () => {
  let state = createRoundRobinState(['clara', 'kenji', 'maya']);
  const turns = [];
  for (let i = 0; i < 7; i += 1) {
    const scheduled = scheduleNextTurn(state);
    turns.push([scheduled.agentId, scheduled.sequence]);
    state = scheduled.nextState;
  }
  assert.deepEqual(turns, [
    ['clara', 1], ['kenji', 2], ['maya', 3],
    ['clara', 4], ['kenji', 5], ['maya', 6], ['clara', 7],
  ]);
});

test('rejects empty, blank, non-string, and duplicate identities', () => {
  assert.throws(() => createRoundRobinState([]), /at least one/);
  assert.throws(() => createRoundRobinState(['clara', ' ']), /non-empty strings/);
  assert.throws(() => createRoundRobinState(['clara', null]), /non-empty strings/);
  assert.throws(() => createRoundRobinState(['clara', 'clara']), /unique/);
});

test('rejects malformed scheduler state without throwing incidental TypeErrors', () => {
  assert.throws(() => scheduleNextTurn(null), /without agents/);
  assert.throws(() => scheduleNextTurn({ agentIds: [], nextIndex: 0, sequence: 1 }), /without agents/);
  assert.throws(() => scheduleNextTurn({ agentIds: ['clara', ' '], nextIndex: 0, sequence: 1 }), /non-empty strings/);
  assert.throws(() => scheduleNextTurn({ agentIds: ['clara', 'clara'], nextIndex: 0, sequence: 1 }), /unique/);
  assert.throws(() => scheduleNextTurn({ agentIds: ['clara', ' clara '], nextIndex: 0, sequence: 1 }), /unique/);
  assert.throws(() => scheduleNextTurn({ agentIds: ['clara'], nextIndex: 1, sequence: 1 }), /cursor/);
  assert.throws(() => scheduleNextTurn({ agentIds: ['clara'], nextIndex: 0, sequence: Number.MAX_SAFE_INTEGER + 1 }), /sequence/);
  assert.throws(() => scheduleNextTurn({ agentIds: ['clara'], nextIndex: 0, sequence: Number.MAX_SAFE_INTEGER }), /cannot advance/);
});

test('canonicalizes valid persisted agent IDs in the scheduled state', () => {
  const scheduled = scheduleNextTurn({ agentIds: [' clara ', 'kenji'], nextIndex: 0, sequence: 1 });
  assert.equal(scheduled.agentId, 'clara');
  assert.deepEqual(scheduled.nextState.agentIds, ['clara', 'kenji']);
});

test('does not mutate caller-owned state or its agent list', () => {
  const state = { agentIds: ['clara', 'kenji'], nextIndex: 0, sequence: 1 };
  const snapshot = structuredClone(state);
  const scheduled = scheduleNextTurn(state);
  assert.deepEqual(state, snapshot);
  assert.deepEqual(scheduled.nextState.agentIds, ['clara', 'kenji']);
  assert.notEqual(scheduled.nextState.agentIds, state.agentIds);
});
