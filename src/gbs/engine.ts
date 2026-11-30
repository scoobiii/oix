/**
 * GBS-ARM64 Classical Photonic Simulator Engine (Pure TypeScript, Browser + Node safe).
 * Implements exact Gaussian covariance construction with loss channels,
 * Bjorklund eigenvalue-trace Hafnian (PNR), Quesada Torontonian (Threshold),
 * brute-force perfect-matching oracle for small n, and deterministic seeded sampling.
 */

export interface Complex {
  re: number;
  im: number;
}

export const C = (re: number, im = 0): Complex => ({ re, im });
export const cAdd = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im });
export const cSub = (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im });
export const cMul = (a: Complex, b: Complex): Complex => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
});
export const cDiv = (a: Complex, b: Complex): Complex => {
  const denom = b.re * b.re + b.im * b.im;
  if (denom === 0) throw new Error('Complex division by zero');
  return {
    re: (a.re * b.re + a.im * b.im) / denom,
    im: (a.im * b.re - a.re * b.im) / denom,
  };
};
export const cConj = (a: Complex): Complex => ({ re: a.re, im: -a.im });
export const cAbs2 = (a: Complex): number => a.re * a.re + a.im * a.im;
export const cAbs = (a: Complex): number => Math.hypot(a.re, a.im);

export type CMatrix = Complex[][];

export function cMatZeros(rows: number, cols: number): CMatrix {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => C(0, 0)));
}

export function cMatIdentity(n: number): CMatrix {
  const m = cMatZeros(n, n);
  for (let i = 0; i < n; i++) m[i][i] = C(1, 0);
  return m;
}

export function cMatMul(A: CMatrix, B: CMatrix): CMatrix {
  const r = A.length;
  const kLen = A[0].length;
  const c = B[0].length;
  const out = cMatZeros(r, c);
  for (let i = 0; i < r; i++) {
    for (let k = 0; k < kLen; k++) {
      const aik = A[i][k];
      if (aik.re === 0 && aik.im === 0) continue;
      for (let j = 0; j < c; j++) {
        out[i][j] = cAdd(out[i][j], cMul(aik, B[k][j]));
      }
    }
  }
  return out;
}

export function cMatDagger(A: CMatrix): CMatrix {
  const r = A.length;
  const c = A[0].length;
  const out = cMatZeros(c, r);
  for (let i = 0; i < r; i++) {
    for (let j = 0; j < c; j++) {
      out[j][i] = cConj(A[i][j]);
    }
  }
  return out;
}

export function cMatDet(A: CMatrix): Complex {
  const n = A.length;
  if (n === 0) return C(1, 0);
  const M = A.map((row) => row.map((v) => ({ ...v })));
  let det = C(1, 0);
  let sign = 1;

  for (let col = 0; col < n; col++) {
    let pivot = col;
    let maxVal = cAbs2(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = cAbs2(M[row][col]);
      if (val > maxVal) {
        maxVal = val;
        pivot = row;
      }
    }
    if (maxVal < 1e-24) return C(0, 0);
    if (pivot !== col) {
      [M[col], M[pivot]] = [M[pivot], M[col]];
      sign = -sign;
    }
    const pivVal = M[col][col];
    det = cMul(det, pivVal);
    for (let row = col + 1; row < n; row++) {
      const factor = cDiv(M[row][col], pivVal);
      if (factor.re === 0 && factor.im === 0) continue;
      for (let k = col; k < n; k++) {
        M[row][k] = cSub(M[row][k], cMul(factor, M[col][k]));
      }
    }
  }
  return sign === 1 ? det : C(-det.re, -det.im);
}

