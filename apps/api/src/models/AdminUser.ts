import mongoose, { Schema, Document } from 'mongoose';
import { ADMIN_ROLES, AdminRole } from '@firststore/shared';

export interface IAdminUser extends Document {
  email: string;
  passwordHash: string;
  name: string;
  phone: string;
  role: AdminRole;
  assignedRegions: string[];
  status: 'invited' | 'active' | 'deactivated';
  failedLoginAttempts: number;
  lockUntil?: Date;
  twoStepEnabled: boolean;
  pendingOtp?: string;
  pendingOtpExpiresAt?: Date;
  resetTokenHash?: string;
  resetTokenExpiresAt?: Date;
  mustChangePassword: boolean;
  passwordChangedAt: Date;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const adminUserSchema = new Schema<IAdminUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    role: { type: String, enum: ADMIN_ROLES, required: true },
    assignedRegions: { type: [String], default: [] },
    status: { type: String, enum: ['invited', 'active', 'deactivated'], default: 'invited' },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date },
    twoStepEnabled: { type: Boolean, default: true },
    pendingOtp: { type: String },
    pendingOtpExpiresAt: { type: Date },
    resetTokenHash: { type: String },
    resetTokenExpiresAt: { type: Date },
    mustChangePassword: { type: Boolean, default: true },
    passwordChangedAt: { type: Date, default: Date.now },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

export const AdminUser = mongoose.model<IAdminUser>('AdminUser', adminUserSchema);
