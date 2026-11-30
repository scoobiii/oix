import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGbsSimulation, validateGbsSpec, type GBSInstanceSpec } from '../src/gbs/engine';
import { issueFormalVucCertificate } from '../src/vuc/crypto';
import { validatePhotonicCorners } from '../src/vuc/photonic';
import { canonicalSerialize, sha256Domain } from '../src/vuc/sha256';
import { VucSqliteStore } from '../src/vuc/store';

function parseArgs(argv: string[]) {
  const args = argv.slice(2);
  let specPath = 'projects/gbs-arm64/spec/example-small.json';
  let shotsOverride: number | undefined;
  let seedOverride: number | undefined;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--shots' && args[i + 1]) {
      shotsOverride = Number(args[++i]);
    } else if (a === '--seed' && args[i + 1]) {
      seedOverride = Number(args[++i]);
    } else if (!a.startsWith('-')) {
      specPath = a;
    }
  }
  return { specPath, shotsOverride, seedOverride };
}

function main() {
  const { specPath, shotsOverride, seedOverride } = parseArgs(process.argv);
  const absSpec = path.resolve(process.cwd(), specPath);

  if (!fs.existsSync(absSpec)) {
    console.error(`Arquivo de especificação não encontrado: ${absSpec}`);
    process.exitCode = 1;
    return;
  }

  const spec = JSON.parse(fs.readFileSync(absSpec, 'utf8')) as GBSInstanceSpec;
  if (shotsOverride !== undefined) spec.shots = shotsOverride;
  if (seedOverride !== undefined) spec.seed = seedOverride;

  validateGbsSpec(spec);
  const photonic = validatePhotonicCorners(spec);
  const result = runGbsSimulation(spec);
  const peakRssMb = Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(2));

  const cert = issueFormalVucCertificate({
    domain: `gbs-arm64:${spec.method.toLowerCase()}`,
    input: spec,
    output: result,
    status: 'verified',
    runner: `${os.arch()}-${os.platform()}`,
    duracao_ms: result.durationMs,
  });

  const store = new VucSqliteStore();
  const idempotencyKey = sha256Domain('gbs-cli', canonicalSerialize(spec));
  const job_id = `job-${cert.vuc_id.replace('vuc-', '')}`;
  store.recordExecution({
    job_id,
    idempotency_key: idempotencyKey,
    spec,
    result,
    cert,
    arch: os.arch(),
    os_platform: os.platform(),
    peak_rss_mb: peakRssMb,
  });
  store.close();

  console.log('=== GBS-ARM64 Execução CLI ===');
  console.log(`Instância: ${result.instanceName} | Método: ${result.method} | Detector: ${result.detector}`);
  console.log(`Dispositivo: ${os.arch()} ${os.platform()} | Node ${process.version}`);
  console.log(`Tempo: ${result.durationMs} ms | RSS: ${peakRssMb} MB | Shots: ${result.shots} | Seed: ${result.seed}`);
  console.log(`Massa Fock capturada: ${(result.capturedProbabilityMass * 100).toFixed(3)}% | TVD: ${result.tvd.toFixed(5)} | Chi2: ${result.chiSquare.toFixed(3)}`);
  console.log(`Validação Fotônica (cantos): ${photonic.status}`);
  console.log(`VUC v2 ID: ${cert.vuc_id} | key_id: ${cert.key_id}`);
  console.log('Top 5 estados amostrados:');
  for (const row of result.topOutcomes.slice(0, 5)) {
    console.log(`  ${row.patternKey.padEnd(14)} P_exato=${row.exactProbability.toFixed(5)}  Freq=${row.sampledFrequency.toFixed(5)}  (n=${row.sampledCount})`);
  }
}

main();
