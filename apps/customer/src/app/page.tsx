'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { MapPin, ArrowRight } from 'lucide-react';
import { API_BASE, useCustomer } from '@/lib/customer-context';
import { CustomerShell } from '@/components/CustomerShell';
import { CustomerProduct, ProductCard } from '@/components/ProductCard';

interface CategoryItem {
  _id: string;
  name: string;
  nameHi?: string;
  slug: string;
}

interface BannerItem {
  _id: string;
  title: string;
  linkTarget: string;
}

const CATEGORY_VISUALS: Record<string, { bg: string; emoji: string }> = {
  'dairy-bread-eggs': { bg: '#FEF3C7', emoji: '🥛' },
  'fruits-vegetables': { bg: '#ECFDF5', emoji: '🥦' },
  'atta-rice-dal': { bg: '#FFF7ED', emoji: '🌾' },
  'oil-ghee-masala': { bg: '#FEF9C3', emoji: '🫙' },
  'snacks-munchies': { bg: '#FCE7F3', emoji: '🥨' },
  'beverages-tea-coffee': { bg: '#EFF6FF', emoji: '☕' },
  'bakery-biscuits': { bg: '#F3E8FF', emoji: '🥐' },
  'instant-frozen': { bg: '#ECFEFF', emoji: '🍜' },
  'personal-care': { bg: '#F5F3FF', emoji: '🧴' },
  'home-cleaning': { bg: '#F0FDF4', emoji: '🧹' },
  'baby-care': { bg: '#FEF2F2', emoji: '🍼' },
  'pet-care-misc': { bg: '#F1F5F9', emoji: '🐾' },
};

const FALLBACK_PASTELS = [
  '#ECFDF5',
  '#FEF3C7',
  '#EFF6FF',
  '#FCE7F3',
  '#F3E8FF',
  '#FFF7ED',
  '#ECFEFF',
  '#F0FDF4',
];

