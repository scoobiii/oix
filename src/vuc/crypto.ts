import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { canonicalSerialize, sha256Domain, sha256Hex } from './sha256';

export type VucStatus = 'pending' | 'running' | 'verified' | 'rejected' | 'inconclusive' | 'not_run';

export interface VucFormalCertificateV2 {
  vuc_version: 2;
  vuc_id: string;
  key_id: string;
  public_key_pem: string;
  domain: string;
  status: VucStatus;
  runner: string;
  commit: string;
  duracao_ms: number;
  timestamp: string;
  hash_input: string;
  hash_output: string;
  hash_processo: string;
  assinatura_ed25519: string;
}

export interface VucVerifyOptions {
  trustedKeyIds?: string[];
  allowLegacy?: boolean;
}

export interface VucVerifyResult {
  valid: boolean;
  integrity: boolean;
  authentic: boolean;
  legacy: boolean;
  key_id: string | null;
  reason?: string;
}

export interface VucSigner {
  key_id: string;
  public_key_pem: string;
  signCanonical(domain: string, payload: string): string;
}

let cachedEphemeralKeyPair: { privateKey: crypto.KeyObject; publicKey: crypto.KeyObject } | null = null;

export function computeKeyId(publicKeyPem: string): string {
  const pubKeyObj = crypto.createPublicKey(publicKeyPem);
  const spkiDer = pubKeyObj.export({ type: 'spki', format: 'der' });
  return sha256Hex(new Uint8Array(spkiDer)).slice(0, 32);
}

