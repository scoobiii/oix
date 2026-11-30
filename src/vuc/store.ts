import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { GBSSimulationResult } from '../gbs/engine';
import type { VucFormalCertificateV2, VucStatus } from './crypto';
import { VucJournal } from './journal';
import { sha256Domain } from './sha256';
import { canonicalSerialize } from './sha256';

export interface StoredGbsJob {
  job_id: string;
  idempotency_key: string;
  created_at: string;
  status: VucStatus;
  executed: number;
  model_type: string;
  instance_name: string;
  modes: number;
  shots: number;
  seed: number;
  arch: string;
  os_platform: string;
  node_version: string;
  duracao_ms: number;
  peak_rss_mb: number;
  tvd: number;
  vuc_id: string;
  key_id: string;
  hash_input: string;
  hash_output: string;
  spec_json: string;
  result_json: string;
  cert_json: string;
}

export class VucSqliteStore {
  private readonly db: DatabaseSync;
  private readonly journalPath: string;

  constructor(dbPath = 'data/parametrix.sqlite', journalPath = '.vuc/gbs-journal.jsonl') {
    const absDb = path.resolve(process.cwd(), dbPath);
    fs.mkdirSync(path.dirname(absDb), { recursive: true });
    this.db = new DatabaseSync(absDb);
    this.journalPath = journalPath;
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS gbs_jobs (
        job_id TEXT PRIMARY KEY,
        idempotency_key TEXT UNIQUE NOT NULL,
        created_at TEXT NOT NULL,
        status TEXT NOT NULL,
        executed INTEGER NOT NULL,
        model_type TEXT NOT NULL,
        instance_name TEXT NOT NULL,
        modes INTEGER NOT NULL,
        shots INTEGER NOT NULL,
        seed INTEGER NOT NULL,
        arch TEXT NOT NULL,
        os_platform TEXT NOT NULL,
        node_version TEXT NOT NULL,
        duracao_ms REAL NOT NULL,
        peak_rss_mb REAL NOT NULL,
        tvd REAL NOT NULL,
        vuc_id TEXT NOT NULL,
        key_id TEXT NOT NULL,
        hash_input TEXT NOT NULL,
        hash_output TEXT NOT NULL,
        spec_json TEXT NOT NULL,
        result_json TEXT NOT NULL,
        cert_json TEXT NOT NULL
      );
    `);
  }

  getByIdempotencyKey(idempotencyKey: string): StoredGbsJob | undefined {
    const stmt = this.db.prepare('SELECT * FROM gbs_jobs WHERE idempotency_key = ? LIMIT 1');
    return stmt.get(idempotencyKey) as StoredGbsJob | undefined;
  }

  listJobs(limit = 30): StoredGbsJob[] {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    const stmt = this.db.prepare('SELECT * FROM gbs_jobs ORDER BY created_at DESC LIMIT ?');
    return stmt.all(safeLimit) as unknown as StoredGbsJob[];
  }

  recordExecution(params: {
    job_id: string;
    idempotency_key: string;
    spec: unknown;
    result: GBSSimulationResult;
    cert: VucFormalCertificateV2;
    arch: string;
    os_platform: string;
    peak_rss_mb: number;
  }): StoredGbsJob {
    const existing = this.getByIdempotencyKey(params.idempotency_key);
    if (existing) return existing;

    const evidenceRef = sha256Domain('gbs-exec-log', canonicalSerialize({
      job_id: params.job_id,
      duracao_ms: params.cert.duracao_ms,
      peak_rss_mb: params.peak_rss_mb,
      hash_output: params.cert.hash_output,
    }));

    const journal = VucJournal.open(this.journalPath);
    journal.append({
      fragment_id: params.job_id,
      state: 'pending',
      idempotency_key: `${params.idempotency_key}:pending`,
    });
    journal.append({
      fragment_id: params.job_id,
      state: 'running',
      idempotency_key: `${params.idempotency_key}:running`,
    });
    journal.append({
      fragment_id: params.job_id,
      state: params.cert.status,
      idempotency_key: `${params.idempotency_key}:done`,
      ...(params.cert.status === 'verified'
        ? { evidence_ref: evidenceRef }
        : { reasons: ['Execução não verificada'] }),
    });

    const row: StoredGbsJob = {
      job_id: params.job_id,
      idempotency_key: params.idempotency_key,
      created_at: params.cert.timestamp,
      status: params.cert.status,
      executed: 1,
      model_type: params.result.method,
      instance_name: params.result.instanceName,
      modes: params.result.modes,
      shots: params.result.shots,
      seed: params.result.seed,
      arch: params.arch,
      os_platform: params.os_platform,
      node_version: process.version,
      duracao_ms: params.cert.duracao_ms,
      peak_rss_mb: params.peak_rss_mb,
      tvd: params.result.tvd,
      vuc_id: params.cert.vuc_id,
      key_id: params.cert.key_id,
      hash_input: params.cert.hash_input,
      hash_output: params.cert.hash_output,
      spec_json: JSON.stringify(params.spec),
      result_json: JSON.stringify(params.result),
      cert_json: JSON.stringify(params.cert),
    };

    const insert = this.db.prepare(`
      INSERT INTO gbs_jobs (
        job_id, idempotency_key, created_at, status, executed, model_type,
        instance_name, modes, shots, seed, arch, os_platform, node_version,
        duracao_ms, peak_rss_mb, tvd, vuc_id, key_id, hash_input, hash_output,
        spec_json, result_json, cert_json
      ) VALUES (
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?
      )
    `);

    insert.run(
      row.job_id,
      row.idempotency_key,
      row.created_at,
      row.status,
      row.executed,
      row.model_type,
      row.instance_name,
      row.modes,
      row.shots,
      row.seed,
      row.arch,
      row.os_platform,
      row.node_version,
      row.duracao_ms,
      row.peak_rss_mb,
      row.tvd,
      row.vuc_id,
      row.key_id,
      row.hash_input,
      row.hash_output,
      row.spec_json,
      row.result_json,
      row.cert_json,
    );

    return row;
  }

  close(): void {
    this.db.close();
  }
}
