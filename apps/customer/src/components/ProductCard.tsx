'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { formatINR } from '@firststore/shared';
import { BellRing } from 'lucide-react';
import { API_BASE, useCustomer } from '@/lib/customer-context';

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
    await fetch(`${API_BASE}/customer/notify-me`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: product._id }),
    }).catch(() => {});
    showToast("We'll notify you when back in stock");
  }

  return (
    <div
      className={`bg-surface border border-border rounded-2xl p-3.5 flex flex-col justify-between relative hover:shadow-md transition-shadow ${
        isOutOfStock ? 'opacity-65' : ''
      }`}
    >
      {discountPct > 0 && (
        <span className="absolute top-2.5 left-2.5 z-10 bg-accent text-text-primary text-[11px] font-bold px-2 py-0.5 rounded-md shadow-sm">
          {discountPct}% OFF
        </span>
      )}

      <Link href={`/product/${product._id}`} className="block">
        <div className="aspect-square rounded-xl bg-background overflow-hidden mb-3 flex items-center justify-center border border-border/60">
          {product.images?.[0] && !imgError ? (
            <img
              src={product.images[0]}
              alt={product.name}
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <span className="text-4xl select-none" aria-hidden="true">
              🛒
            </span>
          )}
        </div>
        <div className="text-xs font-medium text-text-secondary truncate">{product.brand}</div>
        <div className="text-sm font-semibold text-text-primary line-clamp-2 min-h-[40px] mt-0.5">
          {lang === 'hi' && product.nameHi ? product.nameHi : product.name}
        </div>
        <div className="text-xs text-text-secondary mt-1">{product.packSize}</div>
        {!isOutOfStock && stock < 5 && (
          <div className="text-[11px] font-semibold text-rose-700 mt-1">
            Only {stock} {t.onlyLeft}
          </div>
        )}
      </Link>

      <div className="mt-3 pt-2 border-t border-border/60 flex items-center justify-between gap-2">
        <div>
          <div className="text-base font-bold text-text-primary">
            {formatINR(product.sellingPrice)}
          </div>
          {product.mrp > product.sellingPrice && (
            <div className="text-xs text-text-secondary line-through">
              {formatINR(product.mrp)}
            </div>
          )}
        </div>

        {isOutOfStock ? (
          <button
            onClick={handleNotifyMe}
            className="min-h-[44px] px-3 py-2 rounded-lg border border-border text-text-primary text-xs font-semibold flex items-center gap-1 hover:bg-background"
          >
            <BellRing className="w-3.5 h-3.5 text-primary" />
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
            className="min-h-[44px] min-w-[68px] px-4 py-2 rounded-lg border-2 border-primary text-primary hover:bg-primary hover:text-white text-xs font-bold transition-colors"
          >
            {t.add}
          </button>
        ) : (
          <div className="min-h-[44px] flex items-center gap-1 bg-primary text-white rounded-lg px-1.5 text-xs font-bold">
            <button
              onClick={() => updateQty(product._id, -1)}
              className="min-w-[32px] min-h-[36px] flex items-center justify-center hover:opacity-80"
              aria-label="Decrease quantity"
            >
              −
            </button>
            <span className="px-1">{qty}</span>
            <button
              onClick={() => updateQty(product._id, 1)}
              className="min-w-[32px] min-h-[36px] flex items-center justify-center hover:opacity-80"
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
