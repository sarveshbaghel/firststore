'use client';

import React, { useEffect, useState } from 'react';
import { formatINR } from '@firststore/shared';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiFetch } from '@/lib/admin/api';

interface ProductRow {
  _id: string;
  sku: string;
  name: string;
  brand: string;
  packSize: string;
  mrp: number;
  sellingPrice: number;
  gstPercent: number;
  status: string;
  categoryId?: { name: string };
}

export default function CataloguePage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ items: ProductRow[] }>('/catalogue/products')
      .then((res) => setProducts(res.items))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminShell title="Catalogue & Pricing">
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading catalogue...</div>
        ) : products.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No products in catalogue yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead className="bg-espresso-50 text-espresso-700 border-b border-espresso-200">
                <tr>
                  <th className="sticky left-0 bg-espresso-50 z-10 px-4 py-3 font-medium">SKU</th>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Pack</th>
                  <th className="px-4 py-3 font-medium">MRP</th>
                  <th className="px-4 py-3 font-medium">Selling Price</th>
                  <th className="px-4 py-3 font-medium">GST</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-espresso-100">
                {products.map((p) => (
                  <tr key={p._id} className="hover:bg-espresso-50/50">
                    <td className="sticky left-0 bg-white z-10 px-4 py-3 font-mono text-xs font-semibold">{p.sku}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-500">{p.brand}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{p.categoryId?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-700">{p.packSize}</td>
                    <td className="px-4 py-3 text-slate-500 line-through">{formatINR(p.mrp)}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {formatINR(p.sellingPrice)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{p.gstPercent}%</td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 uppercase">
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
