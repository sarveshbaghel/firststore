import mongoose, { Schema, Document } from 'mongoose';

export interface ICoupon extends Document {
  code: string;
  type: 'flat' | 'percent' | 'free_delivery';
  value: number;
  minCartValue: number;
  maxDiscount: number;
  usageLimitPerUser: number;
  usageLimitTotal: number;
  usedCount: number;
  validFrom: Date;
  validTo: Date;
  cityScope: string[];
  firstOrderOnly: boolean;
  isActive: boolean;
}

const couponSchema = new Schema<ICoupon>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    type: { type: String, enum: ['flat', 'percent', 'free_delivery'], required: true },
    value: { type: Number, required: true, min: 0 },
    minCartValue: { type: Number, default: 0 },
    maxDiscount: { type: Number, default: 0 },
    usageLimitPerUser: { type: Number, default: 1 },
    usageLimitTotal: { type: Number, default: 1000 },
    usedCount: { type: Number, default: 0 },
    validFrom: { type: Date, required: true },
    validTo: { type: Date, required: true },
    cityScope: { type: [String], default: [] },
    firstOrderOnly: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Coupon = mongoose.model<ICoupon>('Coupon', couponSchema);

export interface IBanner extends Document {
  title: string;
  imageUrl: string;
  linkType: 'category' | 'product' | 'url';
  linkTarget: string;
  placement: 'home_top' | 'category';
  city: string;
  startDate: Date;
  endDate: Date;
  isActive: boolean;
  sortOrder: number;
}

const bannerSchema = new Schema<IBanner>(
  {
    title: { type: String, required: true, trim: true },
    imageUrl: { type: String, required: true },
    linkType: { type: String, enum: ['category', 'product', 'url'], default: 'category' },
    linkTarget: { type: String, required: true },
    placement: { type: String, enum: ['home_top', 'category'], default: 'home_top' },
    city: { type: String, default: 'All' },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const Banner = mongoose.model<IBanner>('Banner', bannerSchema);
