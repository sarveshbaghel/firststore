import mongoose, { Schema, Document } from 'mongoose';

export interface IInventoryItem extends Document {
  storeId: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  onHand: number;
  reserved: number;
  reorderLevel: number;
  batchNumber?: string;
  expiryDate?: Date;
  isAvailable: boolean;
  lastCountedAt?: Date;
}

const inventoryItemSchema = new Schema<IInventoryItem>(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    onHand: { type: Number, required: true, min: 0, default: 0 },
    reserved: { type: Number, required: true, min: 0, default: 0 },
    reorderLevel: { type: Number, default: 10, min: 0 },
    batchNumber: { type: String },
    expiryDate: { type: Date },
    isAvailable: { type: Boolean, default: true },
    lastCountedAt: { type: Date },
  },
  { timestamps: true }
);

inventoryItemSchema.index({ storeId: 1, productId: 1 }, { unique: true });

export const InventoryItem = mongoose.model<IInventoryItem>('InventoryItem', inventoryItemSchema);
