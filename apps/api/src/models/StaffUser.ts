import mongoose, { Schema, Document } from 'mongoose';

export type PartnerRole = 'owner' | 'store_manager' | 'picker';

export interface IStaffUser extends Document {
  name: string;
  phone: string;
  role: PartnerRole;
  franchiseId: mongoose.Types.ObjectId;
  storeIds: mongoose.Types.ObjectId[];
  pinHash: string;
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
    role: { type: String, enum: ['owner', 'store_manager', 'picker'], required: true },
    franchiseId: { type: Schema.Types.ObjectId, ref: 'Franchise', required: true, index: true },
    storeIds: [{ type: Schema.Types.ObjectId, ref: 'Store', required: true }],
    pinHash: { type: String, required: true },
    isActive: { type: Boolean, default: true },
    onDuty: { type: Boolean, default: false },
    shiftStartedAt: { type: Date },
    pendingOtp: { type: String },
    pendingOtpExpiresAt: { type: Date },
  },
  { timestamps: true }
);

export const StaffUser = mongoose.model<IStaffUser>('StaffUser', staffUserSchema);
