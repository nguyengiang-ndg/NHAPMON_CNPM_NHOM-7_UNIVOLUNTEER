import type { SqliteDatabase } from '../db/database';

export const AUDIT_ACTIONS = {
  LOCK_USER: 'LOCK_USER',
  UNLOCK_USER: 'UNLOCK_USER',
  REVIEW_MANAGER: 'REVIEW_MANAGER',
  REVIEW_PROOF: 'REVIEW_PROOF',
  SEND_BROADCAST: 'SEND_BROADCAST',
  CREATE_SEMESTER: 'CREATE_SEMESTER',
  CLOSE_SEMESTER: 'CLOSE_SEMESTER',
  EXPORT_CSV: 'EXPORT_CSV'
} as const;

export interface AuditLogItem {
  id: number;
  actor_id: number;
  actor_name: string | null;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  target_type: string;
  target_id: number | null;
  metadata: string | null;
  created_at: string;
}

export interface AuditLogFilter {
  action?: string;
  actorId?: number;
}

export interface AuditLogListResult {
  total: number;
  page: number;
  limit: number;
  items: AuditLogItem[];
}

const SENSITIVE_KEY_PATTERN = /(password|passwd|pwd|token|secret|otp|authorization|cookie)/i;

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }
  if (value && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        continue;
      }
      cleaned[key] = sanitizeValue(val);
    }
    return cleaned;
  }
  return value;
}

export function sanitizeAuditMetadata(
  metadata?: Record<string, unknown>
): Record<string, unknown> | null {
  if (!metadata) {
    return null;
  }
  return sanitizeValue(metadata) as Record<string, unknown>;
}

export class AuditLogService {
  constructor(private readonly db: SqliteDatabase) {}

  public logAudit(
    actorId: number,
    action: string,
    targetType: string,
    targetId: number | null,
    metadata?: Record<string, unknown>
  ): void {
    const cleaned = sanitizeAuditMetadata(metadata);
    const safeMetadata = cleaned ? JSON.stringify(cleaned) : null;

    this.db
      .prepare(
        `INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(actorId, action, targetType, targetId, safeMetadata);
  }

  public listAuditLogs(
    page = 1,
    limit = 20,
    filter?: AuditLogFilter
  ): AuditLogListResult {
    const safePage = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
    const safeLimit = Number.isFinite(limit)
      ? Math.min(100, Math.max(1, Math.floor(limit)))
      : 20;
    const offset = (safePage - 1) * safeLimit;

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filter?.action && filter.action.trim().length > 0) {
      conditions.push('a.action = ?');
      params.push(filter.action.trim());
    }

    if (
      typeof filter?.actorId === 'number' &&
      Number.isInteger(filter.actorId) &&
      filter.actorId > 0
    ) {
      conditions.push('a.actor_id = ?');
      params.push(filter.actorId);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const totalRow = this.db
      .prepare(`SELECT COUNT(*) AS total FROM audit_logs a ${whereClause}`)
      .get(...params) as { total: number };

    const items = this.db
      .prepare(
        `SELECT
           a.id,
           a.actor_id,
           u.full_name AS actor_name,
           u.email AS actor_email,
           u.role AS actor_role,
           a.action,
           a.target_type,
           a.target_id,
           a.metadata,
           a.created_at
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.actor_id
         ${whereClause}
         ORDER BY a.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, safeLimit, offset) as unknown as AuditLogItem[];

    return {
      total: Number(totalRow?.total ?? 0),
      page: safePage,
      limit: safeLimit,
      items
    };
  }
}
