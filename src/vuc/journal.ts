import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { canonicalSerialize, sha256Domain } from './sha256';
import type { VucSigner, VucStatus } from './crypto';

export class JournalCorruptError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'JournalCorruptError';
  }
}

export interface JournalAppendInput {
  fragment_id: string;
  state: VucStatus;
  idempotency_key: string;
  evidence_ref?: string;
  reasons?: string[];
  meta?: Record<string, unknown>;
}

export interface JournalEntry extends JournalAppendInput {
  seq: number;
  timestamp: string;
  prev_hash: string;
  entry_hash: string;
}

export interface JournalFragmentSpec {
  fragment_id: string;
  depends_on?: string[];
}

export interface JournalPlanResult {
  done: string[];
  runnable: string[];
  rejected: string[];
  inconclusive: string[];
  not_run: string[];
  waiting: string[];
}

export interface JournalSeal {
  seq_top: number;
  top_hash: string;
  key_id: string;
  public_key_pem: string;
  timestamp: string;
  assinatura_ed25519: string;
}

const GENESIS_HASH = '0'.repeat(64);
const HEX64_RE = /^[a-f0-9]{64}$/i;

function computeEntryHash(entryWithoutHash: Omit<JournalEntry, 'entry_hash'>): string {
  return sha256Domain('VUC-JOURNAL-ENTRY', canonicalSerialize(entryWithoutHash));
}

export class VucJournal {
  private readonly filePath: string;
  private entries: JournalEntry[];

  private constructor(filePath: string, entries: JournalEntry[]) {
    this.filePath = filePath;
    this.entries = entries;
  }

  static open(filePath: string): VucJournal {
    const absPath = path.resolve(process.cwd(), filePath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });

    if (!fs.existsSync(absPath)) {
      fs.writeFileSync(absPath, '', { encoding: 'utf8' });
      return new VucJournal(absPath, []);
    }

    const raw = fs.readFileSync(absPath, 'utf8');
    if (raw.length === 0) {
      return new VucJournal(absPath, []);
    }

    const endsWithNewline = raw.endsWith('\n');
    const lines = raw.split('\n');
    if (endsWithNewline) {
      lines.pop();
    }

    const parsed: JournalEntry[] = [];
    let expectedPrev = GENESIS_HASH;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const isLastLine = i === lines.length - 1;
      if (line.trim() === '' && isLastLine) {
        continue;
      }

      let item: JournalEntry;
      try {
        item = JSON.parse(line) as JournalEntry;
      } catch {
        if (isLastLine && !endsWithNewline) {
          // Crash mid-write at tail: truncate incomplete line cleanly
          const cleanContent = lines.slice(0, i).join('\n') + (i > 0 ? '\n' : '');
          fs.writeFileSync(absPath, cleanContent, 'utf8');
          break;
        }
        throw new JournalCorruptError(`Corrupted JSONL line at index ${i}`);
      }

      if (item.prev_hash !== expectedPrev || item.seq !== parsed.length + 1) {
        throw new JournalCorruptError(`Hash chain break at seq ${item.seq} (index ${i})`);
      }

      const { entry_hash, ...rest } = item;
      const recomputed = computeEntryHash(rest);
      if (recomputed !== entry_hash) {
        throw new JournalCorruptError(`Entry hash mismatch at seq ${item.seq}`);
      }

