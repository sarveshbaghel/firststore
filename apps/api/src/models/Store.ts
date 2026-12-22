import mongoose, { Schema, Document } from 'mongoose';
import { STORE_STATUSES, StoreStatus } from '@firststore/shared';

export interface IStore extends Document {
  franchiseId: mongoose.Types.ObjectId;
  name: string;
  code: string;
  address: string;
  city: string;
  region: string;
  location: {
    type: 'Point';
    coordinates: [number, number]; // [lng, lat]
  };
  deliveryRadiusKm: number;
  maxOrdersAtOnce: number;
  activeOrderCount: number;
  packingTimeTargetMins: number;
  minOrderValue: number;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  status: StoreStatus;
  busyUntil?: Date;
  busyExtraMins: number;
  lastHeartbeatAt?: Date;
  rating: number;
  openingHours?: { day: number; openTime: string; closeTime: string; isClosed: boolean }[];
  holidayOverrides?: { date: string; label: string; isClosed: boolean }[];
  scheduledCloseTime?: string;
  createdAt: Date;
  updatedAt: Date;
}

const storeSchema = new Schema<IStore>(
  {
    franchiseId: { type: Schema.Types.ObjectId, ref: 'Franchise', required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true, index: true },
    region: { type: String, required: true, trim: true, index: true },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    deliveryRadiusKm: { type: Number, default: 3, min: 1, max: 6 },
    maxOrdersAtOnce: { type: Number, default: 15 },
    activeOrderCount: { type: Number, default: 0 },
    packingTimeTargetMins: { type: Number, default: 3 },
    minOrderValue: { type: Number, default: 99 },
    deliveryFee: { type: Number, default: 25 },
    freeDeliveryThreshold: { type: Number, default: 199 },
    status: { type: String, enum: STORE_STATUSES, default: 'draft', index: true },
    busyUntil: { type: Date },
    busyExtraMins: { type: Number, default: 0 },
    lastHeartbeatAt: { type: Date },
    rating: { type: Number, default: 4.5 },
    openingHours: [
      {
        day: { type: Number, min: 0, max: 6 },
        openTime: { type: String, default: '07:00' },
        closeTime: { type: String, default: '23:00' },
        isClosed: { type: Boolean, default: false },
      },
    ],
    holidayOverrides: [
      {
        date: { type: String, required: true },
        label: { type: String, required: true },
        isClosed: { type: Boolean, default: true },
      },
    ],
    scheduledCloseTime: { type: String },
  },
  { timestamps: true }
);

storeSchema.index({ location: '2dsphere' });

export const Store = mongoose.model<IStore>('Store', storeSchema);
