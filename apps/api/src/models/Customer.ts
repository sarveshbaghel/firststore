import mongoose, { Schema, Document } from 'mongoose';

export interface ICustomer extends Document {
  name: string;
  phone?: string;
  email?: string;
  firebaseUid?: string;
  city: string;
  walletBalance: number;
  isBlocked: boolean;
  blockReason?: string;
  isAnonymised: boolean;
  referralCode: string;
  referredBy?: string;
  membership?: { plan: 'none' | 'plus'; expiresAt?: Date };
  language: 'en' | 'hi';
  pendingOtp?: string;
  pendingOtpExpiresAt?: Date;
  failedOtpAttempts: number;
  otpLockUntil?: Date;
  notificationPrefs: {
    offers: boolean;
    reminders: boolean;
  };
  notifyMeProducts: mongoose.Types.ObjectId[];
  addresses: {
    _id?: mongoose.Types.ObjectId;
    label: 'home' | 'work' | 'other';
    house: string;
    street?: string;
    landmark?: string;
    receiverName?: string;
    receiverPhone?: string;
    city: string;
    lat: number;
    lng: number;
    isDefault: boolean;
  }[];
  walletHistory: {
    amount: number;
    type: 'credit' | 'debit';
    reason: string;
    actor: string;
    at: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

const customerSchema = new Schema<ICustomer>(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, unique: true, sparse: true, trim: true },
    email: { type: String, lowercase: true, trim: true },
    firebaseUid: { type: String, unique: true, sparse: true },
    city: { type: String, default: 'Jaipur', trim: true, index: true },
    walletBalance: { type: Number, default: 0, min: 0 },
    isBlocked: { type: Boolean, default: false },
    blockReason: { type: String },
    isAnonymised: { type: Boolean, default: false },
    referralCode: { type: String, unique: true, sparse: true },
    referredBy: { type: String },
    membership: {
      plan: { type: String, enum: ['none', 'plus'], default: 'none' },
      expiresAt: { type: Date },
    },
    language: { type: String, enum: ['en', 'hi'], default: 'en' },
    pendingOtp: { type: String },
    pendingOtpExpiresAt: { type: Date },
    failedOtpAttempts: { type: Number, default: 0 },
    otpLockUntil: { type: Date },
    notificationPrefs: {
      offers: { type: Boolean, default: true },
      reminders: { type: Boolean, default: true },
    },
    notifyMeProducts: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    addresses: [
      {
        label: { type: String, enum: ['home', 'work', 'other'], default: 'home' },
        house: { type: String, required: true },
        street: String,
        landmark: String,
        receiverName: String,
        receiverPhone: String,
        city: { type: String, required: true },
        lat: { type: Number, required: true },
        lng: { type: Number, required: true },
        isDefault: { type: Boolean, default: false },
      },
    ],
    walletHistory: [
      {
        amount: { type: Number, required: true },
        type: { type: String, enum: ['credit', 'debit'], required: true },
        reason: { type: String, required: true },
        actor: { type: String, required: true },
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

export const Customer = mongoose.model<ICustomer>('Customer', customerSchema);
