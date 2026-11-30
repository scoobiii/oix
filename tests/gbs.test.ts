import { describe, expect, it } from 'vitest';
import {
  C,
  buildGbsCovariance,
  buildUnitaryMatrix,
  cAdd,
  cDiv,
  cMatDet,
  cMatIdentity,
  cMatInv,
  cMatMul,
  cMul,
  cSub,
  enumerateOutcomePatterns,
  hafnianBruteForce,
  hafnianExact,
  pnrProbabilityExact,
  runGbsSimulation,
  thresholdProbabilityExact,
  validateGbsSpec,
  type GBSInstanceSpec,
} from '../src/gbs/engine';

describe('Complex Matrix & Math Primitives', () => {
  it('handles complex arithmetic and throws on division by zero or singular inversion', () => {
    const a = C(3, 4);
    const b = C(1, -2);
    expect(cAdd(a, b)).toEqual({ re: 4, im: 2 });
    expect(cSub(a, b)).toEqual({ re: 2, im: 6 });
    expect(cMul(a, b)).toEqual({ re: 11, im: -2 });
    const q = cDiv(a, b);
    expect(q.re).toBeCloseTo(-1, 10);
    expect(q.im).toBeCloseTo(2, 10);

    expect(() => cDiv(a, C(0, 0))).toThrow();
    expect(cMatDet([])).toEqual({ re: 1, im: 0 });
    expect(cMatDet([[C(0, 0)]])).toEqual({ re: 0, im: 0 });
    expect(() =>
      cMatInv([
        [C(1, 0), C(1, 0)],
        [C(1, 0), C(1, 0)],
      ]),
    ).toThrow();

    // Row swap pivoting in det and inv
    const mat = [
      [C(0, 0), C(1, 0)],
      [C(2, 0), C(0, 0)],
    ];
    expect(cMatDet(mat).re).toBeCloseTo(-2, 10);
    const inv = cMatInv(mat);
    const prod = cMatMul(mat, inv);
    expect(prod[0][0].re).toBeCloseTo(1, 10);
    expect(prod[1][1].re).toBeCloseTo(1, 10);
  });
});

