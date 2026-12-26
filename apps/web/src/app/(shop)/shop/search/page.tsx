'use client';
import { apiRequest } from '@/lib/api-client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search as SearchIcon } from 'lucide-react';
import { API_BASE, useCustomer } from '@/lib/shop/customer-context';
import { CustomerShell } from '@/components/shop/CustomerShell';
import { CustomerProduct, ProductCard } from '@/components/shop/ProductCard';

const TRENDING_TERMS = ['Milk', 'Bread', 'Atta', 'Chips', 'Tea', 'Paneer', 'Oil', 'Biscuits'];

function SearchContent() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const { store, t } = useCustomer();
  const [query, setQuery] = useState(initialQ);
  const [results, setResults] = useState<CustomerProduct[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setQuery(initialQ);
  }, [initialQ]);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ search: query.trim() });
        if (store?.id) params.set('storeId', store.id);
        const res = await apiRequest(`${API_BASE}/customer/products?${params.toString()}`);
        const data = await res.json();
        setResults(data.items || []);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, store?.id]);

  return (
    <CustomerShell>
      <div className="space-y-6">
        <div className="relative max-w-2xl">
          <SearchIcon className="w-5 h-5 text-text-secondary absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full min-h-[44px] pl-12 pr-4 py-3 text-base sm:text-sm bg-surface border border-border rounded-xl text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        {query.trim().length < 2 ? (
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-text-secondary mb-3">
              Trending Searches
            </h2>
            <div className="flex flex-wrap gap-2.5">
              {TRENDING_TERMS.map((term) => (
                <button
                  key={term}
                  onClick={() => setQuery(term)}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-surface border border-border text-xs font-semibold text-text-primary hover:border-primary hover:text-primary"
                >
                  {term}
                </button>
              ))}
            </div>
          </div>
        ) : loading ? (
          <div className="text-sm text-text-secondary py-10">Searching...</div>
        ) : results.length === 0 ? (
          <div className="bg-surface rounded-2xl border border-border p-8 sm:p-10 text-center">
            <p className="text-base font-bold text-text-primary">
              No results for &ldquo;{query}&rdquo;
            </p>
            <p className="text-sm text-text-secondary mt-1">
              Try searching for milk, atta, or snacks.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
            {results.map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
        )}
      </div>
    </CustomerShell>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-text-secondary">Loading search...</div>}>
      <SearchContent />
    </Suspense>
  );
}
