import mongoose, { Schema, Document } from 'mongoose';

export interface IConsentRecord extends Document {
  subjectId: string;
  subjectType: 'customer' | 'partner' | 'rider';
  purpose: string;
  granted: boolean;
  ip?: string;
  createdAt: Date;
}

const consentRecordSchema = new Schema<IConsentRecord>(
  {
    subjectId: { type: String, required: true, index: true },
    subjectType: { type: String, enum: ['customer', 'partner', 'rider'], required: true },
    purpose: { type: String, required: true },
    granted: { type: Boolean, required: true },
    ip: { type: String },
  },
  { timestamps: true }
);

export const ConsentRecord = mongoose.model<IConsentRecord>('ConsentRecord', consentRecordSchema);

export interface IBreachLog extends Document {
  title: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  affectedCount: number;
  notes: string;
  loggedBy: string;
  createdAt: Date;
}

const breachLogSchema = new Schema<IBreachLog>(
  {
    title: { type: String, required: true },
    severity: { type: String, enum: ['low', 'medium', 'high', 'critical'], required: true },
    affectedCount: { type: Number, default: 0 },
    notes: { type: String, required: true },
    loggedBy: { type: String, required: true },
  },
  { timestamps: true }
);

export const BreachLog = mongoose.model<IBreachLog>('BreachLog', breachLogSchema);
