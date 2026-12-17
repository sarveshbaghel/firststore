import { Request } from 'express';
import { AuditLog } from '../models/AuditLog';

export interface AuditInput {
  actorId?: string;
  actorName: string;
  actorRole: string;
  event: string;
  objectType: string;
  objectId?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  reason?: string;
  req?: Request;
}

export async function recordAudit(input: AuditInput): Promise<void> {
  try {
    await AuditLog.create({
      actorId: input.actorId,
      actorName: input.actorName,
      actorRole: input.actorRole,
      event: input.event,
      objectType: input.objectType,
      objectId: input.objectId,
      before: input.before,
      after: input.after,
      reason: input.reason,
      ipAddress: input.req?.ip || input.req?.socket?.remoteAddress,
      device: input.req?.headers['user-agent'],
    });
  } catch (err) {
    // Audit logging should not crash the primary request if DB write fails transiently
    console.error('Failed to write audit log:', err);
  }
}