export function cMatInv(A: CMatrix): CMatrix {
  const n = A.length;
  const aug = A.map((row, i) => [
    ...row.map((v) => ({ ...v })),
    ...Array.from({ length: n }, (_, j) => (i === j ? C(1, 0) : C(0, 0))),
  ]);

  for (let col = 0; col < n; col++) {
    let pivot = col;
    let maxVal = cAbs2(aug[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = cAbs2(aug[row][col]);
      if (val > maxVal) {
        maxVal = val;
        pivot = row;
      }
    }
    if (maxVal < 1e-24) throw new Error('Singular matrix cannot be inverted');
    if (pivot !== col) {
      [aug[col], aug[pivot]] = [aug[pivot], aug[col]];
    }
    const pivVal = aug[col][col];
    for (let j = 0; j < 2 * n; j++) {
      aug[col][j] = cDiv(aug[col][j], pivVal);
    }
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = aug[row][col];
      if (factor.re === 0 && factor.im === 0) continue;
      for (let j = 0; j < 2 * n; j++) {
        aug[row][j] = cSub(aug[row][j], cMul(factor, aug[col][j]));
      }
    }
  }
  return aug.map((row) => row.slice(n));
}

export interface BeamSplitterCoupling {
  modeA: number;
  modeB: number;
  theta: number;
  phi: number;
}

export interface GBSInterferometerSpec {
  type: 'beamsplitter_mesh' | 'unitary_matrix' | 'identity';
  couplings?: BeamSplitterCoupling[];
  unitaryReal?: number[][];
  unitaryImag?: number[][];
}

export type GBSMethodLabel = 'SIMULACAO_EXATA' | 'SIMULACAO_APROXIMADA';
export type GBSDetectorType = 'pnr' | 'threshold';

export interface GBSInstanceSpec {
  name: string;
  modes: number;
  squeezing: number[];
  interferometer: GBSInterferometerSpec;
  transmissivity: number[];
  detector: GBSDetectorType;
  photonCutoff: number;
  shots: number;
  seed: number;
  method: GBSMethodLabel;
}

export function validateGbsSpec(spec: GBSInstanceSpec): void {
  if (!spec || typeof spec !== 'object') throw new Error('Especificação GBS ausente');
  if (!Number.isInteger(spec.modes) || spec.modes < 1 || spec.modes > 6) {
    throw new Error('modes deve ser inteiro entre 1 e 6 no emulador tratável');
  }
  if (!Array.isArray(spec.squeezing) || spec.squeezing.length !== spec.modes) {
    throw new Error(`squeezing deve ter exatamente ${spec.modes} elementos`);
  }
  for (const r of spec.squeezing) {
    if (typeof r !== 'number' || !Number.isFinite(r) || r < 0 || r > 1.8) {
      throw new Error('Cada parâmetro squeezing r_k deve estar em [0, 1.8]');
    }
  }
  if (!Array.isArray(spec.transmissivity) || spec.transmissivity.length !== spec.modes) {
    throw new Error(`transmissivity deve ter exatamente ${spec.modes} elementos`);
  }
  for (const eta of spec.transmissivity) {
    if (typeof eta !== 'number' || !Number.isFinite(eta) || eta < 0 || eta > 1) {
      throw new Error('Cada transmissividade eta_k deve estar em [0, 1]');
    }
  }
  if (!Number.isInteger(spec.photonCutoff) || spec.photonCutoff < 1 || spec.photonCutoff > 8) {
    throw new Error('photonCutoff deve ser inteiro entre 1 e 8');
  }
  if (!Number.isInteger(spec.shots) || spec.shots < 1 || spec.shots > 50000) {
    throw new Error('shots deve ser inteiro entre 1 e 50000');
  }
  if (!Number.isInteger(spec.seed) || spec.seed < 0) {
    throw new Error('seed deve ser inteiro >= 0');
  }
  if (spec.detector !== 'pnr' && spec.detector !== 'threshold') {
    throw new Error('detector deve ser pnr ou threshold');
  }
  if (spec.method !== 'SIMULACAO_EXATA' && spec.method !== 'SIMULACAO_APROXIMADA') {
    throw new Error('method deve ser SIMULACAO_EXATA ou SIMULACAO_APROXIMADA');
  }
  if (!spec.interferometer || !['beamsplitter_mesh', 'unitary_matrix', 'identity'].includes(spec.interferometer.type)) {
    throw new Error('Tipo de interferômetro inválido');
  }
  if (spec.interferometer.type === 'beamsplitter_mesh') {
    const couplings = spec.interferometer.couplings ?? [];
    for (const c of couplings) {
      if (
        !Number.isInteger(c.modeA) ||
        !Number.isInteger(c.modeB) ||
        c.modeA < 0 ||
        c.modeB < 0 ||
        c.modeA >= spec.modes ||
        c.modeB >= spec.modes ||
        c.modeA === c.modeB
      ) {
        throw new Error(`Acoplamento inválido entre modos ${c.modeA} e ${c.modeB}`);
      }
      if (!Number.isFinite(c.theta) || !Number.isFinite(c.phi)) {
        throw new Error('Ângulos theta e phi do divisor de feixe devem ser finitos');
      }
    }
  }
}

