'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { formatINR } from '@firststore/shared';
import { ArrowLeft, Share2, Clock } from 'lucide-react';
import { API_BASE, useCustomer } from '@/lib/customer-context';
import { CustomerShell } from '@/components/CustomerShell';
import { CustomerProduct, ProductCard } from '@/components/ProductCard';

interface DetailedProduct extends CustomerProduct {
  description?: string;
  highlights?: string[];
  ingredients?: string;
  storage?: string;
  manufacturer?: string;
  fssaiLicense?: string;
  shelfLifeDays?: number;
  returnPolicy?: string;
}

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { store, cart, addToCart, updateQty, showToast } = useCustomer();

  const [product, setProduct] = useState<DetailedProduct | null>(null);
  const [similar, setSimilar] = useState<CustomerProduct[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const query = store?.id ? `?storeId=${store.id}` : '';
    fetch(`${API_BASE}/customer/products/${id}${query}`)
      .then((r) => r.json())
      .then((d) => {
        setProduct(d.product || null);
        setSimilar(d.similar || []);
      })
      .finally(() => setLoading(false));
  }, [id, store?.id]);

  const cartItem = product ? cart.find((c) => c.productId === product._id) : undefined;
  const qty = cartItem?.qty ?? 0;

  return (
    <CustomerShell>
      <header className="bg-white border-b border-brand-200 p-3 flex items-center justify-between sticky top-0 z-20">
        <button onClick={() => router.back()} className="p-2 rounded-full hover:bg-brand-100">
          <ArrowLeft className="w-5 h-5 text-brand-900" />
        </button>
        <button
          onClick={() => {
            navigator.clipboard?.writeText(window.location.href);
            showToast('Product link copied');
          }}
          className="p-2 rounded-full hover:bg-brand-100"
        >
          <Share2 className="w-5 h-5 text-brand-700" />
        </button>
      </header>

      {loading ? (
        <div className="p-4 space-y-4">
          <div className="h-64 rounded-2xl bg-brand-200 animate-pulse" />
        </div>
      ) : !product ? (
        <div className="p-8 text-center text-sm text-brand-500">Product not found.</div>
      ) : (
        <div className="p-4 space-y-5">
          <div className="bg-white rounded-2xl border border-brand-200 p-4 flex items-center justify-center aspect-square max-h-72 mx-auto">
            {product.images?.[0] && (
              <img src={product.images[0]} alt={product.name} className="h-full object-contain" />
            )}
          </div>

          <div className="bg-white rounded-2xl border border-brand-200 p-4 space-y-2">
            <div className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600">
              <Clock className="w-3.5 h-3.5" />
              {store?.etaMins ?? 12} minutes
            </div>
            <div className="text-xs text-brand-500">{product.brand}</div>
            <h1 className="text-lg font-bold text-brand-900">{product.name}</h1>
            <div className="text-xs text-brand-600">{product.packSize}</div>

            <div className="pt-2 flex items-center justify-between">
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold text-brand-900">
                  {formatINR(product.sellingPrice)}
                </span>
                {product.mrp > product.sellingPrice && (
                  <span className="text-sm text-brand-400 line-through">
                    {formatINR(product.mrp)}
                  </span>
                )}
              </div>

              {qty === 0 ? (
                <button
                  onClick={() =>
                    addToCart({
                      productId: product._id,
                      name: product.name,
                      packSize: product.packSize,
                      sellingPrice: product.sellingPrice,
                      mrp: product.mrp,
                      image: product.images?.[0],
                    })
                  }
                  className="px-6 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-bold"
                >
                  Add to Cart
                </button>
              ) : (
                <div className="flex items-center gap-3 bg-brand-600 text-white rounded-xl px-4 py-2 text-sm font-bold">
                  <button onClick={() => updateQty(product._id, -1)}>−</button>
                  <span>{qty}</span>
                  <button onClick={() => updateQty(product._id, 1)}>+</button>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-brand-200 p-4 space-y-2 text-xs text-brand-700">
            <h2 className="text-sm font-bold text-brand-900">Product Details</h2>
            {product.description && <p>{product.description}</p>}
            {product.ingredients && <p><strong>Ingredients:</strong> {product.ingredients}</p>}
            {product.storage && <p><strong>Storage:</strong> {product.storage}</p>}
            {product.manufacturer && <p><strong>Manufacturer:</strong> {product.manufacturer}</p>}
            {product.fssaiLicense && <p><strong>FSSAI Licence:</strong> {product.fssaiLicense}</p>}
          </div>

          {similar.length > 0 && (
            <section>
              <h2 className="text-sm font-bold text-brand-900 mb-3">Similar Products</h2>
              <div className="flex gap-3 overflow-x-auto pb-2">
                {similar.map((s) => (
                  <div key={s._id} className="w-36 shrink-0">
                    <ProductCard product={s} />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </CustomerShell>
  );
}
