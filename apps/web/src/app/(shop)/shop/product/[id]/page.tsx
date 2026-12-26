'use client';
import { apiRequest } from '@/lib/api-client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { formatINR } from '@firststore/shared';
import { ArrowLeft, Share2, Clock } from 'lucide-react';
import { API_BASE, useCustomer } from '@/lib/shop/customer-context';
import { CustomerShell } from '@/components/shop/CustomerShell';
import { CustomerProduct, ProductCard } from '@/components/shop/ProductCard';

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
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    const query = store?.id ? `?storeId=${store.id}` : '';
    apiRequest(`${API_BASE}/customer/products/${id}${query}`)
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
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={() => router.back()}
          className="min-w-[44px] min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-surface border border-border text-sm font-semibold text-text-primary hover:border-primary"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <button
          onClick={() => {
            navigator.clipboard?.writeText(window.location.href);
            showToast('Product link copied');
          }}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-surface border border-border text-text-primary hover:border-primary"
          aria-label="Share product"
        >
          <Share2 className="w-4 h-4" />
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="aspect-square max-h-96 rounded-2xl bg-border/60 animate-pulse" />
          <div className="h-64 rounded-2xl bg-border/60 animate-pulse" />
        </div>
      ) : !product ? (
        <div className="p-8 text-center text-sm text-text-secondary bg-surface rounded-2xl border border-border">
          Product not found.
        </div>
      ) : (
        <div className="space-y-8 pb-20 lg:pb-0">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Image Box */}
            <div className="bg-surface rounded-2xl border border-border p-6 flex items-center justify-center aspect-square max-h-[420px] w-full">
              {product.images?.[0] && !imgError ? (
                <img
                  src={product.images[0]}
                  alt={product.name}
                  onError={() => setImgError(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="text-6xl">🛒</span>
              )}
            </div>

            {/* Info Box */}
            <div className="space-y-4">
              <div className="bg-surface rounded-2xl border border-border p-5 sm:p-6 space-y-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">
                  <Clock className="w-4 h-4" />
                  <span>{store?.etaMins ?? 12} minutes</span>
                </div>
                <div className="text-xs font-medium text-text-secondary">{product.brand}</div>
                <h1 className="text-xl sm:text-2xl font-bold text-text-primary">{product.name}</h1>
                <div className="text-sm text-text-secondary">{product.packSize}</div>

                <div className="pt-3 border-t border-border flex items-center justify-between gap-4">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-2xl font-extrabold text-text-primary">
                      {formatINR(product.sellingPrice)}
                    </span>
                    {product.mrp > product.sellingPrice && (
                      <span className="text-sm text-text-secondary line-through">
                        {formatINR(product.mrp)}
                      </span>
                    )}
                  </div>

                  {/* Desktop Add/Stepper */}
                  <div className="hidden lg:block">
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
                        className="min-h-[44px] px-6 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-bold"
                      >
                        Add to Cart
                      </button>
                    ) : (
                      <div className="min-h-[44px] flex items-center gap-3 bg-primary text-white rounded-xl px-4 py-2 text-sm font-bold">
                        <button onClick={() => updateQty(product._id, -1)} className="px-2">
                          −
                        </button>
                        <span>{qty}</span>
                        <button onClick={() => updateQty(product._id, 1)} className="px-2">
                          +
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-surface rounded-2xl border border-border p-5 space-y-2 text-sm text-text-secondary">
                <h2 className="text-base font-bold text-text-primary">Product Details</h2>
                {product.description && <p>{product.description}</p>}
                {product.ingredients && (
                  <p>
                    <strong className="text-text-primary">Ingredients:</strong> {product.ingredients}
                  </p>
                )}
                {product.storage && (
                  <p>
                    <strong className="text-text-primary">Storage:</strong> {product.storage}
                  </p>
                )}
                {product.manufacturer && (
                  <p>
                    <strong className="text-text-primary">Manufacturer:</strong>{' '}
                    {product.manufacturer}
                  </p>
                )}
                {product.fssaiLicense && (
                  <p>
                    <strong className="text-text-primary">FSSAI Licence:</strong>{' '}
                    {product.fssaiLicense}
                  </p>
                )}
              </div>
            </div>
          </div>

          {similar.length > 0 && (
            <section>
              <h2 className="text-lg sm:text-xl font-bold text-text-primary mb-4">
                Similar Products
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
                {similar.map((s) => (
                  <ProductCard key={s._id} product={s} />
                ))}
              </div>
            </section>
          )}

          {/* Sticky Mobile/Tablet Add to Cart Bar */}
          <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-surface border-t border-border px-4 py-3 flex items-center justify-between gap-4 shadow-lg">
            <div>
              <div className="text-base font-extrabold text-text-primary">
                {formatINR(product.sellingPrice)}
              </div>
              <div className="text-xs text-text-secondary">{product.packSize}</div>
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
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-bold"
              >
                Add to Cart
              </button>
            ) : (
              <div className="min-h-[44px] flex items-center gap-3 bg-primary text-white rounded-xl px-4 text-sm font-bold">
                <button
                  onClick={() => updateQty(product._id, -1)}
                  className="min-w-[32px] min-h-[36px]"
                >
                  −
                </button>
                <span>{qty}</span>
                <button
                  onClick={() => updateQty(product._id, 1)}
                  className="min-w-[32px] min-h-[36px]"
                >
                  +
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </CustomerShell>
  );
}