export function buildUnitaryMatrix(spec: GBSInstanceSpec): CMatrix {
  validateGbsSpec(spec);
  const M = spec.modes;

  if (spec.interferometer.type === 'identity') {
    return cMatIdentity(M);
  }

  if (spec.interferometer.type === 'unitary_matrix') {
    const re = spec.interferometer.unitaryReal;
    const im = spec.interferometer.unitaryImag;
    if (!re || re.length !== M || re.some((row) => row.length !== M)) {
      throw new Error(`unitaryReal deve ser matriz ${M}x${M}`);
    }
    const U = cMatZeros(M, M);
    for (let i = 0; i < M; i++) {
      for (let j = 0; j < M; j++) {
        U[i][j] = C(re[i][j], im && im[i] ? im[i][j] : 0);
      }
    }
    const prod = cMatMul(cMatDagger(U), U);
    let frobErr = 0;
    for (let i = 0; i < M; i++) {
      for (let j = 0; j < M; j++) {
        const target = i === j ? C(1, 0) : C(0, 0);
        frobErr += cAbs2(cSub(prod[i][j], target));
      }
    }
    if (Math.sqrt(frobErr) > 1e-6) {
      throw new Error(`Matriz fornecida não é unitária (||U†U - I||_F = ${Math.sqrt(frobErr).toExponential(2)})`);
    }
    return U;
  }

  let U = cMatIdentity(M);
  for (const bs of spec.interferometer.couplings ?? []) {
    const step = cMatIdentity(M);
    const cosT = Math.cos(bs.theta);
    const sinT = Math.sin(bs.theta);
    const expPhi = C(Math.cos(bs.phi), Math.sin(bs.phi));
    const expNegPhi = C(Math.cos(bs.phi), -Math.sin(bs.phi));
    // T(theta, phi) unitary 2x2 beamsplitter block
    step[bs.modeA][bs.modeA] = cMul(expPhi, C(cosT, 0));
    step[bs.modeA][bs.modeB] = C(-sinT, 0);
    step[bs.modeB][bs.modeA] = cMul(expPhi, C(sinT, 0));
    step[bs.modeB][bs.modeB] = C(cosT, 0);
    // Keep convention deterministic & unitary: U_step^\dagger U_step = I
    void expNegPhi;
    U = cMatMul(step, U);
  }
  return U;
}

export interface CovarianceMatrices {
  U: CMatrix;
  sigmaQ: CMatrix;
  detSigmaQ: number;
  A: CMatrix;
  O: CMatrix;
}

/**
 * Builds the 2M x 2M Husimi Q-covariance matrix sigmaQ in (a_1..a_M, a_1^†..a_M^†) basis,
 * applying unitary U followed by per-mode beam-splitter loss eta_k.
 */
