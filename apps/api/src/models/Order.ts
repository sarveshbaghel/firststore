import mongoose, { Schema, Document } from 'mongoose';
import { ORDER_STATUSES, OrderStatus } from '@firststore/shared';

export interface IOrderItem {
  productId: mongoose.Types.ObjectId;
  sku: string;
  name: string;
  packSize: string;
  qty: number;
  mrp: number;
  unitPrice: number;
  gstPercent: number;
  status: 'pending' | 'picked' | 'replaced' | 'removed';
}

export interface IOrderTimeline {
  status: OrderStatus | 'arrived_store' | 'arrived_customer';
  actor: string;
  actorId?: string;
  reason?: string;
  meta?: Record<string, unknown>;
  at: Date;
}

export interface IOrder extends Document {
  orderNumber: string;
  customerId?: mongoose.Types.ObjectId;
  customerName: string;
  customerPhone: string;
  storeId: mongoose.Types.ObjectId;
  riderId?: mongoose.Types.ObjectId;
  riderSnapshot?: {
    name: string;
    phone: string;
    vehicleNumber?: string;
  };
  deliveryAddress: {
    house: string;
    street?: string;
    landmark?: string;
    city: string;
    lat: number;
    lng: number;
  };
  items: IOrderItem[];
  bill: {
    itemTotal: number;
    discount: number;
    couponDiscount: number;
    deliveryFee: number;
    handlingFee: number;
    surgeFee: number;
    gstTotal: number;
    tip: number;
    walletUsed: number;
    grandTotal: number;
  };
  couponCode?: string;
  instructions?: string;
  leaveAtDoor: boolean;
  paymentMode: 'upi' | 'card' | 'netbanking' | 'wallet' | 'cod';
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  paymentOrderId?: string;
  paymentId?: string;
  status: OrderStatus;
  handoverCode: string;
  deliveryOtp: string;
  handoverAttempts: number;
  deliveryOtpAttempts: number;
  arrivedStoreAt?: Date;
  arrivedCustomerAt?: Date;
  geofenceOverride?: {
    used: boolean;
    reason?: string;
    distance?: number;
  };
  codCollected?: number;
  deliveryFailure?: {
    reason: 'customer_unreachable' | 'wrong_address' | 'customer_refused' | 'damaged_in_transit';
    note?: string;
    at: Date;
  };
  dispatchFailed?: boolean;
  dispatchRounds?: number;
  scheduledSlot?: { date: string; window: string };
  etaAt: Date;
  deliveredAt?: Date;
  rating?: {
    deliveryStars: number;
    itemStars: number;
    tags: string[];
    comment?: string;
    ratedAt: Date;
  };
  timeline: IOrderTimeline[];
  notes: { author: string; text: string; at: Date }[];
  idempotencyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', index: true },
    customerName: { type: String, required: true },
    customerPhone: { type: String, required: true, index: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    riderId: { type: Schema.Types.ObjectId, ref: 'Rider', index: true },
    riderSnapshot: {
      name: String,
      phone: String,
      vehicleNumber: String,
    },
    deliveryAddress: {
      house: { type: String, required: true },
      street: String,
      landmark: String,
      city: { type: String, required: true },
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    items: [
      {
        productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        sku: { type: String, required: true },
        name: { type: String, required: true },
        packSize: { type: String, required: true },
        qty: { type: Number, required: true, min: 1 },
        mrp: { type: Number, required: true },
        unitPrice: { type: Number, required: true },
        gstPercent: { type: Number, required: true },
        status: { type: String, enum: ['pending', 'picked', 'replaced', 'removed'], default: 'pending' },
      },
    ],
    bill: {
      itemTotal: { type: Number, required: true },
      discount: { type: Number, default: 0 },
      couponDiscount: { type: Number, default: 0 },
      deliveryFee: { type: Number, default: 0 },
      handlingFee: { type: Number, default: 5 },
      surgeFee: { type: Number, default: 0 },
      gstTotal: { type: Number, default: 0 },
      tip: { type: Number, default: 0 },
      walletUsed: { type: Number, default: 0 },
      grandTotal: { type: Number, required: true },
    },
    couponCode: { type: String },
    instructions: { type: String },
    leaveAtDoor: { type: Boolean, default: false },
    paymentMode: { type: String, enum: ['upi', 'card', 'netbanking', 'wallet', 'cod'], required: true },
    paymentStatus: { type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
    paymentOrderId: { type: String, index: true },
    paymentId: { type: String },
    status: { type: String, enum: ORDER_STATUSES, default: 'placed', index: true },
    handoverCode: { type: String, required: true },
    deliveryOtp: { type: String, required: true },
    handoverAttempts: { type: Number, default: 0 },
    deliveryOtpAttempts: { type: Number, default: 0 },
    arrivedStoreAt: { type: Date },
    arrivedCustomerAt: { type: Date },
    geofenceOverride: {
      used: { type: Boolean, default: false },
      reason: String,
      distance: Number,
    },
    codCollected: { type: Number },
    deliveryFailure: {
      reason: {
        type: String,
        enum: ['customer_unreachable', 'wrong_address', 'customer_refused', 'damaged_in_transit'],
      },
      note: String,
      at: Date,
    },
    dispatchFailed: { type: Boolean, default: false },
    dispatchRounds: { type: Number, default: 0 },
    scheduledSlot: {
      date: String,
      window: String,
    },
    etaAt: { type: Date, required: true },
    deliveredAt: { type: Date },
    rating: {
      deliveryStars: Number,
      itemStars: Number,
      tags: [String],
      comment: String,
      ratedAt: Date,
    },
    timeline: [
      {
        status: { type: String, enum: [...ORDER_STATUSES, 'arrived_store', 'arrived_customer'], required: true },
        actor: { type: String, required: true },
        actorId: String,
        reason: String,
        meta: { type: Schema.Types.Mixed },
        at: { type: Date, default: Date.now },
      },
    ],
    notes: [
      {
        author: { type: String, required: true },
        text: { type: String, required: true },
        at: { type: Date, default: Date.now },
      },
    ],
    idempotencyKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true }
);

orderSchema.index({ createdAt: -1 });

export const Order = mongoose.model<IOrder>('Order', orderSchema);
