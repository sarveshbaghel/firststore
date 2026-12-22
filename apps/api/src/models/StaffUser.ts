import mongoose, { Schema, Document } from 'mongoose';

export type PartnerRole = 'owner' | 'store_manager' | 'picker';
export type PartnerAccountStatus = 'pending' | 'approved' | 'rejected' | 'invited';

export interface IStaffUser extends Document {
  name: string;
  phone: string;
  email?: string;
  firebaseUid?: string;
  role: PartnerRole;
  status: PartnerAccountStatus;
  statusReason?: string;
  franchiseId?: mongoose.Types.ObjectId;
  storeIds: mongoose.Types.ObjectId[];
  applicationDetails?: {
    businessName?: string;
    city?: string;
    address?: string;
    consentGiven?: boolean;
  };
  pinHash?: string;
  isActive: boolean;
  onDuty: boolean;
  shiftStartedAt?: Date;
  pendingOtp?: string;
  pendingOtpExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const staffUserSchema = new Schema<IStaffUser>(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true },
    email: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
    firebaseUid: { type: String, unique: true, sparse: true },
    role: { type: String, enum: ['owner', 'store_manager', 'picker'], required: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'invited'],
      default: 'approved',
      index: true,
    },
    statusReason: { type: String },
    franchiseId: { type: Schema.Types.ObjectId, ref: 'Franchise', index: true },
    storeIds: [{ type: Schema.Types.ObjectId, ref: 'Store' }],
    applicationDetails: {
      businessName: { type: String },
      city: { type: String },
      address: { type: String },
      consentGiven: { type: Boolean },
    },
    pinHash: { type: String },
    isActive: { type: Boolean, default: true },
    onDuty: { type: Boolean, default: false },
    shiftStartedAt: { type: Date },
    pendingOtp: { type: String },
    pendingOtpExpiresAt: { type: Date },
  },
  { timestamps: true }
);

export const StaffUser = mongoose.model<IStaffUser>('StaffUser', staffUserSchema);
