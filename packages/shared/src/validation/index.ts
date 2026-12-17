import { z } from 'zod';

/**
 * Validation rules and messages aligned with PRD Sections 11.3 and 16.8.
 */
export const phoneSchema = z
  .string()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');

export const emailSchema = z.string().email('Enter a valid email');

export const panSchema = z
  .string()
  .toUpperCase()
  .regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'Enter a valid PAN, for example ABCDE1234F');

export const gstSchema = z
  .string()
  .toUpperCase()
  .regex(
    /^(0[1-9]|[1-2]\d|3[0-7])[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
    'Enter a valid 15-character GSTIN'
  );

export const ifscSchema = z
  .string()
  .toUpperCase()
  .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code');

export const adminPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .regex(/[a-z]/, 'Password must include a lowercase letter')
  .regex(/[A-Z]/, 'Password must include an uppercase letter')
  .regex(/\d/, 'Password must include a number')
  .regex(/[^A-Za-z0-9]/, 'Password must include a symbol');

export const couponCodeSchema = z
  .string()
  .toUpperCase()
  .regex(/^[A-Z0-9]{4,20}$/, 'Coupon code must be 4–20 letters and digits');

export const deliveryRadiusSchema = z
  .number()
  .min(1, 'Delivery radius must be between 1 and 6 km')
  .max(6, 'Delivery radius must be between 1 and 6 km');

export const mandatoryReasonSchema = z
  .string()
  .trim()
  .min(3, 'A reason of at least 3 characters is required')
  .max(500);
