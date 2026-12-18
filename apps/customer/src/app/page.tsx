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

const PROMO_CARDS = [
  {
    title: 'Pharmacy at your doorstep!',
    subtitle: 'Cough syrups, pain relief sprays & more',
    cta: 'Order Now',
    href: '/categories?slug=personal-care',
    bg: 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)',
    textColor: 'text-white',
    btnClass: 'bg-white text-text-primary hover:bg-slate-100',
    image: '/images/banners/promo-pharmacy.jpg',
  },
  {
    title: 'Pet care supplies at your door',
    subtitle: 'Food, treats, toys & more',
    cta: 'Order Now',
    href: '/categories?slug=pet-care-misc',
    bg: 'linear-gradient(135deg, #FACC15 0%, #FDE047 100%)',
    textColor: 'text-text-primary',
    btnClass: 'bg-text-primary text-white hover:bg-slate-800',
    image: '/images/banners/promo-petcare.jpg',
  },
  {
    title: 'No time for a diaper run?',
    subtitle: 'Get baby care essentials',
    cta: 'Order Now',
    href: '/categories?slug=baby-care',
    bg: 'linear-gradient(135deg, #DBEAFE 0%, #EFF6FF 100%)',
    textColor: 'text-text-primary',
    btnClass: 'bg-text-primary text-white hover:bg-slate-800',
    image: '/images/banners/promo-babycare.jpg',
  },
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
  const [apiError, setApiError] = useState<string | null>(null);

  const loadHome = React.useCallback(() => {
    const query = store?.id ? `?storeId=${store.id}` : '';
    setLoading(true);
    setApiError(null);
    fetch(`${API_BASE}/customer/home${query}`)
      .then((r) => {
        if (!r.ok) throw new Error(`API returned ${r.status}`);
        return r.json();
      })
      .then((d) => {
        setBanners(d.banners || []);
        setCategories(d.categories || []);
        setTrending(d.rails?.trending || []);
        setDeals(d.rails?.deals || []);
        setEssentials(d.rails?.essentials || []);
      })
      .catch(() => {
        setApiError(
          'Unable to load store catalogue. Make sure the backend API (port 5000) is running and MongoDB Atlas is reachable.'
        );
      })
      .finally(() => setLoading(false));
  }, [store?.id]);

  useEffect(() => {
    loadHome();
  }, [loadHome]);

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
          {/* Desktop Hero Banner */}
          <section
            style={{
              background: 'linear-gradient(135deg, #165B39 0%, #1F7A4D 60%, #2C9662 100%)',
            }}
            className="rounded-3xl min-h-[320px] px-12 py-8 text-white shadow-md flex items-center justify-between gap-8 relative overflow-hidden"
          >
            <div className="max-w-lg space-y-4 z-10">
              <span className="inline-block px-3 py-1 rounded-full bg-white/15 text-white text-xs font-bold uppercase tracking-wider">
                FirstStore Special · {store?.etaMins ?? 12} Min Delivery
              </span>
              <h1 className="text-4xl font-extrabold leading-tight text-white">
                {activeBanner?.title || 'Stock up on daily essentials'}
              </h1>
              <p className="text-base text-emerald-50">
                Get farm-fresh goodness &amp; a range of fruits, vegetables, dairy, eggs &amp; more.
              </p>
              <div className="pt-2 flex items-center gap-4">
                <Link
                  href={
                    activeBanner
                      ? `/categories?slug=${activeBanner.linkTarget}`
                      : '/categories'
                  }
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white hover:bg-slate-100 text-text-primary font-extrabold text-sm shadow-md transition-colors"
                >
                  <span>Shop Now</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
              {banners.length > 1 && (
                <div className="flex gap-2 pt-2">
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

            <div className="w-[460px] h-[260px] rounded-2xl overflow-hidden shadow-lg shrink-0 bg-white/10">
              <img
                src="/images/banners/hero-essentials.jpg"
                alt="Fresh groceries and daily essentials"
                className="w-full h-full object-cover"
              />
            </div>
          </section>

          {/* 3 Promo Offer Banner Cards */}
          <section className="grid grid-cols-3 gap-5">
            {PROMO_CARDS.map((card) => (
              <Link
                key={card.title}
                href={card.href}
                style={{ background: card.bg }}
                className={`rounded-2xl p-6 flex items-center justify-between gap-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all overflow-hidden min-h-[175px] ${card.textColor}`}
              >
                <div className="space-y-2 z-10 max-w-[58%]">
                  <h2 className="text-xl font-extrabold leading-snug">{card.title}</h2>
                  <p className="text-xs opacity-90">{card.subtitle}</p>
                  <div className="pt-2">
                    <span
                      className={`inline-block px-4 py-2 rounded-lg text-xs font-bold shadow-sm ${card.btnClass}`}
                    >
                      {card.cta}
                    </span>
                  </div>
                </div>
                <div className="w-36 h-32 rounded-xl overflow-hidden shrink-0 shadow-sm bg-white/30">
                  <img
                    src={card.image}
                    alt={card.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              </Link>
            ))}
          </section>

          {/* Category Grid: 8 to 10 per row with studio product images */}
          {apiError && (
            <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-4">
              <p className="text-sm font-medium text-rose-800">{apiError}</p>
              <button
                onClick={loadHome}
                className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold shrink-0"
              >
                Retry
              </button>
            </div>
          )}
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
                        className="w-full aspect-square rounded-2xl border border-border/70 p-2 flex items-center justify-center shadow-sm group-hover:-translate-y-1 group-hover:shadow-md transition-all overflow-hidden"
                      >
                        <img
                          src={`/images/products/${cat.slug}.jpg`}
                          alt={cat.name}
                          className="w-full h-full object-cover rounded-xl"
                        />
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
