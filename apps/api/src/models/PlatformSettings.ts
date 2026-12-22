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
  legalEntityName?: string;
  grievanceOfficer?: {
    name: string;
    email: string;
    phone: string;
    designation: string;
  };
  rider: {
    codLimit: number;
    codWarnPercent: number;
    offerTtlSeconds: number;
    offerRadiusKm: number;
    offerRetryRadiusKm: number;
    maxOfferRounds: number;
    geofenceMeters: number;
    locationStaleSeconds: number;
    payout: {
      base: number;
      perKm: number;
      tipPassThrough: boolean;
    };
    incentives: { title: string; minDeliveries: number; bonus: number }[];
  };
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
    legalEntityName: { type: String, default: 'FirstStore Quick Commerce Pvt. Ltd.' },
    grievanceOfficer: {
      name: { type: String, default: 'Grievance Redressal Officer' },
      email: { type: String, default: 'grievance@firststore.in' },
      phone: { type: String, default: '1800-120-4500' },
      designation: { type: String, default: 'Nodal Grievance Officer (DPDP & Consumer Protection)' },
    },
    rider: {
      codLimit: { type: Number, default: 2000 },
      codWarnPercent: { type: Number, default: 80 },
      offerTtlSeconds: { type: Number, default: 20 },
      offerRadiusKm: { type: Number, default: 3 },
      offerRetryRadiusKm: { type: Number, default: 5 },
      maxOfferRounds: { type: Number, default: 3 },
      geofenceMeters: { type: Number, default: 100 },
      locationStaleSeconds: { type: Number, default: 60 },
      payout: {
        base: { type: Number, default: 25 },
        perKm: { type: Number, default: 8 },
        tipPassThrough: { type: Boolean, default: true },
      },
      incentives: {
        type: [
          {
            title: { type: String, required: true },
            minDeliveries: { type: Number, required: true },
            bonus: { type: Number, required: true },
          },
        ],
        default: [
          { title: 'Peak Hour Sprint (10 deliveries)', minDeliveries: 10, bonus: 150 },
          { title: 'Daily Champion (20 deliveries)', minDeliveries: 20, bonus: 350 },
        ],
      },
    },
  },
  { timestamps: true }
);

export const AppConfig = mongoose.model<IAppConfig>('AppConfig', appConfigSchema);
