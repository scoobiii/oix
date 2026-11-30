/**
 * Validador Óptico-Geométrico VUC (Browser + Node safe, 100% determinístico).
 * Unifica:
 *  1) Álgebra paraxial ABCD (MIT 2.71 / 6.974) e invariante simplético det(M) = n_in / n_out;
 *  2) Equação dos fabricantes de lentes biconvexas e perfil esférico real (sagita) para CAD 2D/3D;
 *  3) Propagação de feixe Gaussiano q(z) = (A q + B)/(C q + D), cintura w(z), fase de Gouy e recorte por abertura;
 *  4) Geometria curva S-bend de guias fotônicos Mach-Zehnder (MIT 6.007) com raio mínimo R_min;
 *  5) Invariantes quânticos de algoritmos GBS: unitariedade ||U†U - I||_F, hermiticidade e incerteza de Heisenberg em sigma_Q.
 */

import {
  buildGbsCovariance,
  cAbs,
  cAbs2,
  cMatDagger,
  cMatDet,
  cMatMul,
  cSub,
  validateGbsSpec,
  type GBSInstanceSpec,
} from '../gbs/engine';
import { computeSnellFresnel } from '../gbs/opticsLab';

export type Matrix2x2 = [[number, number], [number, number]];

export interface AbcdStepInput {
  label: string;
  kind: 'free_space' | 'thin_lens' | 'curved_refraction' | 'spherical_mirror';
  lengthMm?: number;
  focalLengthMm?: number;
  radiusMm?: number;
  n1?: number;
  n2?: number;
  apertureRadiusMm?: number;
}

export interface AbcdCascadeResult {
  matrix: Matrix2x2;
  det: number;
  nIn: number;
  nOut: number;
  expectedDet: number;
  symplecticError: number;
  effectiveFocalLengthMm: number | null;
}

export interface LensProfileResult {
  nGlass: number;
  r1Mm: number;
  r2Mm: number;
  centerThicknessMm: number;
  apertureRadiusMm: number;
  focalLengthMm: number;
  edgeThicknessMm: number;
  profileSamples: Array<{ rMm: number; zFrontMm: number; zBackMm: number }>;
}

export interface GaussianBeamSample {
  zMm: number;
  waistRadiusMm: number;
  wavefrontRadiusMm: number | null;
  gouyPhaseRad: number;
  apertureRadiusMm: number;
  clearanceRatio: number;
}

export interface WaveguideSegmentGeometry {
  couplingIndex: number;
  modeA: number;
  modeB: number;
  thetaRad: number;
  phiRad: number;
  lengthMm: number;
  pitchMm: number;
  minBendRadiusMm: number;
  controlPointsMm: Array<{ xMm: number; yMm: number; zMm: number }>;
}

export interface OpticalBenchDesignParams {
  wavelengthNm?: number;
  initialWaistMm?: number;
  nGlass?: number;
  lensR1Mm?: number;
  lensR2Mm?: number;
  lensCenterThicknessMm?: number;
  lensApertureRadiusMm?: number;
  collimatorDistanceMm?: number;
  benchSpanMm?: number;
}

export interface OpticalGeometryCheck {
  id: string;
  domain: 'ABCD' | 'GAUSSIAN' | 'WAVEGUIDE' | 'QUANTUM_PHASE_SPACE' | 'FRESNEL';
  status: 'PASS' | 'WARN' | 'FAIL';
  equation: string;
  measuredValue: string;
  tolerance: string;
  detail: string;
}

export interface OpticalGeometryValidationReport {
  status: 'PASS' | 'WARN' | 'FAIL';
  validator_kind: 'VUC_OPTICAL_GEOMETRIC_V2';
  mit_references: string[];
  equations: {
    abcd_det_invariant: string;
    gaussian_q_law: string;
    lensmaker_thick: string;
    heisenberg_husimi_q: string;
    unitarity: string;
  };
  metrics: {
    abcd_det: number;
    abcd_symplectic_error: number;
    lens_focal_length_mm: number;
    max_beam_waist_mm: number;
    min_aperture_clearance: number;
    min_waveguide_bend_radius_mm: number;
    unitary_frobenius_error: number;
    unitary_det_magnitude: number;
    covariance_hermiticity_error: number;
    covariance_min_diagonal: number;
    photon_conservation_error: number;
    brewster_nbk7_deg: number;
  };
  lens_profile: LensProfileResult;
  gaussian_envelope: GaussianBeamSample[];
  waveguide_segments: WaveguideSegmentGeometry[];
  checks: OpticalGeometryCheck[];
}

