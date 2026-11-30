import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGbsSimulation, type GBSInstanceSpec } from '../src/gbs/engine';
import { issueFormalVucCertificate, verifyFormalVucCertificate } from '../src/vuc/crypto';

function main() {
  const specPath = path.resolve(process.cwd(), 'projects/gbs-arm64/spec/example-small.json');
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8')) as GBSInstanceSpec;

  const result = runGbsSimulation(spec);
  const cert = issueFormalVucCertificate({
    domain: 'gbs-arm64:reference-proof',
    input: spec,
    output: result,
    status: 'verified',
    runner: `${os.arch()}-${os.platform()}`,
    duracao_ms: result.durationMs,
  });

  const verification = verifyFormalVucCertificate(cert, spec, result);
  if (!verification.valid) {
    console.error('Falha ao verificar certificado VUC v2 recém-emitido:', verification);
    process.exitCode = 1;
    return;
  }

  const proofDir = path.resolve(process.cwd(), 'proof');
  fs.mkdirSync(proofDir, { recursive: true });
  const proofPath = path.join(proofDir, 'vuc-latest.json');

  const bundle = {
    ...cert,
    metrics: {
      instance_name: result.instanceName,
      method: result.method,
      modes: result.modes,
      shots: result.shots,
      tvd: result.tvd,
      captured_mass: result.capturedProbabilityMass,
      peak_rss_mb: Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(2)),
    },
    verification,
  };

  fs.writeFileSync(proofPath, JSON.stringify(bundle, null, 2) + '\n', 'utf8');
  console.log(`Prova VUC v2 emitida e verificada em ${proofPath}`);
  console.log(`vuc_id=${cert.vuc_id} key_id=${cert.key_id} status=${cert.status}`);
}

main();
