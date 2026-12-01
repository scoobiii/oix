import { describe, expect, it } from 'vitest';
import { createRoundRobinState, scheduleNextTurn } from '../src/chat/roundRobin';

describe('OIX round-robin turn scheduler', () => {
  it('cycles through configured agents in order', () => {
    let state = createRoundRobinState(['clara', 'kenji', 'maya']);
    const turns: string[] = [];
    for (let i = 0; i < 7; i += 1) {
      const scheduled = scheduleNextTurn(state);
      turns.push(scheduled.agentId);
      state = scheduled.nextState;
    }
    expect(turns).toEqual(['clara', 'kenji', 'maya', 'clara', 'kenji', 'maya', 'clara']);
  });

  it('assigns monotonically increasing turn sequence numbers', () => {
    const state = createRoundRobinState(['clara', 'kenji']);
    const first = scheduleNextTurn(state);
    const second = scheduleNextTurn(first.nextState);
    expect([first.sequence, second.sequence]).toEqual([1, 2]);
  });

  it('rejects empty, blank, and duplicate agent identities', () => {
    expect(() => createRoundRobinState([])).toThrow(/at least one/);
    expect(() => createRoundRobinState(['clara', ' '])).toThrow(/non-empty/);
    expect(() => createRoundRobinState(['clara', 'clara'])).toThrow(/unique/);
  });

  it('rejects normalized duplicates and does not emit unsafe sequence state', () => {
    expect(() => scheduleNextTurn({ agentIds: ['clara', ' clara '], nextIndex: 0, sequence: 1 }))
      .toThrow(/unique/);
    expect(() => scheduleNextTurn({ agentIds: ['clara'], nextIndex: 0, sequence: Number.MAX_SAFE_INTEGER }))
      .toThrow(/cannot advance/);
  });

  it('does not mutate the input state', () => {
    const state = createRoundRobinState(['clara', 'kenji']);
    scheduleNextTurn(state);
    expect(state).toEqual({ agentIds: ['clara', 'kenji'], nextIndex: 0, sequence: 1 });
  });
});
