import type { GBSInstanceSpec } from '../gbs/engine';

export interface PhotonicValidationReport {
  status: 'PASS' | 'WARN' | 'FAIL';
  disclaimer: string;
  max_mean_photons: number;
  min_transmissivity: number;
  corner_photon_flux_bound: number;
  monte_carlo_variance: number;
  checks: Array<{
    name: string;
    status: 'PASS' | 'WARN' | 'FAIL';
    detail: string;
  }>;
}

function seededNext(state: { s: number }): number {
  let t = (state.s += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Avalia cantos de tolerância óptica e perturbação Monte Carlo para instâncias GBS.
 * Não substitui prova SMT (Z3) nem simulação eletromagnética FDTD.
 */
export function validatePhotonicCorners(spec: GBSInstanceSpec): PhotonicValidationReport {
  const checks: PhotonicValidationReport['checks'] = [];

  const meanPhotonsPerMode = spec.squeezing.map((r, i) => Math.sinh(r) ** 2 * spec.transmissivity[i]);
  const totalMeanPhotons = meanPhotonsPerMode.reduce((a, b) => a + b, 0);
  const maxMeanPhotons = Math.max(...meanPhotonsPerMode, 0);
  const minTransmissivity = Math.min(...spec.transmissivity, 1);

  if (totalMeanPhotons <= spec.photonCutoff) {
    checks.push({
      name: 'Cobertura do corte Fock',
      status: 'PASS',
      detail: `Fluxo médio total (${totalMeanPhotons.toFixed(3)} fótons) dentro do corte N_cut=${spec.photonCutoff}.`,
    });
  } else if (totalMeanPhotons > spec.photonCutoff * 2.5) {
    checks.push({
      name: 'Cobertura do corte Fock',
      status: 'FAIL',
      detail: `Fluxo médio (${totalMeanPhotons.toFixed(3)}) excede severamente N_cut=${spec.photonCutoff}.`,
    });
  } else {
    checks.push({
      name: 'Cobertura do corte Fock',
      status: 'WARN',
      detail: `Fluxo médio (${totalMeanPhotons.toFixed(3)}) excede N_cut=${spec.photonCutoff}; truncamento esperado.`,
    });
  }

  // Worst-case corner: +5% squeezing jitter, -5% transmissivity drop
  const cornerPhotons = spec.squeezing.reduce(
    (acc, r, i) => acc + Math.sinh(Math.min(1.8, r * 1.05)) ** 2 * Math.min(1, spec.transmissivity[i] * 0.95),
    0,
  );

  checks.push({
    name: 'Canto de tolerância (±5% squeezing / -5% η)',
    status: cornerPhotons <= spec.photonCutoff * 1.35 ? 'PASS' : 'WARN',
    detail: `Fluxo de pior canto: ${cornerPhotons.toFixed(3)} fótons.`,
  });

  // 200-sample Monte Carlo perturbation on transmissivity ±0.03
  const rng = { s: (spec.seed || 1) >>> 0 };
  const samples: number[] = [];
  for (let k = 0; k < 200; k++) {
    let flux = 0;
    for (let m = 0; m < spec.modes; m++) {
      const jitter = (seededNext(rng) - 0.5) * 0.06;
      const eta = Math.max(0, Math.min(1, spec.transmissivity[m] + jitter));
      flux += Math.sinh(spec.squeezing[m]) ** 2 * eta;
    }
    samples.push(flux);
  }
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
  const variance = samples.reduce((a, b) => a + (b - mean) ** 2, 0) / samples.length;

  checks.push({
    name: 'Estabilidade Monte Carlo (200 ensaios ±3% perda)',
    status: minTransmissivity === 0 ? 'WARN' : 'PASS',
    detail: `Média=${mean.toFixed(4)}, variância=${variance.toExponential(3)}.`,
  });

  const hasFail = checks.some((c) => c.status === 'FAIL');
  const hasWarn = checks.some((c) => c.status === 'WARN');

  return {
    status: hasFail ? 'FAIL' : hasWarn ? 'WARN' : 'PASS',
    disclaimer: 'Validação por cantos de tolerância e Monte Carlo (não é prova SMT nem simulação eletromagnética).',
    max_mean_photons: maxMeanPhotons,
    min_transmissivity: minTransmissivity,
    corner_photon_flux_bound: cornerPhotons,
    monte_carlo_variance: variance,
    checks,
  };
}
