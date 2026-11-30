import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Activity, ShieldCheck, BookOpen, Sliders, Download, CheckCircle2, AlertTriangle, Box, Languages, Power, ScanSearch, Users } from 'lucide-react';
import {
  runGbsSimulation,
  validateGbsSpec,
  type GBSInstanceSpec,
  type GBSSimulationResult,
} from './gbs/engine';
import type { BenchHardwareProfile } from './gbs/opticsLab';
import { computeDeterministicVucHash } from './kernel/vucHash';
import { validatePhotonicCorners, type PhotonicValidationReport } from './vuc/photonic';
import { OpticalCircuitSvg } from './components/OpticalCircuitSvg';
import { DistributionChartSvg, MatrixHeatmap } from './components/DistributionChartSvg';
import { VucLedgerPanel } from './components/VucLedgerPanel';
import { GovernancePanel } from './components/GovernancePanel';
import { CadCaeCamViewport } from './components/CadCaeCamViewport';
import { OpticalGeometryPanel } from './components/OpticalGeometryPanel';
import { TutorTranslatorPanel } from './components/TutorTranslatorPanel';
import { RealtimeBenchDashboard } from './components/RealtimeBenchDashboard';
import { ObjectMaskDetector } from './components/ObjectMaskDetector';
import { AgentTeam3DStudio } from './components/AgentTeam3DStudio';
import { OixAdminPanel } from './components/OixAdminPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  buildDefaultLessonPlans,
  DEFAULT_OIX_AGENTS,
  type MitLessonPlanItem,
  type OixAgentConfig,
  type OixHarnessActionRecord,
} from './lib/oixAgents';

type ActiveTab = 'simulador' | 'cad3d' | 'vuc_optico' | 'tutor' | 'oix_studio' | 'governanca';
type ExecTarget = 'server' | 'local';

interface PresetItem {
  id: string;
  label: string;
  spec: GBSInstanceSpec;
}

const PRESETS: PresetItem[] = [
  {
    id: 'ref4',
    label: 'Referência 4M PNR',
    spec: {
      name: 'referencia_4modos_pnr',
      modes: 4,
      squeezing: [0.55, 0.55, 0.4, 0.0],
      interferometer: {
        type: 'beamsplitter_mesh',
        couplings: [
          { modeA: 0, modeB: 1, theta: Math.PI / 4, phi: 0.0 },
          { modeA: 2, modeB: 3, theta: Math.PI / 4, phi: 0.35 },
          { modeA: 1, modeB: 2, theta: 0.62, phi: Math.PI / 4 },
          { modeA: 0, modeB: 3, theta: 0.45, phi: 0.2 },
        ],
      },
      transmissivity: [0.92, 0.92, 0.88, 0.9],
      detector: 'pnr',
      photonCutoff: 4,
      shots: 2000,
      seed: 42,
      method: 'SIMULACAO_EXATA',
    },
  },
  {
    id: 'hom2',
    label: 'HOM 2M (P(1,1)=0)',
    spec: {
      name: 'hong_ou_mandel_2modos',
      modes: 2,
      squeezing: [0.52, 0.52],
      interferometer: {
        type: 'beamsplitter_mesh',
        couplings: [{ modeA: 0, modeB: 1, theta: Math.PI / 4, phi: 0.0 }],
      },
      transmissivity: [1.0, 1.0],
      detector: 'pnr',
      photonCutoff: 4,
      shots: 4000,
      seed: 7,
      method: 'SIMULACAO_EXATA',
    },
  },
  {
    id: 'tor4',
    label: 'Limiar 4M Torontonian',
    spec: {
      name: 'limiar_4modos_torontonian',
      modes: 4,
      squeezing: [0.65, 0.55, 0.45, 0.35],
      interferometer: {
        type: 'beamsplitter_mesh',
        couplings: [
          { modeA: 0, modeB: 1, theta: Math.PI / 4, phi: 0.2 },
          { modeA: 2, modeB: 3, theta: Math.PI / 3, phi: 0.5 },
          { modeA: 1, modeB: 2, theta: Math.PI / 4, phi: 0.1 },
        ],
      },
      transmissivity: [0.85, 0.85, 0.82, 0.88],
      detector: 'threshold',
      photonCutoff: 4,
      shots: 3000,
      seed: 108,
      method: 'SIMULACAO_EXATA',
    },
  },
  {
    id: 'loss0',
    label: 'Perda Total (η=0)',
    spec: {
      name: 'perda_total_vacuo',
      modes: 2,
      squeezing: [0.7, 0.7],
      interferometer: {
        type: 'beamsplitter_mesh',
        couplings: [{ modeA: 0, modeB: 1, theta: Math.PI / 4, phi: 0.0 }],
      },
      transmissivity: [0.0, 0.0],
      detector: 'pnr',
      photonCutoff: 4,
      shots: 1000,
      seed: 99,
      method: 'SIMULACAO_EXATA',
    },
  },
];