export function buildGbsCovariance(spec: GBSInstanceSpec): CovarianceMatrices {
  const U = buildUnitaryMatrix(spec);
  const M = spec.modes;

  // Pure squeezed vacuum covariance in (a, a^\dagger) before interferometer:
  // sigma_aa^\dagger = sigma_a^\dagger a = 0.5 * cosh(2r), sigma_aa = sigma_a^\dagger a^\dagger = 0.5 * sinh(2r)
  const sigmaIn = cMatZeros(2 * M, 2 * M);
  for (let m = 0; m < M; m++) {
    const r = spec.squeezing[m];
    const ch = 0.5 * Math.cosh(2 * r);
    const sh = 0.5 * Math.sinh(2 * r);
    sigmaIn[m][m] = C(ch, 0);
    sigmaIn[M + m][M + m] = C(ch, 0);
    sigmaIn[m][M + m] = C(sh, 0);
    sigmaIn[M + m][m] = C(sh, 0);
  }

  // Channel matrix K = diag(sqrt(eta)) * U \oplus diag(sqrt(eta)) * U^*
  const K = cMatZeros(2 * M, 2 * M);
  for (let i = 0; i < M; i++) {
    const sEta = Math.sqrt(spec.transmissivity[i]);
    for (let j = 0; j < M; j++) {
      K[i][j] = C(sEta * U[i][j].re, sEta * U[i][j].im);
      K[M + i][M + j] = C(sEta * U[i][j].re, -sEta * U[i][j].im);
    }
  }

  const Kdag = cMatDagger(K);
  const transported = cMatMul(cMatMul(K, sigmaIn), Kdag);
  const KKd = cMatMul(K, Kdag);

  // sigma_out = K sigma_in K^\dagger + 0.5 * (I - K K^\dagger)
  // sigmaQ = sigma_out + 0.5 * I
  const sigmaQ = cMatZeros(2 * M, 2 * M);
  for (let i = 0; i < 2 * M; i++) {
    for (let j = 0; j < 2 * M; j++) {
      const vacTerm = i === j ? 1.0 - 0.5 * KKd[i][j].re : -0.5 * KKd[i][j].re;
      const vacImag = -0.5 * KKd[i][j].im;
      sigmaQ[i][j] = C(transported[i][j].re + vacTerm, transported[i][j].im + vacImag);
    }
  }

  const detSigmaQ = cMatDet(sigmaQ).re;
  const invSigmaQ = cMatInv(sigmaQ);

  // O = I - sigmaQ^-1
  const O = cMatZeros(2 * M, 2 * M);
  for (let i = 0; i < 2 * M; i++) {
    for (let j = 0; j < 2 * M; j++) {
      O[i][j] = C((i === j ? 1 : 0) - invSigmaQ[i][j].re, -invSigmaQ[i][j].im);
    }
  }

  // A = X_{2M} * O where X_{2M} swaps block 0..M-1 with M..2M-1
  const A = cMatZeros(2 * M, 2 * M);
  for (let i = 0; i < M; i++) {
    for (let j = 0; j < 2 * M; j++) {
      A[i][j] = { ...O[M + i][j] };
      A[M + i][j] = { ...O[i][j] };
    }
  }

  return { U, sigmaQ, detSigmaQ, A, O };
}

/**
 * Exact Hafnian via Bjorklund's inclusion-exclusion trace formula in O(n^3 2^n),
 * where matrix dimension is 2n x 2n. Diagonal entries are ignored (no self-loops).
 */
