import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  buildDefaultLessonPlans,
  DEFAULT_OIX_AGENTS,
  type MitLessonPlanItem,
  type OixAgentConfig,
  type OixHarnessActionRecord,
} from '../lib/oixAgents';

export class OixSqliteStore {
  private readonly db: DatabaseSync;

  constructor(dbPath = 'data/parametrix.sqlite') {
    const absDb = path.resolve(process.cwd(), dbPath);
    fs.mkdirSync(path.dirname(absDb), { recursive: true });
    this.db = new DatabaseSync(absDb);
    this.initSchema();
    this.seedDefaultsIfEmpty();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS oix_agents (
        agent_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        mit_student_id TEXT NOT NULL,
        mit_course TEXT NOT NULL,
        google_email TEXT NOT NULL,
        github_handle TEXT NOT NULL,
        gpu_profile TEXT NOT NULL,
        voice_name TEXT NOT NULL,
        persona_id TEXT NOT NULL,
        accent_hex TEXT NOT NULL,
        coat_hex TEXT NOT NULL,
        hair_hex TEXT NOT NULL,
        skin_hex TEXT NOT NULL,
        glasses INTEGER NOT NULL,
        drive_notebook_id TEXT,
        colab_url TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS oix_lesson_plans (
        plan_id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        course_code TEXT NOT NULL,
        title TEXT NOT NULL,
        start_iso TEXT NOT NULL,
        end_iso TEXT NOT NULL,
        calendar_event_id TEXT,
        calendar_link TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS oix_actions (
        action_id TEXT PRIMARY KEY,
        action_type TEXT NOT NULL,
        repo TEXT NOT NULL,
        title TEXT NOT NULL,
        reference_url TEXT,
        vuc_id TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  private seedDefaultsIfEmpty(): void {
    const countRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM oix_agents').get() as { cnt: number };
    if (countRow.cnt === 0) {
      for (const agent of DEFAULT_OIX_AGENTS) {
        this.upsertAgent(agent);
      }
    }
    const planCount = this.db.prepare('SELECT COUNT(*) AS cnt FROM oix_lesson_plans').get() as { cnt: number };
    if (planCount.cnt === 0) {
      for (const plan of buildDefaultLessonPlans()) {
        this.upsertLessonPlan(plan);
      }
    }
  }

  listAgents(): OixAgentConfig[] {
    const rows = this.db.prepare('SELECT * FROM oix_agents ORDER BY rowid ASC').all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      agentId: String(r.agent_id),
      name: String(r.name),
      role: String(r.role),
      mitStudentId: String(r.mit_student_id),
      mitCourse: String(r.mit_course),
      googleEmail: String(r.google_email),
      githubHandle: String(r.github_handle),
      gpuProfile: String(r.gpu_profile) as OixAgentConfig['gpuProfile'],
      voiceName: String(r.voice_name) as OixAgentConfig['voiceName'],
      personaId: String(r.persona_id) as OixAgentConfig['personaId'],
      accentHex: String(r.accent_hex),
      coatHex: String(r.coat_hex),
      hairHex: String(r.hair_hex),
      skinHex: String(r.skin_hex),
      glasses: Boolean(r.glasses),
      ...(r.drive_notebook_id ? { driveNotebookId: String(r.drive_notebook_id) } : {}),
      ...(r.colab_url ? { colabUrl: String(r.colab_url) } : {}),
    }));
  }

  upsertAgent(agent: OixAgentConfig): void {
    const stmt = this.db.prepare(`
      INSERT INTO oix_agents (
        agent_id, name, role, mit_student_id, mit_course, google_email,
        github_handle, gpu_profile, voice_name, persona_id, accent_hex,
        coat_hex, hair_hex, skin_hex, glasses, drive_notebook_id, colab_url, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(agent_id) DO UPDATE SET
        name = excluded.name,
        role = excluded.role,
        mit_student_id = excluded.mit_student_id,
        mit_course = excluded.mit_course,
        google_email = excluded.google_email,
        github_handle = excluded.github_handle,
        gpu_profile = excluded.gpu_profile,
        drive_notebook_id = COALESCE(excluded.drive_notebook_id, oix_agents.drive_notebook_id),
        colab_url = COALESCE(excluded.colab_url, oix_agents.colab_url),
        updated_at = excluded.updated_at
    `);
    stmt.run(
      agent.agentId,
      agent.name,
      agent.role,
      agent.mitStudentId,
      agent.mitCourse,
      agent.googleEmail,
      agent.githubHandle,
      agent.gpuProfile,
      agent.voiceName,
      agent.personaId,
      agent.accentHex,
      agent.coatHex,
      agent.hairHex,
      agent.skinHex,
      agent.glasses ? 1 : 0,
      agent.driveNotebookId ?? null,
      agent.colabUrl ?? null,
      new Date().toISOString(),
    );
  }

  listLessonPlans(): MitLessonPlanItem[] {
    const rows = this.db
      .prepare('SELECT * FROM oix_lesson_plans ORDER BY start_iso ASC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      planId: String(r.plan_id),
      agentId: String(r.agent_id),
      courseCode: String(r.course_code),
      title: String(r.title),
      startIso: String(r.start_iso),
      endIso: String(r.end_iso),
      ...(r.calendar_event_id ? { calendarEventId: String(r.calendar_event_id) } : {}),
      ...(r.calendar_link ? { calendarLink: String(r.calendar_link) } : {}),
    }));
  }

  upsertLessonPlan(plan: MitLessonPlanItem): void {
    const stmt = this.db.prepare(`
      INSERT INTO oix_lesson_plans (
        plan_id, agent_id, course_code, title, start_iso, end_iso,
        calendar_event_id, calendar_link, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(plan_id) DO UPDATE SET
        agent_id = excluded.agent_id,
        course_code = excluded.course_code,
        title = excluded.title,
        start_iso = excluded.start_iso,
        end_iso = excluded.end_iso,
        calendar_event_id = COALESCE(excluded.calendar_event_id, oix_lesson_plans.calendar_event_id),
        calendar_link = COALESCE(excluded.calendar_link, oix_lesson_plans.calendar_link),
        updated_at = excluded.updated_at
    `);
    stmt.run(
      plan.planId,
      plan.agentId,
      plan.courseCode,
      plan.title,
      plan.startIso,
      plan.endIso,
      plan.calendarEventId ?? null,
      plan.calendarLink ?? null,
      new Date().toISOString(),
    );
  }

  listActions(limit = 30): OixHarnessActionRecord[] {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    const rows = this.db
      .prepare('SELECT * FROM oix_actions ORDER BY created_at DESC LIMIT ?')
      .all(safeLimit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      actionId: String(r.action_id),
      actionType: String(r.action_type) as OixHarnessActionRecord['actionType'],
      repo: String(r.repo),
      title: String(r.title),
      ...(r.reference_url ? { referenceUrl: String(r.reference_url) } : {}),
      vucId: String(r.vuc_id),
      status: String(r.status) as OixHarnessActionRecord['status'],
      createdAt: String(r.created_at),
    }));
  }

  recordAction(action: OixHarnessActionRecord): void {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO oix_actions (
        action_id, action_type, repo, title, reference_url, vuc_id, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      action.actionId,
      action.actionType,
      action.repo,
      action.title,
      action.referenceUrl ?? null,
      action.vucId,
      action.status,
      action.createdAt,
    );
  }
}
