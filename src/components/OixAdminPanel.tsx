import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Calendar,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  GitBranch,
  GitMerge,
  GitPullRequest,
  HardDrive,
  Info,
  KeyRound,
  LogOut,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  UserPlus,
  AlertTriangle,
} from 'lucide-react';
import type { GBSInstanceSpec } from '../gbs/engine';
import {
  getAccessToken,
  googleSignIn,
  initAuth,
  loadOwnerOixStateFromFirestore,
  logoutGoogle,
  saveAgentToFirestore,
  saveLessonPlanToFirestore,
  saveOixActionToFirestore,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  buildColabNotebookPayload,
  type GpuComputeProfile,
  type MitLessonPlanItem,
  type OixAgentConfig,
  type OixHarnessActionRecord,
} from '../lib/oixAgents';

interface OixAdminPanelProps {
  spec: GBSInstanceSpec;
  agents: OixAgentConfig[];
  onAgentsChange: (next: OixAgentConfig[]) => void;
  lessonPlans: MitLessonPlanItem[];
  onLessonPlansChange: (next: MitLessonPlanItem[]) => void;
  actions: OixHarnessActionRecord[];
  onActionsChange: (next: OixHarnessActionRecord[]) => void;
  pendingGoal?: { goal: string; agent: OixAgentConfig } | null;
  onClearPendingGoal?: () => void;
}

