/**
 * Deterministic round-robin turn selection.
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
  if (!Array.isArray(agentIds) || agentIds.length === 0) {
    throw new Error('A roundtable requires at least one non-empty agentId.');
  }
  if (agentIds.some((id) => typeof id !== 'string' || id.trim().length === 0)) {
    throw new Error('Roundtable agentIds must be non-empty strings.');
  }
  const normalized = agentIds.map((id) => id.trim());
  if (new Set(normalized).size !== normalized.length) {
    throw new Error('Roundtable agentIds must be unique.');
  }
  return { agentIds: normalized, nextIndex: 0, sequence: 1 };
}

export function scheduleNextTurn(state: RoundRobinState): ScheduledTurn {
  if (!state || typeof state !== 'object' || !Array.isArray(state.agentIds) || state.agentIds.length === 0) {
    throw new Error('Cannot schedule a turn without agents.');
  }
  if (state.agentIds.some((id) => typeof id !== 'string' || id.trim().length === 0)) {
    throw new Error('Round-robin agent identities must be non-empty strings.');
  }
  const normalizedAgentIds = state.agentIds.map((id) => id.trim());
  if (new Set(normalizedAgentIds).size !== normalizedAgentIds.length) {
    throw new Error('Round-robin agent identities must be unique.');
  }
  if (!Number.isSafeInteger(state.nextIndex) || state.nextIndex < 0 || state.nextIndex >= state.agentIds.length) {
    throw new Error('Round-robin cursor is out of range.');
  }
  if (!Number.isSafeInteger(state.sequence) || state.sequence < 1) {
    throw new Error('Turn sequence must be a positive safe integer.');
  }
  if (state.sequence === Number.MAX_SAFE_INTEGER) {
    throw new Error('Turn sequence cannot advance beyond the maximum safe integer.');
  }

  const agentId = normalizedAgentIds[state.nextIndex];
  const nextState = {
    agentIds: normalizedAgentIds,
    nextIndex: (state.nextIndex + 1) % state.agentIds.length,
    sequence: state.sequence + 1,
  };
  return { agentId, sequence: state.sequence, nextState };
}
