import type { GBSInstanceSpec } from '../gbs/engine';

export type GpuComputeProfile = 'colab-t4-free' | 'gcloud-free-e2' | 'local-arm64';

export interface OixAgentConfig {
  agentId: string;
  name: string;
  role: string;
  mitStudentId: string;
  mitCourse: string;
  googleEmail: string;
  githubHandle: string;
  gpuProfile: GpuComputeProfile;
  voiceName: 'Kore' | 'Puck' | 'Aoede' | 'Charon' | 'Zephyr';
  personaId: 'tutor-mit' | 'vuc-validator' | 'cad-engineer';
  accentHex: string;
  coatHex: string;
  hairHex: string;
  skinHex: string;
  glasses: boolean;
  driveNotebookId?: string;
  colabUrl?: string;
}

export interface MitLessonPlanItem {
  planId: string;
  agentId: string;
  courseCode: string;
  title: string;
  startIso: string;
  endIso: string;
  calendarEventId?: string;
  calendarLink?: string;
}

export interface OixHarnessActionRecord {
  actionId: string;
  actionType: 'issue' | 'branch' | 'commit' | 'pr' | 'merge' | 'collaborator' | 'colab_notebook';
  repo: string;
  title: string;
  referenceUrl?: string;
  vucId: string;
  status: 'executed' | 'draft' | 'rejected';
  createdAt: string;
}

export const DEFAULT_OIX_AGENTS: OixAgentConfig[] = [
  {
    agentId: 'dra-clara',
    name: 'Dra. Clara Vance',
    role: 'Arquiteta Óptica Paraxial & Gaussiana (OIX Core)',
    mitStudentId: 'MIT-271-0419',
    mitCourse: 'MIT 2.71 / 6.974',
    googleEmail: 'clara.vance.oix@parametrix.local',
    githubHandle: 'clara-oix-optics',
    gpuProfile: 'colab-t4-free',
    voiceName: 'Kore',
    personaId: 'tutor-mit',
    accentHex: '#0284c7',
    coatHex: '#f8fafc',
    hairHex: '#451a03',
    skinHex: '#f1c27d',
    glasses: true,
  },
  {
    agentId: 'eng-kenji',
    name: 'Eng. Kenji Sato',
    role: 'Fotônica Integrada & Guias S-Bend SiN (Mobile/Desktop OIX)',
    mitStudentId: 'MIT-6007-0882',
    mitCourse: 'MIT 6.007',
    googleEmail: 'kenji.sato.oix@parametrix.local',
    githubHandle: 'kenji-photonics',
    gpuProfile: 'colab-t4-free',
    voiceName: 'Puck',
    personaId: 'cad-engineer',
    accentHex: '#0d9488',
    coatHex: '#e2e8f0',
    hairHex: '#0f172a',
    skinHex: '#ffdbac',
    glasses: true,
  },
  {
    agentId: 'maya-lin',
    name: 'Maya Lin',
    role: 'Laboratório Óptico & Kernels NVIDIA T4 Colab GPU',
    mitStudentId: 'MIT-6161-1104',
    mitCourse: 'MIT 6.161',
    googleEmail: 'maya.lin.oix@parametrix.local',
    githubHandle: 'maya-colab-gpu',
    gpuProfile: 'colab-t4-free',
    voiceName: 'Aoede',
    personaId: 'tutor-mit',
    accentHex: '#7c3aed',
    coatHex: '#f1f5f9',
    hairHex: '#1e1b4b',
    skinHex: '#f5cfa0',
    glasses: false,
  },
  {
    agentId: 'rafael-costa',
    name: 'Rafael Costa',
    role: 'Validação Formal VUC Ed25519 & Interferometria 8.02',
    mitStudentId: 'MIT-802-0531',
    mitCourse: 'MIT 8.02',
    googleEmail: 'rafael.costa.oix@parametrix.local',
    githubHandle: 'rafael-vuc-sec',
    gpuProfile: 'gcloud-free-e2',
    voiceName: 'Charon',
    personaId: 'vuc-validator',
    accentHex: '#059669',
    coatHex: '#cbd5e1',
    hairHex: '#27272a',
    skinHex: '#c68642',
    glasses: true,
  },
  {
    agentId: 'sofia-alverez',
    name: 'Sofia Alverez',
    role: 'Integração OIX Samsung/Apple/IX & Engenharia PR/Merge',
    mitStudentId: 'MIT-6637-0765',
    mitCourse: 'MIT 6.637',
    googleEmail: 'sofia.alverez.oix@parametrix.local',
    githubHandle: 'sofia-oix-release',
    gpuProfile: 'local-arm64',
    voiceName: 'Zephyr',
    personaId: 'cad-engineer',
    accentHex: '#d97706',
    coatHex: '#f8fafc',
    hairHex: '#7c2d12',
    skinHex: '#e0ac69',
    glasses: false,
  },
];

