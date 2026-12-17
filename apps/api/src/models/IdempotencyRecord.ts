import mongoose, { Schema, Document } from 'mongoose';

export interface IIdempotencyRecord extends Document {
  key: string;
  method: string;
  path: string;
  statusCode: number;
  responseBody: unknown;
  expiresAt: Date;
}

const idempotencySchema = new Schema<IIdempotencyRecord>({
  key: { type: String, required: true, unique: true },
  method: { type: String, required: true },
  path: { type: String, required: true },
  statusCode: { type: Number, required: true },
  responseBody: { type: Schema.Types.Mixed, required: true },
  expiresAt: { type: Date, default: () => new Date(Date.now() + 24 * 60 * 60 * 1000) },
});

idempotencySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const IdempotencyRecord = mongoose.model<IIdempotencyRecord>('IdempotencyRecord', idempotencySchema);
