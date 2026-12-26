'use client';
import { apiRequest } from '@/lib/api-client';

import React, { useEffect, useState, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { SlidersHorizontal } from 'lucide-react';
import { API_BASE, useCustomer } from '@/lib/shop/customer-context';
import { CustomerShell } from '@/components/shop/CustomerShell';
import { CustomerProduct, ProductCard } from '@/components/shop/ProductCard';

interface CategoryItem {
  _id: string;
  name: string;
  nameHi?: string;
}

function CategoriesContent() {
  const searchParams = useSearchParams();
  const initialCatId = searchParams.get('id') || '';
  const { lang, store } = useCustomer();

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [selectedCat, setSelectedCat] = useState(initialCatId);
  const [products, setProducts] = useState<CustomerProduct[]>([]);
  const [sort, setSort] = useState('relevance');
  const [vegOnly, setVegOnly] = useState(false);
  const [inOffer, setInOffer] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [catError, setCatError] = useState<string | null>(null);

  const loadCategories = useCallback(() => {
    setCatError(null);
    apiRequest(`${API_BASE}/catalogue/categories`)
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load categories');
        return r.json();
      })
      .then((d) => {
        const cats = (d.items || []).filter((c: CategoryItem & { isActive: boolean }) => c.isActive);
        setCategories(cats);
        if (!selectedCat && cats.length > 0) {
          setSelectedCat(cats[0]._id);
        }
      })
      .catch(() => {
        setCatError('Unable to reach backend API (port 5000).');
        setLoading(false);
      });
  }, [selectedCat]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const loadProducts = useCallback(
    async (pageNum: number, append: boolean) => {
      if (!selectedCat) return;
      setLoading(true);
      try {
        const params = new URLSearchParams({
          categoryId: selectedCat,
          sort,
          page: String(pageNum),
        });
        if (store?.id) params.set('storeId', store.id);
        if (vegOnly) params.set('vegOnly', 'true');
        if (inOffer) params.set('inOffer', 'true');

        const res = await apiRequest(`${API_BASE}/customer/products?${params.toString()}`);
        const data = await res.json();
        setProducts((prev) => (append ? [...prev, ...(data.items || [])] : data.items || []));
        setHasMore(Boolean(data.hasMore));
      } finally {
        setLoading(false);
      }
    },
    [selectedCat, sort, vegOnly, inOffer, store?.id]
  );

  useEffect(() => {
    setPage(1);
    loadProducts(1, false);
  }, [loadProducts]);

  return (
    <CustomerShell>
      {/* Mobile/Tablet horizontal category strip */}
      <div className="lg:hidden mb-4 flex gap-2 overflow-x-auto pb-2">
        {categories.map((c) => (
          <button
            key={c._id}
            onClick={() => setSelectedCat(c._id)}
            className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap border shrink-0 transition-colors ${
              selectedCat === c._id
                ? 'bg-primary text-white border-primary'
                : 'bg-surface border-border text-text-primary'
            }`}
          >
            {lang === 'hi' && c.nameHi ? c.nameHi : c.name}
          </button>
        ))}
      </div>

      <div className="bg-surface rounded-2xl border border-border overflow-hidden flex flex-col lg:flex-row min-h-[600px]">
        {/* Desktop Left Category Rail */}
        <aside className="hidden lg:block w-56 xl:w-64 border-r border-border shrink-0 bg-surface">
          <div className="px-4 py-3.5 border-b border-border font-bold text-sm text-text-primary">
            All Categories
          </div>
          <div className="divide-y divide-border/50">
            {categories.map((c) => (
              <button
                key={c._id}
                onClick={() => setSelectedCat(c._id)}
                className={`w-full text-left px-4 py-3 text-sm font-medium border-l-4 transition-colors ${
                  selectedCat === c._id
                    ? 'border-primary bg-brand-50 text-primary font-bold'
                    : 'border-transparent text-text-primary hover:bg-background'
                }`}
              >
                {lang === 'hi' && c.nameHi ? c.nameHi : c.name}
              </button>
            ))}
          </div>
        </aside>

        {/* Right Product Grid */}
        <div className="flex-1 p-4 sm:p-6 bg-background/40">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setVegOnly((v) => !v)}
                className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold border ${
                  vegOnly
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface border-border text-text-primary'
                }`}
              >
                Veg Only
              </button>
              <button
                onClick={() => setInOffer((v) => !v)}
                className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold border ${
                  inOffer
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface border-border text-text-primary'
                }`}
              >
                In Offer
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <SlidersHorizontal className="w-4 h-4 text-primary" />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="min-h-[44px] border border-border rounded-lg px-3 py-2 bg-surface text-text-primary text-base sm:text-xs font-medium"
              >
                <option value="relevance">Relevance</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </div>
          </div>

          {catError ? (
            <div className="p-6 sm:p-8 text-center bg-surface rounded-2xl border border-rose-200 space-y-3">
              <p className="text-sm text-rose-700 font-medium">{catError}</p>
              <button
                onClick={loadCategories}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-primary text-white text-xs font-bold"
              >
                Retry
              </button>
            </div>
          ) : loading && products.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <div key={i} className="h-60 rounded-2xl bg-border/60 animate-pulse" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="p-10 text-center text-sm text-text-secondary bg-surface rounded-2xl border border-border">
              No products match these filters.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {products.map((p) => (
                  <ProductCard key={p._id} product={p} />
                ))}
              </div>
              {hasMore && (
                <button
                  onClick={() => {
                    const next = page + 1;
                    setPage(next);
                    loadProducts(next, true);
                  }}
                  className="mt-6 w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl border border-border text-text-primary text-xs font-bold bg-surface hover:border-primary"
                >
                  Load More
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </CustomerShell>
  );
}

export default function CategoriesPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-text-secondary">Loading categories...</div>}>
      <CategoriesContent />
    </Suspense>
  );
}