interface RuntimeMeta {
  arch: string;
  os_platform: string;
  node_version?: string;
  peak_rss_mb?: number;
  vuc_id?: string;
  key_id?: string;
  local_digest?: string;
  replayed?: boolean;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('simulador');
  const [execTarget, setExecTarget] = useState<ExecTarget>('server');
  const [spec, setSpec] = useState<GBSInstanceSpec>(PRESETS[0].spec);
  const [result, setResult] = useState<GBSSimulationResult>(() => runGbsSimulation(PRESETS[0].spec));
  const [photonicReport, setPhotonicReport] = useState<PhotonicValidationReport>(() =>
    validatePhotonicCorners(PRESETS[0].spec),
  );
  const [runtimeMeta, setRuntimeMeta] = useState<RuntimeMeta>(() => ({
    arch: typeof navigator !== 'undefined' ? navigator.platform || 'browser' : 'node',
    os_platform: 'browser-client',
    local_digest: computeDeterministicVucHash('gbs-arm64:preview', PRESETS[0].spec),
  }));
  const [running, setRunning] = useState(false);
  const [execError, setExecError] = useState<string | null>(null);
  const [showJsonEditor, setShowJsonEditor] = useState(false);
  const [jsonDraft, setJsonDraft] = useState(() => JSON.stringify(PRESETS[0].spec, null, 2));
  const [ledgerRefresh, setLedgerRefresh] = useState(0);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const [powerOn, setPowerOn] = useState(true);
  const [hardwareProfile, setHardwareProfile] = useState<BenchHardwareProfile>('lab');
  const [showMaskModalInline, setShowMaskModalInline] = useState(false);
  const [oixAgents, setOixAgents] = useState<OixAgentConfig[]>(DEFAULT_OIX_AGENTS);
  const [oixPlans, setOixPlans] = useState<MitLessonPlanItem[]>(() => buildDefaultLessonPlans());
  const [oixActions, setOixActions] = useState<OixHarnessActionRecord[]>([]);
  const [pendingOixGoal, setPendingOixGoal] = useState<{ goal: string; agent: OixAgentConfig } | null>(null);
  const cadCaptureRef = useRef<(() => string | null) | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!mounted || !data) return;
        setServerOnline(true);
        setRuntimeMeta((prev) => ({
          ...prev,
          arch: data.arch ?? prev.arch,
          os_platform: data.platform ?? prev.os_platform,
          node_version: data.node_version,
          key_id: data.key_id,
        }));
      })
      .catch(() => {
        if (mounted) setServerOnline(false);
      });
    fetch('/api/oix/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!mounted || !data) return;
        if (Array.isArray(data.agents) && data.agents.length > 0) setOixAgents(data.agents);
        if (Array.isArray(data.lessonPlans) && data.lessonPlans.length > 0) setOixPlans(data.lessonPlans);
        if (Array.isArray(data.actions)) setOixActions(data.actions);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const executeSimulation = async (overrideSpec?: GBSInstanceSpec) => {
    const targetSpec = overrideSpec ?? spec;
    setExecError(null);
    setRunning(true);

    try {
      validateGbsSpec(targetSpec);
      setPhotonicReport(validatePhotonicCorners(targetSpec));

      if (execTarget === 'local') {
        const sim = runGbsSimulation(targetSpec);
        const digest = computeDeterministicVucHash('gbs-arm64:local', { spec: targetSpec, sim });
        setResult(sim);
        setRuntimeMeta({
          arch: typeof navigator !== 'undefined' ? navigator.platform || 'browser-js' : 'js',
          os_platform: 'mobile-desk-browser',
          local_digest: digest,
        });
        return;
      }

      const res = await fetch('/api/gbs/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spec: targetSpec }),
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || `Falha HTTP ${res.status}`);
      }

      setResult(payload.result as GBSSimulationResult);
      setRuntimeMeta({
        arch: payload.runtime?.arch ?? 'unknown',
        os_platform: payload.runtime?.os_platform ?? 'linux',
        node_version: payload.runtime?.node_version,
        peak_rss_mb: payload.runtime?.peak_rss_mb,
        vuc_id: payload.certificate?.vuc_id,
        key_id: payload.certificate?.key_id,
        replayed: Boolean(payload.replayed),
      });
      setLedgerRefresh((n) => n + 1);
    } catch (err) {
      setExecError(err instanceof Error ? err.message : 'Erro inesperado na simulação');
    } finally {
      setRunning(false);
    }
  };

  const applyPreset = (preset: PresetItem) => {
    setSpec(preset.spec);
    setJsonDraft(JSON.stringify(preset.spec, null, 2));
    void executeSimulation(preset.spec);
  };

  const updateModesCount = (newModes: number) => {
    const clamped = Math.max(1, Math.min(6, newModes));
    const squeezing = Array.from({ length: clamped }, (_, i) => spec.squeezing[i] ?? 0.35);
    const transmissivity = Array.from({ length: clamped }, (_, i) => spec.transmissivity[i] ?? 0.9);
    const couplings =
      spec.interferometer.type === 'beamsplitter_mesh'
        ? (spec.interferometer.couplings ?? []).filter((c) => c.modeA < clamped && c.modeB < clamped)
        : [];
    if (spec.interferometer.type === 'beamsplitter_mesh' && couplings.length === 0 && clamped >= 2) {
      couplings.push({ modeA: 0, modeB: 1, theta: Math.PI / 4, phi: 0 });
    }
    const nextSpec: GBSInstanceSpec = {
      ...spec,
      modes: clamped,
      squeezing,
      transmissivity,
      interferometer:
        spec.interferometer.type === 'beamsplitter_mesh'
          ? { type: 'beamsplitter_mesh', couplings }
          : spec.interferometer,
    };
    setSpec(nextSpec);
    setJsonDraft(JSON.stringify(nextSpec, null, 2));
  };

  const applyJsonDraft = () => {
    try {
      const parsed = JSON.parse(jsonDraft) as GBSInstanceSpec;
      validateGbsSpec(parsed);
      setSpec(parsed);
      setShowJsonEditor(false);
      void executeSimulation(parsed);
    } catch (err) {
      setExecError(err instanceof Error ? err.message : 'JSON inválido');
    }
  };

  const exportBundle = () => {
    const bundle = {
      spec,
      result,
      photonicReport,
      runtimeMeta,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${spec.name}_gbs_bundle.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalMeanPhotons = useMemo(
    () => result.meanPhotonsPerMode.reduce((a, b) => a + b, 0),
    [result.meanPhotonsPerMode],
  );

  return (
    <ErrorBoundary>
    <div id="top" className="min-h-screen flex flex-col bg-slate-50 text-slate-900 pb-20 md:pb-8">
      {/* Top Bar Contract: 3 zones separated by gap-8, single-line controls */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-8">
        <a
          href="#top"
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          ParametrIX GBS-ARM64
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setActiveTab('simulador')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'simulador'
                ? 'border-sky-600 text-slate-900'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Simulador
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cad3d')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'cad3d'
                ? 'border-sky-600 text-slate-900'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            2D/3D CAD
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('vuc_optico')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'vuc_optico'
                ? 'border-sky-600 text-slate-900'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            VUC Óptico
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tutor')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'tutor'
                ? 'border-sky-600 text-slate-900'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Tutor N×N
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('oix_studio')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'oix_studio'
                ? 'border-sky-600 text-slate-900'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Estúdio OIX 3D
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('governanca')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'governanca'
                ? 'border-sky-600 text-slate-900'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            MIT &amp; Docs
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={running}
            onClick={() => void executeSimulation()}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Calculando…' : 'Executar GBS'}
          </button>
        </div>
      </header>

      {/* Main Content Container (1440px desktop baseline) */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 lg:px-6 pt-5 space-y-5">
        {/* Scientific Honesty & Taxonomy Strip (unboxed text metadata with dot separators) */}
        <section className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900">{result.method}</span>
            <span aria-hidden="true">·</span>
            <span>Emulador Clássico de Circuito Fotônico (não gera fótons físicos)</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-700">
              {runtimeMeta.arch} / {runtimeMeta.os_platform}
            </span>
            {runtimeMeta.vuc_id && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-emerald-700">{runtimeMeta.vuc_id}</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPowerOn((p) => !p)}
              aria-pressed={powerOn}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
                powerOn ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'bg-slate-700 text-white hover:bg-slate-800'
              }`}
            >
              <Power className="w-3 h-3" />
              {powerOn ? 'LIGA / ON' : 'DESLIGA / OFF'}
            </button>

            <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded border border-slate-200">
              <button
                type="button"
                onClick={() => setHardwareProfile('lab')}
                className={`px-2 py-1 text-[11px] font-medium rounded ${
                  hardwareProfile === 'lab' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Laboratorial
              </button>
              <button
                type="button"
                onClick={() => setHardwareProfile('arduino')}
                className={`px-2 py-1 text-[11px] font-medium rounded ${
                  hardwareProfile === 'arduino' ? 'bg-white text-amber-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                Arduino
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowMaskModalInline((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] text-[11px] font-semibold rounded border transition-colors whitespace-nowrap ${
                showMaskModalInline
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-white text-sky-700 border-sky-200 hover:bg-sky-50'
              }`}
            >
              <ScanSearch className="w-3.5 h-3.5" />
              Object Mask Detect
            </button>

            <span className="font-mono text-[11px] text-slate-500">
              API SQLite: {serverOnline === true ? 'conectada' : serverOnline === false ? 'modo offline' : 'verificando'}
            </span>
            <button
              type="button"
              onClick={exportBundle}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:text-sky-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar JSON
            </button>
          </div>
        </section>

        {showMaskModalInline && (
          <ObjectMaskDetector
            captureCadViewport={() => cadCaptureRef.current?.() ?? null}
            contextHint={`Instância=${spec.name}, Modos=${spec.modes}, Perfil=${hardwareProfile}, Ligado=${powerOn}`}
          />
        )}

        {execError && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{execError}</span>
          </div>
        )}

        {activeTab === 'simulador' && (
          <div className="space-y-5">
            <RealtimeBenchDashboard
              spec={spec}
              profile={hardwareProfile}
              onProfileChange={setHardwareProfile}
              powerOn={powerOn}
              onPowerToggle={() => setPowerOn((p) => !p)}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Control & Parameter Column */}
            <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-4 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-slate-500" />
                  Parâmetros do Circuito GBS
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setJsonDraft(JSON.stringify(spec, null, 2));
                    setShowJsonEditor((v) => !v);
                  }}
                  className="text-xs font-medium text-sky-700 hover:underline whitespace-nowrap"
                >
                  {showJsonEditor ? 'Fechar JSON' : 'Editar JSON'}
                </button>
              </div>

              {/* Presets */}
              <div>
                <div className="text-xs font-medium text-slate-500 mb-2">Circuitos de Referência</div>
                <div className="grid grid-cols-2 gap-2">
                  {PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className={`px-2.5 py-2 min-h-[40px] text-left text-xs font-medium rounded-md border transition-colors truncate ${
                        spec.name === p.spec.name
                          ? 'bg-sky-50 border-sky-300 text-sky-900'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {showJsonEditor ? (
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Especificação JSON (GBSInstanceSpec)
                  </label>
                  <textarea
                    value={jsonDraft}
                    onChange={(e) => setJsonDraft(e.target.value)}
                    rows={12}
                    className="w-full font-mono text-[11px] p-2.5 bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  <button
                    type="button"
                    onClick={applyJsonDraft}
                    className="w-full py-2.5 min-h-[44px] text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors"
                  >
                    Validar JSON e Executar
                  </button>
                </div>
              ) : (
                <>
                  {/* Runtime Target Toggle */}
                  <div>
                    <div className="text-xs font-medium text-slate-500 mb-1.5">Ambiente de Execução</div>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
                      <button
                        type="button"
                        onClick={() => setExecTarget('server')}
                        className={`py-1.5 px-2 min-h-[36px] text-xs font-medium rounded transition-colors whitespace-nowrap ${
                          execTarget === 'server'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Servidor + SQLite VUC
                      </button>
                      <button
                        type="button"
                        onClick={() => setExecTarget('local')}
                        className={`py-1.5 px-2 min-h-[36px] text-xs font-medium rounded transition-colors whitespace-nowrap ${
                          execTarget === 'local'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Navegador Local
                      </button>
                    </div>
                  </div>

                  {/* Method & Detector */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs font-medium text-slate-500 mb-1.5">Método</div>
                      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
                        <button
                          type="button"
                          onClick={() => setSpec({ ...spec, method: 'SIMULACAO_EXATA' })}
                          className={`py-1.5 px-1.5 text-[11px] font-medium rounded transition-colors ${
                            spec.method === 'SIMULACAO_EXATA'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Exato
                        </button>
                        <button
                          type="button"
                          onClick={() => setSpec({ ...spec, method: 'SIMULACAO_APROXIMADA' })}
                          className={`py-1.5 px-1.5 text-[11px] font-medium rounded transition-colors ${
                            spec.method === 'SIMULACAO_APROXIMADA'
                              ? 'bg-white text-amber-800 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Aprox.
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-medium text-slate-500 mb-1.5">Detector</div>
                      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
                        <button
                          type="button"
                          onClick={() => setSpec({ ...spec, detector: 'pnr' })}
                          className={`py-1.5 px-1.5 text-[11px] font-medium rounded transition-colors ${
                            spec.detector === 'pnr'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          PNR
                        </button>
                        <button
                          type="button"
                          onClick={() => setSpec({ ...spec, detector: 'threshold' })}
                          className={`py-1.5 px-1.5 text-[11px] font-medium rounded transition-colors ${
                            spec.detector === 'threshold'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Limiar
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Modes, Cutoff, Shots, Seed */}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="block">
                      <span className="text-slate-600 font-medium">Modos M (1–6)</span>
                      <input
                        type="number"
                        min={1}
                        max={6}
                        value={spec.modes}
                        onChange={(e) => updateModesCount(Number(e.target.value))}
                        className="mt-1 w-full px-2.5 py-2 min-h-[40px] font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md"
                      />
                    </label>

                    <label className="block">
                      <span className="text-slate-600 font-medium">Corte Fock (1–6)</span>
                      <input
                        type="number"
                        min={1}
                        max={6}
                        value={spec.photonCutoff}
                        onChange={(e) =>
                          setSpec({ ...spec, photonCutoff: Math.max(1, Math.min(6, Number(e.target.value))) })
                        }
                        className="mt-1 w-full px-2.5 py-2 min-h-[40px] font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md"
                      />
                    </label>

                    <label className="block">
                      <span className="text-slate-600 font-medium">Amostras (Shots)</span>
                      <input
                        type="number"
                        min={10}
                        max={50000}
                        step={100}
                        value={spec.shots}
                        onChange={(e) =>
                          setSpec({ ...spec, shots: Math.max(10, Math.min(50000, Number(e.target.value))) })
                        }
                        className="mt-1 w-full px-2.5 py-2 min-h-[40px] font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md"
                      />
                    </label>

                    <label className="block">
                      <span className="text-slate-600 font-medium">Seed Reproduzível</span>
                      <input
                        type="number"
                        min={0}
                        value={spec.seed}
                        onChange={(e) => setSpec({ ...spec, seed: Math.max(0, Number(e.target.value)) })}
                        className="mt-1 w-full px-2.5 py-2 min-h-[40px] font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md"
                      />
                    </label>
                  </div>

                  {/* Per-mode Squeezing & Transmissivity */}
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div className="text-xs font-medium text-slate-600">
                      Fontes Squeezed (r_k) e Transmissividade (η_k)
                    </div>
                    {Array.from({ length: spec.modes }).map((_, m) => (
                      <div key={m} className="grid grid-cols-12 items-center gap-2 text-xs">
                        <span className="col-span-2 font-mono text-slate-700">M{m}</span>
                        <div className="col-span-5">
                          <div className="flex justify-between font-mono text-[10px] text-slate-500">
                            <span>r</span>
                            <span className="tabular-nums">{spec.squeezing[m].toFixed(2)}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1.2}
                            step={0.05}
                            value={spec.squeezing[m]}
                            onChange={(e) => {
                              const next = [...spec.squeezing];
                              next[m] = Number(e.target.value);
                              setSpec({ ...spec, squeezing: next });
                            }}
                            className="w-full accent-sky-600"
                          />
                        </div>
                        <div className="col-span-5">
                          <div className="flex justify-between font-mono text-[10px] text-slate-500">
                            <span>η</span>
                            <span className="tabular-nums">{spec.transmissivity[m].toFixed(2)}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.02}
                            value={spec.transmissivity[m]}
                            onChange={(e) => {
                              const next = [...spec.transmissivity];
                              next[m] = Number(e.target.value);
                              setSpec({ ...spec, transmissivity: next });
                            }}
                            className="w-full accent-amber-600"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </aside>

            {/* Main Viewport Stage */}
            <div className="lg:col-span-8 space-y-5">
              {/* 4-Column Telemetry KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Massa Fock Capturada</div>
                  <div className="mt-1 flex items-baseline">
                    <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
                      {(result.capturedProbabilityMass * 100).toFixed(2)}
                    </span>
                    <span className="text-xs font-mono text-slate-400 ml-1">%</span>
                  </div>
                  <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
                    Fluxo médio: {totalMeanPhotons.toFixed(3)} fótons
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Erro TVD (Exato vs Amostra)</div>
                  <div className="mt-1 flex items-baseline">
                    <span
                      className={`text-2xl font-mono font-semibold tabular-nums ${
                        result.tvd < 0.05 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {result.tvd.toFixed(4)}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
                    χ² = {result.chiSquare.toFixed(2)}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Tempo Real de Execução</div>
                  <div className="mt-1 flex items-baseline">
                    <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
                      {result.durationMs.toFixed(2)}
                    </span>
                    <span className="text-xs font-mono text-slate-400 ml-1">ms</span>
                  </div>
                  <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
                    {result.allOutcomesCount} padrões avaliados
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Memória / Runtime</div>
                  <div className="mt-1 flex items-baseline">
                    <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
                      {runtimeMeta.peak_rss_mb !== undefined ? runtimeMeta.peak_rss_mb.toFixed(1) : 'JS'}
                    </span>
                    <span className="text-xs font-mono text-slate-400 ml-1">
                      {runtimeMeta.peak_rss_mb !== undefined ? 'MB' : 'local'}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-slate-500 truncate">
                    {runtimeMeta.replayed ? 'Reuso idempotente' : runtimeMeta.arch}
                  </div>
                </div>
              </div>

              <OpticalCircuitSvg spec={spec} meanPhotonsPerMode={result.meanPhotonsPerMode} />

              <DistributionChartSvg
                outcomes={result.topOutcomes}
                capturedMass={result.capturedProbabilityMass}
                method={result.method}
              />

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <MatrixHeatmap
                  title="Amplitudes do Interferômetro |U_ij|"
                  subtitle="Módulo complexo da matriz unitária U aplicada aos modos ópticos."
                  matrix={result.unitaryAbs}
                />
                <MatrixHeatmap
                  title="Matriz de Covariância Husimi-Q (Parte Real)"
                  subtitle="Bloco 2M×2M em base (a, a†) incluindo perdas de canal η_k."
                  matrix={result.covarianceReal}
                />
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Validador Fotônico por Cantos de Tolerância &amp; Monte Carlo
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">{photonicReport.disclaimer}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-mono font-semibold ${
                      photonicReport.status === 'PASS' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {photonicReport.status === 'PASS' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" />
                    )}
                    {photonicReport.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
                  {photonicReport.checks.map((chk) => (
                    <div key={chk.name} className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800">
                        <span>{chk.name}</span>
                        <span
                          className={`font-mono ${
                            chk.status === 'PASS' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {chk.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{chk.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            </div>
          </div>
        )}

        {activeTab === 'cad3d' && (
          <div className="space-y-5">
            <CadCaeCamViewport
              spec={spec}
              onRegisterCapture={(fn) => {
                cadCaptureRef.current = fn;
              }}
            />
            <ObjectMaskDetector
              captureCadViewport={() => cadCaptureRef.current?.() ?? null}
              contextHint={`CAD 3D · Instância=${spec.name}, Modos=${spec.modes}, Perfil=${hardwareProfile}`}
            />
          </div>
        )}

        {activeTab === 'vuc_optico' && (
          <div className="space-y-6">
            <OpticalGeometryPanel spec={spec} />
            <VucLedgerPanel refreshTrigger={ledgerRefresh} />
          </div>
        )}

        {activeTab === 'tutor' && (
          <TutorTranslatorPanel spec={spec} captureCadViewport={() => cadCaptureRef.current?.() ?? null} />
        )}

        {activeTab === 'oix_studio' && (
          <div className="space-y-6">
            <AgentTeam3DStudio
              spec={spec}
              agents={oixAgents}
              onProposeOixFromDialogue={(goal, agent) => setPendingOixGoal({ goal, agent })}
            />
            <OixAdminPanel
              spec={spec}
              agents={oixAgents}
              onAgentsChange={setOixAgents}
              lessonPlans={oixPlans}
              onLessonPlansChange={setOixPlans}
              actions={oixActions}
              onActionsChange={setOixActions}
              pendingGoal={pendingOixGoal}
              onClearPendingGoal={() => setPendingOixGoal(null)}
            />
          </div>
        )}

        {activeTab === 'governanca' && <GovernancePanel />}
      </main>

      {/* Mobile Fixed Bottom Thumb-Zone Navigation (56px, total sticky <= 112px < 15% cap) */}
      <nav
        aria-label="Navegação móvel"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-6 items-center"
      >
        <button
          type="button"
          onClick={() => setActiveTab('simulador')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
            activeTab === 'simulador' ? 'text-sky-600 font-semibold' : 'text-slate-500'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span className="text-[10px] leading-none">Sim</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('cad3d')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
            activeTab === 'cad3d' ? 'text-sky-600 font-semibold' : 'text-slate-500'
          }`}
        >
          <Box className="w-4 h-4" />
          <span className="text-[10px] leading-none">2D/3D</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('vuc_optico')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
            activeTab === 'vuc_optico' ? 'text-sky-600 font-semibold' : 'text-slate-500'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span className="text-[10px] leading-none">VUC</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('tutor')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
            activeTab === 'tutor' ? 'text-sky-600 font-semibold' : 'text-slate-500'
          }`}
        >
          <Languages className="w-4 h-4" />
          <span className="text-[10px] leading-none">Tutor</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('oix_studio')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
            activeTab === 'oix_studio' ? 'text-sky-600 font-semibold' : 'text-slate-500'
          }`}
        >
          <Users className="w-4 h-4" />
          <span className="text-[10px] leading-none">OIX 3D</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('governanca')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
            activeTab === 'governanca' ? 'text-sky-600 font-semibold' : 'text-slate-500'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span className="text-[10px] leading-none">MIT</span>
        </button>
      </nav>
    </div>
    </ErrorBoundary>
  );
}
