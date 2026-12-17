import mongoose, { Schema, Document } from 'mongoose';

export interface IPriceRule extends Document {
  productId: mongoose.Types.ObjectId;
  city: string;
  storeId?: mongoose.Types.ObjectId;
  citySellingPrice: number;
  overridePrice?: number;
  allowedBandPercent: number;
  effectiveFrom: Date;
  effectiveTo?: Date;
  status: 'scheduled' | 'active' | 'cancelled' | 'expired';
  createdBy: string;
  createdAt: Date;
}

const priceRuleSchema = new Schema<IPriceRule>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    city: { type: String, required: true, trim: true, index: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', index: true },
    citySellingPrice: { type: Number, required: true, min: 0.01 },
    overridePrice: { type: Number, min: 0.01 },
    allowedBandPercent: { type: Number, default: 10, min: 0, max: 50 },
    effectiveFrom: { type: Date, default: Date.now },
    effectiveTo: { type: Date },
    status: {
      type: String,
      enum: ['scheduled', 'active', 'cancelled', 'expired'],
      default: 'active',
    },
    createdBy: { type: String, required: true },
  },
  { timestamps: true }
);

export const PriceRule = mongoose.model<IPriceRule>('PriceRule', priceRuleSchema);
