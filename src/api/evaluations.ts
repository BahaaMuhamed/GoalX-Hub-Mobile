import { apiRequest } from '@/api/client';

export type EvaluationIssue = 'ORGANIZATION' | 'COMMUNICATION' | 'SCHEDULE' | 'OTHER';

/** `GET /training-sessions/{id}/survey` target. Role is COACH or ADMINISTRATIVE. */
export type SurveyTarget = {
  staffUserId: string;
  staffName: string;
  staffRole: string;
  stars: number | null;
  note: string;
  branchName: string;
  issue: EvaluationIssue | null;
};

/** `GET /training-sessions/{id}/survey` */
export type SessionSurvey = {
  canSubmit: boolean;
  attended: boolean;
  targets: SurveyTarget[];
};

/** `GET /training-surveys/mine` */
export type RateableSession = {
  sessionId: string;
  sessionDate: string;
  groupName: string;
  branchName: string;
  rated: boolean;
};

/** `GET /training-surveys` inbox row. */
export type AcademyRating = {
  id: string;
  sessionId: string;
  trainingDate: string;
  groupName: string;
  branchName: string;
  playerName: string;
  staffName: string;
  staffRole: string;
  stars: number;
  issue: EvaluationIssue | null;
  note: string;
  createdAt: string;
};

export type SurveySubmission = {
  staffUserId: string;
  stars: number;
  note: string;
  issue: EvaluationIssue | null;
};

const ADMIN_ROLES = new Set(['ADMIN', 'ORGANIZATION_ADMIN', 'SUPER_ADMIN']);

export function isAcademyAdmin(role: string): boolean {
  return ADMIN_ROLES.has(role);
}

export function isLowRating(stars: number): boolean {
  return stars > 0 && stars <= 2;
}

export function issueLabel(issue: EvaluationIssue, arabic: boolean): string {
  const labels: Record<EvaluationIssue, [string, string]> = {
    ORGANIZATION: ['التنظيم', 'Organization'],
    COMMUNICATION: ['التواصل', 'Communication'],
    SCHEDULE: ['المواعيد', 'Schedule'],
    OTHER: ['أخرى', 'Other'],
  };
  return labels[issue][arabic ? 0 : 1];
}

export function starLabel(stars: number, arabic: boolean): string {
  const labels: Record<number, [string, string]> = {
    1: ['ضعيف جداً', 'Very poor'],
    2: ['ضعيف', 'Weak'],
    3: ['مقبول', 'Fair'],
    4: ['جيد جداً', 'Very good'],
    5: ['ممتاز', 'Excellent'],
  };
  return labels[stars]?.[arabic ? 0 : 1] ?? '';
}

export function staffRoleLabel(role: string, arabic: boolean): string {
  return role === 'COACH' ? (arabic ? 'المدرب' : 'Coach') : arabic ? 'الإدارة' : 'Administration';
}

/** Body saved by the backend as `player|staff|stars|role|issue` on a SESSION_RATING notice. */
export function formatRatingBody(body: string, arabic: boolean): string {
  const parts = body.split('|');
  if (parts.length < 4) return body;
  const [player, staff, stars, role, issue] = parts;
  const who = staffRoleLabel(role, arabic);
  const line = arabic
    ? `${player} قيّم ${who} (${staff}) بتقييم ${stars} من 5.`
    : `${player} rated ${who} (${staff}) ${stars}/5.`;
  const known = issueOf(issue);
  if (!known) return line;
  return `${line}\n${arabic ? 'المشكلة' : 'Issue'}: ${issueLabel(known, arabic)}`;
}

export async function listRateableSessions(): Promise<RateableSession[]> {
  const raw = await apiRequest<unknown>('/training-surveys/mine', { auth: true });
  return asRows(raw).map(mapRateable).filter((row): row is RateableSession => row !== null);
}

export async function loadSessionSurvey(sessionId: string): Promise<SessionSurvey> {
  const raw = await apiRequest<Record<string, unknown>>(`/training-sessions/${sessionId}/survey`, { auth: true });
  const targets = Array.isArray(raw.targets) ? raw.targets : [];
  return {
    canSubmit: raw.canSubmit === true,
    attended: raw.attended === true,
    targets: targets.map(mapTarget).filter((row): row is SurveyTarget => row !== null),
  };
}

/** `POST /training-sessions/{id}/survey`. The backend notifies academy admins. */
export async function submitSurvey(sessionId: string, body: SurveySubmission): Promise<SessionSurvey> {
  const raw = await apiRequest<Record<string, unknown>>(`/training-sessions/${sessionId}/survey`, {
    method: 'POST',
    auth: true,
    body: {
      staffUserId: body.staffUserId,
      stars: body.stars,
      note: body.note.trim() || null,
      issue: isLowRating(body.stars) ? body.issue : null,
    },
  });
  const targets = Array.isArray(raw.targets) ? raw.targets : [];
  return {
    canSubmit: raw.canSubmit === true,
    attended: raw.attended === true,
    targets: targets.map(mapTarget).filter((row): row is SurveyTarget => row !== null),
  };
}

export async function listAcademyRatings(): Promise<AcademyRating[]> {
  const raw = await apiRequest<unknown>('/training-surveys', { auth: true });
  return asRows(raw).map(mapAcademy).filter((row): row is AcademyRating => row !== null);
}

function mapRateable(row: Record<string, unknown>): RateableSession | null {
  const sessionId = text(row.sessionId);
  if (!sessionId) return null;
  return {
    sessionId,
    sessionDate: text(row.sessionDate),
    groupName: text(row.groupName),
    branchName: text(row.branchName),
    rated: row.rated === true,
  };
}

function mapTarget(value: unknown): SurveyTarget | null {
  if (!isRecord(value)) return null;
  const staffUserId = text(value.staffUserId);
  if (!staffUserId) return null;
  const stars = numberOrNull(value.stars);
  return {
    staffUserId,
    staffName: text(value.staffName),
    staffRole: text(value.staffRole).toUpperCase() || 'ADMINISTRATIVE',
    stars,
    note: text(value.note),
    branchName: text(value.branchName),
    issue: issueOf(text(value.issue)),
  };
}

function mapAcademy(row: Record<string, unknown>): AcademyRating | null {
  const id = text(row.id);
  const stars = numberOrNull(row.stars);
  if (!id || stars == null) return null;
  return {
    id,
    sessionId: text(row.sessionId),
    trainingDate: text(row.trainingDate),
    groupName: text(row.groupName),
    branchName: text(row.branchName),
    playerName: text(row.playerName) || 'Player',
    staffName: text(row.staffName),
    staffRole: text(row.staffRole).toUpperCase() || 'ADMINISTRATIVE',
    stars,
    issue: issueOf(text(row.issue)),
    note: text(row.note),
    createdAt: text(row.createdAt),
  };
}

function issueOf(value: string): EvaluationIssue | null {
  const key = value.toUpperCase();
  if (key === 'ORGANIZATION' || key === 'COMMUNICATION' || key === 'SCHEDULE' || key === 'OTHER') return key;
  return null;
}

function asRows(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) return raw.filter(isRecord);
  if (!isRecord(raw)) return [];
  for (const key of ['data', 'content', 'items', 'result']) {
    const value = raw[key];
    if (Array.isArray(value)) return value.filter(isRecord);
  }
  return [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return value == null ? '' : String(value).trim();
}

function numberOrNull(value: unknown): number | null {
  if (value == null || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.min(5, Math.round(parsed)));
}
