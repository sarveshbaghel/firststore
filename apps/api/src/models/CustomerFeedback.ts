import mongoose, { Schema, Document } from 'mongoose';

export interface ICustomerFeedback extends Document {
  rating: number;
  category: 'delivery' | 'products' | 'pricing' | 'app' | 'other';
  message: string;
  customerId?: mongoose.Types.ObjectId;
  source: string;
  createdAt: Date;
}

const customerFeedbackSchema = new Schema<ICustomerFeedback>(
  {
    rating: { type: Number, required: true, min: 1, max: 5 },
    category: {
      type: String,
      enum: ['delivery', 'products', 'pricing', 'app', 'other'],
      default: 'other',
    },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer' },
    source: { type: String, default: 'web' },
  },
  { timestamps: true }
);

export const CustomerFeedback = mongoose.model<ICustomerFeedback>(
  'CustomerFeedback',
  customerFeedbackSchema
);