      parsed.push(item);
      expectedPrev = item.entry_hash;
    }

    return new VucJournal(absPath, parsed);
  }

  getEntries(): JournalEntry[] {
    return [...this.entries];
  }

  append(input: JournalAppendInput): JournalEntry {
    if (input.state === 'verified') {
      if (!input.evidence_ref || !HEX64_RE.test(input.evidence_ref)) {
        throw new Error('Estado verified exige evidence_ref = SHA-256 (64 hex)');
      }
    }
    if (input.state === 'rejected' || input.state === 'inconclusive' || input.state === 'not_run') {
      if (!input.reasons || input.reasons.length === 0) {
        throw new Error(`Estado ${input.state} exige ao menos um motivo em reasons`);
      }
    }

    const duplicate = this.entries.find(
      (e) => e.idempotency_key === input.idempotency_key && e.state === input.state && e.fragment_id === input.fragment_id,
    );
    if (duplicate) {
      return duplicate;
    }

    const prev_hash = this.entries.length > 0 ? this.entries[this.entries.length - 1].entry_hash : GENESIS_HASH;
    const seq = this.entries.length + 1;
    const timestamp = new Date().toISOString();

    const base: Omit<JournalEntry, 'entry_hash'> = {
      seq,
      timestamp,
      fragment_id: input.fragment_id,
      state: input.state,
      idempotency_key: input.idempotency_key,
      ...(input.evidence_ref !== undefined ? { evidence_ref: input.evidence_ref } : {}),
      ...(input.reasons !== undefined ? { reasons: input.reasons } : {}),
      ...(input.meta !== undefined ? { meta: input.meta } : {}),
      prev_hash,
    };

    const entry: JournalEntry = {
      ...base,
      entry_hash: computeEntryHash(base),
    };

    const fd = fs.openSync(this.filePath, 'a');
    try {
      fs.writeSync(fd, JSON.stringify(entry) + '\n', undefined, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }

    this.entries.push(entry);
    return entry;
  }

  plan(fragments: JournalFragmentSpec[]): JournalPlanResult {
    const latestByFragment = new Map<string, VucStatus>();
    for (const entry of this.entries) {
      latestByFragment.set(entry.fragment_id, entry.state);
    }

    const done: string[] = [];
    const runnable: string[] = [];
    const rejected: string[] = [];
    const inconclusive: string[] = [];
    const not_run: string[] = [];
    const waiting: string[] = [];

    for (const frag of fragments) {
      const state = latestByFragment.get(frag.fragment_id);
      if (state === 'verified') {
        done.push(frag.fragment_id);
      } else if (state === 'rejected') {
        rejected.push(frag.fragment_id);
      } else if (state === 'inconclusive') {
        inconclusive.push(frag.fragment_id);
      } else if (state === 'not_run') {
        not_run.push(frag.fragment_id);
      } else {
        const deps = frag.depends_on ?? [];
        const allDepsDone = deps.every((d) => latestByFragment.get(d) === 'verified');
        if (allDepsDone) {
          runnable.push(frag.fragment_id);
        } else {
          waiting.push(frag.fragment_id);
        }
      }
    }

    return { done, runnable, rejected, inconclusive, not_run, waiting };
  }

  seal(signer: VucSigner): JournalSeal {
    const seq_top = this.entries.length;
    const top_hash = seq_top > 0 ? this.entries[seq_top - 1].entry_hash : GENESIS_HASH;
    const timestamp = new Date().toISOString();
    const payload = canonicalSerialize({ seq_top, top_hash, key_id: signer.key_id, timestamp });
    const assinatura_ed25519 = signer.signCanonical('VUC-JOURNAL-SEAL', payload);

    return {
      seq_top,
      top_hash,
      key_id: signer.key_id,
      public_key_pem: signer.public_key_pem,
      timestamp,
      assinatura_ed25519,
    };
  }

  static verifySeal(entries: JournalEntry[], seal: JournalSeal, trustedKeyIds: string[]): boolean {
    if (!trustedKeyIds.includes(seal.key_id)) return false;
    if (seal.seq_top > entries.length) return false;
    const expectedTop = seal.seq_top === 0 ? GENESIS_HASH : entries[seal.seq_top - 1].entry_hash;
    if (expectedTop !== seal.top_hash) return false;

    const payload = canonicalSerialize({
      seq_top: seal.seq_top,
      top_hash: seal.top_hash,
      key_id: seal.key_id,
      timestamp: seal.timestamp,
    });
    try {
      const msg = Buffer.from(`VUC-JOURNAL-SEAL`.length + `:VUC-JOURNAL-SEAL:${payload}`, 'utf8');
      const pub = crypto.createPublicKey(seal.public_key_pem);
      return crypto.verify(null, msg, pub, Buffer.from(seal.assinatura_ed25519, 'base64'));
    } catch {
      return false;
    }
  }
}
