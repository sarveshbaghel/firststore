import mongoose, { Schema, Document } from 'mongoose';
import { RIDER_STATUSES, RiderStatus } from '@firststore/shared';

export interface IRider extends Document {
  riderCode: string;
  name: string;
  phone: string;
  city: string;
  assignedStoreId?: mongoose.Types.ObjectId;
  vehicleType: 'bike' | 'scooter' | 'bicycle' | 'ev';
  vehicleNumber?: string;
  status: RiderStatus;
  availability: 'online' | 'on_delivery' | 'offline';
  rating: number;
  deliveriesCount: number;
  acceptanceRate: number;
  cashHeld: number;
  strikes: number;
  blockReason?: string;
  location: {
    type: 'Point';
    coordinates: [number, number];
  };
  lastLocationAt?: Date;
  bankAccount?: string;
  bankIfsc?: string;
  upiId?: string;
  documents: {
    type: 'id_proof' | 'driving_licence' | 'vehicle_rc' | 'insurance' | 'selfie';
    status: 'pending' | 'approved' | 'rejected';
    expiryDate?: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

const riderSchema = new Schema<IRider>(
  {
    riderCode: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true },
    city: { type: String, required: true, trim: true, index: true },
    assignedStoreId: { type: Schema.Types.ObjectId, ref: 'Store', index: true },
    vehicleType: { type: String, enum: ['bike', 'scooter', 'bicycle', 'ev'], default: 'bike' },
    vehicleNumber: { type: String, uppercase: true, trim: true },
    status: { type: String, enum: RIDER_STATUSES, default: 'applied', index: true },
    availability: { type: String, enum: ['online', 'on_delivery', 'offline'], default: 'offline' },
    rating: { type: Number, default: 4.8, min: 1, max: 5 },
    deliveriesCount: { type: Number, default: 0 },
    acceptanceRate: { type: Number, default: 96 },
    cashHeld: { type: Number, default: 0, min: 0 },
    strikes: { type: Number, default: 0, min: 0 },
    blockReason: { type: String },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], default: [75.8189, 26.8549] },
    },
    lastLocationAt: { type: Date },
    bankAccount: { type: String },
    bankIfsc: { type: String },
    upiId: { type: String },
    documents: [
      {
        type: {
          type: String,
          enum: ['id_proof', 'driving_licence', 'vehicle_rc', 'insurance', 'selfie'],
          required: true,
        },
        status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
        expiryDate: Date,
      },
    ],
  },
  { timestamps: true }
);

riderSchema.index({ location: '2dsphere' });

export const Rider = mongoose.model<IRider>('Rider', riderSchema);
