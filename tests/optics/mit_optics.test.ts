import { describe, expect, it } from 'vitest';
import {
  computeBenchCadCaeCam,
  computeBenchPowerBudget,
  computeGratingAngleDeg,
  computeMalusCascade,
  computeMichelsonIntensity,
  computeSnellFresnel,
  generateArduinoOpticsSketch,
} from '../../src/gbs/opticsLab';
import type { GBSInstanceSpec } from '../../src/gbs/engine';
import {
  abcdElementMatrix,
  classifyLowerBound,
  classifyUpperBound,
  computeBiconvexLensProfile,
  computePhotonicWaveguideGeometry,
  propagateAbcdCascade,
  propagateGaussianBeam,
  validateOpticalGeometry,
} from '../../src/vuc/opticalGeometricValidator';

const SAMPLE_SPEC: GBSInstanceSpec = {
  name: 'optics_vuc_ref4',
  modes: 4,
  squeezing: [0.55, 0.5, 0.4, 0.25],
  interferometer: {
    type: 'beamsplitter_mesh',
    couplings: [
      { modeA: 0, modeB: 1, theta: Math.PI / 4, phi: 0 },
      { modeA: 3, modeB: 1, theta: Math.PI / 3, phi: 0.2 },
    ],
  },
  transmissivity: [0.92, 0.9, 0.88, 0.94],
  detector: 'pnr',
  photonCutoff: 4,
  shots: 500,
  seed: 42,
  method: 'SIMULACAO_EXATA',
};

describe('MIT OCW Optics Solved Exercises Regression (EXERCICIO_RESOLVIDO)', () => {
  it('verifies MIT 2.71 / 6.007 Snell Law, critical angle, and Brewster zero-Rp', () => {
    const subCrit = computeSnellFresnel(1.5, 1.0, 20);
    expect(subCrit.criticalAngleDeg).toBeCloseTo(41.810315, 5);
    expect(subCrit.totalInternalReflection).toBe(false);
    expect(subCrit.thetaTransmittedDeg).toBeCloseTo(30.8659, 3);

    const tir = computeSnellFresnel(1.5, 1.0, 45);
    expect(tir.totalInternalReflection).toBe(true);
    expect(tir.reflectanceS).toBe(1);
    expect(tir.transmittanceMean).toBe(0);

    const brewsterAngle = (Math.atan(1.517) * 180) / Math.PI;
    const brewster = computeSnellFresnel(1.0, 1.517, brewsterAngle);
    expect(brewster.criticalAngleDeg).toBeNull();
    expect(brewster.reflectanceP).toBeLessThan(1e-12);
    expect(brewster.reflectanceS).toBeGreaterThan(0.1);

    expect(() => computeSnellFresnel(0, 1.5, 10)).toThrow();
    expect(() => computeSnellFresnel(1.0, 1.5, 90)).toThrow();
  });

  it('verifies MIT 6.161 / 8.02 Malus Law and 3-polarizer paradox (I0/8)', () => {
    expect(computeMalusCascade(1.0, [])).toBe(1.0);
    expect(computeMalusCascade(1.0, [0, 90])).toBeLessThan(1e-12);
    expect(computeMalusCascade(1.0, [0, 45, 90])).toBeCloseTo(0.125, 10);
    expect(() => computeMalusCascade(-1, [0])).toThrow();
  });

  it('verifies MIT 8.02 Michelson fringes and diffraction grating orders', () => {
    const lambda = 632.8;
    expect(computeMichelsonIntensity(1.0, 0, lambda)).toBeCloseTo(1.0, 10);
    expect(computeMichelsonIntensity(1.0, lambda / 2, lambda)).toBeCloseTo(0.0, 10);
    expect(computeMichelsonIntensity(1.0, lambda / 4, lambda, 0.8)).toBeCloseTo(0.5, 10);

    expect(computeGratingAngleDeg(1000, 500, 1)).toBeCloseTo(30, 8);
    expect(computeGratingAngleDeg(1000, 600, 2)).toBeNull();
    expect(() => computeMichelsonIntensity(1, 0, 0)).toThrow();
    expect(() => computeGratingAngleDeg(0, 500, 1)).toThrow();
  });

  it('computes deterministic CAD/CAE/CAM metrics and CNC G-code for optical breadboard', () => {
    const metrics = computeBenchCadCaeCam(20, 24);
    expect(metrics.stockDimensionsMm).toEqual([240, 140, 12]);
    expect(metrics.massAluminumKg).toBeGreaterThan(1.0);
    expect(metrics.estimatedJunctionTempC).toBeGreaterThan(24);
    expect(metrics.maxDeflectionMm).toBeGreaterThan(0);
    expect(metrics.gcodeLines[0]).toContain('G21 G90 G17');
    expect(metrics.gcodeLines.some((l) => l.startsWith('G81'))).toBe(true);
  });

  it('computes Lab vs Arduino real-time power budgets (ON/OFF) and Arduino serial sketch', () => {
    const offLab = computeBenchPowerBudget({
      profile: 'lab',
      powerOn: false,
      ledCurrentMa: 20,
      modes: 4,
      meanEta: 0.9,
      meanSqueezing: 0.4,
      analyzerDeg: 30,
    });
    expect(offLab.powerOn).toBe(false);
    expect(offLab.electricalPowerW).toBe(0);
    expect(offLab.opticalPowerDbm).toBeNull();

    const offZeroArd = computeBenchPowerBudget({
      profile: 'arduino',
      powerOn: true,
      ledCurrentMa: 0,
      modes: 2,
      meanEta: 0.85,
      meanSqueezing: 0.3,
      analyzerDeg: 0,
    });
    expect(offZeroArd.supplyVoltageV).toBe(5.0);
    expect(offZeroArd.opticalTxPowerMw).toBe(0);

    const onLab = computeBenchPowerBudget({
      profile: 'lab',
      powerOn: true,
      ledCurrentMa: 25,
      modes: 4,
      meanEta: 0.92,
      meanSqueezing: 0.5,
      analyzerDeg: 15,
    });
    expect(onLab.supplyVoltageV).toBe(12.0);
    expect(onLab.opticalTxPowerMw).toBeGreaterThan(onLab.opticalRxPowerMw);
    expect(onLab.opticalPowerDbm).not.toBeNull();

    const onArd = computeBenchPowerBudget({
      profile: 'arduino',
      powerOn: true,
      ledCurrentMa: 20,
      modes: 4,
      meanEta: 0.9,
      meanSqueezing: 0.4,
      analyzerDeg: 30,
    });
    expect(onArd.supplyVoltageV).toBe(5.0);
    expect(onArd.arduinoPwm8Bit).toBeGreaterThan(0);
    expect(onArd.arduinoAdc10Bit).toBeGreaterThan(0);

    expect(generateArduinoOpticsSketch()).toContain('Serial.begin(115200)');
    expect(generateArduinoOpticsSketch(9600)).toContain('Serial.begin(9600)');
  });
});

