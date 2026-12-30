import mongoose, { Schema, Document } from 'mongoose';

export type DeviceSubjectType = 'customer' | 'partner' | 'rider';

export interface IDeviceToken extends Document {
  subjectId: string;
  subjectType: DeviceSubjectType;
  token: string;
  platform: 'android' | 'ios' | 'web';
  updatedAt: Date;
  createdAt: Date;
}

const deviceTokenSchema = new Schema<IDeviceToken>(
  {
    subjectId: { type: String, required: true, index: true },
    subjectType: { type: String, enum: ['customer', 'partner', 'rider'], required: true, index: true },
    token: { type: String, required: true, unique: true },
    platform: { type: String, enum: ['android', 'ios', 'web'], default: 'android' },
  },
  { timestamps: true }
);

deviceTokenSchema.index({ subjectId: 1, subjectType: 1 });

export const DeviceToken = mongoose.model<IDeviceToken>('DeviceToken', deviceTokenSchema);
