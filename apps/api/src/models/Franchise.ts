import mongoose, { Schema, Document } from 'mongoose';
import { FRANCHISE_STATUSES, FranchiseStatus } from '@firststore/shared';

export interface IFranchiseDocument {
  type: 'aadhaar_id' | 'shop_photo' | 'shop_licence' | 'fssai' | 'gst' | 'pan' | 'agreement';
  url: string;
  reviewStatus: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  expiryDate?: Date;
  reviewedBy?: string;
}

export interface IFranchise extends Document {
  franchiseCode: string;
  ownerName: string;
  phone: string;
  email: string;
  businessName: string;
  businessType: 'proprietorship' | 'partnership' | 'company';
  city: string;
  region: string;
  pan: string;
  gstNumber?: string;
  fssaiNumber?: string;
  fssaiExpiry?: Date;
  bankAccount?: string;
  bankIfsc?: string;
  bankHolder?: string;
  securityDeposit: number;
  franchiseFee: number;
  paymentStatus: 'pending' | 'paid';
  revenueSharePercent: number;
  platformFeeAmount: number;
  status: FranchiseStatus;
  kycRejectionReason?: string;
  documents: IFranchiseDocument[];
  onboardedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const franchiseSchema = new Schema<IFranchise>(
  {
    franchiseCode: { type: String, required: true, unique: true },
    ownerName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    businessName: { type: String, required: true, trim: true },
    businessType: { type: String, enum: ['proprietorship', 'partnership', 'company'], required: true },
    city: { type: String, required: true, trim: true, index: true },
    region: { type: String, required: true, trim: true, index: true },
    pan: { type: String, required: true, unique: true, uppercase: true, trim: true },
    gstNumber: { type: String, uppercase: true, trim: true },
    fssaiNumber: { type: String, trim: true },
    fssaiExpiry: { type: Date },
    bankAccount: { type: String, trim: true },
    bankIfsc: { type: String, uppercase: true, trim: true },
    bankHolder: { type: String, trim: true },
    securityDeposit: { type: Number, default: 0 },
    franchiseFee: { type: Number, default: 0 },
    paymentStatus: { type: String, enum: ['pending', 'paid'], default: 'pending' },
    revenueSharePercent: { type: Number, default: 18 },
    platformFeeAmount: { type: Number, default: 15 },
    status: { type: String, enum: FRANCHISE_STATUSES, default: 'lead', index: true },
    kycRejectionReason: { type: String },
    documents: [
      {
        type: {
          type: String,
          enum: ['aadhaar_id', 'shop_photo', 'shop_licence', 'fssai', 'gst', 'pan', 'agreement'],
          required: true,
        },
        url: { type: String, required: true },
        reviewStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
        rejectionReason: String,
        expiryDate: Date,
        reviewedBy: String,
      },
    ],
    onboardedAt: { type: Date },
  },
  { timestamps: true }
);

export const Franchise = mongoose.model<IFranchise>('Franchise', franchiseSchema);
