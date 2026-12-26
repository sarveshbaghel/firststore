'use client';
import { apiRequest } from '@/lib/api-client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import { API_BASE, useCustomer } from '@/lib/shop/customer-context';
import { CustomerShell } from '@/components/shop/CustomerShell';
import { CustomerProduct, ProductCard } from '@/components/shop/ProductCard';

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

const CATEGORY_VISUALS: Record<string, { bg: string }> = {
  'dairy-bread-eggs': { bg: '#FEF3C7' },
  'fruits-vegetables': { bg: '#ECFDF5' },
  'atta-rice-dal': { bg: '#FFF7ED' },
  'oil-ghee-masala': { bg: '#FEF9C3' },
  'snacks-munchies': { bg: '#FCE7F3' },
  'beverages-tea-coffee': { bg: '#EFF6FF' },
  'bakery-biscuits': { bg: '#F3E8FF' },
  'instant-frozen': { bg: '#ECFEFF' },
  'personal-care': { bg: '#F5F3FF' },
  'home-cleaning': { bg: '#F0FDF4' },
  'baby-care': { bg: '#FEF2F2' },
  'pet-care-misc': { bg: '#F1F5F9' },
};

const FALLBACK_PASTELS = ['#ECFDF5', '#FEF3C7', '#EFF6FF', '#FCE7F3', '#F3E8FF', '#FFF7ED'];

