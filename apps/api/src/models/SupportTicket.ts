import mongoose, { Schema, Document } from 'mongoose';
import { TICKET_STATUSES, TicketStatus } from '@firststore/shared';

export interface ISupportTicket extends Document {
  ticketNumber: string;
  customerId?: mongoose.Types.ObjectId;
  customerName: string;
  customerPhone: string;
  orderId?: mongoose.Types.ObjectId;
  orderNumber?: string;
  category: 'missing_item' | 'damaged' | 'late' | 'payment' | 'other';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  channel: 'chat' | 'email' | 'phone';
  status: TicketStatus;
  assigneeName?: string;
  slaDueAt: Date;
  ackDueAt?: Date;
  resolutionDueAt?: Date;
  firstRespondedAt?: Date;
  attachments: string[];
  messages: { sender: string; text: string; at: Date }[];
  createdAt: Date;
  updatedAt: Date;
}

const supportTicketSchema = new Schema<ISupportTicket>(
  {
    ticketNumber: { type: String, required: true, unique: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', index: true },
    customerName: { type: String, required: true },
    customerPhone: { type: String, required: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    orderNumber: { type: String },
    category: {
      type: String,
      enum: ['missing_item', 'damaged', 'late', 'payment', 'other'],
      required: true,
    },
    priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
    channel: { type: String, enum: ['chat', 'email', 'phone'], default: 'chat' },
    status: { type: String, enum: TICKET_STATUSES, default: 'open', index: true },
    assigneeName: { type: String },
    slaDueAt: { type: Date, required: true },
    ackDueAt: { type: Date },
    resolutionDueAt: { type: Date },
    firstRespondedAt: { type: Date },
    attachments: [{ type: String }],
    messages: [
      {
        sender: { type: String, required: true },
        text: { type: String, required: true },
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

export const SupportTicket = mongoose.model<ISupportTicket>('SupportTicket', supportTicketSchema);
