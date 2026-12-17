export const ADMIN_ROLES = [
  'super_admin',
  'operations',
  'catalogue',
  'finance',
  'support',
  'franchise_manager',
] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ADMIN_MODULES = [
  'dashboard',
  'franchises',
  'catalogue',
  'pricing_inventory',
  'orders',
  'refunds',
  'riders',
  'payouts',
  'promotions',
  'reports',
  'settings',
] as const;

export type AdminModule = (typeof ADMIN_MODULES)[number];

export type PermissionLevel =
  | 'full'
  | 'view'
  | 'create'
  | 'create_edit'
  | 'approve'
  | 'limited'
  | 'own_region'
  | 'none';

/**
 * RBAC permission matrix aligned with PRD Section 11.1.
 */
export const ROLE_PERMISSIONS: Record<AdminRole, Record<AdminModule, PermissionLevel>> = {
  super_admin: {
    dashboard: 'full',
    franchises: 'full',
    catalogue: 'full',
    pricing_inventory: 'full',
    orders: 'full',
    refunds: 'full',
    riders: 'full',
    payouts: 'full',
    promotions: 'full',
    reports: 'full',
    settings: 'full',
  },
  operations: {
    dashboard: 'full',
    franchises: 'view',
    catalogue: 'view',
    pricing_inventory: 'view',
    orders: 'full',
    refunds: 'approve',
    riders: 'full',
    payouts: 'none',
    promotions: 'create',
    reports: 'full',
    settings: 'none',
  },
  catalogue: {
    dashboard: 'view',
    franchises: 'none',
    catalogue: 'full',
    pricing_inventory: 'full',
    orders: 'none',
    refunds: 'none',
    riders: 'none',
    payouts: 'none',
    promotions: 'none',
    reports: 'limited',
    settings: 'none',
  },
  finance: {
    dashboard: 'view',
    franchises: 'view',
    catalogue: 'view',
    pricing_inventory: 'view',
    orders: 'view',
    refunds: 'approve',
    riders: 'view',
    payouts: 'full',
    promotions: 'view',
    reports: 'full',
    settings: 'none',
  },
  support: {
    dashboard: 'view',
    franchises: 'view',
    catalogue: 'view',
    pricing_inventory: 'none',
    orders: 'full',
    refunds: 'create',
    riders: 'view',
    payouts: 'none',
    promotions: 'none',
    reports: 'limited',
    settings: 'none',
  },
  franchise_manager: {
    dashboard: 'own_region',
    franchises: 'create_edit',
    catalogue: 'view',
    pricing_inventory: 'view',
    orders: 'view',
    refunds: 'none',
    riders: 'view',
    payouts: 'view',
    promotions: 'none',
    reports: 'own_region',
    settings: 'none',
  },
};

export function hasModuleAccess(role: AdminRole, module: AdminModule): boolean {
  return ROLE_PERMISSIONS[role][module] !== 'none';
}

export function canWriteModule(role: AdminRole, module: AdminModule): boolean {
  const level = ROLE_PERMISSIONS[role][module];
  return level === 'full' || level === 'create' || level === 'create_edit' || level === 'approve';
}

export const MODULE_LABELS: Record<AdminModule, string> = {
  dashboard: 'Dashboard',
  franchises: 'Franchises & Stores',
  catalogue: 'Catalogue',
  pricing_inventory: 'Pricing & Inventory',
  orders: 'Orders',
  refunds: 'Refunds & Support',
  riders: 'Riders',
  payouts: 'Payouts & Settlements',
  promotions: 'Promotions',
  reports: 'Reports',
  settings: 'Users, Roles & Settings',
};