export function hafnianExact(matrix: CMatrix): Complex {
  const dim = matrix.length;
  if (dim === 0) return C(1, 0);
  if (dim % 2 !== 0) return C(0, 0);
  const n = dim / 2;

  const clean = matrix.map((row, i) => row.map((v, j) => (i === j ? C(0, 0) : { ...v })));
  let total = C(0, 0);

  const subsets = 1 << n;
  for (let mask = 1; mask < subsets; mask++) {
    const activePairs: number[] = [];
    for (let p = 0; p < n; p++) {
      if ((mask & (1 << p)) !== 0) activePairs.push(p);
    }
    const k = activePairs.length;
    const subDim = 2 * k;

    // Build B = X_{2k} * A_Z directly: row 2i gets row 2i+1 of A_Z, row 2i+1 gets row 2i of A_Z
    const B = cMatZeros(subDim, subDim);
    for (let r = 0; r < k; r++) {
      const pR = activePairs[r];
      for (let c = 0; c < k; c++) {
        const pC = activePairs[c];
        B[2 * r][2 * c] = clean[2 * pR + 1][2 * pC];
        B[2 * r][2 * c + 1] = clean[2 * pR + 1][2 * pC + 1];
        B[2 * r + 1][2 * c] = clean[2 * pR][2 * pC];
        B[2 * r + 1][2 * c + 1] = clean[2 * pR][2 * pC + 1];
      }
    }

    // Compute traces t_m = Tr(B^m) / (2m) for m = 1..n
    const t: Complex[] = [C(0, 0)];
    let Bpow = B;
    for (let m = 1; m <= n; m++) {
      let tr = C(0, 0);
      for (let idx = 0; idx < subDim; idx++) {
        tr = cAdd(tr, Bpow[idx][idx]);
      }
      t.push(C(tr.re / (2 * m), tr.im / (2 * m)));
      if (m < n) {
        Bpow = cMatMul(Bpow, B);
      }
    }

    // c_0 = 1; c_j = (1/j) * sum_{m=1..j} m * t_m * c_{j-m}
    const coeffs: Complex[] = [C(1, 0)];
    for (let j = 1; j <= n; j++) {
      let acc = C(0, 0);
      for (let m = 1; m <= j; m++) {
        const term = cMul(C(m * t[m].re, m * t[m].im), coeffs[j - m]);
        acc = cAdd(acc, term);
      }
      coeffs.push(C(acc.re / j, acc.im / j));
    }

    const sign = (n - k) % 2 === 0 ? 1 : -1;
    total = cAdd(total, C(sign * coeffs[n].re, sign * coeffs[n].im));
  }

  return total;
}

/**
 * Independent brute-force perfect-matching oracle for small matrices (2n <= 8).
 */
export function hafnianBruteForce(matrix: CMatrix): Complex {
  const dim = matrix.length;
  if (dim === 0) return C(1, 0);
  if (dim % 2 !== 0) return C(0, 0);

  const used = new Array<boolean>(dim).fill(false);

  function recurse(firstFree: number): Complex {
    while (firstFree < dim && used[firstFree]) firstFree++;
    if (firstFree >= dim) return C(1, 0);

    used[firstFree] = true;
    let sum = C(0, 0);
    for (let partner = firstFree + 1; partner < dim; partner++) {
      if (used[partner]) continue;
      const w = matrix[firstFree][partner];
      used[partner] = true;
      const sub = recurse(firstFree + 1);
      sum = cAdd(sum, cMul(w, sub));
      used[partner] = false;
    }
    used[firstFree] = false;
    return sum;
  }

  return recurse(0);
}

/**
 * Exact Torontonian for threshold click pattern c in {0, 1}^M.
 */
export function torontonianExact(O: CMatrix, clicks: number[]): number {
  const M = clicks.length;
  const activeModes: number[] = [];
  for (let m = 0; m < M; m++) {
    if (clicks[m] === 1) activeModes.push(m);
  }
  const k = activeModes.length;
  if (k === 0) return 1;

  let sum = 0;
  const subsets = 1 << k;
  for (let mask = 0; mask < subsets; mask++) {
    const subModes: number[] = [];
    for (let i = 0; i < k; i++) {
      if ((mask & (1 << i)) !== 0) subModes.push(activeModes[i]);
    }
    const zLen = subModes.length;
    const sign = (k - zLen) % 2 === 0 ? 1 : -1;
    if (zLen === 0) {
      sum += sign;
      continue;
    }

    const indices = [...subModes, ...subModes.map((m) => M + m)];
    const dim = indices.length;
    const mat = cMatZeros(dim, dim);
    for (let r = 0; r < dim; r++) {
      for (let c = 0; c < dim; c++) {
        mat[r][c] = C(
          (r === c ? 1 : 0) - O[indices[r]][indices[c]].re,
          -O[indices[r]][indices[c]].im,
        );
      }
    }
    const detVal = Math.max(1e-30, cMatDet(mat).re);
    sum += sign / Math.sqrt(detVal);
  }
  return sum;
}

