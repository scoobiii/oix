import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getActiveSigner } from '../src/vuc/crypto';

function main() {
  const major = Number(process.versions.node.split('.')[0]);
  const nodePath = process.execPath;
  const arch = os.arch();
  const platform = os.platform();

  console.log('=== ParametrIX GBS-ARM64 Onboard ===');
  console.log(`Node: ${process.version} (${nodePath})`);
  console.log(`Arquitetura: ${arch} / ${platform} (${os.cpus().length} CPUs)`);

  if (Number.isNaN(major) || major < 22) {
    console.error(`ERRO: Node >= 22 obrigatório. Encontrado ${process.version}.`);
    process.exitCode = 1;
    return;
  }

  fs.mkdirSync(path.resolve(process.cwd(), 'data'), { recursive: true });
  fs.mkdirSync(path.resolve(process.cwd(), 'proof'), { recursive: true });

  const signer = getActiveSigner();
  console.log(`VUC key_id ativo: ${signer.key_id}`);
  console.log('Ambiente validado com sucesso. Próximo passo: npm test -- --run');
}

main();
