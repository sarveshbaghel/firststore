import mongoose, { Schema, Document } from 'mongoose';
import { GST_SLABS, PRODUCT_STATUSES, ProductStatus } from '@firststore/shared';

export interface ICategory extends Document {
  name: string;
  nameHi: string;
  slug: string;
  parentId?: mongoose.Types.ObjectId;
  level: 1 | 2 | 3;
  iconUrl?: string;
  bannerUrl?: string;
  sortOrder: number;
  isActive: boolean;
}

const categorySchema = new Schema<ICategory>(
  {
    name: { type: String, required: true, trim: true },
    nameHi: { type: String, default: '', trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    parentId: { type: Schema.Types.ObjectId, ref: 'Category', index: true },
    level: { type: Number, enum: [1, 2, 3], required: true },
    iconUrl: { type: String },
    bannerUrl: { type: String },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Category = mongoose.model<ICategory>('Category', categorySchema);

export interface IProduct extends Document {
  sku: string;
  barcode?: string;
  name: string;
  nameHi: string;
  brand: string;
  description?: string;
  highlights?: string[];
  ingredients?: string;
  storage?: string;
  manufacturer?: string;
  fssaiLicense?: string;
  categoryId: mongoose.Types.ObjectId;
  tags: string[];
  packSize: string;
  unit: string;
  mrp: number;
  sellingPrice: number;
  lowestPrice30d?: number;
  gstPercent: (typeof GST_SLABS)[number];
  hsnCode?: string;
  images: string[];
  variants: {
    sku: string;
    packSize: string;
    mrp: number;
    sellingPrice: number;
    image?: string;
  }[];
  isFood: boolean;
  vegFlag?: 'veg' | 'non_veg' | 'egg';
  shelfLifeDays?: number;
  returnPolicy: 'returnable' | 'replace_only' | 'non_returnable';
  maxQuantityPerOrder: number;
  status: ProductStatus;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<IProduct>(
  {
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    barcode: { type: String, unique: true, sparse: true, trim: true },
    name: { type: String, required: true, trim: true, index: 'text' },
    nameHi: { type: String, default: '', trim: true },
    brand: { type: String, required: true, trim: true, index: true },
    description: { type: String },
    highlights: { type: [String], default: [] },
    ingredients: { type: String },
    storage: { type: String },
    manufacturer: { type: String },
    fssaiLicense: { type: String },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    tags: { type: [String], default: [] },
    packSize: { type: String, required: true, trim: true },
    unit: { type: String, required: true, trim: true },
    mrp: { type: Number, required: true, min: 0.01 },
    sellingPrice: { type: Number, required: true, min: 0.01 },
    lowestPrice30d: { type: Number, min: 0.01 },
    gstPercent: { type: Number, enum: GST_SLABS, required: true },
    hsnCode: { type: String, trim: true },
    images: { type: [String], default: [] },
    variants: [
      {
        sku: String,
        packSize: String,
        mrp: Number,
        sellingPrice: Number,
        image: String,
      },
    ],
    isFood: { type: Boolean, default: false },
    vegFlag: { type: String, enum: ['veg', 'non_veg', 'egg'] },
    shelfLifeDays: { type: Number },
    returnPolicy: {
      type: String,
      enum: ['returnable', 'replace_only', 'non_returnable'],
      default: 'replace_only',
    },
    maxQuantityPerOrder: { type: Number, default: 5 },
    status: { type: String, enum: PRODUCT_STATUSES, default: 'draft', index: true },
    version: { type: Number, default: 1 },
  },
  { timestamps: true }
);

export const Product = mongoose.model<IProduct>('Product', productSchema);