describe('VUC Optical-Geometric Validator (ABCD, Gaussian Beam, Lensmaker, Waveguides, Quantum Phase-Space)', () => {
  it('enforces ABCD paraxial symplectic determinant det(M) = n_in / n_out across MIT 2.71 elements', () => {
    expect(abcdElementMatrix({ label: 'd', kind: 'free_space' }).matrix).toEqual([
      [1, 0],
      [0, 1],
    ]);
    expect(abcdElementMatrix({ label: 'l', kind: 'thin_lens' }).matrix[1][0]).toBeCloseTo(-1 / 50, 10);
    expect(abcdElementMatrix({ label: 'r', kind: 'curved_refraction' }).nOut).toBe(1.517);
    expect(abcdElementMatrix({ label: 'm', kind: 'spherical_mirror' }).matrix[1][0]).toBeCloseTo(-2 / 100, 10);

    expect(() => abcdElementMatrix({ label: 'bad', kind: 'free_space', lengthMm: -1 })).toThrow();
    expect(() => abcdElementMatrix({ label: 'bad', kind: 'thin_lens', focalLengthMm: 0 })).toThrow();
    expect(() => abcdElementMatrix({ label: 'bad', kind: 'curved_refraction', n1: 0, n2: 1.5 })).toThrow();
    expect(() => abcdElementMatrix({ label: 'bad', kind: 'curved_refraction', radiusMm: 0 })).toThrow();
    expect(() => abcdElementMatrix({ label: 'bad', kind: 'spherical_mirror', radiusMm: 0 })).toThrow();
    expect(() => propagateAbcdCascade([])).toThrow();

    const pureFree = propagateAbcdCascade([{ label: 'drift', kind: 'free_space', lengthMm: 30 }]);
    expect(pureFree.det).toBeCloseTo(1, 12);
    expect(pureFree.effectiveFocalLengthMm).toBeNull();

    const imagingCascade = propagateAbcdCascade([
      { label: 'd1', kind: 'free_space', lengthMm: 100, n1: 1.0 },
      { label: 'lens', kind: 'thin_lens', focalLengthMm: 50 },
      { label: 'd2', kind: 'free_space', lengthMm: 100, n1: 1.0 },
    ]);
    expect(imagingCascade.symplecticError).toBeLessThan(1e-12);
    expect(imagingCascade.matrix[0][1]).toBeCloseTo(0, 10);
    expect(imagingCascade.effectiveFocalLengthMm).toBeCloseTo(50, 10);
  });

  it('computes thick biconvex lens sagitta profile and validates Gaussian beam propagation', () => {
    const lens = computeBiconvexLensProfile();
    expect(lens.focalLengthMm).toBeGreaterThan(40);
    expect(lens.edgeThicknessMm).toBeLessThan(lens.centerThicknessMm);
    expect(lens.profileSamples[0].rMm).toBe(0);

    expect(() => computeBiconvexLensProfile(1.0, 40, -40)).toThrow();
    expect(() => computeBiconvexLensProfile(1.5, -10, -40)).toThrow();
    expect(() => computeBiconvexLensProfile(1.5, 40, 10)).toThrow();
    expect(() => computeBiconvexLensProfile(1.5, 40, -40, 5, 0)).toThrow();
    expect(() => computeBiconvexLensProfile(1.5, 40, -40, 5, 45)).toThrow();

    expect(() => propagateGaussianBeam(0, 0.5, [])).toThrow();
    const emptySamples = propagateGaussianBeam(632.8, 0.5, []);
    expect(emptySamples).toHaveLength(1);
    expect(emptySamples[0].wavefrontRadiusMm).toBeNull();
    expect(emptySamples[0].apertureRadiusMm).toBe(11);

    const beam = propagateGaussianBeam(632.8, 0.45, [
      { lengthMm: 45, focalLengthMm: lens.focalLengthMm, apertureRadiusMm: 11 },
      { lengthMm: 60, apertureRadiusMm: 11 },
    ]);
    expect(beam.length).toBeGreaterThan(5);
    expect(beam[1].wavefrontRadiusMm).not.toBeNull();
  });

  it('generates curved S-bend waveguides and validates full optical-geometric VUC invariants', () => {
    const identitySpec: GBSInstanceSpec = {
      ...SAMPLE_SPEC,
      interferometer: { type: 'identity' },
    };
    const straightGuides = computePhotonicWaveguideGeometry(identitySpec);
    expect(straightGuides).toHaveLength(4);
    expect(straightGuides[0].minBendRadiusMm).toBe(999);

    const curvedGuides = computePhotonicWaveguideGeometry(SAMPLE_SPEC);
    expect(curvedGuides).toHaveLength(2);
    expect(curvedGuides[0].minBendRadiusMm).toBeGreaterThan(5);

    expect(classifyUpperBound(0.5, 1, 2)).toBe('PASS');
    expect(classifyUpperBound(1.5, 1, 2)).toBe('WARN');
    expect(classifyUpperBound(3.0, 1, 2)).toBe('FAIL');
    expect(classifyUpperBound(3.0, 1)).toBe('FAIL');

    expect(classifyLowerBound(5, 3, 1)).toBe('PASS');
    expect(classifyLowerBound(2, 3, 1)).toBe('WARN');
    expect(classifyLowerBound(0.5, 3, 1)).toBe('FAIL');
    expect(classifyLowerBound(0.5, 3)).toBe('FAIL');

    const passReport = validateOpticalGeometry(SAMPLE_SPEC);
    expect(passReport.status).toBe('PASS');
    expect(passReport.metrics.abcd_symplectic_error).toBeLessThan(1e-10);
    expect(passReport.metrics.unitary_frobenius_error).toBeLessThan(1e-10);
    expect(passReport.metrics.covariance_min_diagonal).toBeGreaterThanOrEqual(1.0);
    expect(passReport.checks).toHaveLength(6);

    const warnReport = validateOpticalGeometry(SAMPLE_SPEC, {
      initialWaistMm: 0.02,
      lensApertureRadiusMm: 2.8,
      collimatorDistanceMm: 120,
      benchSpanMm: 200,
    });
    expect(warnReport.status).toBe('WARN');
  });
});

