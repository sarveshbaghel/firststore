import mongoose, { Schema, Document } from 'mongoose';
import { RIDER_STATUSES, RiderStatus } from '@firststore/shared';

export interface IRiderDocument {
  type: 'id_proof' | 'driving_licence' | 'vehicle_rc' | 'insurance' | 'selfie';
  url?: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectReason?: string;
  expiryDate?: Date;
}

export interface IRider extends Document {
  riderCode: string;
  name: string;
  phone: string;
  email?: string;
  firebaseUid?: string;
  city: string;
  assignedStoreId?: mongoose.Types.ObjectId;
  vehicleType: 'bike' | 'scooter' | 'bicycle' | 'ev';
  vehicleNumber?: string;
  status: RiderStatus;
  statusReason?: string;
  availability: 'online' | 'on_delivery' | 'offline';
  isOnline: boolean;
  onDeliveryOrderId?: mongoose.Types.ObjectId;
  rating: number;
  ratingCount: number;
  deliveriesCount: number;
  offersReceived: number;
  offersAccepted: number;
  acceptanceRate: number;
  cashHeld: number;
  strikes: number;
  blockReason?: string;
  location: {
    type: 'Point';
    coordinates: [number, number];
  };
  lastLocationAt?: Date;
  locationUpdatedAt?: Date;
  lastHeartbeatAt?: Date;
  bankAccount?: string;
  bankIfsc?: string;
  upiId?: string;
  documents: IRiderDocument[];
  otpHash?: string;
  otpExpiresAt?: Date;
  otpAttempts: number;
  otpLockedUntil?: Date;
  otpSentCount: number;
  otpWindowStart?: Date;
  lastOtpSentAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const riderSchema = new Schema<IRider>(
  {
    riderCode: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true },
    email: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
    firebaseUid: { type: String, unique: true, sparse: true },
    city: { type: String, required: true, trim: true, index: true },
    assignedStoreId: { type: Schema.Types.ObjectId, ref: 'Store', index: true },
    vehicleType: { type: String, enum: ['bike', 'scooter', 'bicycle', 'ev'], default: 'bike' },
    vehicleNumber: { type: String, uppercase: true, trim: true },
    status: { type: String, enum: RIDER_STATUSES, default: 'pending_kyc', index: true },
    statusReason: { type: String },
    availability: { type: String, enum: ['online', 'on_delivery', 'offline'], default: 'offline' },
    isOnline: { type: Boolean, default: false, index: true },
    onDeliveryOrderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    rating: { type: Number, default: 4.8, min: 1, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    deliveriesCount: { type: Number, default: 0 },
    offersReceived: { type: Number, default: 0 },
    offersAccepted: { type: Number, default: 0 },
    acceptanceRate: { type: Number, default: 100 },
    cashHeld: { type: Number, default: 0, min: 0 },
    strikes: { type: Number, default: 0, min: 0 },
    blockReason: { type: String },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], default: [75.8189, 26.8549] },
    },
    lastLocationAt: { type: Date },
    locationUpdatedAt: { type: Date },
    lastHeartbeatAt: { type: Date },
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
        url: { type: String },
        status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
        rejectReason: { type: String },
        expiryDate: Date,
      },
    ],
    otpHash: { type: String },
    otpExpiresAt: { type: Date },
    otpAttempts: { type: Number, default: 0 },
    otpLockedUntil: { type: Date },
    otpSentCount: { type: Number, default: 0 },
    otpWindowStart: { type: Date },
    lastOtpSentAt: { type: Date },
  },
  { timestamps: true }
);

riderSchema.index({ location: '2dsphere' });

export const Rider = mongoose.model<IRider>('Rider', riderSchema);