export function mul2x2(A: Matrix2x2, B: Matrix2x2): Matrix2x2 {
  return [
    [A[0][0] * B[0][0] + A[0][1] * B[1][0], A[0][0] * B[0][1] + A[0][1] * B[1][1]],
    [A[1][0] * B[0][0] + A[1][1] * B[1][0], A[1][0] * B[0][1] + A[1][1] * B[1][1]],
  ];
}

export function abcdElementMatrix(step: AbcdStepInput): { matrix: Matrix2x2; nIn: number; nOut: number } {
  if (step.kind === 'free_space') {
    const d = step.lengthMm ?? 0;
    if (d < 0) throw new Error('Distância de propagação livre d deve ser >= 0');
    const n = step.n1 ?? 1.0;
    return {
      matrix: [
        [1, d],
        [0, 1],
      ],
      nIn: n,
      nOut: n,
    };
  }

  if (step.kind === 'thin_lens') {
    const f = step.focalLengthMm ?? 50;
    if (f === 0) throw new Error('Distância focal da lente delgada não pode ser zero');
    return {
      matrix: [
        [1, 0],
        [-1 / f, 1],
      ],
      nIn: 1.0,
      nOut: 1.0,
    };
  }

  if (step.kind === 'curved_refraction') {
    const n1 = step.n1 ?? 1.0;
    const n2 = step.n2 ?? 1.517;
    const R = step.radiusMm ?? 50;
    if (n1 <= 0 || n2 <= 0) throw new Error('Índices de refração n1 e n2 devem ser positivos');
    if (R === 0) throw new Error('Raio de curvatura R não pode ser zero');
    return {
      matrix: [
        [1, 0],
        [-(n2 - n1) / (R * n2), n1 / n2],
      ],
      nIn: n1,
      nOut: n2,
    };
  }

  const R = step.radiusMm ?? 100;
  if (R === 0) throw new Error('Raio do espelho esférico não pode ser zero');
  return {
    matrix: [
      [1, 0],
      [-2 / R, 1],
    ],
    nIn: 1.0,
    nOut: 1.0,
  };
}

export function propagateAbcdCascade(steps: AbcdStepInput[]): AbcdCascadeResult {
  if (steps.length === 0) {
    throw new Error('Cascata ABCD requer ao menos um elemento óptico');
  }
  let total: Matrix2x2 = [
    [1, 0],
    [0, 1],
  ];
  let nIn = 1.0;
  let nOut = 1.0;

  for (let i = 0; i < steps.length; i++) {
    const el = abcdElementMatrix(steps[i]);
    if (i === 0) nIn = el.nIn;
    nOut = el.nOut;
    total = mul2x2(el.matrix, total);
  }

  const det = total[0][0] * total[1][1] - total[0][1] * total[1][0];
  const expectedDet = nIn / nOut;
  const symplecticError = Math.abs(det - expectedDet);
  const C = total[1][0];
  const effectiveFocalLengthMm = Math.abs(C) > 1e-12 ? -1 / C : null;

  return {
    matrix: total,
    det,
    nIn,
    nOut,
    expectedDet,
    symplecticError,
    effectiveFocalLengthMm,
  };
}

