import fs from 'node:fs';
import path from 'node:path';
import {
  buildGbsCovariance,
  hafnianBruteForce,
  hafnianExact,
  pnrProbabilityExact,
  runGbsSimulation,
  thresholdProbabilityExact,
  type GBSInstanceSpec,
} from '../src/gbs/engine';
import { issueFormalVucCertificate, verifyFormalVucCertificate } from '../src/vuc/crypto';

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`Audit failed: ${msg}`);
}

function main() {
  // 1. 1-mode squeezed vacuum analytical check
  const spec1: GBSInstanceSpec = {
    name: 'audit_1mode',
    modes: 1,
    squeezing: [0.6],
    interferometer: { type: 'identity' },
    transmissivity: [1.0],
    detector: 'pnr',
    photonCutoff: 4,
    shots: 1000,
    seed: 1,
    method: 'SIMULACAO_EXATA',
  };
  const cov1 = buildGbsCovariance(spec1);
  const p0 = pnrProbabilityExact(cov1, [0]);
  const p1 = pnrProbabilityExact(cov1, [1]);
  const p2 = pnrProbabilityExact(cov1, [2]);
  const expectedP0 = 1 / Math.cosh(0.6);
  const expectedP2 = (0.5 * Math.tanh(0.6) ** 2) / Math.cosh(0.6);
  assert(Math.abs(p0 - expectedP0) < 1e-10, '1-mode P(0) mismatch');
  assert(Math.abs(p1) < 1e-12, '1-mode P(1) must be 0');
  assert(Math.abs(p2 - expectedP2) < 1e-10, '1-mode P(2) mismatch');

  // 2. 2-mode Hong-Ou-Mandel dip: P(1,1) == 0
  const specHom: GBSInstanceSpec = {
    name: 'audit_hom',
    modes: 2,
    squeezing: [0.5, 0.5],
    interferometer: {
      type: 'beamsplitter_mesh',
      couplings: [{ modeA: 0, modeB: 1, theta: Math.PI / 4, phi: 0 }],
    },
    transmissivity: [1.0, 1.0],
    detector: 'pnr',
    photonCutoff: 4,
    shots: 1000,
    seed: 7,
    method: 'SIMULACAO_EXATA',
  };
  const covHom = buildGbsCovariance(specHom);
  const p11 = pnrProbabilityExact(covHom, [1, 1]);
  assert(p11 < 1e-10, `HOM dip P(1,1) expected ~0, got ${p11}`);

  // 3. Hafnian fast vs brute-force oracle
  const subA = covHom.A;
  const hFast = hafnianExact(subA);
  const hBrute = hafnianBruteForce(subA);
  assert(Math.abs(hFast.re - hBrute.re) < 1e-10 && Math.abs(hFast.im - hBrute.im) < 1e-10, 'Hafnian mismatch');

  // 4. Torontonian normalization == 1.0
  const sumTor =
    thresholdProbabilityExact(covHom, [0, 0]) +
    thresholdProbabilityExact(covHom, [0, 1]) +
    thresholdProbabilityExact(covHom, [1, 0]) +
    thresholdProbabilityExact(covHom, [1, 1]);
  assert(Math.abs(sumTor - 1.0) < 1e-10, `Torontonian sum expected 1, got ${sumTor}`);

  // 5. Reference file simulation + VUC v2 tamper check
  const refPath = path.resolve(process.cwd(), 'projects/gbs-arm64/spec/example-small.json');
  const refSpec = JSON.parse(fs.readFileSync(refPath, 'utf8')) as GBSInstanceSpec;
  const sim = runGbsSimulation(refSpec);
  assert(sim.capturedProbabilityMass > 0.9 && sim.capturedProbabilityMass <= 1.000001, 'Invalid mass');

  const cert = issueFormalVucCertificate({
    domain: 'gbs-audit',
    input: refSpec,
    output: sim,
    status: 'verified',
    duracao_ms: sim.durationMs,
  });
  assert(verifyFormalVucCertificate(cert, refSpec, sim).valid, 'VUC v2 cert verification failed');
  const tampered = { ...cert, status: 'rejected' as const };
  assert(!verifyFormalVucCertificate(tampered, refSpec, sim).valid, 'VUC v2 tamper detection failed');

  console.log('AUDIT GBS-ARM64: 5/5 invariantes matemáticos e criptográficos aprovados.');
}

main();
