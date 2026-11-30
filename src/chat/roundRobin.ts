/**
 * Deterministic, sequential round-robin turn selection.
 * The coordinator owns the cursor; this helper does not call an LLM or emit audio.
 */

export interface RoundRobinState {
  agentIds: string[];
  nextIndex: number;
  sequence: number;
}

export interface ScheduledTurn {
  agentId: string;
  nextState: RoundRobinState;
  sequence: number;
}

export function createRoundRobinState(agentIds: string[]): RoundRobinState {
  const normalized = agentIds.map((id) => id.trim());
  if (normalized.length === 0 || normalized.some((id) => id.length === 0)) {
    throw new Error('A roundtable requires at least one non-empty agentId.');
  }
  if (new Set(normalized).size !== normalized.length) {
    throw new Error('Roundtable agentIds must be unique.');
  }
  return { agentIds: normalized, nextIndex: 0, sequence: 1 };
}

export function scheduleNextTurn(state: RoundRobinState): ScheduledTurn {
  if (state.agentIds.length === 0) {
    throw new Error('Cannot schedule a turn without agents.');
  }
  if (!Number.isInteger(state.nextIndex) || state.nextIndex < 0 || state.nextIndex >= state.agentIds.length) {
    throw new Error('Round-robin cursor is out of range.');
  }
  if (!Number.isInteger(state.sequence) || state.sequence < 1) {
    throw new Error('Turn sequence must be a positive integer.');
  }

  const agentId = state.agentIds[state.nextIndex];
  const nextState = {
    agentIds: [...state.agentIds],
    nextIndex: (state.nextIndex + 1) % state.agentIds.length,
    sequence: state.sequence + 1,
  };
  return { agentId, sequence: state.sequence, nextState };
}
