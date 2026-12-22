import mongoose, { Schema, Document } from 'mongoose';

export interface IProductReview extends Document {
  productId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  customerName: string;
  rating: number;
  comment?: string;
  createdAt: Date;
}

const productReviewSchema = new Schema<IProductReview>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    customerName: { type: String, required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, maxlength: 500 },
  },
  { timestamps: true }
);

productReviewSchema.index({ productId: 1, customerId: 1 }, { unique: true });

export const ProductReview = mongoose.model<IProductReview>('ProductReview', productReviewSchema);