export function computeBiconvexLensProfile(
  nGlass = 1.517,
  r1Mm = 48,
  r2Mm = -48,
  centerThicknessMm = 6.5,
  apertureRadiusMm = 11,
  samples = 13,
): LensProfileResult {
  if (nGlass <= 1.0) throw new Error('Índice do vidro óptico deve ser > 1.0');
  if (r1Mm <= 0 || r2Mm >= 0) throw new Error('Lente biconvexa requer R1 > 0 e R2 < 0');
  if (apertureRadiusMm <= 0 || apertureRadiusMm >= Math.min(r1Mm, Math.abs(r2Mm))) {
    throw new Error('Raio da abertura deve ser positivo e menor que |R1|, |R2|');
  }

  const phi =
    (nGlass - 1) *
    (1 / r1Mm - 1 / r2Mm + ((nGlass - 1) * centerThicknessMm) / (nGlass * r1Mm * r2Mm));
  const focalLengthMm = 1 / phi;

  const profileSamples: LensProfileResult['profileSamples'] = [];
  for (let i = 0; i < samples; i++) {
    const rMm = (i / (samples - 1)) * apertureRadiusMm;
    const sag1 = r1Mm - Math.sqrt(r1Mm * r1Mm - rMm * rMm);
    const absR2 = Math.abs(r2Mm);
    const sag2 = absR2 - Math.sqrt(absR2 * absR2 - rMm * rMm);
    const zFrontMm = -centerThicknessMm / 2 + sag1;
    const zBackMm = centerThicknessMm / 2 - sag2;
    profileSamples.push({
      rMm: Number(rMm.toFixed(4)),
      zFrontMm: Number(zFrontMm.toFixed(4)),
      zBackMm: Number(zBackMm.toFixed(4)),
    });
  }

  const edgeSample = profileSamples[profileSamples.length - 1];
  const edgeThicknessMm = Number((edgeSample.zBackMm - edgeSample.zFrontMm).toFixed(4));

  return {
    nGlass,
    r1Mm,
    r2Mm,
    centerThicknessMm,
    apertureRadiusMm,
    focalLengthMm: Number(focalLengthMm.toFixed(4)),
    edgeThicknessMm,
    profileSamples,
  };
}

export function propagateGaussianBeam(
  wavelengthNm: number,
  initialWaistMm: number,
  segments: Array<{ lengthMm: number; focalLengthMm?: number; apertureRadiusMm: number }>,
): GaussianBeamSample[] {
  if (wavelengthNm <= 0 || initialWaistMm <= 0) {
    throw new Error('Comprimento de onda e cintura inicial devem ser positivos');
  }
  const lambdaMm = wavelengthNm * 1e-6;
  const zR0 = (Math.PI * initialWaistMm * initialWaistMm) / lambdaMm;
  // q = re + i*im; start at beam waist q_0 = 0 + i*z_R0
  let qRe = 0;
  let qIm = zR0;
  let zTotal = 0;
  let gouyAccum = 0;

  const evalSample = (zMm: number, qr: number, qi: number, apertureRadiusMm: number): GaussianBeamSample => {
    const denom = qr * qr + qi * qi;
    const invQRe = qr / denom;
    const invQIm = -qi / denom;
    const waistRadiusMm = Math.sqrt(Math.max(1e-12, -lambdaMm / (Math.PI * invQIm)));
    const wavefrontRadiusMm = Math.abs(invQRe) > 1e-12 ? 1 / invQRe : null;
    const gouyPhaseRad = gouyAccum + Math.atan2(qr, qi);
    return {
      zMm: Number(zMm.toFixed(3)),
      waistRadiusMm: Number(waistRadiusMm.toFixed(4)),
      wavefrontRadiusMm: wavefrontRadiusMm === null ? null : Number(wavefrontRadiusMm.toFixed(3)),
      gouyPhaseRad: Number(gouyPhaseRad.toFixed(4)),
      apertureRadiusMm,
      clearanceRatio: Number((apertureRadiusMm / Math.max(1e-6, 3 * waistRadiusMm)).toFixed(3)),
    };
  };

  const samples: GaussianBeamSample[] = [evalSample(0, qRe, qIm, segments[0]?.apertureRadiusMm ?? 11)];

  for (const seg of segments) {
    const subSteps = 4;
    const dz = seg.lengthMm / subSteps;
    for (let s = 1; s <= subSteps; s++) {
      zTotal += dz;
      qRe += dz;
      samples.push(evalSample(zTotal, qRe, qIm, seg.apertureRadiusMm));
    }
    if (seg.focalLengthMm !== undefined && seg.focalLengthMm !== 0) {
      // q' = q / (1 - q / f)
      const c = -1 / seg.focalLengthMm;
      const denRe = c * qRe + 1;
      const denIm = c * qIm;
      const den2 = denRe * denRe + denIm * denIm;
      const nextRe = (qRe * denRe + qIm * denIm) / den2;
      const nextIm = (qIm * denRe - qRe * denIm) / den2;
      gouyAccum += Math.atan2(qRe, qIm) - Math.atan2(nextRe, nextIm);
      qRe = nextRe;
      qIm = nextIm;
      samples.push(evalSample(zTotal, qRe, qIm, seg.apertureRadiusMm));
    }
  }

  return samples;
}