function loadOrCreateSigningKeys(): { privateKey: crypto.KeyObject; publicKey: crypto.KeyObject } {
  const envPem = process.env.VUC_SIGNING_KEY_PEM;
  if (envPem && envPem.trim().length > 0) {
    const privateKey = crypto.createPrivateKey(envPem.replace(/\\n/g, '\n'));
    const publicKey = crypto.createPublicKey(privateKey);
    return { privateKey, publicKey };
  }

  const isEphemeral = process.env.VUC_EPHEMERAL === '1' || Boolean(process.env.VITEST);
  if (isEphemeral) {
    if (!cachedEphemeralKeyPair) {
      cachedEphemeralKeyPair = crypto.generateKeyPairSync('ed25519');
    }
    return cachedEphemeralKeyPair;
  }

  const keyPath = path.resolve(process.cwd(), process.env.VUC_KEY_PATH || '.vuc/signing-key.pem');
  if (fs.existsSync(keyPath)) {
    const pem = fs.readFileSync(keyPath, 'utf8');
    const privateKey = crypto.createPrivateKey(pem);
    const publicKey = crypto.createPublicKey(privateKey);
    return { privateKey, publicKey };
  }

  const dir = path.dirname(keyPath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const pair = crypto.generateKeyPairSync('ed25519');
  const pkcs8Pem = pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  fs.writeFileSync(keyPath, pkcs8Pem, { mode: 0o600 });
  return pair;
}

export function getActiveSigner(): VucSigner {
  const { privateKey, publicKey } = loadOrCreateSigningKeys();
  const public_key_pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const key_id = computeKeyId(public_key_pem);

  return {
    key_id,
    public_key_pem,
    signCanonical(domain: string, payload: string): string {
      const message = Buffer.from(`${domain.length}:${domain}:${payload}`, 'utf8');
      return crypto.sign(null, message, privateKey).toString('base64');
    },
  };
}

export function getTrustedKeyIds(): string[] {
  const activeId = getActiveSigner().key_id;
  const envList = (process.env.VUC_TRUSTED_KEY_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set([activeId, ...envList]));
}

export function buildSignedCertBody(cert: Omit<VucFormalCertificateV2, 'assinatura_ed25519' | 'public_key_pem'>): string {
  return canonicalSerialize({
    vuc_version: cert.vuc_version,
    vuc_id: cert.vuc_id,
    key_id: cert.key_id,
    domain: cert.domain,
    status: cert.status,
    runner: cert.runner,
    commit: cert.commit,
    duracao_ms: cert.duracao_ms,
    timestamp: cert.timestamp,
    hash_input: cert.hash_input,
    hash_output: cert.hash_output,
    hash_processo: cert.hash_processo,
  });
}

export interface IssueCertParams {
  vuc_id?: string;
  domain: string;
  input: unknown;
  output: unknown;
  status: VucStatus;
  runner?: string;
  commit?: string;
  duracao_ms: number;
  timestamp?: string;
}

export function issueFormalVucCertificate(params: IssueCertParams): VucFormalCertificateV2 {
  const signer = getActiveSigner();
  const timestamp = params.timestamp ?? new Date().toISOString();
  const runner = params.runner ?? `${os.arch()}-${os.platform()}`;
  const commit = params.commit ?? (process.env.GITHUB_SHA || 'local-workspace');

  const hash_input = sha256Domain(`${params.domain}:input`, canonicalSerialize(params.input));
  const hash_output = sha256Domain(`${params.domain}:output`, canonicalSerialize(params.output));
  const hash_processo = sha256Domain(
    `${params.domain}:process`,
    canonicalSerialize({
      domain: params.domain,
      node: process.version,
      commit,
      runner,
      timestamp,
    }),
  );

  const vuc_id = params.vuc_id ?? `vuc-${sha256Domain('vuc-id', `${hash_input}:${hash_output}:${timestamp}`).slice(0, 16)}`;

  const unsignedBody = {
    vuc_version: 2 as const,
    vuc_id,
    key_id: signer.key_id,
    domain: params.domain,
    status: params.status,
    runner,
    commit,
    duracao_ms: params.duracao_ms,
    timestamp,
    hash_input,
    hash_output,
    hash_processo,
  };

  const payload = buildSignedCertBody(unsignedBody);
  const assinatura_ed25519 = signer.signCanonical('VUC-V2-CERT', payload);

  return {
    ...unsignedBody,
    public_key_pem: signer.public_key_pem,
    assinatura_ed25519,
  };
}

export function verifyFormalVucCertificate(
  certInput: unknown,
  expectedInput?: unknown,
  expectedOutput?: unknown,
  options?: VucVerifyOptions,
): VucVerifyResult {
  if (!certInput || typeof certInput !== 'object') {
    return { valid: false, integrity: false, authentic: false, legacy: false, key_id: null, reason: 'Certificado ausente ou inválido' };
  }

  const cert = certInput as Partial<VucFormalCertificateV2> & Record<string, unknown>;
  if (cert.vuc_version !== 2) {
    const allowLegacy = Boolean(options?.allowLegacy);
    return {
      valid: allowLegacy,
      integrity: false,
      authentic: false,
      legacy: true,
      key_id: typeof cert.key_id === 'string' ? cert.key_id : null,
      reason: allowLegacy ? 'Certificado v1 legado aceito em modo migração' : 'Certificado v1 legado rejeitado no núcleo VUC v2',
    };
  }

  if (
    typeof cert.vuc_id !== 'string' ||
    typeof cert.key_id !== 'string' ||
    typeof cert.public_key_pem !== 'string' ||
    typeof cert.domain !== 'string' ||
    typeof cert.status !== 'string' ||
    typeof cert.runner !== 'string' ||
    typeof cert.commit !== 'string' ||
    typeof cert.duracao_ms !== 'number' ||
    typeof cert.timestamp !== 'string' ||
    typeof cert.hash_input !== 'string' ||
    typeof cert.hash_output !== 'string' ||
    typeof cert.hash_processo !== 'string' ||
    typeof cert.assinatura_ed25519 !== 'string'
  ) {
    return { valid: false, integrity: false, authentic: false, legacy: false, key_id: null, reason: 'Campos obrigatórios do certificado VUC v2 ausentes' };
  }

  let derivedKeyId: string;
  try {
    derivedKeyId = computeKeyId(cert.public_key_pem);
  } catch {
    return { valid: false, integrity: false, authentic: false, legacy: false, key_id: cert.key_id, reason: 'Chave pública PEM inválida' };
  }

  if (derivedKeyId !== cert.key_id) {
    return { valid: false, integrity: false, authentic: false, legacy: false, key_id: cert.key_id, reason: 'key_id não corresponde ao fingerprint SPKI da chave pública' };
  }

  if (expectedInput !== undefined) {
    const recomputedIn = sha256Domain(`${cert.domain}:input`, canonicalSerialize(expectedInput));
    if (recomputedIn !== cert.hash_input) {
      return { valid: false, integrity: false, authentic: false, legacy: false, key_id: cert.key_id, reason: 'hash_input não confere com o payload de entrada' };
    }
  }

  if (expectedOutput !== undefined) {
    const recomputedOut = sha256Domain(`${cert.domain}:output`, canonicalSerialize(expectedOutput));
    if (recomputedOut !== cert.hash_output) {
      return { valid: false, integrity: false, authentic: false, legacy: false, key_id: cert.key_id, reason: 'hash_output não confere com o payload de saída (adulteração detectada)' };
    }
  }

  const bodyPayload = buildSignedCertBody({
    vuc_version: 2,
    vuc_id: cert.vuc_id,
    key_id: cert.key_id,
    domain: cert.domain,
    status: cert.status as VucStatus,
    runner: cert.runner,
    commit: cert.commit,
    duracao_ms: cert.duracao_ms,
    timestamp: cert.timestamp,
    hash_input: cert.hash_input,
    hash_output: cert.hash_output,
    hash_processo: cert.hash_processo,
  });

  let signatureValid = false;
  try {
    const msg = Buffer.from(`VUC-V2-CERT`.length + `:VUC-V2-CERT:${bodyPayload}`, 'utf8');
    const pub = crypto.createPublicKey(cert.public_key_pem);
    signatureValid = crypto.verify(null, msg, pub, Buffer.from(cert.assinatura_ed25519, 'base64'));
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    return {
      valid: false,
      integrity: false,
      authentic: false,
      legacy: false,
      key_id: cert.key_id,
      reason: 'Assinatura Ed25519 inválida (adulteração de corpo ou assinatura detectada)',
    };
  }

  const trusted = options?.trustedKeyIds ?? getTrustedKeyIds();
  const authentic = trusted.includes(cert.key_id);

  return {
    valid: signatureValid && authentic,
    integrity: signatureValid,
    authentic,
    legacy: false,
    key_id: cert.key_id,
    reason: authentic ? undefined : 'Chave assinante não consta em trustedKeyIds (assinatura íntegra, origem não confiável)',
  };
}
