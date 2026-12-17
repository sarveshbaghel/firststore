import mongoose, { Schema, Document } from 'mongoose';

export interface ICitySetting extends Document {
  city: string;
  region: string;
  minOrderValue: number;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  surgeFee: number;
  defaultGstPercent: number;
  isServiceable: boolean;
}

const citySettingSchema = new Schema<ICitySetting>(
  {
    city: { type: String, required: true, unique: true, trim: true },
    region: { type: String, required: true, trim: true },
    minOrderValue: { type: Number, default: 99 },
    deliveryFee: { type: Number, default: 25 },
    freeDeliveryThreshold: { type: Number, default: 199 },
    surgeFee: { type: Number, default: 0 },
    defaultGstPercent: { type: Number, default: 5 },
    isServiceable: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const CitySetting = mongoose.model<ICitySetting>('CitySetting', citySettingSchema);

export interface IAppConfig extends Document {
  key: string;
  supportPhone: string;
  supportEmail: string;
  minAppVersion: string;
  forceUpdate: boolean;
  termsText: string;
  privacyText: string;
}

const appConfigSchema = new Schema<IAppConfig>(
  {
    key: { type: String, default: 'global', unique: true },
    supportPhone: { type: String, default: '1800-120-4500' },
    supportEmail: { type: String, default: 'support@firststore.in' },
    minAppVersion: { type: String, default: '1.0.0' },
    forceUpdate: { type: Boolean, default: false },
    termsText: { type: String, default: 'FirstStore Terms of Service (India).' },
    privacyText: { type: String, default: 'FirstStore DPDP Act Privacy Policy.' },
  },
  { timestamps: true }
);

export const AppConfig = mongoose.model<IAppConfig>('AppConfig', appConfigSchema);
