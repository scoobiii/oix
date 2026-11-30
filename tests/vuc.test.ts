import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  canonicalSerialize as kernelCanonicalSerialize,
  computeDeterministicVucHash,
  computeVucDigest,
  sha256Bytes,
  sha256Domain,
  sha256Hex as kernelSha256Hex,
} from '../src/kernel/vucHash';
import {
  getActiveSigner,
  getTrustedKeyIds,
  issueFormalVucCertificate,
  verifyFormalVucCertificate,
} from '../src/server/vucFormalProof';
import { JournalCorruptError, VucJournal } from '../src/vuc/journal';
import { validatePhotonicCorners } from '../src/vuc/photonic';
import { canonicalSerialize, sha256Hex } from '../src/vuc/sha256';
import { VucSqliteStore } from '../src/vuc/store';
import { runGbsSimulation, type GBSInstanceSpec } from '../src/gbs/engine';

const tempPaths: string[] = [];

afterEach(() => {
  while (tempPaths.length > 0) {
    const p = tempPaths.pop()!;
    fs.rmSync(p, { recursive: true, force: true });
  }
});

describe('VUC v2 SHA-256 & Canonical Serialization', () => {
  it('matches FIPS 180-4 SHA-256 and Node crypto', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    const msg56 = 'a'.repeat(56);
    expect(sha256Hex(msg56)).toBe(crypto.createHash('sha256').update(msg56, 'utf8').digest('hex'));
    const msg = 'parametrIX-gbs-arm64-vuc-v2';
    const expected = crypto.createHash('sha256').update(msg, 'utf8').digest('hex');
    expect(sha256Hex(msg)).toBe(expected);
  });

  it('distinguishes special numbers, respects toJSON, and rejects unsupported types', () => {
    expect(canonicalSerialize(undefined)).toBe('null');
    expect(canonicalSerialize(null)).toBe('null');
    expect(canonicalSerialize(true)).toBe('true');
    expect(canonicalSerialize(false)).toBe('false');
    expect(canonicalSerialize([Number.NaN, Infinity, -Infinity, -0, undefined])).toBe(
      '["__VUC_NAN__","__VUC_POS_INF__","__VUC_NEG_INF__",0,null]',
    );

    const d = new Date('2026-01-01T00:00:00.000Z');
    expect(canonicalSerialize({ b: d, a: 1, skip: undefined })).toBe('{"a":1,"b":"2026-01-01T00:00:00.000Z"}');

    expect(() => canonicalSerialize(new Map())).toThrow(TypeError);
    expect(() => canonicalSerialize(new Set())).toThrow(TypeError);
    expect(() => canonicalSerialize(/abc/)).toThrow(TypeError);
    expect(() => canonicalSerialize(() => 1)).toThrow(TypeError);
    expect(() => canonicalSerialize(Symbol('x'))).toThrow(TypeError);
    expect(() => canonicalSerialize(10n)).toThrow(TypeError);

    const circ: Record<string, unknown> = {};
    circ.self = circ;
    expect(() => canonicalSerialize(circ)).toThrow(TypeError);

    const vucHash = computeDeterministicVucHash('dom', { z: 2, a: 1 });
    expect(vucHash).toMatch(/^VUC-[0-9A-F]{64}$/);
    expect(kernelSha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Bytes(new Uint8Array([0x61, 0x62, 0x63])).length).toBe(32);
    expect(sha256Domain('d', 'p').length).toBe(64);
    expect(kernelCanonicalSerialize({ a: 1 })).toBe('{"a":1}');
    expect(computeVucDigest('d', { a: 1 }).length).toBe(64);
  });
});