describe('GBS Exact Reference & Negative Validation', () => {
  it('matches analytical 1-mode squeezed vacuum probabilities', () => {
    const r = 0.6;
    const spec: GBSInstanceSpec = {
      name: '1mode_exact',
      modes: 1,
      squeezing: [r],
      interferometer: { type: 'identity' },
      transmissivity: [1.0],
      detector: 'pnr',
      photonCutoff: 4,
      shots: 1000,
      seed: 42,
      method: 'SIMULACAO_EXATA',
    };
    const cov = buildGbsCovariance(spec);
    expect(pnrProbabilityExact(cov, [0])).toBeCloseTo(1 / Math.cosh(r), 10);
    expect(pnrProbabilityExact(cov, [1])).toBeCloseTo(0, 10);
    expect(pnrProbabilityExact(cov, [2])).toBeCloseTo((0.5 * Math.tanh(r) ** 2) / Math.cosh(r), 10);
    expect(pnrProbabilityExact(cov, [3])).toBeCloseTo(0, 10);
    expect(pnrProbabilityExact(cov, [4])).toBeCloseTo(((3 / 8) * Math.tanh(r) ** 4) / Math.cosh(r), 10);
  });

  it('reproduces 2-mode Hong-Ou-Mandel destructive interference P(1,1) = 0', () => {
    const spec: GBSInstanceSpec = {
      name: 'hom_2m',
      modes: 2,
      squeezing: [0.55, 0.55],
      interferometer: {
        type: 'beamsplitter_mesh',
        couplings: [{ modeA: 0, modeB: 1, theta: Math.PI / 4, phi: 0 }],
      },
      transmissivity: [1.0, 1.0],
      detector: 'pnr',
      photonCutoff: 4,
      shots: 2000,
      seed: 7,
      method: 'SIMULACAO_EXATA',
    };
    const cov = buildGbsCovariance(spec);
    expect(pnrProbabilityExact(cov, [1, 1])).toBeLessThan(1e-10);
    expect(pnrProbabilityExact(cov, [2, 0])).toBeGreaterThan(0.05);
  });

  it('cross-checks Bjorklund Hafnian against brute-force perfect-matching oracle', () => {
    const sym4 = [
      [C(0, 0), C(0.3, 0.1), C(0.2, -0.1), C(0.15, 0.05)],
      [C(0.3, 0.1), C(0, 0), C(-0.1, 0.2), C(0.4, 0.0)],
      [C(0.2, -0.1), C(-0.1, 0.2), C(0, 0), C(0.25, -0.2)],
      [C(0.15, 0.05), C(0.4, 0.0), C(0.25, -0.2), C(0, 0)],
    ];
    const fast = hafnianExact(sym4);
    const brute = hafnianBruteForce(sym4);
    expect(fast.re).toBeCloseTo(brute.re, 10);
    expect(fast.im).toBeCloseTo(brute.im, 10);

    expect(hafnianExact([])).toEqual(C(1, 0));
    expect(hafnianExact([[C(0, 0)]])).toEqual(C(0, 0));
    expect(hafnianBruteForce([])).toEqual(C(1, 0));
    expect(hafnianBruteForce([[C(0, 0)]])).toEqual(C(0, 0));
  });

  it('validates Torontonian probabilities sum to 1.0 and lossy eta=0 collapses to vacuum', () => {
    const spec: GBSInstanceSpec = {
      name: 'tor_2m',
      modes: 2,
      squeezing: [0.6, 0.4],
      interferometer: {
        type: 'unitary_matrix',
        unitaryReal: [
          [Math.SQRT1_2, Math.SQRT1_2],
          [Math.SQRT1_2, -Math.SQRT1_2],
        ],
        unitaryImag: [
          [0, 0],
          [0, 0],
        ],
      },
      transmissivity: [0.8, 0.7],
      detector: 'threshold',
      photonCutoff: 4,
      shots: 1500,
      seed: 11,
      method: 'SIMULACAO_EXATA',
    };
    const res = runGbsSimulation(spec);
    expect(res.capturedProbabilityMass).toBeCloseTo(1.0, 9);
    expect(res.tvd).toBeLessThan(0.06);

    const covLoss0 = buildGbsCovariance({ ...spec, transmissivity: [0, 0] });
    expect(thresholdProbabilityExact(covLoss0, [0, 0])).toBeCloseTo(1.0, 10);
    expect(thresholdProbabilityExact(covLoss0, [1, 1])).toBeCloseTo(0.0, 10);
  });

  it('runs SIMULACAO_APROXIMADA and supports unitary matrices without imag part', () => {
    const spec: GBSInstanceSpec = {
      name: 'approx_pnr',
      modes: 2,
      squeezing: [0.5, 0.5],
      interferometer: {
        type: 'unitary_matrix',
        unitaryReal: [
          [1, 0],
          [0, 1],
        ],
      },
      transmissivity: [0.9, 0.9],
      detector: 'pnr',
      photonCutoff: 4,
      shots: 500,
      seed: 3,
      method: 'SIMULACAO_APROXIMADA',
    };
    const res = runGbsSimulation(spec);
    expect(res.method).toBe('SIMULACAO_APROXIMADA');
    expect(res.topOutcomes.length).toBeGreaterThan(0);

    const approxThresh = runGbsSimulation({ ...spec, detector: 'threshold', method: 'SIMULACAO_APROXIMADA' });
    expect(approxThresh.allOutcomesCount).toBe(4);
    expect(enumerateOutcomePatterns(2, 'threshold', 2).length).toBe(4);
  });

  it('rejects invalid specifications and non-unitary matrices', () => {
    const base: GBSInstanceSpec = {
      name: 'valid',
      modes: 2,
      squeezing: [0.3, 0.3],
      interferometer: { type: 'identity' },
      transmissivity: [0.9, 0.9],
      detector: 'pnr',
      photonCutoff: 3,
      shots: 100,
      seed: 1,
      method: 'SIMULACAO_EXATA',
    };

    expect(() => validateGbsSpec(null as unknown as GBSInstanceSpec)).toThrow();
    expect(() => validateGbsSpec({ ...base, modes: 0 })).toThrow();
    expect(() => validateGbsSpec({ ...base, squeezing: [0.3] })).toThrow();
    expect(() => validateGbsSpec({ ...base, squeezing: [0.3, 3.0] })).toThrow();
    expect(() => validateGbsSpec({ ...base, transmissivity: [0.9] })).toThrow();
    expect(() => validateGbsSpec({ ...base, transmissivity: [0.9, 1.5] })).toThrow();
    expect(() => validateGbsSpec({ ...base, photonCutoff: 12 })).toThrow();
    expect(() => validateGbsSpec({ ...base, shots: 0 })).toThrow();
    expect(() => validateGbsSpec({ ...base, seed: -1 })).toThrow();
    expect(() => validateGbsSpec({ ...base, detector: 'bad' as 'pnr' })).toThrow();
    expect(() => validateGbsSpec({ ...base, method: 'BAD' as 'SIMULACAO_EXATA' })).toThrow();
    expect(() =>
      validateGbsSpec({ ...base, interferometer: { type: 'bad' as 'identity' } }),
    ).toThrow();
    expect(() =>
      validateGbsSpec({
        ...base,
        interferometer: { type: 'beamsplitter_mesh', couplings: [{ modeA: 0, modeB: 0, theta: 1, phi: 0 }] },
      }),
    ).toThrow();
    expect(() =>
      validateGbsSpec({
        ...base,
        interferometer: {
          type: 'beamsplitter_mesh',
          couplings: [{ modeA: 0, modeB: 1, theta: Number.NaN, phi: 0 }],
        },
      }),
    ).toThrow();
    expect(() =>
      buildUnitaryMatrix({
        ...base,
        interferometer: { type: 'unitary_matrix', unitaryReal: [[1, 0]] },
      }),
    ).toThrow();
    expect(() =>
      buildUnitaryMatrix({
        ...base,
        interferometer: {
          type: 'unitary_matrix',
          unitaryReal: [
            [2, 0],
            [0, 1],
          ],
        },
      }),
    ).toThrow();
    expect(
      buildUnitaryMatrix({
        ...base,
        interferometer: { type: 'beamsplitter_mesh' },
      }),
    ).toEqual(cMatIdentity(2));
  });
});