/**
 * Gera curvas S-bend suaves (cosseno elevado) para guias de onda fotônicos integrados,
 * calculando o raio mínimo de curvatura analítico R_min = L^2 / (2 * pi^2 * offset).
 */
export function computePhotonicWaveguideGeometry(
  spec: GBSInstanceSpec,
  benchLengthMm = 120,
  modePitchMm = 9,
): WaveguideSegmentGeometry[] {
  const couplings = spec.interferometer.couplings ?? [];
  if (couplings.length === 0) {
    // Fallback for identity / unitary_matrix specs: smooth parallel waveguides
    return Array.from({ length: spec.modes }, (_, m) => {
      const y = (m - (spec.modes - 1) / 2) * modePitchMm;
      return {
        couplingIndex: m,
        modeA: m,
        modeB: m,
        thetaRad: 0,
        phiRad: 0,
        lengthMm: benchLengthMm,
        pitchMm: modePitchMm,
        minBendRadiusMm: 999,
        controlPointsMm: [
          { xMm: -benchLengthMm / 2, yMm: y, zMm: 0 },
          { xMm: 0, yMm: y, zMm: 0 },
          { xMm: benchLengthMm / 2, yMm: y, zMm: 0 },
        ],
      };
    });
  }

  const slotLen = benchLengthMm / couplings.length;
  return couplings.map((c, idx) => {
    const xStart = -benchLengthMm / 2 + idx * slotLen;
    const xEnd = xStart + slotLen;
    const yA = (c.modeA - (spec.modes - 1) / 2) * modePitchMm;
    const yB = (c.modeB - (spec.modes - 1) / 2) * modePitchMm;
    const yMid = 0.5 * (yA + yB);
    const offset = Math.max(0.5, Math.abs(yB - yA) * 0.42);
    // Raised cosine S-bend half-segment length = slotLen * 0.45
    const segL = slotLen * 0.45;
    const minBendRadiusMm = Number(((segL * segL) / (0.5 * Math.PI * Math.PI * offset)).toFixed(2));
    const dir = yA <= yB ? 1 : -1;

    return {
      couplingIndex: idx,
      modeA: c.modeA,
      modeB: c.modeB,
      thetaRad: c.theta,
      phiRad: c.phi,
      lengthMm: Number(slotLen.toFixed(2)),
      pitchMm: modePitchMm,
      minBendRadiusMm,
      controlPointsMm: [
        { xMm: Number(xStart.toFixed(2)), yMm: Number(yA.toFixed(2)), zMm: 0 },
        { xMm: Number((xStart + slotLen * 0.35).toFixed(2)), yMm: Number((yMid - dir * 0.9).toFixed(2)), zMm: 0.4 },
        { xMm: Number((xStart + slotLen * 0.65).toFixed(2)), yMm: Number((yMid + dir * 0.9).toFixed(2)), zMm: 0.4 },
        { xMm: Number(xEnd.toFixed(2)), yMm: Number(yB.toFixed(2)), zMm: 0 },
      ],
    };
  });
}

export function classifyUpperBound(value: number, passMax: number, warnMax?: number): 'PASS' | 'WARN' | 'FAIL' {
  if (value <= passMax) return 'PASS';
  if (warnMax !== undefined && value <= warnMax) return 'WARN';
  return 'FAIL';
}