interface PendingConfirmModal {
  title: string;
  description: string;
  items: string[];
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

interface GithubProposal {
  issueTitle: string;
  issueBody: string;
  branchName: string;
  filePath: string;
  fileContent: string;
  commitMessage: string;
  prTitle: string;
  prBody: string;
}

export const OixAdminPanel: React.FC<OixAdminPanelProps> = ({
  spec,
  agents,
  onAgentsChange,
  lessonPlans,
  onLessonPlansChange,
  actions,
  onActionsChange,
  pendingGoal,
  onClearPendingGoal,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(() => getAccessToken());
  const [authBusy, setAuthBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [firestoreConnected, setFirestoreConnected] = useState<boolean | null>(null);

  // Session-only GitHub PAT (never persisted in localStorage)
  const [githubToken, setGithubToken] = useState('');
  const [githubStatus, setGithubStatus] = useState<Record<string, unknown> | null>(null);
  const [goalInput, setGoalInput] = useState(
    'Adicionar cálculo de perda de acoplamento em guias S-bend SiN e validação ABCD para interconexão OIX',
  );
  const [selectedAgentId, setSelectedAgentId] = useState(agents[0]?.agentId ?? 'dra-clara');
  const [proposal, setProposal] = useState<GithubProposal | null>(null);
  const [collabUsername, setCollabUsername] = useState('');
  const [mergePrNumber, setMergePrNumber] = useState('');
  const [busyOp, setBusyOp] = useState(false);
  const [confirmModal, setConfirmModal] = useState<PendingConfirmModal | null>(null);

  useEffect(() => {
    void testFirestoreConnection().then((res) => setFirestoreConnected(!res.offline));
    const unsub = initAuth(
      (u, tok) => {
        setUser(u);
        setWorkspaceToken(tok);
        void syncFromFirestore();
      },
      () => {
        setUser(null);
        setWorkspaceToken(null);
      },
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (pendingGoal) {
      setGoalInput(pendingGoal.goal);
      setSelectedAgentId(pendingGoal.agent.agentId);
      onClearPendingGoal?.();
    }
  }, [pendingGoal, onClearPendingGoal]);

  const syncFromFirestore = async () => {
    try {
      const remote = await loadOwnerOixStateFromFirestore();
      if (remote.agents.length > 0) {
        const merged = agents.map((a) => {
          const found = remote.agents.find((r) => r.agentId === a.agentId);
          return found ? { ...a, ...found } : a;
        });
        onAgentsChange(merged);
      }
      if (remote.plans.length > 0) {
        const mergedPlans = lessonPlans.map((p) => {
          const found = remote.plans.find((r) => r.planId === p.planId);
          return found ? { ...p, ...found } : p;
        });
        onLessonPlansChange(mergedPlans);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao sincronizar Firestore');
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setErrorMsg(null);
    try {
      const res = await googleSignIn();
      setUser(res.user);
      setWorkspaceToken(res.accessToken);
      setStatusMsg(`Sessão Google conectada: ${res.user.email ?? res.user.displayName}`);
      for (const ag of agents) {
        await saveAgentToFirestore(ag);
      }
      for (const pl of lessonPlans) {
        await saveLessonPlanToFirestore(pl);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha no login Google');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await logoutGoogle();
    setUser(null);
    setWorkspaceToken(null);
    setStatusMsg('Sessão Google encerrada.');
  };

  const persistAgent = async (agent: OixAgentConfig) => {
    setErrorMsg(null);
    try {
      const res = await fetch('/api/oix/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent }),
      });
      if (!res.ok) throw new Error('Falha ao salvar agente no SQLite');
      if (user) {
        await saveAgentToFirestore(agent);
      }
      setStatusMsg(`Perfil de ${agent.name} salvo em SQLite${user ? ' + Firestore nomeado' : ''}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar agente');
    }
  };

  const refreshGithubStatus = async () => {
    setBusyOp(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/oix/github/status', {
        headers: githubToken.trim() ? { 'x-github-token': githubToken.trim() } : {},
      });
      const json = (await res.json()) as Record<string, unknown>;
      setGithubStatus(json);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao consultar scoobiii/oix');
    } finally {
      setBusyOp(false);
    }
  };

  const generateGeminiProposal = async () => {
    setBusyOp(true);
    setErrorMsg(null);
    try {
      const agent = agents.find((a) => a.agentId === selectedAgentId) ?? agents[0];
      const res = await fetch('/api/oix/github/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent, goal: goalInput, spec }),
      });
      const data = (await res.json()) as { proposal?: GithubProposal; error?: string };
      if (!res.ok || !data.proposal) throw new Error(data.error || `HTTP ${res.status}`);
      setProposal(data.proposal);
      setStatusMsg(`Proposta OIX gerada por Gemini para ${agent.name}. Revise antes de executar.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao gerar proposta com Gemini');
    } finally {
      setBusyOp(false);
    }
  };

  const executeConfirmedGithubOp = async (payload: Record<string, unknown>) => {
    setBusyOp(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/oix/github/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(githubToken.trim() ? { 'x-github-token': githubToken.trim() } : {}),
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { record?: OixHarnessActionRecord; error?: string };
      if (!res.ok || !data.record) throw new Error(data.error || `HTTP ${res.status}`);
      onActionsChange([data.record, ...actions]);
      if (user) await saveOixActionToFirestore(data.record);
      setStatusMsg(`Executado no GitHub scoobiii/oix (${data.record.vucId}): ${data.record.title}`);
      await refreshGithubStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha na operação GitHub');
    } finally {
      setBusyOp(false);
    }
  };

  const requestCalendarSyncWithConfirmation = () => {
    const token = workspaceToken ?? getAccessToken();
    if (!token) {
      setErrorMsg('Faça login com Google primeiro para obter permissão de Google Agenda.');
      return;
    }
    setConfirmModal({
      title: 'Confirmar criação de eventos no Google Agenda',
      description: `Serão criados ${lessonPlans.length} eventos de plano de aula do MIT na sua agenda principal (${user?.email ?? 'usuário autenticado'}):`,
      items: lessonPlans.map((p) => `${p.courseCode}: ${p.title} (${new Date(p.startIso).toLocaleString()})`),
      confirmLabel: 'Confirmar e Criar no Google Agenda',
      onConfirm: async () => {
        const res = await fetch('/api/oix/workspace/calendar-sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ plans: lessonPlans, agents }),
        });
        const data = (await res.json()) as { synced?: MitLessonPlanItem[]; error?: string };
        if (!res.ok || !data.synced) throw new Error(data.error || `HTTP ${res.status}`);
        onLessonPlansChange(data.synced);
        if (user) {
          for (const pl of data.synced) await saveLessonPlanToFirestore(pl);
        }
        setStatusMsg(`${data.synced.length} aulas do MIT sincronizadas no Google Agenda.`);
      },
    });
  };

  const requestDriveColabUploadWithConfirmation = (agent: OixAgentConfig) => {
    const token = workspaceToken ?? getAccessToken();
    if (!token) {
      setErrorMsg('Faça login com Google primeiro para enviar o notebook GPU ao Google Drive.');
      return;
    }
    const fileName = `OIX_${agent.agentId}_T4_GPU.ipynb`;
    setConfirmModal({
      title: 'Confirmar envio de Notebook Colab GPU ao Google Drive',
      description: `Um novo notebook executável com kernel GPU NVIDIA T4 será enviado ao seu Google Drive (${user?.email ?? 'sessão atual'}):`,
      items: [
        `Arquivo: ${fileName}`,
        `Agente: ${agent.name} (${agent.mitStudentId} · ${agent.mitCourse})`,
        `Instância GBS embutida: ${spec.name} (${spec.modes} modos)`,
      ],
      confirmLabel: 'Confirmar Upload no Google Drive',
      onConfirm: async () => {
        const res = await fetch('/api/oix/workspace/drive-upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ agent, spec }),
        });
        const data = (await res.json()) as {
          agent?: OixAgentConfig;
          action?: OixHarnessActionRecord;
          colabUrl?: string;
          error?: string;
        };
        if (!res.ok || !data.agent) throw new Error(data.error || `HTTP ${res.status}`);
        onAgentsChange(agents.map((a) => (a.agentId === data.agent!.agentId ? data.agent! : a)));
        if (data.action) onActionsChange([data.action, ...actions]);
        if (user) {
          await saveAgentToFirestore(data.agent);
          if (data.action) await saveOixActionToFirestore(data.action);
        }
        setStatusMsg(`Notebook Colab GPU salvo no Drive: ${data.colabUrl}`);
      },
    });
  };

  const downloadLocalNotebook = (agent: OixAgentConfig) => {
    const nb = buildColabNotebookPayload(agent, spec);
    const blob = new Blob([JSON.stringify(nb, null, 2)], { type: 'application/x-ipynb+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `OIX_${agent.agentId}_T4_GPU.ipynb`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Confirmation Modal (Mandatory before any mutating Workspace or GitHub operation) */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-5 space-y-4 shadow-xl">
            <h3 className="text-sm font-semibold text-slate-900">{confirmModal.title}</h3>
            <p className="text-xs text-slate-600">{confirmModal.description}</p>
            <ul className="max-h-48 overflow-y-auto bg-slate-50 border border-slate-200 rounded p-3 text-xs font-mono text-slate-700 space-y-1.5">
              {confirmModal.items.map((item, i) => (
                <li key={i}>• {item}</li>
              ))}
            </ul>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyOp}
                onClick={async () => {
                  const fn = confirmModal.onConfirm;
                  setConfirmModal(null);
                  setBusyOp(true);
                  setErrorMsg(null);
                  try {
                    await fn();
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Falha ao confirmar ação');
                  } finally {
                    setBusyOp(false);
                  }
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-md"
              >
                {confirmModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Session & Honesty Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Administração Google Workspace, Colab GPU T4 &amp; Harness GitHub OIX
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Mesma sessão Google do AI Studio para sincronizar planos de aula MIT no Google Agenda, notebooks NVIDIA T4 no Google Drive, persistência dupla (Firestore nomeado + SQLite) e PRs reais em{' '}
              <span className="font-mono">https://github.com/scoobiii/oix</span>.
            </p>
          </div>

          {user ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="text-right text-xs">
                <div className="font-semibold text-slate-900">{user.displayName ?? 'Admin Google'}</div>
                <div className="font-mono text-[11px] text-emerald-700">
                  {user.email} · {workspaceToken ? 'Workspace OAuth Ativo' : 'Reautentique para Agenda/Drive'}
                </div>
              </div>
              {!workspaceToken && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="px-3 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-md"
                >
                  Renovar Permissão Agenda/Drive
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleGoogleSignIn()}
              className="gsi-material-button inline-flex items-center gap-2.5 px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 rounded-md shadow-xs text-xs font-semibold text-slate-800"
            >
              <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-4 h-4">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                <path fill="none" d="M0 0h48v48H0z" />
              </svg>
              <span>{authBusy ? 'Conectando…' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>

        <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div>
              <strong>Transparência Técnica:</strong> A criação autônoma de novas contas Google sem intervenção humana (CAPTCHA/SMS) e login headless automático no Colab não são possíveis nem simulados aqui. Cada agente usa uma identidade configurável vinculada à sua sessão Google autenticada no Admin, notebooks <span className="font-mono">.ipynb</span> reais enviados ao Drive para abrir em GPU NVIDIA T4 no Colab e chamadas reais à API do GitHub com token da sua sessão.
            </div>
            <div className="font-mono text-[11px] text-slate-500">
              Persistência Dupla: SQLite local (data/parametrix.sqlite) + Firestore nomeado ({firestoreConnected === false ? 'offline' : 'conectado'})
            </div>
          </div>
        </div>

        {statusMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Agent Profiles + MIT Matrículas + Google Identities + Colab T4 Notebooks */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-sky-600" />
            Perfis Alunos MIT, Contas Google Configuráveis &amp; Notebooks Colab NVIDIA T4 Free
          </h3>
          <span className="text-[11px] font-mono text-slate-500">5 agentes editáveis</span>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {agents.map((ag) => (
            <div key={ag.agentId} className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{ag.name}</span>
                <span className="font-mono text-[11px] text-sky-700">{ag.mitStudentId}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-slate-500">Matrícula MIT</span>
                  <input
                    type="text"
                    value={ag.mitStudentId}
                    onChange={(e) =>
                      onAgentsChange(
                        agents.map((x) => (x.agentId === ag.agentId ? { ...x, mitStudentId: e.target.value } : x)),
                      )
                    }
                    className="mt-0.5 w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-[11px]"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-500">Curso MIT OCW</span>
                  <input
                    type="text"
                    value={ag.mitCourse}
                    onChange={(e) =>
                      onAgentsChange(
                        agents.map((x) => (x.agentId === ag.agentId ? { ...x, mitCourse: e.target.value } : x)),
                      )
                    }
                    className="mt-0.5 w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-[11px]"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-500">Conta / E-mail Google Workspace</span>
                  <input
                    type="email"
                    value={ag.googleEmail}
                    onChange={(e) =>
                      onAgentsChange(
                        agents.map((x) => (x.agentId === ag.agentId ? { ...x, googleEmail: e.target.value } : x)),
                      )
                    }
                    className="mt-0.5 w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-[11px]"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-500">Usuário GitHub (Colaborador OIX)</span>
                  <input
                    type="text"
                    value={ag.githubHandle}
                    onChange={(e) =>
                      onAgentsChange(
                        agents.map((x) => (x.agentId === ag.agentId ? { ...x, githubHandle: e.target.value } : x)),
                      )
                    }
                    className="mt-0.5 w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-[11px]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <select
                  value={ag.gpuProfile}
                  onChange={(e) =>
                    onAgentsChange(
                      agents.map((x) =>
                        x.agentId === ag.agentId ? { ...x, gpuProfile: e.target.value as GpuComputeProfile } : x,
                      ),
                    )
                  }
                  className="px-2 py-1.5 bg-white border border-slate-300 rounded text-[11px] font-mono"
                >
                  <option value="colab-t4-free">Google Colab GPU NVIDIA T4 (Free)</option>
                  <option value="gcloud-free-e2">Google Cloud Free Tier (e2-micro)</option>
                  <option value="local-arm64">ARM64 Local / Termux Proot</option>
                </select>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void persistAgent(ag)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 text-white rounded text-[11px] font-medium hover:bg-slate-800"
                  >
                    <Save className="w-3 h-3" />
                    Salvar
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadLocalNotebook(ag)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 text-slate-700 rounded text-[11px] font-medium hover:bg-slate-100"
                  >
                    <Download className="w-3 h-3" />
                    .ipynb
                  </button>
                  <button
                    type="button"
                    onClick={() => requestDriveColabUploadWithConfirmation(ag)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-600 text-white rounded text-[11px] font-semibold hover:bg-amber-700"
                  >
                    <HardDrive className="w-3 h-3" />
                    Drive → Colab T4
                  </button>
                </div>
              </div>

              {ag.colabUrl && (
                <a
                  href={ag.colabUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-sky-700 hover:underline"
                >
                  <ExternalLink className="w-3 h-3" />
                  Abrir Notebook GPU no Google Colab
                </a>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* MIT Lesson Plan + Google Calendar Sync */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sky-600" />
              Plano de Aula MIT OCW no Google Agenda
            </h3>
            <p className="text-xs text-slate-500">
              Agenda cronogramas de óptica (2.71, 6.007, 6.161, 8.02, 6.637) para os agentes na sua Google Agenda mediante confirmação explícita.
            </p>
          </div>
          <button
            type="button"
            disabled={busyOp}
            onClick={requestCalendarSyncWithConfirmation}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-md"
          >
            <Calendar className="w-3.5 h-3.5" />
            Publicar Aulas no Google Agenda
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Agente</th>
                <th className="py-2 px-3 font-medium">Curso MIT</th>
                <th className="py-2 px-3 font-medium">Aula / Entregável</th>
                <th className="py-2 px-3 font-medium">Início</th>
                <th className="py-2 pl-3 font-medium">Status Agenda</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lessonPlans.map((pl) => {
                const ag = agents.find((a) => a.agentId === pl.agentId);
                return (
                  <tr key={pl.planId}>
                    <td className="py-2 pr-3 font-medium text-slate-900 whitespace-nowrap">{ag?.name ?? pl.agentId}</td>
                    <td className="py-2 px-3 font-mono text-sky-700 whitespace-nowrap">{pl.courseCode}</td>
                    <td className="py-2 px-3 text-slate-700">{pl.title}</td>
                    <td className="py-2 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(pl.startIso).toLocaleString()}
                    </td>
                    <td className="py-2 pl-3 whitespace-nowrap">
                      {pl.calendarLink ? (
                        <a
                          href={pl.calendarLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700 hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Agendado
                        </a>
                      ) : (
                        <span className="font-mono text-[11px] text-slate-400">Local (SQLite)</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Gemini + GitHub scoobiii/oix Harness */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-sky-600" />
              Gemini + Harness GitHub (<span className="font-mono">https://github.com/scoobiii/oix</span>)
            </h3>
            <p className="text-xs text-slate-500">
              Gera planos incrementais com Gemini e executa Issues, Branches, Commits, Pull Requests, Merges e convites de colaboradores na API real do GitHub com prova VUC v2 Ed25519.
            </p>
          </div>
          <button
            type="button"
            disabled={busyOp}
            onClick={() => void refreshGithubStatus()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Consultar scoobiii/oix
          </button>
        </div>

        {/* Session PAT & Collaborator Invite */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <label className="block">
            <span className="text-slate-600 font-medium flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              GitHub Personal Access Token (somente memória da sessão)
            </span>
            <input
              type="password"
              value={githubToken}
              onChange={(e) => setGithubToken(e.target.value)}
              placeholder="ghp_... (escopo repo para escrever em scoobiii/oix)"
              className="mt-1 w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-md font-mono text-[11px]"
            />
          </label>

          <div className="flex items-end gap-2">
            <label className="flex-1 block">
              <span className="text-slate-600 font-medium">Convidar Colaborador no Repo OIX (@username)</span>
              <input
                type="text"
                value={collabUsername}
                onChange={(e) => setCollabUsername(e.target.value)}
                placeholder="ex: engenheiro-optica"
                className="mt-1 w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-md font-mono text-[11px]"
              />
            </label>
            <button
              type="button"
              disabled={busyOp || !collabUsername.trim()}
              onClick={() =>
                setConfirmModal({
                  title: 'Convidar Colaborador para scoobiii/oix',
                  description: 'Enviar convite real de escrita (push) via API do GitHub:',
                  items: [`Repositório: scoobiii/oix`, `Usuário: @${collabUsername.trim()}`, `Permissão: push`],
                  confirmLabel: 'Enviar Convite no GitHub',
                  onConfirm: () =>
                    executeConfirmedGithubOp({
                      operation: 'collaborator',
                      collaboratorUsername: collabUsername.trim(),
                      permission: 'push',
                    }),
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Convidar
            </button>
          </div>
        </div>

        {githubStatus && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs space-y-1">
            {githubStatus.reachable ? (
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                <span className="text-emerald-700 font-semibold">Conectado: {String(githubStatus.repo)}</span>
                <span>Branch: {String(githubStatus.defaultBranch)}</span>
                <span>Issues abertas: {String(githubStatus.openIssuesCount)}</span>
                <span>PRs abertos: {Array.isArray(githubStatus.pulls) ? githubStatus.pulls.length : 0}</span>
              </div>
            ) : (
              <div className="text-amber-800 font-mono text-[11px]">
                {String(githubStatus.error ?? 'Repositório indisponível sem token')}
              </div>
            )}
          </div>
        )}

        {/* Gemini Incremental Engineering Planner */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2 text-xs">
            <select
              value={selectedAgentId}
              onChange={(e) => setSelectedAgentId(e.target.value)}
              className="md:col-span-3 px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-md font-medium"
            >
              {agents.map((ag) => (
                <option key={ag.agentId} value={ag.agentId}>
                  {ag.name} ({ag.mitCourse})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={goalInput}
              onChange={(e) => setGoalInput(e.target.value)}
              className="md:col-span-6 px-3 py-2 bg-slate-50 border border-slate-300 rounded-md"
              placeholder="Objetivo incremental de arquitetura OIX…"
            />
            <button
              type="button"
              disabled={busyOp}
              onClick={() => void generateGeminiProposal()}
              className="md:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-sky-600 hover:bg-sky-700 text-white font-semibold rounded-md"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Gerar Plano Gemini OIX
            </button>
          </div>

          {proposal && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <span className="font-semibold text-slate-700">Issue:</span> {proposal.issueTitle}
                </div>
                <div className="font-mono text-[11px] text-sky-700">
                  Branch: {proposal.branchName} → {proposal.filePath}
                </div>
              </div>
              <pre className="max-h-44 overflow-auto p-2.5 bg-slate-900 text-slate-100 rounded font-mono text-[11px]">
                {proposal.fileContent}
              </pre>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyOp}
                  onClick={() =>
                    setConfirmModal({
                      title: 'Confirmar criação de Issue em scoobiii/oix',
                      description: 'Esta ação criará uma Issue real no repositório scoobiii/oix:',
                      items: [`Título: ${proposal.issueTitle}`],
                      confirmLabel: 'Criar Issue Real',
                      onConfirm: () =>
                        executeConfirmedGithubOp({
                          operation: 'issue',
                          issueTitle: proposal.issueTitle,
                          issueBody: proposal.issueBody,
                        }),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 text-white font-semibold rounded-md hover:bg-slate-800"
                >
                  Criar Issue
                </button>
                <button
                  type="button"
                  disabled={busyOp}
                  onClick={() =>
                    setConfirmModal({
                      title: 'Confirmar Branch + Commit + Pull Request em scoobiii/oix',
                      description: 'Esta ação criará a branch, commitará o arquivo e abrirá um Pull Request real:',
                      items: [
                        `Branch: ${proposal.branchName}`,
                        `Arquivo: ${proposal.filePath}`,
                        `PR: ${proposal.prTitle}`,
                      ],
                      confirmLabel: 'Executar Branch + PR',
                      onConfirm: () =>
                        executeConfirmedGithubOp({
                          operation: 'branch_commit_pr',
                          ...proposal,
                        }),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 text-white font-semibold rounded-md hover:bg-emerald-800"
                >
                  <GitPullRequest className="w-3.5 h-3.5" />
                  Branch + Commit + PR
                </button>
                <div className="flex items-center gap-1.5 ml-auto">
                  <input
                    type="number"
                    min={1}
                    placeholder="PR #"
                    value={mergePrNumber}
                    onChange={(e) => setMergePrNumber(e.target.value)}
                    className="w-20 px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs"
                  />
                  <button
                    type="button"
                    disabled={busyOp || !mergePrNumber}
                    onClick={() =>
                      setConfirmModal({
                        title: `Confirmar Merge do PR #${mergePrNumber} em scoobiii/oix`,
                        description: 'Fará squash-merge real do Pull Request selecionado na branch principal:',
                        items: [`Repositório: scoobiii/oix`, `Pull Request: #${mergePrNumber}`],
                        confirmLabel: 'Executar Merge',
                        onConfirm: () =>
                          executeConfirmedGithubOp({
                            operation: 'merge',
                            pullNumber: Number(mergePrNumber),
                          }),
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-purple-700 text-white font-semibold rounded-md hover:bg-purple-800 disabled:opacity-50"
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    Merge PR
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* VUC v2 Audited OIX Actions Ledger */}
        {actions.length > 0 && (
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              Registro Auditável OIX (VUC v2 Ed25519 + SQLite/Firestore)
            </div>
            <div className="space-y-1.5">
              {actions.slice(0, 8).map((act) => (
                <div
                  key={act.actionId}
                  className="flex flex-wrap items-center justify-between gap-2 p-2 bg-slate-50 border border-slate-200 rounded text-[11px]"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-sky-700 uppercase">{act.actionType}</span>
                    <span className="text-slate-800">{act.title}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    <span className="text-emerald-700">{act.vucId}</span>
                    {act.referenceUrl && (
                      <a href={act.referenceUrl} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline">
                        Abrir
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
