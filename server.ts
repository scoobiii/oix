import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import 'dotenv/config';
import { runGbsSimulation, validateGbsSpec, type GBSInstanceSpec } from './src/gbs/engine';
import {
  computeBenchCadCaeCam,
  computeBenchPowerBudget,
  type BenchHardwareProfile,
} from './src/gbs/opticsLab';
import {
  getActiveSigner,
  getTrustedKeyIds,
  issueFormalVucCertificate,
  verifyFormalVucCertificate,
} from './src/vuc/crypto';
import { validateOpticalGeometry, type OpticalBenchDesignParams } from './src/vuc/opticalGeometricValidator';
import { validatePhotonicCorners } from './src/vuc/photonic';
import { canonicalSerialize, sha256Domain } from './src/vuc/sha256';
import { VucSqliteStore } from './src/vuc/store';
import { detectObjectMasks, registerTutorCollabEndpoints } from './src/server/tutorCollab';
import { registerOixHarnessEndpoints } from './src/server/oixHarness';

const PORT = Number(process.env.PORT || 3000);
const store = new VucSqliteStore();

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    const signer = getActiveSigner();
    const proofPath = path.resolve(process.cwd(), 'proof/vuc-latest.json');
    res.json({
      ok: true,
      service: 'parametrix-gbs-arm64',
      arch: os.arch(),
      platform: os.platform(),
      cpus: os.cpus().length,
      node_version: process.version,
      key_id: signer.key_id,
      trusted_keys_count: getTrustedKeyIds().length,
      latest_proof_present: fs.existsSync(proofPath),
      uptime_s: Number(process.uptime().toFixed(2)),
    });
  });

  app.post('/api/gbs/run', (req, res) => {
    try {
      const body = req.body as { spec?: GBSInstanceSpec; idempotency_key?: string };
      const spec = body?.spec ?? (req.body as GBSInstanceSpec);
      validateGbsSpec(spec);

      const idempotencyKey =
        typeof body?.idempotency_key === 'string' && body.idempotency_key.trim().length > 0
          ? body.idempotency_key.trim()
          : sha256Domain('gbs-idempotency', canonicalSerialize(spec));

      const existing = store.getByIdempotencyKey(idempotencyKey);
      if (existing) {
        return res.json({
          replayed: true,
          job_id: existing.job_id,
          idempotency_key: existing.idempotency_key,
          result: JSON.parse(existing.result_json),
          certificate: JSON.parse(existing.cert_json),
          runtime: {
            arch: existing.arch,
            os_platform: existing.os_platform,
            node_version: existing.node_version,
            peak_rss_mb: existing.peak_rss_mb,
          },
        });
      }

      const result = runGbsSimulation(spec);
      const peakRssMb = Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(2));
      const arch = os.arch();
      const osPlatform = os.platform();

      const cert = issueFormalVucCertificate({
        domain: `gbs-arm64:${spec.method.toLowerCase()}`,
        input: spec,
        output: result,
        status: 'verified',
        runner: `${arch}-${osPlatform}`,
        duracao_ms: result.durationMs,
      });

      const job_id = `job-${cert.vuc_id.replace('vuc-', '')}`;
      store.recordExecution({
        job_id,
        idempotency_key: idempotencyKey,
        spec,
        result,
        cert,
        arch,
        os_platform: osPlatform,
        peak_rss_mb: peakRssMb,
      });

      return res.json({
        replayed: false,
        job_id,
        idempotency_key: idempotencyKey,
        result,
        certificate: cert,
        runtime: {
          arch,
          os_platform: osPlatform,
          node_version: process.version,
          peak_rss_mb: peakRssMb,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao executar simulação GBS';
      return res.status(400).json({ error: message });
    }
  });

  app.get('/api/vuc/jobs', (req, res) => {
    const rawLimit = Number(req.query.limit ?? 25);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 25;
    const rows = store.listJobs(limit).map((row) => ({
      job_id: row.job_id,
      idempotency_key: row.idempotency_key,
      created_at: row.created_at,
      status: row.status,
      executed: Boolean(row.executed),
      model_type: row.model_type,
      instance_name: row.instance_name,
      modes: row.modes,
      shots: row.shots,
      seed: row.seed,
      arch: row.arch,
      os_platform: row.os_platform,
      node_version: row.node_version,
      duracao_ms: row.duracao_ms,
      peak_rss_mb: row.peak_rss_mb,
      tvd: row.tvd,
      vuc_id: row.vuc_id,
      key_id: row.key_id,
      hash_input: row.hash_input,
      hash_output: row.hash_output,
      spec: JSON.parse(row.spec_json),
      result: JSON.parse(row.result_json),
      certificate: JSON.parse(row.cert_json),
    }));
    res.json({ jobs: rows });
  });

  app.get('/api/vuc/latest-proof', (_req, res) => {
    const proofPath = path.resolve(process.cwd(), 'proof/vuc-latest.json');
    if (!fs.existsSync(proofPath)) {
      return res.status(404).json({
        status: 'not_run',
        reason: 'proof/vuc-latest.json ainda não foi gerado. Execute npm run vuc:proof.',
      });
    }
    try {
      const content = JSON.parse(fs.readFileSync(proofPath, 'utf8'));
      return res.json(content);
    } catch {
      return res.status(500).json({ error: 'Falha ao ler proof/vuc-latest.json' });
    }
  });

  app.post('/api/vuc/formal-verify', (req, res) => {
    const body = req.body as {
      certificate?: unknown;
      input?: unknown;
      output?: unknown;
      allowLegacy?: boolean;
    };

    const verification = verifyFormalVucCertificate(
      body?.certificate ?? body,
      body?.input,
      body?.output,
      {
        trustedKeyIds: getTrustedKeyIds(),
        allowLegacy: Boolean(body?.allowLegacy),
      },
    );

    if (!verification.valid) {
      return res.status(422).json(verification);
    }
    return res.json(verification);
  });

  app.post('/api/vuc/photonic-validate', (req, res) => {
    try {
      const spec = (req.body as { spec?: GBSInstanceSpec })?.spec ?? (req.body as GBSInstanceSpec);
      validateGbsSpec(spec);
      const report = validatePhotonicCorners(spec);
      return res.json(report);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Especificação inválida';
      return res.status(400).json({ error: message });
    }
  });

  app.post('/api/vuc/optical-geometry-validate', (req, res) => {
    try {
      const t0 = performance.now();
      const body = req.body as { spec?: GBSInstanceSpec; design?: OpticalBenchDesignParams };
      const spec = body?.spec ?? (req.body as GBSInstanceSpec);
      validateGbsSpec(spec);
      const report = validateOpticalGeometry(spec, body?.design);
      const duracao_ms = Number((performance.now() - t0).toFixed(2));

      const cert = issueFormalVucCertificate({
        domain: 'vuc-optical-geometry',
        input: { spec, design: body?.design ?? {} },
        output: report,
        status: report.status === 'FAIL' ? 'rejected' : 'verified',
        runner: `${os.arch()}-${os.platform()}`,
        duracao_ms,
      });

      return res.json({ report, certificate: cert });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro na validação óptico-geométrica';
      return res.status(400).json({ error: message });
    }
  });

  let prevCpu = process.cpuUsage();
  let prevCpuHr = process.hrtime.bigint();

  app.get('/api/telemetry/realtime', (req, res) => {
    const profile: BenchHardwareProfile = req.query.profile === 'arduino' ? 'arduino' : 'lab';
    const powerOn = req.query.power !== 'off';
    const ledCurrentMa = Number(req.query.ledCurrentMa ?? 22);
    const modes = Math.max(1, Math.min(6, Number(req.query.modes ?? 4)));
    const meanEta = Math.max(0, Math.min(1, Number(req.query.meanEta ?? 0.9)));
    const meanSqueezing = Math.max(0, Math.min(1.8, Number(req.query.meanSqueezing ?? 0.45)));
    const analyzerDeg = Math.max(0, Math.min(90, Number(req.query.analyzerDeg ?? 30)));

    const nowHr = process.hrtime.bigint();
    const cpuDelta = process.cpuUsage(prevCpu);
    const elapsedUs = Math.max(1, Number((nowHr - prevCpuHr) / 1000n));
    prevCpu = process.cpuUsage();
    prevCpuHr = nowHr;
    const cpuUtilPct = Number(
      Math.min(100, (((cpuDelta.user + cpuDelta.system) / elapsedUs) / Math.max(1, os.cpus().length)) * 100).toFixed(2),
    );

    const mem = process.memoryUsage();
    const powerBudget = computeBenchPowerBudget({
      profile,
      powerOn,
      ledCurrentMa: Number.isFinite(ledCurrentMa) ? ledCurrentMa : 22,
      modes,
      meanEta,
      meanSqueezing,
      analyzerDeg,
    });
    const benchThermal = computeBenchCadCaeCam(powerOn ? powerBudget.ledCurrentMa : 0, 24);

    return res.json({
      timestamp: new Date().toISOString(),
      source: 'SERVIDOR_PROCESSO_REAL + MODELO_OPTICO_DETERMINISTICO',
      powerBudget,
      junctionTempC: powerOn ? benchThermal.estimatedJunctionTempC : 24.0,
      host: {
        arch: os.arch(),
        platform: os.platform(),
        rssMb: Number((mem.rss / (1024 * 1024)).toFixed(2)),
        heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(2)),
        cpuUtilPct,
        loadAvg1m: Number(os.loadavg()[0].toFixed(2)),
        uptimeS: Number(process.uptime().toFixed(1)),
      },
    });
  });

  app.post('/api/vision/object-mask-detect', async (req, res) => {
    try {
      const t0 = performance.now();
      const body = req.body as {
        imageBase64?: string;
        mimeType?: string;
        contextHint?: string;
      };
      if (!body?.imageBase64 || typeof body.imageBase64 !== 'string') {
        return res.status(400).json({ error: 'Campo imageBase64 é obrigatório para Object Mask Detect.' });
      }
      const detection = await detectObjectMasks({
        imageBase64: body.imageBase64,
        mimeType: body.mimeType,
        contextHint: body.contextHint,
      });
      const duracao_ms = Number((performance.now() - t0).toFixed(2));
      const imageDigest = sha256Domain('vision-input', body.imageBase64.slice(0, 131072));
      const cert = issueFormalVucCertificate({
        domain: 'cad-vision-object-mask',
        input: { imageDigest, contextHint: body.contextHint ?? '' },
        output: detection,
        status: 'verified',
        runner: `${os.arch()}-${os.platform()}`,
        duracao_ms,
      });
      return res.json({ detection, certificate: cert });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro no Object Mask Detect';
      const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
      return res.status(status).json({ error: message });
    }
  });

  registerOixHarnessEndpoints(app);

  return app;
}

async function startServer() {
  const app = createApp();
  const httpServer = http.createServer(app);
  registerTutorCollabEndpoints(app, httpServer);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ParametrIX GBS-ARM64 listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VITEST) {
  startServer();
}