export default function CustomerHomePage() {
  const { lang, t, store, serviceable, showToast } = useCustomer();
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [trending, setTrending] = useState<CustomerProduct[]>([]);
  const [deals, setDeals] = useState<CustomerProduct[]>([]);
  const [essentials, setEssentials] = useState<CustomerProduct[]>([]);
  const [bannerIdx, setBannerIdx] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const query = store?.id ? `?storeId=${store.id}` : '';
    setLoading(true);
    fetch(`${API_BASE}/customer/home${query}`)
      .then((r) => r.json())
      .then((d) => {
        setBanners(d.banners || []);
        setCategories(d.categories || []);
        setTrending(d.rails?.trending || []);
        setDeals(d.rails?.deals || []);
        setEssentials(d.rails?.essentials || []);
      })
      .finally(() => setLoading(false));
  }, [store?.id]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const id = setInterval(() => setBannerIdx((i) => (i + 1) % banners.length), 4000);
    return () => clearInterval(id);
  }, [banners.length]);

  const activeBanner = banners[bannerIdx];

  return (
    <CustomerShell>
      {!serviceable ? (
        <div className="max-w-lg mx-auto my-16 p-10 bg-surface rounded-2xl border border-border text-center shadow-sm">
          <MapPin className="w-12 h-12 text-primary mx-auto mb-4" />
          <h2 className="text-xl font-bold text-text-primary">{t.notServiceableTitle}</h2>
          <p className="text-sm text-text-secondary mt-2 mb-6">{t.notServiceableBody}</p>
          <button
            onClick={() => showToast("Thanks! We'll notify you when we launch here.")}
            className="px-6 py-3 rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-bold"
          >
            {t.notifyMe}
          </button>
        </div>
      ) : loading ? (
        <div className="space-y-8">
          <div className="h-[340px] rounded-3xl bg-border/60 animate-pulse" />
          <div className="grid grid-cols-8 xl:grid-cols-10 gap-4">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="h-32 rounded-2xl bg-border/60 animate-pulse" />
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-10">
          {/* Desktop Hero Banner (340px tall, strong gradient, accent CTA on left, visual on right) */}
          <section
            style={{
              background: 'linear-gradient(135deg, #165B39 0%, #1F7A4D 60%, #2C9662 100%)',
            }}
            className="rounded-3xl min-h-[340px] px-12 py-10 text-white shadow-md flex items-center justify-between gap-10 relative overflow-hidden"
          >
            <div className="max-w-xl space-y-4 z-10">
              <span className="inline-block px-3 py-1 rounded-full bg-white/15 text-white text-xs font-bold uppercase tracking-wider">
                FirstStore Special · {store?.etaMins ?? 12} Min Delivery
              </span>
              <h1 className="text-4xl font-extrabold leading-tight text-white">
                {activeBanner?.title || 'Fresh Groceries & Daily Essentials in 12 Minutes'}
              </h1>
              <p className="text-base text-emerald-50">
                Delivered straight from your neighbourhood FirstStore partner at fair everyday prices.
              </p>
              <div className="pt-2 flex items-center gap-4">
                <Link
                  href={
                    activeBanner
                      ? `/categories?slug=${activeBanner.linkTarget}`
                      : '/categories'
                  }
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-accent hover:bg-amber-400 text-text-primary font-extrabold text-sm shadow-md transition-colors"
                >
                  <span>Shop Now</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
              {banners.length > 1 && (
                <div className="flex gap-2 pt-3">
                  {banners.map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => setBannerIdx(idx)}
                      aria-label={`Banner ${idx + 1}`}
                      className={`h-2 rounded-full transition-all ${
                        idx === bannerIdx ? 'w-7 bg-accent' : 'w-2 bg-white/40'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Right Visual Showcase */}
            <div className="grid grid-cols-2 gap-4 shrink-0 z-10">
              {[
                { emoji: '🥛', label: 'Fresh Dairy', bg: 'bg-amber-100' },
                { emoji: '🥦', label: 'Farm Produce', bg: 'bg-emerald-100' },
                { emoji: '🥐', label: 'Hot Bakery', bg: 'bg-orange-100' },
                { emoji: '☕', label: 'Tea & Snacks', bg: 'bg-sky-100' },
              ].map((card) => (
                <div
                  key={card.label}
                  className="w-36 h-28 rounded-2xl bg-white/95 text-text-primary p-4 flex flex-col items-center justify-center shadow-lg"
                >
                  <span className={`w-12 h-12 rounded-xl ${card.bg} flex items-center justify-center text-2xl mb-2`}>
                    {card.emoji}
                  </span>
                  <span className="text-xs font-bold text-text-primary">{card.label}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Category Grid: 8 to 10 per row with soft pastel tiles */}
          {categories.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-xl font-bold text-text-primary">{t.shopByCategory}</h2>
                <Link
                  href="/categories"
                  className="text-sm font-bold text-primary hover:text-primary-dark"
                >
                  {t.seeAll} →
                </Link>
              </div>
              <div className="grid grid-cols-8 xl:grid-cols-10 gap-4">
                {categories.map((cat, idx) => {
                  const visual = CATEGORY_VISUALS[cat.slug] || {
                    bg: FALLBACK_PASTELS[idx % FALLBACK_PASTELS.length],
                    emoji: '🛍️',
                  };
                  return (
                    <Link
                      key={cat._id}
                      href={`/categories?id=${cat._id}`}
                      className="flex flex-col items-center text-center group"
                    >
                      <div
                        style={{ backgroundColor: visual.bg }}
                        className="w-full aspect-square rounded-2xl border border-border/70 flex items-center justify-center text-4xl shadow-sm group-hover:-translate-y-1 group-hover:shadow-md transition-all"
                      >
                        <span role="img" aria-label={cat.name}>
                          {visual.emoji}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-text-primary mt-2 line-clamp-2 leading-snug group-hover:text-primary">
                        {lang === 'hi' && cat.nameHi ? cat.nameHi : cat.name}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Product Sections: 5 to 6 columns per row */}
          {deals.length >= 3 && <ProductGridSection title={t.dealsForYou} items={deals} />}
          {trending.length >= 3 && (
            <ProductGridSection title={t.trendingNearYou} items={trending} />
          )}
          {essentials.length >= 3 && (
            <ProductGridSection title={t.dailyEssentials} items={essentials} />
          )}
        </div>
      )}
    </CustomerShell>
  );
}

function ProductGridSection({ title, items }: { title: string; items: CustomerProduct[] }) {
  return (
    <section>
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xl font-bold text-text-primary">{title}</h2>
        <Link href="/categories" className="text-sm font-bold text-primary hover:text-primary-dark">
          See all →
        </Link>
      </div>
      <div className="grid grid-cols-5 xl:grid-cols-6 gap-4">
        {items.map((p) => (
          <ProductCard key={p._id} product={p} />
        ))}
      </div>
    </section>
  );
}
