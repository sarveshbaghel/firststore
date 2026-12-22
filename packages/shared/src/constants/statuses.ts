export const FRANCHISE_STATUSES = [
  'lead',
  'application_submitted',
  'kyc_in_review',
  'kyc_rejected',
  'agreement_pending',
  'active',
  'suspended',
  'terminated',
] as const;

export type FranchiseStatus = (typeof FRANCHISE_STATUSES)[number];

export const ALLOWED_FRANCHISE_TRANSITIONS: Record<FranchiseStatus, FranchiseStatus[]> = {
  lead: ['application_submitted'],
  application_submitted: ['kyc_in_review'],
  kyc_in_review: ['kyc_rejected', 'agreement_pending'],
  kyc_rejected: ['application_submitted'],
  agreement_pending: ['active'],
  active: ['suspended', 'terminated'],
  suspended: ['active', 'terminated'],
  terminated: [],
};

export const STORE_STATUSES = [
  'draft',
  'pending_go_live',
  'open',
  'closed',
  'busy',
  'suspended',
] as const;

export type StoreStatus = (typeof STORE_STATUSES)[number];

export const PRODUCT_STATUSES = ['draft', 'active', 'inactive', 'archived'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const ORDER_STATUSES = [
  'placed',
  'accepted_by_store',
  'packing',
  'packed',
  'rider_assigned',
  'picked_up',
  'out_for_delivery',
  'delivered',
  'cancelled_by_customer',
  'cancelled_by_store',
  'cancelled_by_admin',
  'delivery_failed',
  'returned',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  placed: ['accepted_by_store', 'cancelled_by_customer', 'cancelled_by_store', 'cancelled_by_admin'],
  accepted_by_store: ['packing', 'cancelled_by_customer', 'cancelled_by_store', 'cancelled_by_admin'],
  packing: ['packed', 'cancelled_by_customer', 'cancelled_by_store', 'cancelled_by_admin'],
  packed: ['rider_assigned', 'cancelled_by_admin'],
  rider_assigned: ['picked_up', 'cancelled_by_admin'],
  picked_up: ['out_for_delivery', 'cancelled_by_admin'],
  out_for_delivery: ['delivered', 'delivery_failed', 'cancelled_by_admin'],
  delivered: ['returned'],
  cancelled_by_customer: [],
  cancelled_by_store: [],
  cancelled_by_admin: [],
  delivery_failed: ['returned'],
  returned: [],
};

export const REFUND_STATUSES = ['requested', 'approved', 'processed', 'failed', 'rejected'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export const SETTLEMENT_STATUSES = ['draft', 'approved', 'released', 'failed', 'on_hold'] as const;
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number];

export const RIDER_STATUSES = [
  'pending_kyc',
  'under_review',
  'applied',
  'approved',
  'active',
  'rejected',
  'blocked',
  'left',
] as const;
export type RiderStatus = (typeof RIDER_STATUSES)[number];

export const TICKET_STATUSES = ['open', 'in_progress', 'waiting_on_customer', 'resolved', 'closed'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export function canOrderTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return ALLOWED_ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export const GST_SLABS = [0, 5, 12, 18, 28] as const;

export function canTransition<T extends string>(
  transitions: Record<T, T[]>,
  from: T,
  to: T
): boolean {
  return transitions[from]?.includes(to) ?? false;
}
