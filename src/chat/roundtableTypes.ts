/**
 * OIX roundtable wire contract.
 * This file defines events only; it does not implement model, audio, or YouTube providers.
 */

export type RoundtableSessionStatus =
  | 'created'
  | 'running'
  | 'paused'
  | 'stopping'
  | 'ended'
  | 'failed';

export interface RoundtableSession {
  sessionId: string;
  status: RoundtableSessionStatus;
  agentIds: string[];
  topic: string;
  createdAt: string;
  updatedAt: string;
}

export interface RoundtableTurn {
  sessionId: string;
  turnId: string;
  sequence: number;
  agentId: string;
  text: string;
  startedAt: string;
  completedAt: string;
  audio?: {
    mediaType: string;
    uri: string;
    durationMs?: number;
  };
}

export type RoundtableEvent =
  | {
      type: 'session.status';
      sessionId: string;
      status: RoundtableSessionStatus;
      at: string;
    }
  | {
      type: 'turn.started';
      sessionId: string;
      turnId: string;
      sequence: number;
      agentId: string;
      at: string;
    }
  | {
      type: 'turn.delta';
      sessionId: string;
      turnId: string;
      agentId: string;
      text: string;
      at: string;
    }
  | {
      type: 'turn.completed';
      sessionId: string;
      turn: RoundtableTurn;
    }
  | {
      type: 'turn.interrupted';
      sessionId: string;
      turnId: string;
      reason: 'owner' | 'barge_in' | 'timeout' | 'provider_error';
      at: string;
    }
  | {
      type: 'broadcast.status';
      sessionId: string;
      status: 'offline' | 'preparing' | 'testing' | 'live' | 'ending' | 'failed';
      platform: 'youtube';
      at: string;
      detail?: string;
    }
  | {
      type: 'transcript.caption';
      sessionId: string;
      turnId: string;
      agentId: string;
      text: string;
      startMs: number;
      endMs: number;
    };
