import mongoose, { Schema, Document } from 'mongoose';
import { SETTLEMENT_STATUSES, SettlementStatus } from '@firststore/shared';

export interface ISettlement extends Document {
  batchNumber: string;
  franchiseId: mongoose.Types.ObjectId;
  periodStart: Date;
  periodEnd: Date;
  orderCount: number;
  grossSales: number;
  platformFee: number;
  refunds: number;
  penalties: number;
  incentives: number;
  netPayable: number;
  status: SettlementStatus;
  bankReference?: string;
  holdReason?: string;
  approvedBy?: string;
  releasedAt?: Date;
  createdAt: Date;
}

const settlementSchema = new Schema<ISettlement>(
  {
    batchNumber: { type: String, required: true, unique: true },
    franchiseId: { type: Schema.Types.ObjectId, ref: 'Franchise', required: true, index: true },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    orderCount: { type: Number, default: 0 },
    grossSales: { type: Number, required: true },
    platformFee: { type: Number, required: true },
    refunds: { type: Number, default: 0 },
    penalties: { type: Number, default: 0 },
    incentives: { type: Number, default: 0 },
    netPayable: { type: Number, required: true },
    status: { type: String, enum: SETTLEMENT_STATUSES, default: 'draft', index: true },
    bankReference: { type: String },
    holdReason: { type: String },
    approvedBy: { type: String },
    releasedAt: { type: Date },
  },
  { timestamps: true }
);

export const Settlement = mongoose.model<ISettlement>('Settlement', settlementSchema);
