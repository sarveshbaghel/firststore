import mongoose, { Schema, Document } from 'mongoose';

export type SubjectType = 'admin' | 'customer' | 'partner' | 'rider';

export interface IRefreshToken extends Document {
  tokenHash: string;
  subjectId: string;
  subjectType: SubjectType;
  familyId: string;
  revokedAt?: Date;
  expiresAt: Date;
  createdAt: Date;
}

const refreshTokenSchema = new Schema<IRefreshToken>(
  {
    tokenHash: { type: String, required: true, unique: true, index: true },
    subjectId: { type: String, required: true, index: true },
    subjectType: { type: String, enum: ['admin', 'customer', 'partner', 'rider'], required: true },
    familyId: { type: String, required: true, index: true },
    revokedAt: { type: Date },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshToken = mongoose.model<IRefreshToken>('RefreshToken', refreshTokenSchema);