describe('VUC v2 Ed25519 Formal Certificates & Trust Anchors', () => {
  it('issues, verifies, detects status/output tampering, rejects untrusted keys, and handles legacy', () => {
    const input = { modes: 2, seed: 42 };
    const output = { tvd: 0.01 };
    const cert = issueFormalVucCertificate({
      domain: 'gbs-test',
      input,
      output,
      status: 'verified',
      duracao_ms: 4.2,
    });

    const ok = verifyFormalVucCertificate(cert, input, output);
    expect(ok.valid).toBe(true);
    expect(ok.integrity).toBe(true);
    expect(ok.authentic).toBe(true);
    expect(ok.legacy).toBe(false);

    // Status tampering must fail integrity
    const statusTampered = { ...cert, status: 'rejected' as const };
    const resStatus = verifyFormalVucCertificate(statusTampered, input, output);
    expect(resStatus.valid).toBe(false);
    expect(resStatus.integrity).toBe(false);

    // Output tampering must fail hash_output check
    const resOut = verifyFormalVucCertificate(cert, input, { tvd: 0.99 });
    expect(resOut.valid).toBe(false);

    // Input tampering must fail hash_input check
    const resIn = verifyFormalVucCertificate(cert, { modes: 3, seed: 42 }, output);
    expect(resIn.valid).toBe(false);

    // Unknown key_id: integrity=true, authentic=false, valid=false
    const resUntrusted = verifyFormalVucCertificate(cert, input, output, { trustedKeyIds: ['unknown-key'] });
    expect(resUntrusted.valid).toBe(false);
    expect(resUntrusted.integrity).toBe(true);
    expect(resUntrusted.authentic).toBe(false);

    // Legacy v1 handling
    const legacyCert = { vuc_version: 1, signature: 'abc' };
    expect(verifyFormalVucCertificate(legacyCert).legacy).toBe(true);
    expect(verifyFormalVucCertificate(legacyCert).valid).toBe(false);
    expect(verifyFormalVucCertificate({ vuc_version: 1, key_id: 'legacy-k' }).key_id).toBe('legacy-k');
    expect(verifyFormalVucCertificate(legacyCert, undefined, undefined, { allowLegacy: true }).valid).toBe(true);

    // Malformed certs & invalid Ed25519 signature bytes
    expect(verifyFormalVucCertificate(null).valid).toBe(false);
    expect(verifyFormalVucCertificate({ vuc_version: 2 }).valid).toBe(false);
    expect(verifyFormalVucCertificate({ ...cert, public_key_pem: 'bad-pem' }).valid).toBe(false);
    expect(verifyFormalVucCertificate({ ...cert, key_id: 'wrong-id' }).valid).toBe(false);
    expect(verifyFormalVucCertificate({ ...cert, assinatura_ed25519: '!!!' }).valid).toBe(false);

    // Incompatible key type (x25519) triggers verify catch branch
    const xPair = crypto.generateKeyPairSync('x25519');
    const xPubPem = xPair.publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const xKeyId = sha256Hex(new Uint8Array(xPair.publicKey.export({ type: 'spki', format: 'der' }))).slice(0, 32);
    expect(verifyFormalVucCertificate({ ...cert, public_key_pem: xPubPem, key_id: xKeyId }).valid).toBe(false);

    // Persistent VUC_SIGNING_KEY_PEM and VUC_KEY_PATH loading
    const prevVitest = process.env.VITEST;
    const prevPem = process.env.VUC_SIGNING_KEY_PEM;
    const prevKeyPath = process.env.VUC_KEY_PATH;
    const prevTrusted = process.env.VUC_TRUSTED_KEY_IDS;
    const keyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vuc-key-'));
    tempPaths.push(keyDir);
    const keyFile = path.join(keyDir, 'nested', 'signing.pem');

    try {
      delete process.env.VITEST;
      delete process.env.VUC_KEY_PATH;
      delete process.env.VUC_SIGNING_KEY_PEM;
      const defaultPathSigner = getActiveSigner();
      expect(defaultPathSigner.key_id.length).toBe(32);

      process.env.VUC_KEY_PATH = keyFile;
      const created = getActiveSigner();
      const reloaded = getActiveSigner();
      expect(reloaded.key_id).toBe(created.key_id);

      const envPair = crypto.generateKeyPairSync('ed25519');
      process.env.VUC_SIGNING_KEY_PEM = envPair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
      process.env.VUC_TRUSTED_KEY_IDS = 'extra-trusted-id, another-id';
      const envSigner = getActiveSigner();
      expect(getTrustedKeyIds()).toContain(envSigner.key_id);
      expect(getTrustedKeyIds()).toContain('extra-trusted-id');
    } finally {
      process.env.VITEST = prevVitest;
      if (prevPem !== undefined) process.env.VUC_SIGNING_KEY_PEM = prevPem;
      else delete process.env.VUC_SIGNING_KEY_PEM;
      if (prevKeyPath !== undefined) process.env.VUC_KEY_PATH = prevKeyPath;
      else delete process.env.VUC_KEY_PATH;
      if (prevTrusted !== undefined) process.env.VUC_TRUSTED_KEY_IDS = prevTrusted;
      else delete process.env.VUC_TRUSTED_KEY_IDS;
    }

    expect(getTrustedKeyIds()).toContain(getActiveSigner().key_id);
  });
});

