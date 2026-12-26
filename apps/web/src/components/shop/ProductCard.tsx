'use client';
import { apiRequest } from '@/lib/api-client';

import React, { useState } from 'react';
import Link from 'next/link';
import { formatINR } from '@firststore/shared';
import { BellRing, Clock } from 'lucide-react';
import { API_BASE, useCustomer } from '@/lib/shop/customer-context';

export interface CustomerProduct {
  _id: string;
  name: string;
  nameHi?: string;
  brand: string;
  packSize: string;
  mrp: number;
  sellingPrice: number;
  images?: string[];
  maxQuantityPerOrder?: number;
  stockAvailable?: number;
}

export function ProductCard({ product }: { product: CustomerProduct }) {
  const { lang, t, cart, addToCart, updateQty, showToast } = useCustomer();
  const [imgError, setImgError] = useState(false);

  const cartItem = cart.find((c) => c.productId === product._id);
  const qty = cartItem?.qty ?? 0;
  const stock = product.stockAvailable ?? 20;
  const isOutOfStock = stock <= 0;
  const discountPct =
    product.mrp > product.sellingPrice
      ? Math.round(((product.mrp - product.sellingPrice) / product.mrp) * 100)
      : 0;

  async function handleNotifyMe(e: React.MouseEvent) {
    e.preventDefault();
    await apiRequest(`${API_BASE}/customer/notify-me`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: product._id }),
    }).catch(() => {});
    showToast("We'll notify you when back in stock");
  }

  const rawImg = product.images?.[0];
  const imgSrc = rawImg
    ? rawImg.startsWith('/v1/')
      ? `${API_BASE.replace(/\/v1$/, '')}${rawImg}`
      : rawImg
    : undefined;

  return (
    <div
      className={`bg-white border border-[#E5E7EB] rounded-xl p-3 flex flex-col justify-between relative hover:shadow-md transition-shadow ${
        isOutOfStock ? 'opacity-65' : ''
      }`}
    >
      {discountPct > 0 && (
        <span className="absolute top-2.5 left-2.5 z-10 bg-primary text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded">
          {discountPct}% OFF
        </span>
      )}

      <Link href={`/shop/product/${product._id}`} className="block">
        <div className="aspect-square rounded-lg bg-white overflow-hidden mb-2 flex items-center justify-center p-1.5">
          {imgSrc && !imgError ? (
            <img
              src={imgSrc}
              alt={product.name}
              onError={() => setImgError(true)}
              className="w-full h-full object-contain"
              loading="lazy"
            />
          ) : (
            <span className="text-4xl select-none" aria-hidden="true">
              🛒
            </span>
          )}
        </div>

        {/* Blinkit-style delivery time badge */}
        <div className="inline-flex items-center gap-1 rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-bold text-[#374151] uppercase tracking-tight mb-1.5">
          <Clock className="w-2.5 h-2.5 text-primary" />
          <span>12 MINS</span>
        </div>

        <div className="text-[13px] font-semibold text-text-primary line-clamp-2 min-h-[36px] leading-snug">
          {lang === 'hi' && product.nameHi ? product.nameHi : product.name}
        </div>
        <div className="text-xs text-text-secondary mt-1 truncate">{product.packSize}</div>
        {!isOutOfStock && stock < 5 && (
          <div className="text-[11px] font-semibold text-rose-700 mt-1">
            Only {stock} {t.onlyLeft}
          </div>
        )}
      </Link>

      <div className="mt-3 pt-2 flex items-center justify-between gap-2">
        <div>
          <div className="text-sm font-bold text-text-primary leading-tight">
            {formatINR(product.sellingPrice)}
          </div>
          {product.mrp > product.sellingPrice && (
            <div className="text-[11px] text-text-secondary line-through leading-tight">
              {formatINR(product.mrp)}
            </div>
          )}
        </div>

        {isOutOfStock ? (
          <button
            onClick={handleNotifyMe}
            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-border text-text-primary text-[11px] font-semibold flex items-center gap-1 hover:bg-background"
          >
            <BellRing className="w-3 h-3 text-primary" />
            {t.notifyMe}
          </button>
        ) : qty === 0 ? (
          <button
            onClick={() =>
              addToCart({
                productId: product._id,
                name: product.name,
                packSize: product.packSize,
                sellingPrice: product.sellingPrice,
                mrp: product.mrp,
                image: product.images?.[0],
                maxQty: Math.min(product.maxQuantityPerOrder ?? 5, stock),
              })
            }
            className="min-h-[34px] min-w-[66px] px-3.5 py-1 rounded-lg border border-primary bg-[#ECFDF5] text-primary hover:bg-primary hover:text-white text-xs font-extrabold uppercase tracking-wide transition-colors"
          >
            {t.add}
          </button>
        ) : (
          <div className="min-h-[34px] flex items-center gap-1 bg-primary text-white rounded-lg px-1.5 text-xs font-bold">
            <button
              onClick={() => updateQty(product._id, qty - 1)}
              className="w-6 h-7 flex items-center justify-center rounded hover:bg-primary-dark"
              aria-label="Decrease quantity"
            >
              −
            </button>
            <span className="min-w-[18px] text-center">{qty}</span>
            <button
              onClick={() => updateQty(product._id, qty + 1)}
              className="w-6 h-7 flex items-center justify-center rounded hover:bg-primary-dark"
              aria-label="Increase quantity"
            >
              +
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
