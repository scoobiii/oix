import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldAlert, RefreshCw, Download } from 'lucide-react';

export interface VucJobRecord {
  job_id: string;
  idempotency_key: string;
  created_at: string;
  status: string;
  executed: boolean;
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
  spec: unknown;
  result: unknown;
  certificate: Record<string, unknown>;
}

interface VerificationState {
  jobId: string;
  mode: 'normal' | 'tamper';
  valid: boolean;
  integrity: boolean;
  authentic: boolean;
  legacy: boolean;
  key_id: string | null;
  reason?: string;
}

interface VucLedgerPanelProps {
  refreshTrigger: number;
}

export const VucLedgerPanel: React.FC<VucLedgerPanelProps> = ({ refreshTrigger }) => {
  const [jobs, setJobs] = useState<VucJobRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verifyFeedback, setVerifyFeedback] = useState<VerificationState | null>(null);
  const [latestProof, setLatestProof] = useState<Record<string, unknown> | null>(null);

  const loadJobs = async () => {
    setLoading(true);
    setError(null);
    try {
      const [jobsRes, proofRes] = await Promise.all([
        fetch('/api/vuc/jobs?limit=25'),
        fetch('/api/vuc/latest-proof'),
      ]);
      if (!jobsRes.ok) {
        throw new Error(`Erro HTTP ${jobsRes.status} ao consultar ledger SQLite`);
      }
      const data = (await jobsRes.json()) as { jobs: VucJobRecord[] };
      setJobs(data.jobs ?? []);

      if (proofRes.ok) {
        setLatestProof((await proofRes.json()) as Record<string, unknown>);
      } else {
        setLatestProof(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar ledger VUC');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadJobs();
  }, [refreshTrigger]);

  const verifyJob = async (job: VucJobRecord, simulateTamper: boolean) => {
    const certPayload = simulateTamper
      ? { ...job.certificate, status: job.certificate.status === 'verified' ? 'rejected' : 'verified' }
      : job.certificate;

    try {
      const res = await fetch('/api/vuc/formal-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          certificate: certPayload,
          input: job.spec,
          output: job.result,
        }),
      });
      const payload = (await res.json()) as Omit<VerificationState, 'jobId' | 'mode'>;
      setVerifyFeedback({
        jobId: job.job_id,
        mode: simulateTamper ? 'tamper' : 'normal',
        valid: Boolean(payload.valid),
        integrity: Boolean(payload.integrity),
        authentic: Boolean(payload.authentic),
        legacy: Boolean(payload.legacy),
        key_id: payload.key_id ?? null,
        reason: payload.reason,
      });
    } catch (err) {
      setVerifyFeedback({
        jobId: job.job_id,
        mode: simulateTamper ? 'tamper' : 'normal',
        valid: false,
        integrity: false,
        authentic: false,
        legacy: false,
        key_id: null,
        reason: err instanceof Error ? err.message : 'Erro de rede na verificação',
      });
    }
  };

  const downloadJson = (filename: string, obj: unknown) => {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Ledger Criptográfico VUC v2 (SQLite + Journal JSONL)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Hash SHA-256 canônico e assinatura Ed25519 com chave persistente vinculada a key_id. Integridade e origem
              dos bytes não implicam execução em QPU físico.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {latestProof && (
              <button
                type="button"
                onClick={() => downloadJson('vuc-latest.json', latestProof)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Baixar vuc-latest.json
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadJobs()}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Atualizar
            </button>
          </div>
        </div>

        {verifyFeedback && (
          <div
            className={`mb-4 p-3.5 rounded-md border text-xs ${
              verifyFeedback.valid
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {verifyFeedback.valid ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
              )}
              <span>
                {verifyFeedback.mode === 'tamper'
                  ? 'Teste Negativo de Adulteração (Status alterado antes da verificação)'
                  : 'Resultado da Verificação Formal Ed25519'}
                {' · '}
                {verifyFeedback.jobId}
              </span>
            </div>
            <div className="mt-1.5 font-mono text-[11px] flex flex-wrap gap-x-4 gap-y-1">
              <span>valid={String(verifyFeedback.valid)}</span>
              <span>integrity={String(verifyFeedback.integrity)}</span>
              <span>authentic={String(verifyFeedback.authentic)}</span>
              <span>legacy={String(verifyFeedback.legacy)}</span>
              <span>key_id={verifyFeedback.key_id ?? 'null'}</span>
            </div>
            {verifyFeedback.reason && <p className="mt-1 text-xs">{verifyFeedback.reason}</p>}
          </div>
        )}

        {loading && (
          <div className="py-8 text-center text-sm text-slate-500">Carregando registros do SQLite...</div>
        )}

        {!loading && error && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800">{error}</div>
        )}

        {!loading && !error && jobs.length === 0 && (
          <div className="py-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-md">
            Nenhum job gravado ainda. Execute uma simulação no modo Servidor Node para gravar no SQLite e emitir prova VUC v2.
          </div>
        )}

        {!loading && !error && jobs.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-medium">Instância / Job</th>
                  <th className="py-2.5 px-3 font-medium">Método · Estado</th>
                  <th className="py-2.5 px-3 font-medium">Dispositivo · Recursos</th>
                  <th className="py-2.5 px-3 font-medium">Hashes VUC v2</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Auditoria</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {jobs.map((job) => (
                  <tr key={job.job_id} className="align-top hover:bg-slate-50/70">
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-slate-900">{job.instance_name}</div>
                      <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                        {job.vuc_id} · {job.modes}M · {job.shots} shots · seed={job.seed}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">{job.created_at}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono text-slate-800">{job.model_type}</div>
                      <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
                        {job.status} · executed={String(job.executed)}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 tabular-nums mt-0.5">
                        TVD={job.tvd.toFixed(4)}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-[11px] text-slate-700">
                      <div>
                        {job.arch} / {job.os_platform}
                      </div>
                      <div>
                        {job.duracao_ms} ms · {job.peak_rss_mb} MB RSS
                      </div>
                      <div className="text-slate-400">{job.node_version}</div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-600">
                      <div>key: {job.key_id.slice(0, 14)}…</div>
                      <div>in: {job.hash_input.slice(0, 14)}…</div>
                      <div>out: {job.hash_output.slice(0, 14)}…</div>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void verifyJob(job, false)}
                          className="px-2.5 py-1.5 min-h-[36px] text-[11px] font-medium text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded transition-colors whitespace-nowrap"
                        >
                          Verificar Ed25519
                        </button>
                        <button
                          type="button"
                          onClick={() => void verifyJob(job, true)}
                          className="px-2.5 py-1.5 min-h-[36px] text-[11px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded transition-colors whitespace-nowrap"
                        >
                          Testar Adulteração
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadJson(`${job.vuc_id}.json`, job.certificate)}
                          className="px-2.5 py-1.5 min-h-[36px] text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded transition-colors whitespace-nowrap"
                        >
                          JSON
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
