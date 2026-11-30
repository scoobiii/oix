import { describe, expect, it } from 'vitest';
import { buildColabNotebookPayload, buildDefaultLessonPlans, DEFAULT_OIX_AGENTS } from '../src/lib/oixAgents';
import type { GBSInstanceSpec } from '../src/gbs/engine';

describe('OIX 3D Agents, MIT Lesson Plans & Colab GPU T4 Notebook Builder', () => {
  it('exposes 5 humanized MIT student agents with distinct matrículas and courses', () => {
    expect(DEFAULT_OIX_AGENTS).toHaveLength(5);
    const ids = new Set(DEFAULT_OIX_AGENTS.map((a) => a.mitStudentId));
    expect(ids.size).toBe(5);
    expect(DEFAULT_OIX_AGENTS.every((a) => a.mitCourse.startsWith('MIT'))).toBe(true);
  });

  it('generates 5 valid ISO MIT lesson plan events bound to each agent', () => {
    const plans = buildDefaultLessonPlans(new Date('2026-11-30T00:00:00Z'));
    expect(plans).toHaveLength(5);
    for (const plan of plans) {
      expect(Date.parse(plan.endIso)).toBeGreaterThan(Date.parse(plan.startIso));
      expect(DEFAULT_OIX_AGENTS.some((a) => a.agentId === plan.agentId)).toBe(true);
    }
  });

  it('builds a valid nbformat 4 NVIDIA T4 GPU Colab notebook embedding the active GBS spec', () => {
    const spec: GBSInstanceSpec = {
      name: 'oix_test_4m',
      modes: 2,
      squeezing: [0.5, 0.5],
      interferometer: { type: 'identity' },
      transmissivity: [0.9, 0.9],
      detector: 'pnr',
      photonCutoff: 4,
      shots: 1000,
      seed: 42,
      method: 'SIMULACAO_EXATA',
    };
    const nb = buildColabNotebookPayload(DEFAULT_OIX_AGENTS[0], spec);
    expect(nb.nbformat).toBe(4);
    expect(nb.metadata.colab.gpuType).toBe('T4');
    expect(nb.cells.length).toBeGreaterThanOrEqual(4);
    const joined = nb.cells.map((c) => c.source.join('')).join('\n');
    expect(joined).toContain('nvidia-smi');
    expect(joined).toContain('oix_test_4m');
  });
});