export function buildDefaultLessonPlans(baseDate = new Date()): MitLessonPlanItem[] {
  const day = new Date(baseDate.getTime() + 24 * 3600 * 1000);
  day.setUTCHours(13, 0, 0, 0);
  const items: Array<{ agentId: string; courseCode: string; title: string; offsetHours: number }> = [
    {
      agentId: 'dra-clara',
      courseCode: 'MIT 2.71 / 6.974',
      title: 'Aula 1: Matrizes ABCD Paraxiais & Feixes Gaussianos q(z) para Interconexão OIX',
      offsetHours: 0,
    },
    {
      agentId: 'eng-kenji',
      courseCode: 'MIT 6.007',
      title: 'Aula 2: Lei de Snell, Fresnel e Guias S-Bend SiN em Silício-Fotônica',
      offsetHours: 2,
    },
    {
      agentId: 'maya-lin',
      courseCode: 'MIT 6.161',
      title: 'Lab 3: Cascata de Malus, Polarização e Aceleração GPU NVIDIA T4 no Colab',
      offsetHours: 4,
    },
    {
      agentId: 'rafael-costa',
      courseCode: 'MIT 8.02',
      title: 'Aula 4: Interferometria Michelson, Visibilidade V e Auditoria Criptográfica VUC v2',
      offsetHours: 24,
    },
    {
      agentId: 'sofia-alverez',
      courseCode: 'MIT 6.637',
      title: 'Aula 5: Moduladores MZI, Orçamento Óptico Mobile/Desktop e PR/Merge OIX',
      offsetHours: 26,
    },
  ];

  return items.map((it, idx) => {
    const start = new Date(day.getTime() + it.offsetHours * 3600 * 1000);
    const end = new Date(start.getTime() + 90 * 60 * 1000);
    return {
      planId: `mit-plan-${idx + 1}`,
      agentId: it.agentId,
      courseCode: it.courseCode,
      title: it.title,
      startIso: start.toISOString(),
      endIso: end.toISOString(),
    };
  });
}

export function buildColabNotebookPayload(agent: OixAgentConfig, spec: GBSInstanceSpec) {
  const safeTitle = `${agent.name} — ${agent.mitCourse} (${spec.name})`;
  const notebook = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      colab: {
        name: `OIX_${agent.agentId}_T4_GPU.ipynb`,
        provenance: [],
        gpuType: 'T4',
      },
      kernelspec: {
        name: 'python3',
        display_name: 'Python 3 (NVIDIA T4 GPU)',
      },
      accelerator: 'GPU',
    },
    cells: [
      {
        cell_type: 'markdown',
        metadata: {},
        source: [
          `# ParametrIX OIX — Notebook GPU (${safeTitle})\n`,
          `- **Agente Responsável**: ${agent.name} (${agent.mitStudentId})\n`,
          `- **Curso MIT OCW (CC BY-NC-SA 4.0)**: ${agent.mitCourse}\n`,
          `- **Perfil Alvo**: ${agent.gpuProfile} · Instância GBS: \`${spec.name}\` (${spec.modes} modos)\n`,
          `- **Aviso Científico**: Emulador clássico e análise óptico-geométrica determinística. Não alega vantagem quântica física.\n`,
        ],
      },
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          'import subprocess, hashlib, json, math\n',
          'print("=== 1. Verificando GPU NVIDIA T4 / CUDA no Google Colab ===")\n',
          'try:\n',
          '    out = subprocess.check_output(["nvidia-smi", "--query-gpu=name,memory.total,driver_version", "--format=csv,noheader"], text=True)\n',
          '    print("GPU detectada:", out.strip())\n',
          'except Exception as e:\n',
          '    print("Sem GPU anexada neste runtime (CPU fallback):", e)\n',
        ],
      },
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          'import numpy as np\n',
          `spec = ${JSON.stringify(spec, null, 2)}\n`,
          'r = np.array(spec["squeezing"], dtype=np.float64)\n',
          'eta = np.array(spec["transmissivity"], dtype=np.float64)\n',
          'mean_photons = eta * (np.sinh(r) ** 2)\n',
          'print("Fótons médios esperados por modo (conservação lossy):", mean_photons.round(6).tolist())\n',
          'print("Total médio:", float(mean_photons.sum()))\n',
          'digest = hashlib.sha256(json.dumps({"spec": spec, "mean_photons": mean_photons.tolist()}, sort_keys=True).encode()).hexdigest()\n',
          'print("VUC SHA-256 Digest:", digest)\n',
        ],
      },
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          '# Matriz Paraxial ABCD (MIT 2.71) para Lente Biconvexa N-BK7 (n=1.5168 @ 1550nm)\n',
          'n_lens = 1.5168\n',
          'R1, R2, d_center = 18.0, -18.0, 4.2\n',
          'f_inv = (n_lens - 1.0) * ((1.0 / R1) - (1.0 / R2) + ((n_lens - 1.0) * d_center) / (n_lens * R1 * R2))\n',
          'f_mm = 1.0 / f_inv\n',
          'M_lens = np.array([[1.0, 0.0], [-1.0 / f_mm, 1.0]])\n',
          'det = float(np.linalg.det(M_lens))\n',
          'print(f"Focal efetiva: {f_mm:.4f} mm | det(ABCD)={det:.8f} (erro={abs(det-1.0):.2e})")\n',
        ],
      },
    ],
  };
  return notebook;
}
