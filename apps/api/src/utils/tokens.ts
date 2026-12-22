import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { RefreshToken, SubjectType } from '../models/RefreshToken';
import { Errors } from './errors';

function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function issueTokenPair(
  subjectId: string,
  subjectType: SubjectType,
  accessPayload: Record<string, unknown>,
  familyId: string = crypto.randomUUID()
): Promise<{ accessToken: string; refreshToken: string; familyId: string }> {
  const accessToken = jwt.sign(accessPayload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });

  const rawRefresh = crypto.randomBytes(40).toString('hex');
  const refreshToken = jwt.sign(
    { sub: subjectId, type: subjectType, familyId, jti: rawRefresh },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );

  await RefreshToken.create({
    tokenHash: hashRefreshToken(refreshToken),
    subjectId,
    subjectType,
    familyId,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  return { accessToken, refreshToken, familyId };
}

export async function rotateRefreshToken(
  refreshToken: string,
  expectedType: SubjectType,
  buildAccessPayload: (subjectId: string) => Promise<Record<string, unknown> | null>
): Promise<{ accessToken: string; refreshToken: string }> {
  let decoded: { sub?: string; type?: SubjectType; familyId?: string };
  try {
    decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as {
      sub?: string;
      type?: SubjectType;
      familyId?: string;
    };
  } catch {
    throw Errors.unauthorized('Invalid or expired refresh token');
  }

  if (!decoded.sub || decoded.type !== expectedType || !decoded.familyId) {
    throw Errors.forbidden('Token type mismatch');
  }

  const hash = hashRefreshToken(refreshToken);
  const record = await RefreshToken.findOne({ tokenHash: hash });
  if (!record) {
    throw Errors.unauthorized('Refresh token not recognized');
  }

  if (record.revokedAt) {
    // Reuse detection: revoke entire token family immediately
    await RefreshToken.updateMany(
      { familyId: record.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    throw Errors.unauthorized('Refresh token reuse detected; session revoked');
  }

  const accessPayload = await buildAccessPayload(decoded.sub);
  if (!accessPayload) {
    throw Errors.unauthorized('Account is no longer active');
  }

  record.revokedAt = new Date();
  await record.save();

  const pair = await issueTokenPair(decoded.sub, expectedType, accessPayload, decoded.familyId);
  return { accessToken: pair.accessToken, refreshToken: pair.refreshToken };
}

export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  const hash = hashRefreshToken(refreshToken);
  await RefreshToken.updateOne({ tokenHash: hash }, { $set: { revokedAt: new Date() } });
}

export async function revokeAllSubjectTokens(
  subjectId: string,
  subjectType: SubjectType
): Promise<void> {
  await RefreshToken.updateMany(
    { subjectId, subjectType, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}