export function classifyLowerBound(value: number, passMin: number, warnMin?: number): 'PASS' | 'WARN' | 'FAIL' {
  if (value >= passMin) return 'PASS';
  if (warnMin !== undefined && value >= warnMin) return 'WARN';
  return 'FAIL';
}

/**
 * Executa a validação Óptico-Geométrica completa para o VUC:
 * equações paraxiais ABCD, perfil de lente biconvexa, propagação Gaussiana, guias curvos
 * e invariantes de fase quântica do circuito GBS.
 */
export function validateOpticalGeometry(
  spec: GBSInstanceSpec,
  design: OpticalBenchDesignParams = {},
): OpticalGeometryValidationReport {
  validateGbsSpec(spec);

  const wavelengthNm = design.wavelengthNm ?? 632.8;
  const initialWaistMm = design.initialWaistMm ?? 0.45;
  const nGlass = design.nGlass ?? 1.517;
  const lensR1Mm = design.lensR1Mm ?? 48;
  const lensR2Mm = design.lensR2Mm ?? -48;
  const lensCenterThicknessMm = design.lensCenterThicknessMm ?? 6.5;
  const lensApertureRadiusMm = design.lensApertureRadiusMm ?? 11;
  const collimatorDistanceMm = design.collimatorDistanceMm ?? 46;
  const benchSpanMm = design.benchSpanMm ?? 160;

  // 1. Thick biconvex lens profile + ABCD paraxial cascade
  const lensProfile = computeBiconvexLensProfile(
    nGlass,
    lensR1Mm,
    lensR2Mm,
    lensCenterThicknessMm,
    lensApertureRadiusMm,
  );

  const abcd = propagateAbcdCascade([
    { label: 'Espaço livre fonte -> lente colimadora', kind: 'free_space', lengthMm: collimatorDistanceMm, n1: 1.0 },
    {
      label: 'Face frontal lente N-BK7 (R1)',
      kind: 'curved_refraction',
      radiusMm: lensR1Mm,
      n1: 1.0,
      n2: nGlass,
    },
    { label: 'Espessura interna vidro N-BK7', kind: 'free_space', lengthMm: lensCenterThicknessMm, n1: nGlass },
    {
      label: 'Face traseira lente N-BK7 (R2)',
      kind: 'curved_refraction',
      radiusMm: lensR2Mm,
      n1: nGlass,
      n2: 1.0,
    },
    { label: 'Braço interferômetro -> focalização', kind: 'free_space', lengthMm: benchSpanMm * 0.5, n1: 1.0 },
    { label: 'Espelho esférico parabólico auxiliar', kind: 'spherical_mirror', radiusMm: 140 },
    { label: 'Braço retorno -> fotodetector', kind: 'free_space', lengthMm: benchSpanMm * 0.5, n1: 1.0 },
  ]);

  // 2. Gaussian beam q-parameter propagation along the bench
  const gaussianEnvelope = propagateGaussianBeam(wavelengthNm, initialWaistMm, [
    { lengthMm: collimatorDistanceMm, focalLengthMm: lensProfile.focalLengthMm, apertureRadiusMm: lensApertureRadiusMm },
    { lengthMm: benchSpanMm * 0.5, focalLengthMm: 70, apertureRadiusMm: 12.7 },
    { lengthMm: benchSpanMm * 0.5, apertureRadiusMm: 9.0 },
  ]);

  const maxBeamWaistMm = Math.max(...gaussianEnvelope.map((g) => g.waistRadiusMm));
  const minApertureClearance = Math.min(...gaussianEnvelope.map((g) => g.clearanceRatio));

  // 3. Curved photonic waveguides (MIT 6.007)
  const waveguideSegments = computePhotonicWaveguideGeometry(spec);
  const minBendRadiusMm = Math.min(...waveguideSegments.map((w) => w.minBendRadiusMm));

  // 4. Quantum GBS equations: unitarity, Husimi-Q Hermiticity, Heisenberg bound, photon conservation
  const { U, sigmaQ } = buildGbsCovariance(spec);
  const M = spec.modes;
  const udagU = cMatMul(cMatDagger(U), U);
  let frobSq = 0;
  for (let i = 0; i < M; i++) {
    for (let j = 0; j < M; j++) {
      const targetRe = i === j ? 1 : 0;
      frobSq += cAbs2(cSub(udagU[i][j], { re: targetRe, im: 0 }));
    }
  }
  const unitaryFrobErr = Math.sqrt(frobSq);
  const unitaryDetMag = cAbs(cMatDet(U));

  let hermSq = 0;
  let minDiag = Infinity;
  let traceMeanPhotons = 0;
  const sigmaDag = cMatDagger(sigmaQ);
  for (let i = 0; i < 2 * M; i++) {
    if (sigmaQ[i][i].re < minDiag) minDiag = sigmaQ[i][i].re;
    if (i < M) traceMeanPhotons += sigmaQ[i][i].re - 1.0;
    for (let j = 0; j < 2 * M; j++) {
      hermSq += cAbs2(cSub(sigmaQ[i][j], sigmaDag[i][j]));
    }
  }
  const covHermErr = Math.sqrt(hermSq);
  let expectedPhotons = 0;
  for (let i = 0; i < M; i++) {
    let modeInputPhotons = 0;
    for (let j = 0; j < M; j++) {
      modeInputPhotons += cAbs2(U[i][j]) * Math.sinh(spec.squeezing[j]) ** 2;
    }
    expectedPhotons += spec.transmissivity[i] * modeInputPhotons;
  }
  const photonConservationErr = Math.abs(traceMeanPhotons - expectedPhotons);

  // 5. MIT 2.71 Snell / Fresnel / Brewster check for N-BK7
  const snellNbk7 = computeSnellFresnel(1.0, nGlass, 45);
  const brewsterEval = computeSnellFresnel(1.0, nGlass, snellNbk7.brewsterAngleDeg);

  const checks: OpticalGeometryCheck[] = [
    {
      id: 'abcd-symplectic',
      domain: 'ABCD',
      status: classifyUpperBound(abcd.symplecticError, 1e-9),
      equation: 'det(M_ABCD) = A·D - B·C = n_in / n_out',
      measuredValue: `det=${abcd.det.toFixed(9)}, erro=${abcd.symplecticError.toExponential(2)}`,
      tolerance: '< 1e-9',
      detail: 'Conservação de espacejamento de raios paraxiais (invariante de Lagrange-Helmholtz, MIT 2.71).',
    },
    {
      id: 'gaussian-clearance',
      domain: 'GAUSSIAN',
      status: classifyLowerBound(minApertureClearance, 1.0, 0.7),
      equation: 'w(z) = w0·sqrt(1 + (z/zR)^2),  a_ap >= 3·w(z)',
      measuredValue: `w_max=${maxBeamWaistMm.toFixed(3)} mm, folga=${minApertureClearance.toFixed(2)}x`,
      tolerance: '>= 1.00x (critério 3σ)',
      detail: 'Garante transmissão >= 99,97% da potência Gaussiana sem difração por recorte de borda (MIT 6.974).',
    },
    {
      id: 'waveguide-bend',
      domain: 'WAVEGUIDE',
      status: classifyLowerBound(minBendRadiusMm, 5.0, 2.5),
      equation: 'R_min = L^2 / (0.5 · π^2 · Δy) >= 5.0 mm',
      measuredValue: `R_min=${minBendRadiusMm.toFixed(2)} mm`,
      tolerance: '>= 5.00 mm',
      detail: 'Curvatura S-bend suave para guias Mach-Zehnder evitando perdas por macro-curvatura (MIT 6.007).',
    },
    {
      id: 'quantum-unitarity',
      domain: 'QUANTUM_PHASE_SPACE',
      status: classifyUpperBound(Math.max(unitaryFrobErr, Math.abs(unitaryDetMag - 1)), 1e-8),
      equation: '||U†U - I_M||_F = 0,  |det(U)| = 1',
      measuredValue: `||U†U-I||=${unitaryFrobErr.toExponential(2)}, |det(U)|=${unitaryDetMag.toFixed(8)}`,
      tolerance: '< 1e-8',
      detail: 'Verifica conservação unitária do interferômetro de Clements/beamsplitters no algoritmo GBS.',
    },
    {
      id: 'quantum-heisenberg-sigmaq',
      domain: 'QUANTUM_PHASE_SPACE',
      status: classifyUpperBound(Math.max(covHermErr, photonConservationErr, Math.max(0, 1.0 - minDiag)), 1e-8),
      equation: 'σ_Q = σ_out + 0.5·I >= I  (incerteza Heisenberg) & Σ<n_i> = Σ η_i sinh²(r_i)',
      measuredValue: `min(diag σ_Q)=${minDiag.toFixed(6)}, Δ<n>=${photonConservationErr.toExponential(2)}`,
      tolerance: 'diag >= 1.0, Δ<n> < 1e-8',
      detail: 'Valida positividade física da matriz de covariância Husimi-Q e balanço de fótons após perdas.',
    },
    {
      id: 'fresnel-brewster',
      domain: 'FRESNEL',
      status: classifyUpperBound(brewsterEval.reflectanceP, 1e-12),
      equation: 'θ_B = arctan(n2/n1)  ⇒  R_p(θ_B) = 0',
      measuredValue: `θ_B=${snellNbk7.brewsterAngleDeg.toFixed(3)}°, R_p=${brewsterEval.reflectanceP.toExponential(2)}`,
      tolerance: 'R_p < 1e-12',
      detail: 'Confirma anulação da reflexão polarizada p no ângulo de Brewster do vidro N-BK7 (MIT 2.71).',
    },
  ];

  const statusOrder: Record<'PASS' | 'WARN' | 'FAIL', number> = { PASS: 0, WARN: 1, FAIL: 2 };
  const overallStatus = checks.reduce<'PASS' | 'WARN' | 'FAIL'>(
    (worst, chk) => (statusOrder[chk.status] > statusOrder[worst] ? chk.status : worst),
    'PASS',
  );

  return {
    status: overallStatus,
    validator_kind: 'VUC_OPTICAL_GEOMETRIC_V2',
    mit_references: ['MIT 2.71 Optics', 'MIT 6.161 Modern Optics Lab', 'MIT 6.007 EM Energy', 'MIT 6.974 Photonics', 'MIT 8.02 Interferometry'],
    equations: {
      abcd_det_invariant: 'det(M_ABCD) = A*D - B*C = n_in / n_out',
      gaussian_q_law: 'q_out = (A*q_in + B) / (C*q_in + D),  1/q = 1/R - i*lambda/(pi*n*w^2)',
      lensmaker_thick: '1/f = (n - 1) * [1/R1 - 1/R2 + (n - 1)*d / (n*R1*R2)]',
      heisenberg_husimi_q: 'sigma_Q = K*sigma_in*K^dagger + (I - 0.5*K*K^dagger) >= I_2M',
      unitarity: '||U^dagger * U - I_M||_F = 0',
    },
    metrics: {
      abcd_det: Number(abcd.det.toFixed(9)),
      abcd_symplectic_error: Number(abcd.symplecticError.toExponential(4)),
      lens_focal_length_mm: lensProfile.focalLengthMm,
      max_beam_waist_mm: Number(maxBeamWaistMm.toFixed(4)),
      min_aperture_clearance: Number(minApertureClearance.toFixed(3)),
      min_waveguide_bend_radius_mm: minBendRadiusMm,
      unitary_frobenius_error: Number(unitaryFrobErr.toExponential(4)),
      unitary_det_magnitude: Number(unitaryDetMag.toFixed(9)),
      covariance_hermiticity_error: Number(covHermErr.toExponential(4)),
      covariance_min_diagonal: Number(minDiag.toFixed(6)),
      photon_conservation_error: Number(photonConservationErr.toExponential(4)),
      brewster_nbk7_deg: Number(snellNbk7.brewsterAngleDeg.toFixed(4)),
    },
    lens_profile: lensProfile,
    gaussian_envelope: gaussianEnvelope,
    waveguide_segments: waveguideSegments,
    checks,
  };
}