const PROMO_CARDS = [
  {
    title: 'Pharmacy at your doorstep!',
    subtitle: 'Cough syrups, pain relief sprays & more',
    cta: 'Order Now',
    href: '/shop/categories?slug=personal-care',
    bg: 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)',
    textColor: 'text-white',
    btnClass: 'bg-white text-text-primary hover:bg-slate-100',
    image: '/images/banners/promo-pharmacy.jpg',
  },
  {
    title: 'Pet care supplies at your door',
    subtitle: 'Food, treats, toys & more',
    cta: 'Order Now',
    href: '/shop/categories?slug=pet-care-misc',
    bg: 'linear-gradient(135deg, #FACC15 0%, #FDE047 100%)',
    textColor: 'text-text-primary',
    btnClass: 'bg-text-primary text-white hover:bg-slate-800',
    image: '/images/banners/promo-petcare.jpg',
  },
  {
    title: 'No time for a diaper run?',
    subtitle: 'Get baby care essentials',
    cta: 'Order Now',
    href: '/shop/categories?slug=baby-care',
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
  const [allProducts, setAllProducts] = useState<CustomerProduct[]>([]);
  const [bannerIdx, setBannerIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  const loadHome = React.useCallback(() => {
    const query = store?.id ? `?storeId=${store.id}` : '';
    setLoading(true);
    setApiError(null);
    apiRequest(`${API_BASE}/customer/home${query}`)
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
        setAllProducts(d.rails?.allProducts || []);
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
        <div className="space-y-6">
          <div className="h-[220px] sm:h-[260px] rounded-2xl bg-border/60 animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-40 rounded-2xl bg-border/60 animate-pulse" />
            ))}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-10 gap-3">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="h-28 rounded-2xl bg-border/60 animate-pulse" />
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-7 sm:space-y-9">
          {/* Blinkit-style Top Hero Banner in FirstStore Emerald Theme */}
          <section
            style={{
              background: 'linear-gradient(125deg, #165B39 0%, #1F7A4D 58%, #2E9A65 100%)',
            }}
            className="rounded-2xl sm:rounded-3xl min-h-[210px] sm:min-h-[240px] px-5 sm:px-9 py-6 text-white shadow-sm flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden"
          >
            <div className="max-w-xl space-y-3 z-10">
              <span className="inline-block px-3 py-1 rounded-full bg-white/15 text-white text-[11px] font-bold uppercase tracking-wider">
                FirstStore · {store?.etaMins ?? 12} Min Delivery
              </span>
              <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight">
                {activeBanner?.title || 'Groceries & essentials in minutes'}
              </h1>
              <p className="text-xs sm:text-sm text-emerald-50">
                Fresh fruits, vegetables, dairy, snacks &amp; daily essentials from your local store.
              </p>
              <div className="pt-1 flex items-center gap-3">
                <Link
                  href={
                    activeBanner ? `/shop/categories?slug=${activeBanner.linkTarget}` : '/shop/categories'
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-text-primary font-extrabold text-xs sm:text-sm shadow transition-colors"
                >
                  <span>Shop Now</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
              {banners.length > 1 && (
                <div className="flex gap-1.5 pt-1">
                  {banners.map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => setBannerIdx(idx)}
                      aria-label={`Banner ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === bannerIdx ? 'w-6 bg-accent' : 'w-2 bg-white/40'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="w-full md:w-[340px] lg:w-[400px] h-[170px] sm:h-[200px] rounded-2xl overflow-hidden shadow-md shrink-0 bg-white/10">
              <img
                src="/images/banners/hero-delivery-person.jpg"
                alt="FirstStore delivery partner with fresh groceries"
                className="w-full h-full object-cover"
              />
            </div>
          </section>

          {/* 3-Column Blinkit-style Promo Strip */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PROMO_CARDS.map((card) => (
              <Link
                key={card.title}
                href={card.href}
                style={{ background: card.bg }}
                className={`rounded-2xl p-5 flex items-center justify-between gap-3 shadow-sm hover:shadow-md transition-shadow overflow-hidden min-h-[155px] ${card.textColor}`}
              >
                <div className="space-y-1.5 max-w-[58%]">
                  <h2 className="text-base sm:text-lg font-extrabold leading-snug">{card.title}</h2>
                  <p className="text-xs opacity-90">{card.subtitle}</p>
                  <div className="pt-2">
                    <span
                      className={`inline-flex items-center px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-sm ${card.btnClass}`}
                    >
                      {card.cta}
                    </span>
                  </div>
                </div>
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden shrink-0 shadow-sm bg-white/30">
                  <img
                    src={card.image}
                    alt={card.title}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </div>
              </Link>
            ))}
          </section>

          {apiError && (
            <div className="p-4 sm:p-5 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <p className="text-sm font-medium text-rose-800">{apiError}</p>
              <button
                onClick={loadHome}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-primary text-white text-xs font-bold shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* Dense Blinkit-style Category Grid */}
          {categories.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg sm:text-xl font-extrabold text-text-primary">
                  {t.shopByCategory}
                </h2>
                <Link
                  href="/shop/categories"
                  className="text-xs sm:text-sm font-bold text-primary hover:text-primary-dark"
                >
                  {t.seeAll} →
                </Link>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-8 xl:grid-cols-10 gap-3">
                {categories.map((cat) => (
                  <Link
                    key={cat._id}
                    href={`/shop/categories?id=${cat._id}`}
                    className="flex flex-col items-center text-center group"
                  >
                    <div className="w-full aspect-square rounded-2xl bg-white border border-[#D1D5DB] p-1.5 flex items-center justify-center shadow-sm group-hover:-translate-y-0.5 group-hover:border-primary group-hover:shadow-md transition-all overflow-hidden">
                      <img
                        src={`/images/products/${cat.slug}.jpg`}
                        alt={cat.name}
                        loading="lazy"
                        className="w-full h-full object-cover rounded-xl opacity-100"
                      />
                    </div>
                    <span className="text-xs font-bold text-[#111827] mt-1.5 line-clamp-2 leading-snug group-hover:text-primary">
                      {lang === 'hi' && cat.nameHi ? cat.nameHi : cat.name}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Curated Product Aisles (6-column Blinkit-style rows) */}
          {deals.length >= 1 && <ProductGridSection title={t.dealsForYou} items={deals} />}
          {trending.length >= 1 && (
            <ProductGridSection title={t.trendingNearYou} items={trending} />
          )}
          {essentials.length >= 1 && (
            <ProductGridSection title={t.dailyEssentials} items={essentials} />
          )}
          {allProducts.length >= 1 && (
            <ProductGridSection
              id="all-products"
              title="All Store Products"
              items={allProducts}
            />
          )}
        </div>
      )}
    </CustomerShell>
  );
}

function ProductGridSection({
  id,
  title,
  items,
}: {
  id?: string;
  title: string;
  items: CustomerProduct[];
}) {
  return (
    <section id={id} className="scroll-mt-24">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg sm:text-xl font-extrabold text-text-primary">{title}</h2>
        <Link
          href="/shop/categories"
          className="text-xs sm:text-sm font-bold text-primary hover:text-primary-dark"
        >
          see all
        </Link>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {items.map((p) => (
          <ProductCard key={p._id} product={p} />
        ))}
      </div>
    </section>
  );
}
