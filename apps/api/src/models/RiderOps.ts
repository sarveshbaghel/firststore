import mongoose, { Schema, Document } from 'mongoose';

export interface IRiderOffer extends Document {
  orderId: mongoose.Types.ObjectId;
  riderId: mongoose.Types.ObjectId;
  status: 'pending' | 'accepted' | 'declined' | 'expired' | 'cancelled';
  expiresAt: Date;
  payout: number;
  distanceToStoreKm: number;
  round: number;
  declineReason?: string;
  createdAt: Date;
}

const riderOfferSchema = new Schema<IRiderOffer>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    riderId: { type: Schema.Types.ObjectId, ref: 'Rider', required: true, index: true },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined', 'expired', 'cancelled'],
      default: 'pending',
    },
    expiresAt: { type: Date, required: true, index: true },
    payout: { type: Number, required: true },
    distanceToStoreKm: { type: Number, required: true },
    round: { type: Number, default: 1 },
    declineReason: { type: String },
  },
  { timestamps: true }
);

riderOfferSchema.index({ orderId: 1, status: 1 });
riderOfferSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 7 });

export const RiderOffer = mongoose.model<IRiderOffer>('RiderOffer', riderOfferSchema);

export interface IRiderEarning extends Document {
  riderId: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  deliveryFee: number;
  tip: number;
  incentive: number;
  total: number;
  status: 'pending' | 'paid';
  createdAt: Date;
}

const riderEarningSchema = new Schema<IRiderEarning>(
  {
    riderId: { type: Schema.Types.ObjectId, ref: 'Rider', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
    deliveryFee: { type: Number, required: true, min: 0 },
    tip: { type: Number, default: 0, min: 0 },
    incentive: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['pending', 'paid'], default: 'pending' },
  },
  { timestamps: true }
);

export const RiderEarning = mongoose.model<IRiderEarning>('RiderEarning', riderEarningSchema);

export interface ICodLedgerEntry extends Document {
  riderId: mongoose.Types.ObjectId;
  type: 'collected' | 'deposit_requested' | 'deposit_confirmed' | 'deposit_rejected';
  depositStatus?: 'pending' | 'confirmed' | 'rejected';
  orderId?: mongoose.Types.ObjectId;
  amount: number;
  balanceAfter: number;
  depositedTo?: string;
  reference?: string;
  note?: string;
  confirmedBy?: string;
  createdAt: Date;
}

const codLedgerEntrySchema = new Schema<ICodLedgerEntry>(
  {
    riderId: { type: Schema.Types.ObjectId, ref: 'Rider', required: true, index: true },
    type: {
      type: String,
      enum: ['collected', 'deposit_requested', 'deposit_confirmed', 'deposit_rejected'],
      required: true,
    },
    depositStatus: { type: String, enum: ['pending', 'confirmed', 'rejected'], default: 'pending' },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    amount: { type: Number, required: true, min: 0 },
    balanceAfter: { type: Number, required: true, min: 0 },
    depositedTo: { type: String },
    reference: { type: String },
    note: { type: String },
    confirmedBy: { type: String },
  },
  { timestamps: true }
);

export const CodLedgerEntry = mongoose.model<ICodLedgerEntry>('CodLedgerEntry', codLedgerEntrySchema);

export interface ISosIncident extends Document {
  riderId: mongoose.Types.ObjectId;
  orderId?: mongoose.Types.ObjectId;
  location: { lat: number; lng: number };
  status: 'open' | 'acknowledged' | 'resolved';
  acknowledgedBy?: string;
  resolvedBy?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const sosIncidentSchema = new Schema<ISosIncident>(
  {
    riderId: { type: Schema.Types.ObjectId, ref: 'Rider', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    status: { type: String, enum: ['open', 'acknowledged', 'resolved'], default: 'open', index: true },
    acknowledgedBy: { type: String },
    resolvedBy: { type: String },
    notes: { type: String },
  },
  { timestamps: true }
);

export const SosIncident = mongoose.model<ISosIncident>('SosIncident', sosIncidentSchema);

export async function computeCodLedgerBalance(riderId: mongoose.Types.ObjectId | string): Promise<number> {
  const entries = await CodLedgerEntry.find({ riderId }).sort({ createdAt: 1 }).lean();
  let balance = 0;
  for (const e of entries) {
    if (e.type === 'collected') balance += e.amount;
    else if (e.type === 'deposit_confirmed') balance = Math.max(0, balance - e.amount);
  }
  return balance;
}
