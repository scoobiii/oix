import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { Express, Request } from 'express';
import os from 'node:os';
import { buildColabNotebookPayload, type MitLessonPlanItem, type OixAgentConfig } from '../lib/oixAgents';
import type { GBSInstanceSpec } from '../gbs/engine';
import { issueFormalVucCertificate } from '../vuc/crypto';
import { OixSqliteStore } from './oixStore';

const OIX_REPO_OWNER = 'scoobiii';
const OIX_REPO_NAME = 'oix';
const OIX_REPO_SLUG = `${OIX_REPO_OWNER}/${OIX_REPO_NAME}`;

const oixStore = new OixSqliteStore();

function getGenAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length === 0) {
    throw new Error('GEMINI_API_KEY não configurada no servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getGithubHeaders(req: Request): Record<string, string> {
  const token = req.header('x-github-token')?.trim();
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ParametrIX-OIX-Harness',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchGithubJson(url: string, headers: Record<string, string>, init?: RequestInit) {
  const res = await fetch(url, { ...init, headers: { ...headers, ...(init?.headers ?? {}) } });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  return { ok: res.ok, status: res.status, data: json };
}

export function registerOixHarnessEndpoints(app: Express): void {
  // Dual-persistence offline state (SQLite mirror of Firestore)
  app.get('/api/oix/state', (_req, res) => {
    res.json({
      agents: oixStore.listAgents(),
      lessonPlans: oixStore.listLessonPlans(),
      actions: oixStore.listActions(30),
      targetRepo: OIX_REPO_SLUG,
    });
  });

  app.post('/api/oix/agents', (req, res) => {
    try {
      const body = req.body as { agent?: OixAgentConfig };
      if (!body?.agent?.agentId || !body.agent.name) {
        return res.status(400).json({ error: 'Agente inválido.' });
      }
      oixStore.upsertAgent(body.agent);
      return res.json({ ok: true, agents: oixStore.listAgents() });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao salvar agente' });
    }
  });

  app.post('/api/oix/lesson-plans', (req, res) => {
    try {
      const body = req.body as { plan?: MitLessonPlanItem };
      if (!body?.plan?.planId || !body.plan.agentId) {
        return res.status(400).json({ error: 'Plano de aula inválido.' });
      }
      oixStore.upsertLessonPlan(body.plan);
      return res.json({ ok: true, lessonPlans: oixStore.listLessonPlans() });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao salvar plano de aula' });
    }
  });

  // Real GitHub REST API inspection for https://github.com/scoobiii/oix
  app.get('/api/oix/github/status', async (req, res) => {
    const headers = getGithubHeaders(req);
    const hasToken = Boolean(headers.Authorization);
    try {
      const base = `https://api.github.com/repos/${OIX_REPO_SLUG}`;
      const repoRes = await fetchGithubJson(base, headers);
      if (!repoRes.ok) {
        return res.status(200).json({
          reachable: false,
          hasToken,
          repo: OIX_REPO_SLUG,
          httpStatus: repoRes.status,
          error:
            repoRes.status === 404
              ? 'Repositório scoobiii/oix não acessível publicamente ou requer token com escopo repo.'
              : `GitHub API retornou HTTP ${repoRes.status}`,
          details: repoRes.data,
        });
      }

      const [issuesRes, pullsRes, branchesRes] = await Promise.all([
        fetchGithubJson(`${base}/issues?state=open&per_page=8`, headers),
        fetchGithubJson(`${base}/pulls?state=open&per_page=8`, headers),
        fetchGithubJson(`${base}/branches?per_page=10`, headers),
      ]);

      const repoObj = repoRes.data as Record<string, unknown>;
      return res.json({
        reachable: true,
        hasToken,
        repo: OIX_REPO_SLUG,
        defaultBranch: String(repoObj.default_branch ?? 'main'),
        visibility: String(repoObj.visibility ?? (repoObj.private ? 'private' : 'public')),
        htmlUrl: String(repoObj.html_url ?? `https://github.com/${OIX_REPO_SLUG}`),
        openIssuesCount: Number(repoObj.open_issues_count ?? 0),
        issues: Array.isArray(issuesRes.data) ? issuesRes.data : [],
        pulls: Array.isArray(pullsRes.data) ? pullsRes.data : [],
        branches: Array.isArray(branchesRes.data) ? branchesRes.data : [],
      });
    } catch (err) {
      return res.status(502).json({
        reachable: false,
        hasToken,
        repo: OIX_REPO_SLUG,
        error: err instanceof Error ? err.message : 'Falha de rede ao consultar GitHub API',
      });
    }
  });

  // Gemini + Harness proposal generator for incremental OIX engineering improvements
  app.post('/api/oix/github/plan', async (req, res) => {
    try {
      const body = req.body as {
        agent?: OixAgentConfig;
        goal?: string;
        spec?: GBSInstanceSpec;
      };
      const ai = getGenAiClient();
      const agent = body.agent ?? oixStore.listAgents()[0];
      const goal =
        body.goal?.trim() ||
        'Avançar arquitetura óptica OIX (interconexão fotônica e validação ABCD/VUC para hardware mobile/desktop sem alegar vantagem quântica)';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Você é ${agent.name} (${agent.role}, ${agent.mitCourse}) atuando no repositório ${OIX_REPO_SLUG}.`,
          `Objetivo de engenharia incremental: ${goal}.`,
          body.spec ? `Parâmetros ativos GBS/VUC: ${JSON.stringify(body.spec)}.` : '',
          `Gere uma proposta real de Issue + Branch + Arquivo Markdown/TypeScript incremental + Pull Request para o repositório ${OIX_REPO_SLUG}.`,
          `REGRAS RÍGIDAS: Nunca invente fornecedores comerciais, custos/CAPEX/ROI nem alegue vantagem quântica física. Trate arquitetura OIX como prototipagem CAD/simulação óptica clássica e interconexão fotônica verificável por VUC.`,
        ]
          .filter(Boolean)
          .join('\n'),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              issueTitle: { type: Type.STRING },
              issueBody: { type: Type.STRING },
              branchName: { type: Type.STRING },
              filePath: { type: Type.STRING },
              fileContent: { type: Type.STRING },
              commitMessage: { type: Type.STRING },
              prTitle: { type: Type.STRING },
              prBody: { type: Type.STRING },
            },
            required: [
              'issueTitle',
              'issueBody',
              'branchName',
              'filePath',
              'fileContent',
              'commitMessage',
              'prTitle',
              'prBody',
            ],
          },
        },
      });

      const proposal = JSON.parse((response.text ?? '{}').trim()) as Record<string, string>;
      return res.json({ proposal, agentId: agent.agentId });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao gerar proposta com Gemini';
      const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
      return res.status(status).json({ error: message });
    }
  });

  // Real GitHub REST API executor (requires x-github-token with repo permissions)
  app.post('/api/oix/github/execute', async (req, res) => {
    const t0 = performance.now();
    const headers = getGithubHeaders(req);
    if (!headers.Authorization) {
      return res.status(401).json({
        error:
          'Token GitHub ausente na sessão. Informe um Personal Access Token (escopo repo) na memória da sessão Admin para executar Issues, Branches, PRs, Merges ou convites de colaboradores em scoobiii/oix.',
      });
    }

    const body = req.body as {
      operation: 'issue' | 'branch_commit_pr' | 'merge' | 'collaborator';
      issueTitle?: string;
      issueBody?: string;
      baseBranch?: string;
      branchName?: string;
      filePath?: string;
      fileContent?: string;
      commitMessage?: string;
      prTitle?: string;
      prBody?: string;
      pullNumber?: number;
      collaboratorUsername?: string;
      permission?: 'pull' | 'push' | 'admin' | 'maintain';
    };

    const base = `https://api.github.com/repos/${OIX_REPO_SLUG}`;

    try {
      let actionType: 'issue' | 'branch' | 'commit' | 'pr' | 'merge' | 'collaborator' = 'issue';
      let title = '';
      let referenceUrl = `https://github.com/${OIX_REPO_SLUG}`;
      let detail: unknown = {};

      if (body.operation === 'issue') {
        if (!body.issueTitle) return res.status(400).json({ error: 'issueTitle é obrigatório.' });
        const issueRes = await fetchGithubJson(`${base}/issues`, headers, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: body.issueTitle, body: body.issueBody ?? '' }),
        });
        if (!issueRes.ok) return res.status(issueRes.status).json({ error: 'Falha ao criar Issue no GitHub', detail: issueRes.data });
        const d = issueRes.data as Record<string, unknown>;
        actionType = 'issue';
        title = `Issue #${d.number}: ${body.issueTitle}`;
        referenceUrl = String(d.html_url ?? referenceUrl);
        detail = d;
      } else if (body.operation === 'branch_commit_pr') {
        const baseBranch = body.baseBranch || 'main';
        const branchName = (body.branchName || `oix-step-${Date.now()}`).replace(/[^a-zA-Z0-9/_-]/g, '-');
        const filePath = (body.filePath || `docs/oix-increment-${Date.now()}.md`).replace(/^\/+/, '');
        const fileContent = body.fileContent || '# OIX Incremental Spec\n';
        const commitMessage = body.commitMessage || `feat(oix): add ${filePath}`;

        const refRes = await fetchGithubJson(`${base}/git/ref/heads/${encodeURIComponent(baseBranch)}`, headers);
        if (!refRes.ok) {
          return res.status(refRes.status).json({ error: `Falha ao ler branch base ${baseBranch}`, detail: refRes.data });
        }
        const sha = String(((refRes.data as Record<string, unknown>).object as Record<string, unknown>)?.sha ?? '');
        const createRef = await fetchGithubJson(`${base}/git/refs`, headers, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ref: `refs/heads/${branchName}`, sha }),
        });
        if (!createRef.ok && createRef.status !== 422) {
          return res.status(createRef.status).json({ error: `Falha ao criar branch ${branchName}`, detail: createRef.data });
        }

        // Check if target file already exists on branch to get its sha
        const existingFile = await fetchGithubJson(`${base}/contents/${filePath}?ref=${encodeURIComponent(branchName)}`, headers);
        const existingSha = existingFile.ok ? String((existingFile.data as Record<string, unknown>).sha ?? '') : undefined;

        const putRes = await fetchGithubJson(`${base}/contents/${filePath}`, headers, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: commitMessage,
            content: Buffer.from(fileContent, 'utf8').toString('base64'),
            branch: branchName,
            ...(existingSha ? { sha: existingSha } : {}),
          }),
        });
        if (!putRes.ok) {
          return res.status(putRes.status).json({ error: `Falha ao commitar ${filePath}`, detail: putRes.data });
        }

        const prRes = await fetchGithubJson(`${base}/pulls`, headers, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: body.prTitle || commitMessage,
            head: branchName,
            base: baseBranch,
            body: body.prBody || 'Proposta gerada pelo Gemini + Harness do ParametrIX OIX.',
          }),
        });
        if (!prRes.ok) {
          return res.status(prRes.status).json({ error: 'Commit feito, mas falhou ao abrir Pull Request', detail: prRes.data });
        }
        const prData = prRes.data as Record<string, unknown>;
        actionType = 'pr';
        title = `PR #${prData.number}: ${prData.title}`;
        referenceUrl = String(prData.html_url ?? referenceUrl);
        detail = { branchName, filePath, pullRequest: prData };
      } else if (body.operation === 'merge') {
        if (!body.pullNumber || !Number.isFinite(body.pullNumber)) {
          return res.status(400).json({ error: 'pullNumber é obrigatório para merge.' });
        }
        const mergeRes = await fetchGithubJson(`${base}/pulls/${body.pullNumber}/merge`, headers, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ merge_method: 'squash' }),
        });
        if (!mergeRes.ok) {
          return res.status(mergeRes.status).json({ error: `Falha ao fazer merge do PR #${body.pullNumber}`, detail: mergeRes.data });
        }
        actionType = 'merge';
        title = `Merge PR #${body.pullNumber} em ${OIX_REPO_SLUG}`;
        referenceUrl = `https://github.com/${OIX_REPO_SLUG}/pull/${body.pullNumber}`;
        detail = mergeRes.data;
      } else if (body.operation === 'collaborator') {
        const username = body.collaboratorUsername?.trim();
        if (!username) return res.status(400).json({ error: 'collaboratorUsername é obrigatório.' });
        const collabRes = await fetchGithubJson(`${base}/collaborators/${encodeURIComponent(username)}`, headers, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ permission: body.permission ?? 'push' }),
        });
        if (!collabRes.ok) {
          return res.status(collabRes.status).json({ error: `Falha ao convidar colaborador @${username}`, detail: collabRes.data });
        }
        actionType = 'collaborator';
        title = `Convite colaborador @${username} (${body.permission ?? 'push'})`;
        referenceUrl = `https://github.com/${OIX_REPO_SLUG}/settings/access`;
        detail = collabRes.data;
      } else {
        return res.status(400).json({ error: 'Operação GitHub inválida.' });
      }

      const duracao_ms = Number((performance.now() - t0).toFixed(2));
      const cert = issueFormalVucCertificate({
        domain: `oix-github-${actionType}`,
        input: { repo: OIX_REPO_SLUG, operation: body.operation, title },
        output: { referenceUrl, status: 'executed' },
        status: 'verified',
        runner: `${os.arch()}-${os.platform()}`,
        duracao_ms,
      });

      const record = {
        actionId: `act-${cert.vuc_id.replace('vuc-', '')}`,
        actionType,
        repo: OIX_REPO_SLUG,
        title,
        referenceUrl,
        vucId: cert.vuc_id,
        status: 'executed' as const,
        createdAt: cert.timestamp,
      };
      oixStore.recordAction(record);
      return res.json({ ok: true, record, certificate: cert, detail });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : 'Erro ao executar operação GitHub' });
    }
  });

  // Google Calendar API proxy using client-supplied OAuth Bearer token
  app.post('/api/oix/workspace/calendar-sync', async (req, res) => {
    const t0 = performance.now();
    const authHeader = req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Token OAuth Google Workspace ausente no header Authorization.' });
    }
    try {
      const body = req.body as { plans?: MitLessonPlanItem[]; agents?: OixAgentConfig[] };
      const plans = body.plans ?? oixStore.listLessonPlans();
      const agents = body.agents ?? oixStore.listAgents();
      const agentMap = new Map(agents.map((a) => [a.agentId, a]));

      const synced: MitLessonPlanItem[] = [];
      for (const plan of plans) {
        const agent = agentMap.get(plan.agentId);
        const eventBody = {
          summary: `[ParametrIX MIT] ${plan.courseCode} — ${plan.title}`,
          description: [
            `Agente: ${agent?.name ?? plan.agentId} (${agent?.mitStudentId ?? ''})`,
            `Função OIX: ${agent?.role ?? ''}`,
            `Perfil GPU: ${agent?.gpuProfile ?? 'colab-t4-free'}`,
            `Curso MIT OCW (CC BY-NC-SA 4.0): ${plan.courseCode}`,
          ].join('\n'),
          start: { dateTime: plan.startIso },
          end: { dateTime: plan.endIso },
        };

        const gRes = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(eventBody),
        });
        const gJson = (await gRes.json()) as Record<string, unknown>;
        if (!gRes.ok) {
          return res.status(gRes.status).json({
            error: `Google Calendar API erro (${gRes.status}): ${JSON.stringify(gJson)}`,
          });
        }

        const updated: MitLessonPlanItem = {
          ...plan,
          calendarEventId: String(gJson.id ?? ''),
          calendarLink: String(gJson.htmlLink ?? ''),
        };
        oixStore.upsertLessonPlan(updated);
        synced.push(updated);
      }

      const cert = issueFormalVucCertificate({
        domain: 'oix-google-calendar-sync',
        input: { count: synced.length, planIds: synced.map((p) => p.planId) },
        output: { eventIds: synced.map((p) => p.calendarEventId) },
        status: 'verified',
        runner: `${os.arch()}-${os.platform()}`,
        duracao_ms: Number((performance.now() - t0).toFixed(2)),
      });

      return res.json({ ok: true, synced, certificate: cert });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : 'Erro ao sincronizar Google Calendar' });
    }
  });

  // Google Drive API multipart upload for executable Colab NVIDIA T4 GPU .ipynb notebooks
  app.post('/api/oix/workspace/drive-upload', async (req, res) => {
    const t0 = performance.now();
    const authHeader = req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Token OAuth Google Workspace ausente no header Authorization.' });
    }
    try {
      const body = req.body as { agent?: OixAgentConfig; spec?: GBSInstanceSpec };
      const agent = body.agent ?? oixStore.listAgents()[0];
      if (!body.spec) {
        return res.status(400).json({ error: 'Especificação GBS ativa (spec) é obrigatória.' });
      }
      const notebook = buildColabNotebookPayload(agent, body.spec);
      const fileName = `OIX_${agent.agentId}_T4_GPU.ipynb`;
      const boundary = `parametrix_oix_${Date.now()}`;
      const metadata = JSON.stringify({
        name: fileName,
        mimeType: 'application/vnd.google.colaboratory',
        description: `Notebook Colab NVIDIA T4 gerado pelo ParametrIX OIX para ${agent.name} (${agent.mitStudentId}).`,
      });
      const multipartBody = [
        `--${boundary}`,
        'Content-Type: application/json; charset=UTF-8',
        '',
        metadata,
        `--${boundary}`,
        'Content-Type: application/x-ipynb+json',
        '',
        JSON.stringify(notebook, null, 2),
        `--${boundary}--`,
      ].join('\r\n');

      const dRes = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
        {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Type': `multipart/related; boundary=${boundary}`,
          },
          body: multipartBody,
        },
      );
      const dJson = (await dRes.json()) as Record<string, unknown>;
      if (!dRes.ok) {
        return res.status(dRes.status).json({
          error: `Google Drive API erro (${dRes.status}): ${JSON.stringify(dJson)}`,
        });
      }

      const fileId = String(dJson.id ?? '');
      const colabUrl = `https://colab.research.google.com/drive/${fileId}`;
      const updatedAgent: OixAgentConfig = {
        ...agent,
        driveNotebookId: fileId,
        colabUrl,
      };
      oixStore.upsertAgent(updatedAgent);

      const cert = issueFormalVucCertificate({
        domain: 'oix-colab-drive-upload',
        input: { agentId: agent.agentId, fileName, gpuProfile: agent.gpuProfile },
        output: { fileId, colabUrl },
        status: 'verified',
        runner: `${os.arch()}-${os.platform()}`,
        duracao_ms: Number((performance.now() - t0).toFixed(2)),
      });

      const action = {
        actionId: `act-${cert.vuc_id.replace('vuc-', '')}`,
        actionType: 'colab_notebook' as const,
        repo: OIX_REPO_SLUG,
        title: `Colab T4 GPU Notebook: ${fileName}`,
        referenceUrl: colabUrl,
        vucId: cert.vuc_id,
        status: 'executed' as const,
        createdAt: cert.timestamp,
      };
      oixStore.recordAction(action);

      return res.json({
        ok: true,
        fileId,
        webViewLink: String(dJson.webViewLink ?? ''),
        colabUrl,
        agent: updatedAgent,
        action,
        certificate: cert,
      });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : 'Erro ao enviar notebook ao Google Drive' });
    }
  });
}
