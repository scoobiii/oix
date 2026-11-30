import React, { useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, ShieldCheck, Compass } from 'lucide-react';
import type { GBSInstanceSpec } from '../gbs/engine';
import { validateOpticalGeometry, type OpticalGeometryValidationReport } from '../vuc/opticalGeometricValidator';

interface OpticalGeometryPanelProps {
  spec: GBSInstanceSpec;
}

export const OpticalGeometryPanel: React.FC<OpticalGeometryPanelProps> = ({ spec }) => {
  const [wavelengthNm, setWavelengthNm] = useState(632.8);
  const [initialWaistMm, setInitialWaistMm] = useState(0.45);
  const [nGlass, setNGlass] = useState(1.517);
  const [certResult, setCertResult] = useState<{
    vuc_id: string;
    key_id: string;
    valid: boolean;
    reason?: string;
  } | null>(null);
  const [signing, setSigning] = useState(false);
  const [signError, setSignError] = useState<string | null>(null);

  const report: OpticalGeometryValidationReport = useMemo(
    () =>
      validateOpticalGeometry(spec, {
        wavelengthNm,
        initialWaistMm,
        nGlass,
      }),
    [spec, wavelengthNm, initialWaistMm, nGlass],
  );

  const issueAndVerifyOpticalCert = async () => {
    setSigning(true);
    setSignError(null);
    try {
      const res = await fetch('/api/vuc/optical-geometry-validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spec,
          design: { wavelengthNm, initialWaistMm, nGlass },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Erro HTTP ${res.status}`);

      const verifyRes = await fetch('/api/vuc/formal-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          certificate: data.certificate,
          input: { spec, design: { wavelengthNm, initialWaistMm, nGlass } },
          output: data.report,
        }),
      });
      const verifyData = await verifyRes.json();
      setCertResult({
        vuc_id: data.certificate.vuc_id,
        key_id: data.certificate.key_id,
        valid: Boolean(verifyData.valid),
        reason: verifyData.reason,
      });
    } catch (err) {
      setSignError(err instanceof Error ? err.message : 'Falha ao assinar prova óptico-geométrica');
    } finally {
      setSigning(false);
    }
  };

  // Build SVG Gaussian waist envelope trace w(z)
  const beamPath = useMemo(() => {
    const pts = report.gaussian_envelope;
    const maxZ = Math.max(1, pts[pts.length - 1]?.zMm ?? 210);
    const upper = pts
      .map((p) => {
        const x = 30 + (p.zMm / maxZ) * 440;
        const y = 75 - Math.min(54, p.waistRadiusMm * 14);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' L ');
    const lower = [...pts]
      .reverse()
      .map((p) => {
        const x = 30 + (p.zMm / maxZ) * 440;
        const y = 75 + Math.min(54, p.waistRadiusMm * 14);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' L ');
    return `M ${upper} L ${lower} Z`;
  }, [report.gaussian_envelope]);

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Compass className="w-4 h-4 text-sky-600" />
            Validador Óptico-Geométrico VUC (Equações, Algoritmos GBS e Geometria Curva)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Validação determinística via matriz paraxial ABCD (MIT 2.71), parâmetro Gaussiano q(z) (6.974), guias S-bend (6.007) e incerteza de Heisenberg em σ_Q.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-mono font-semibold ${
              report.status === 'PASS'
                ? 'text-emerald-700'
                : report.status === 'WARN'
                  ? 'text-amber-700'
                  : 'text-rose-700'
            }`}
          >
            {report.status === 'PASS' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {report.status}
          </span>
          <button
            type="button"
            disabled={signing}
            onClick={() => void issueAndVerifyOpticalCert()}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {signing ? 'Assinando VUC…' : 'Emitir & Verificar Prova VUC'}
          </button>
        </div>
      </div>

      {/* Design parameter controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-md p-3">
        <label className="block">
          <span className="text-slate-600 font-medium">Comprimento de onda λ (nm)</span>
          <input
            type="number"
            min={350}
            max={1600}
            step={0.1}
            value={wavelengthNm}
            onChange={(e) => setWavelengthNm(Math.max(350, Math.min(1600, Number(e.target.value) || 632.8)))}
            className="mt-1 w-full px-2.5 py-1.5 min-h-[38px] font-mono tabular-nums bg-white border border-slate-200 rounded"
          />
        </label>
        <label className="block">
          <span className="text-slate-600 font-medium">Cintura inicial w₀ (mm)</span>
          <input
            type="number"
            min={0.05}
            max={3.0}
            step={0.05}
            value={initialWaistMm}
            onChange={(e) => setInitialWaistMm(Math.max(0.05, Math.min(3.0, Number(e.target.value) || 0.45)))}
            className="mt-1 w-full px-2.5 py-1.5 min-h-[38px] font-mono tabular-nums bg-white border border-slate-200 rounded"
          />
        </label>
        <label className="block">
          <span className="text-slate-600 font-medium">Índice vidro lente n (N-BK7)</span>
          <input
            type="number"
            min={1.3}
            max={2.4}
            step={0.005}
            value={nGlass}
            onChange={(e) => setNGlass(Math.max(1.3, Math.min(2.4, Number(e.target.value) || 1.517)))}
            className="mt-1 w-full px-2.5 py-1.5 min-h-[38px] font-mono tabular-nums bg-white border border-slate-200 rounded"
          />
        </label>
      </div>

      {signError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800">{signError}</div>
      )}

      {certResult && (
        <div
          className={`p-3 rounded-md border text-xs font-mono ${
            certResult.valid
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          Certificado VUC Óptico-Geométrico: {certResult.vuc_id} · valid={String(certResult.valid)} · key_id={certResult.key_id.slice(0, 16)}…
          {certResult.reason ? ` · ${certResult.reason}` : ''}
        </div>
      )}

      {/* Gaussian Envelope SVG + Key Invariant Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-md p-3">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 mb-1">
            <span>Envoltória Paraxial do Feixe Gaussiano w(z)</span>
            <span>f_lente = {report.metrics.lens_focal_length_mm} mm</span>
          </div>
          <svg viewBox="0 0 500 150" className="w-full h-36" role="img" aria-label="Perfil de cintura do feixe Gaussiano w(z)">
            <line x1={20} y1={75} x2={480} y2={75} stroke="#94a3b8" strokeDasharray="4 3" strokeWidth={1} />
            <path d={beamPath} fill="#38bdf8" fillOpacity={0.28} stroke="#0284c7" strokeWidth={1.6} />
            <path d="M 122 22 Q 134 75 122 128 Q 110 75 122 22 Z" fill="#bae6fd" fillOpacity={0.75} stroke="#0369a1" strokeWidth={1.3} />
            <path d="M 296 22 Q 312 75 296 128" fill="none" stroke="#0f172a" strokeWidth={2.2} />
            <text x={122} y={142} textAnchor="middle" className="fill-slate-700 text-[9px] font-mono">Lente Biconvexa</text>
            <text x={296} y={142} textAnchor="middle" className="fill-slate-700 text-[9px] font-mono">Espelho Parabólico</text>
          </svg>
        </div>

        <div className="lg:col-span-5 grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums">
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
            <div className="text-[10px] text-slate-500">det(M_ABCD)</div>
            <div className="text-slate-900 font-semibold">{report.metrics.abcd_det.toFixed(9)}</div>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
            <div className="text-[10px] text-slate-500">||U†U − I||_F</div>
            <div className="text-emerald-700 font-semibold">{report.metrics.unitary_frobenius_error.toExponential(2)}</div>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
            <div className="text-[10px] text-slate-500">min(diag σ_Q)</div>
            <div className="text-slate-900 font-semibold">{report.metrics.covariance_min_diagonal.toFixed(6)}</div>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
            <div className="text-[10px] text-slate-500">R_min Guia S-bend</div>
            <div className="text-sky-700 font-semibold">{report.metrics.min_waveguide_bend_radius_mm} mm</div>
          </div>
        </div>
      </div>

      {/* 6 Mathematical & Geometric Checks */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {report.checks.map((chk) => (
          <div key={chk.id} className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-mono font-semibold text-slate-800">{chk.domain}</span>
              <span
                className={`font-mono font-semibold ${
                  chk.status === 'PASS'
                    ? 'text-emerald-700'
                    : chk.status === 'WARN'
                      ? 'text-amber-700'
                      : 'text-rose-700'
                }`}
              >
                {chk.status}
              </span>
            </div>
            <div className="font-mono text-[11px] text-sky-900 break-words">{chk.equation}</div>
            <div className="font-mono text-[11px] text-slate-700 tabular-nums">{chk.measuredValue}</div>
            <p className="text-[11px] text-slate-500 leading-relaxed">{chk.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