function factorial(n: number): number {
  let f = 1;
  for (let i = 2; i <= n; i++) f *= i;
  return f;
}

export function pnrProbabilityExact(cov: CovarianceMatrices, counts: number[]): number {
  const M = counts.length;
  const totalPhotons = counts.reduce((a, b) => a + b, 0);
  if (totalPhotons === 0) {
    return 1 / Math.sqrt(cov.detSigmaQ);
  }

  const indices: number[] = [];
  for (let m = 0; m < M; m++) {
    for (let c = 0; c < counts[m]; c++) {
      indices.push(m);
    }
  }
  for (let m = 0; m < M; m++) {
    for (let c = 0; c < counts[m]; c++) {
      indices.push(M + m);
    }
  }

  const subDim = indices.length;
  const subA = cMatZeros(subDim, subDim);
  for (let i = 0; i < subDim; i++) {
    for (let j = 0; j < subDim; j++) {
      subA[i][j] = cov.A[indices[i]][indices[j]];
    }
  }

  const haf = hafnianExact(subA);
  let factProd = 1;
  for (const n of counts) factProd *= factorial(n);

  const p = haf.re / (Math.sqrt(cov.detSigmaQ) * factProd);
  return Math.max(0, p);
}

export function thresholdProbabilityExact(cov: CovarianceMatrices, clicks: number[]): number {
  const tor = torontonianExact(cov.O, clicks);
  return Math.max(0, tor / Math.sqrt(cov.detSigmaQ));
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function enumerateOutcomePatterns(modes: number, detector: GBSDetectorType, photonCutoff: number): number[][] {
  const patterns: number[][] = [];
  const current = new Array<number>(modes).fill(0);

  if (detector === 'threshold') {
    const total = 1 << modes;
    for (let mask = 0; mask < total; mask++) {
      const row = new Array<number>(modes);
      for (let m = 0; m < modes; m++) {
        row[m] = (mask >> (modes - 1 - m)) & 1;
      }
      patterns.push(row);
    }
    return patterns;
  }

  function gen(modeIdx: number, remaining: number): void {
    if (modeIdx === modes) {
      patterns.push([...current]);
      return;
    }
    for (let n = 0; n <= remaining; n++) {
      current[modeIdx] = n;
      gen(modeIdx + 1, remaining - n);
    }
  }
  gen(0, photonCutoff);
  return patterns;
}

export interface GBSPatternOutcome {
  patternKey: string;
  counts: number[];
  exactProbability: number;
  sampledCount: number;
  sampledFrequency: number;
}

export interface GBSSimulationResult {
  instanceName: string;
  method: GBSMethodLabel;
  detector: GBSDetectorType;
  modes: number;
  shots: number;
  seed: number;
  photonCutoff: number;
  capturedProbabilityMass: number;
  truncatedMass: number;
  tvd: number;
  klDivergence: number;
  chiSquare: number;
  meanPhotonsPerMode: number[];
  topOutcomes: GBSPatternOutcome[];
  allOutcomesCount: number;
  covarianceReal: number[][];
  unitaryAbs: number[][];
  durationMs: number;
}

export function runGbsSimulation(spec: GBSInstanceSpec): GBSSimulationResult {
  const t0 = performance.now();
  const cov = buildGbsCovariance(spec);
  const patterns = enumerateOutcomePatterns(spec.modes, spec.detector, spec.photonCutoff);

  const exactProbs = patterns.map((pat) =>
    spec.detector === 'threshold' ? thresholdProbabilityExact(cov, pat) : pnrProbabilityExact(cov, pat),
  );

  const capturedMass = exactProbs.reduce((a, b) => a + b, 0);
  const truncatedMass = Math.max(0, 1 - capturedMass);

  // Normalized exact CDF over captured patterns for exact inverse-CDF sampling
  const normProbs = exactProbs.map((p) => p / capturedMass);

  // If SIMULACAO_APROXIMADA: use independent thermal/Poissonian mode-marginal sampler (ignores multi-mode interference)
  const rng = mulberry32(spec.seed);
  const sampleCounts = new Array<number>(patterns.length).fill(0);

  if (spec.method === 'SIMULACAO_EXATA') {
    const cdf = new Float64Array(normProbs.length);
    let acc = 0;
    for (let i = 0; i < normProbs.length; i++) {
      acc += normProbs[i];
      cdf[i] = acc;
    }
    cdf[cdf.length - 1] = 1.0;

    for (let s = 0; s < spec.shots; s++) {
      const u = rng();
      let lo = 0;
      let hi = cdf.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (cdf[mid] < u) lo = mid + 1;
        else hi = mid;
      }
      sampleCounts[lo]++;
    }
  } else {
    // Independent mode-marginal thermal approximation (explicitly loses HOM / boson interference)
    const meanN = Array.from({ length: spec.modes }, (_, m) => cov.sigmaQ[m][m].re - 1);
    const patIndex = new Map<string, number>();
    patterns.forEach((p, idx) => patIndex.set(p.join(','), idx));

    for (let s = 0; s < spec.shots; s++) {
      const draw = new Array<number>(spec.modes).fill(0);
      let remaining = spec.photonCutoff;
      for (let m = 0; m < spec.modes; m++) {
        // Geometric thermal draw with mean meanN[m]
        const mu = Math.max(0, meanN[m]);
        const pGeom = 1 / (1 + mu);
        let k = 0;
        while (rng() > pGeom && k < (spec.detector === 'threshold' ? 1 : remaining)) {
          k++;
        }
        if (spec.detector === 'threshold') {
          draw[m] = k > 0 ? 1 : 0;
        } else {
          draw[m] = Math.min(k, remaining);
          remaining -= draw[m];
        }
      }
      const idx = patIndex.get(draw.join(','))!;
      sampleCounts[idx]++;
    }
  }

  let tvd = 0;
  let kl = 0;
  let chiSq = 0;
  const outcomes: GBSPatternOutcome[] = patterns.map((pat, i) => {
    const pExact = exactProbs[i];
    const pNorm = normProbs[i];
    const freq = sampleCounts[i] / spec.shots;
    tvd += 0.5 * Math.abs(pNorm - freq);
    if (freq > 0 && pNorm > 1e-12) {
      kl += freq * Math.log(freq / pNorm);
    }
    const expectedCount = pNorm * spec.shots;
    if (expectedCount >= 1) {
      chiSq += ((sampleCounts[i] - expectedCount) ** 2) / expectedCount;
    }
    return {
      patternKey: `|${pat.join(',')}⟩`,
      counts: pat,
      exactProbability: pExact,
      sampledCount: sampleCounts[i],
      sampledFrequency: freq,
    };
  });

  outcomes.sort((a, b) => Math.max(b.exactProbability, b.sampledFrequency) - Math.max(a.exactProbability, a.sampledFrequency));

  const meanPhotonsPerMode = Array.from({ length: spec.modes }, (_, m) => Math.max(0, cov.sigmaQ[m][m].re - 1));
  const unitaryAbs = cov.U.map((row) => row.map((v) => cAbs(v)));
  const covarianceReal = cov.sigmaQ.map((row) => row.map((v) => Number(v.re.toFixed(6))));

  const t1 = performance.now();

  return {
    instanceName: spec.name,
    method: spec.method,
    detector: spec.detector,
    modes: spec.modes,
    shots: spec.shots,
    seed: spec.seed,
    photonCutoff: spec.photonCutoff,
    capturedProbabilityMass: capturedMass,
    truncatedMass,
    tvd,
    klDivergence: kl,
    chiSquare: chiSq,
    meanPhotonsPerMode,
    topOutcomes: outcomes.slice(0, 16),
    allOutcomesCount: outcomes.length,
    covarianceReal,
    unitaryAbs,
    durationMs: Number((t1 - t0).toFixed(3)),
  };
}
