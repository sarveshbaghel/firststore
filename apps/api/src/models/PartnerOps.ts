import mongoose, { Schema, Document } from 'mongoose';

export interface IPartnerDispute extends Document {
  storeId: mongoose.Types.ObjectId;
  franchiseId: mongoose.Types.ObjectId;
  orderId?: mongoose.Types.ObjectId;
  amount: number;
  reason: string;
  note: string;
  status: 'open' | 'under_review' | 'resolved' | 'rejected';
  createdBy: string;
  createdAt: Date;
}

const partnerDisputeSchema = new Schema<IPartnerDispute>(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    franchiseId: { type: Schema.Types.ObjectId, ref: 'Franchise', required: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    amount: { type: Number, required: true, min: 1 },
    reason: { type: String, required: true },
    note: { type: String, required: true },
    status: { type: String, enum: ['open', 'under_review', 'resolved', 'rejected'], default: 'open' },
    createdBy: { type: String, required: true },
  },
  { timestamps: true }
);

export const PartnerDispute = mongoose.model<IPartnerDispute>('PartnerDispute', partnerDisputeSchema);

export interface IRiderShiftBooking extends Document {
  riderId: mongoose.Types.ObjectId;
  date: string; // YYYY-MM-DD
  slot: '07:00-11:00' | '11:00-15:00' | '15:00-19:00' | '19:00-23:00';
  status: 'booked' | 'cancelled';
  createdAt: Date;
}

const riderShiftBookingSchema = new Schema<IRiderShiftBooking>(
  {
    riderId: { type: Schema.Types.ObjectId, ref: 'Rider', required: true, index: true },
    date: { type: String, required: true },
    slot: {
      type: String,
      enum: ['07:00-11:00', '11:00-15:00', '15:00-19:00', '19:00-23:00'],
      required: true,
    },
    status: { type: String, enum: ['booked', 'cancelled'], default: 'booked' },
  },
  { timestamps: true }
);

riderShiftBookingSchema.index({ riderId: 1, date: 1, slot: 1 }, { unique: true });

export const RiderShiftBooking = mongoose.model<IRiderShiftBooking>(
  'RiderShiftBooking',
  riderShiftBookingSchema
);
