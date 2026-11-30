import {
  canonicalSerialize as _canonicalSerialize,
  computeDeterministicVucHash as _computeDeterministicVucHash,
  computeVucDigest as _computeVucDigest,
  sha256Bytes as _sha256Bytes,
  sha256Domain as _sha256Domain,
  sha256Hex as _sha256Hex,
} from '../vuc/sha256';

export const sha256Bytes = (input: Uint8Array): Uint8Array => _sha256Bytes(input);
export const sha256Hex = (data: string | Uint8Array): string => _sha256Hex(data);
export const sha256Domain = (domain: string, payload: string): string => _sha256Domain(domain, payload);
export const canonicalSerialize = (value: unknown): string => _canonicalSerialize(value);
export const computeVucDigest = (domain: string, value: unknown): string => _computeVucDigest(domain, value);
export const computeDeterministicVucHash = (domain: string, value: unknown): string =>
  _computeDeterministicVucHash(domain, value);