describe('VUC v2 Journal, Photonic Validator & SQLite Store', () => {
  it('supports append-only hash chaining, idempotency, crash-tail recovery, seal, and DAG planning', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vuc-journal-'));
    tempPaths.push(tmpDir);
    const jPath = path.join(tmpDir, 'job.jsonl');

    const j = VucJournal.open(jPath);
    const validSha = sha256Hex('real-execution-log');

    expect(() => j.append({ fragment_id: 'F1', state: 'verified', idempotency_key: 'k0' })).toThrow();
    expect(() => j.append({ fragment_id: 'F1', state: 'rejected', idempotency_key: 'k0' })).toThrow();

    const e1 = j.append({ fragment_id: 'F01', state: 'pending', idempotency_key: 'k1', meta: { step: 1 } });
    const e1Dup = j.append({ fragment_id: 'F01', state: 'pending', idempotency_key: 'k1' });
    expect(e1Dup.seq).toBe(e1.seq);

    j.append({ fragment_id: 'F01', state: 'verified', idempotency_key: 'k1', evidence_ref: validSha });
    j.append({ fragment_id: 'F02', state: 'rejected', idempotency_key: 'k2', reasons: ['bad-input'] });
    j.append({ fragment_id: 'F03', state: 'inconclusive', idempotency_key: 'k3', reasons: ['timeout'] });
    j.append({ fragment_id: 'F04', state: 'not_run', idempotency_key: 'k4', reasons: ['skipped'] });

    const plan = j.plan([
      { fragment_id: 'F01' },
      { fragment_id: 'F02' },
      { fragment_id: 'F03' },
      { fragment_id: 'F04' },
      { fragment_id: 'F05', depends_on: ['F01'] },
      { fragment_id: 'F06', depends_on: ['F05'] },
      { fragment_id: 'F07' },
    ]);
    expect(plan.done).toEqual(['F01']);
    expect(plan.runnable).toEqual(['F05', 'F07']);
    expect(plan.waiting).toEqual(['F06']);
    expect(plan.rejected).toEqual(['F02']);
    expect(plan.inconclusive).toEqual(['F03']);
    expect(plan.not_run).toEqual(['F04']);

    const signer = getActiveSigner();
    const emptyPath = path.join(tmpDir, 'empty.jsonl');
    const jEmpty = VucJournal.open(emptyPath);
    const emptySeal = jEmpty.seal(signer);
    expect(VucJournal.verifySeal([], emptySeal, [signer.key_id])).toBe(true);
    expect(VucJournal.verifySeal([], { ...emptySeal, seq_top: 2 }, [signer.key_id])).toBe(false);
    expect(VucJournal.verifySeal([], { ...emptySeal, top_hash: 'bad' }, [signer.key_id])).toBe(false);
    expect(VucJournal.verifySeal([], { ...emptySeal, public_key_pem: 'bad-pem' }, [signer.key_id])).toBe(false);

    // Crash at very first line (0 valid lines) + reopening existing empty file
    fs.writeFileSync(emptyPath, '{"partial":', 'utf8');
    const jCrashFirst = VucJournal.open(emptyPath);
    expect(jCrashFirst.getEntries().length).toBe(0);
    expect(VucJournal.open(emptyPath).getEntries().length).toBe(0);

    const seal = j.seal(signer);
    expect(VucJournal.verifySeal(j.getEntries(), seal, [signer.key_id])).toBe(true);
    expect(VucJournal.verifySeal(j.getEntries(), seal, ['other'])).toBe(false);

    // Trailing blank line -> handled cleanly
    const jBlankPath = path.join(tmpDir, 'blank-tail.jsonl');
    fs.writeFileSync(jBlankPath, fs.readFileSync(jPath, 'utf8') + '\n', 'utf8');
    expect(VucJournal.open(jBlankPath).getEntries().length).toBe(5);

    // Incomplete crash line at tail
    fs.appendFileSync(jPath, '{"seq":99,"broken":', 'utf8');
    const recovered = VucJournal.open(jPath);
    expect(recovered.getEntries().length).toBe(5);

    // Corrupt middle line -> JournalCorruptError
    const lines = fs.readFileSync(jPath, 'utf8').split('\n');
    lines[1] = lines[1].replace('verified', 'pending');
    fs.writeFileSync(jPath, lines.join('\n'), 'utf8');
    expect(() => VucJournal.open(jPath)).toThrow(JournalCorruptError);

    // Corrupt JSON mid-file -> JournalCorruptError
    const jCorruptPath = path.join(tmpDir, 'corrupt-mid.jsonl');
    fs.writeFileSync(jCorruptPath, '{bad-json\n{"seq":2}\n', 'utf8');
    expect(() => VucJournal.open(jCorruptPath)).toThrow(JournalCorruptError);

    // Broken prev_hash chain -> JournalCorruptError
    const jChainPath = path.join(tmpDir, 'chain-break.jsonl');
    fs.writeFileSync(jChainPath, JSON.stringify({ seq: 99, prev_hash: 'bad' }) + '\n', 'utf8');
    expect(() => VucJournal.open(jChainPath)).toThrow(JournalCorruptError);
  });

  it('persists idempotent jobs in SQLite and runs photonic tolerance validation', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vuc-store-'));
    tempPaths.push(tmpDir);
    const store = new VucSqliteStore(path.join(tmpDir, 'test.sqlite'), path.join(tmpDir, 'journal.jsonl'));

    const spec: GBSInstanceSpec = {
      name: 'store_test',
      modes: 2,
      squeezing: [0.4, 0.4],
      interferometer: { type: 'identity' },
      transmissivity: [0.9, 0.9],
      detector: 'pnr',
      photonCutoff: 4,
      shots: 200,
      seed: 0,
      method: 'SIMULACAO_EXATA',
    };
    const sim = runGbsSimulation(spec);
    const cert = issueFormalVucCertificate({
      domain: 'gbs-store-test',
      input: spec,
      output: sim,
      status: 'verified',
      duracao_ms: sim.durationMs,
    });

    const row1 = store.recordExecution({
      job_id: 'job-1',
      idempotency_key: 'idem-1',
      spec,
      result: sim,
      cert,
      arch: os.arch(),
      os_platform: os.platform(),
      peak_rss_mb: 50,
    });
    const row2 = store.recordExecution({
      job_id: 'job-2',
      idempotency_key: 'idem-1',
      spec,
      result: sim,
      cert,
      arch: os.arch(),
      os_platform: os.platform(),
      peak_rss_mb: 50,
    });
    expect(row2.job_id).toBe(row1.job_id);

    const rejectedCert = issueFormalVucCertificate({
      domain: 'gbs-store-test',
      input: spec,
      output: sim,
      status: 'rejected',
      duracao_ms: sim.durationMs,
    });
    store.recordExecution({
      job_id: 'job-rejected',
      idempotency_key: 'idem-rejected',
      spec,
      result: sim,
      cert: rejectedCert,
      arch: os.arch(),
      os_platform: os.platform(),
      peak_rss_mb: 50,
    });
    expect(store.listJobs(10).length).toBe(2);
    store.close();

    const passReport = validatePhotonicCorners(spec);
    expect(passReport.status).toBe('PASS');

    const warnReport = validatePhotonicCorners({
      ...spec,
      squeezing: [1.2, 1.2],
      transmissivity: [0.0, 1.0],
      photonCutoff: 2,
    });
    expect(warnReport.status).toBe('WARN');

    const failReport = validatePhotonicCorners({
      ...spec,
      squeezing: [1.7, 1.7],
      transmissivity: [1.0, 1.0],
      photonCutoff: 1,
    });
    expect(failReport.status).toBe('FAIL');
  });
});
