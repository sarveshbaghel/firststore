import mongoose, { Schema, Document } from 'mongoose';
import { REFUND_STATUSES, RefundStatus } from '@firststore/shared';

export interface IRefund extends Document {
  refundNumber: string;
  orderId: mongoose.Types.ObjectId;
  orderNumber: string;
  customerId?: mongoose.Types.ObjectId;
  customerName: string;
  customerPhone: string;
  storeId: mongoose.Types.ObjectId;
  amount: number;
  type: 'full' | 'partial' | 'item_level' | 'delivery_fee_only';
  reason: 'missing_item' | 'damaged' | 'expired' | 'wrong_item' | 'late' | 'other';
  reasonNote?: string;
  destination: 'original_method' | 'wallet';
  status: RefundStatus;
  requestedBy: string;
  approvedBy?: string;
  gatewayRef?: string;
  failureReason?: string;
  evidenceUrls: string[];
  ticketId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const refundSchema = new Schema<IRefund>(
  {
    refundNumber: { type: String, required: true, unique: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderNumber: { type: String, required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', index: true },
    customerName: { type: String, required: true },
    customerPhone: { type: String, required: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    amount: { type: Number, required: true, min: 1 },
    type: {
      type: String,
      enum: ['full', 'partial', 'item_level', 'delivery_fee_only'],
      required: true,
    },
    reason: {
      type: String,
      enum: ['missing_item', 'damaged', 'expired', 'wrong_item', 'late', 'other'],
      required: true,
    },
    reasonNote: { type: String },
    destination: { type: String, enum: ['original_method', 'wallet'], default: 'original_method' },
    status: { type: String, enum: REFUND_STATUSES, default: 'requested', index: true },
    requestedBy: { type: String, required: true },
    approvedBy: { type: String },
    gatewayRef: { type: String },
    failureReason: { type: String },
    evidenceUrls: { type: [String], default: [] },
    ticketId: { type: Schema.Types.ObjectId, ref: 'SupportTicket' },
  },
  { timestamps: true }
);

export const Refund = mongoose.model<IRefund>('Refund', refundSchema);
