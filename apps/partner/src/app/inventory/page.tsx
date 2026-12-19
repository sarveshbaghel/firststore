'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Boxes, Plus, Search, ToggleLeft, ToggleRight, Trash2, ClipboardCheck } from 'lucide-react';
import { partnerFetch } from '../../lib/api';
import { usePartner } from '../../lib/partner-context';

export default function PartnerInventoryPage() {
  const { activeStoreId, mutateWithOfflineQueue } = usePartner();

  const [filter, setFilter] = useState<'all' | 'low' | 'zero'>('all');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const [modalItem, setModalItem] = useState<any | null>(null);
  const [modalAction, setModalAction] = useState<'stock_in' | 'cycle_count' | 'wastage'>('stock_in');
  const [qty, setQty] = useState('10');
  const [batchNumber, setBatchNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [reason, setReason] = useState('damaged');
  const [busy, setBusy] = useState(false);

  const loadInventory = useCallback(async () => {
    if (!activeStoreId) return;
    setLoading(true);
    setError('');
    try {
      const qs = filter === 'all' ? '' : `?filter=${filter}`;
      const res = await partnerFetch<{ items: any[] }>(
        `/v1/partner/stores/${activeStoreId}/inventory${qs}`
      );
      setItems(res.items || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load inventory');
    } finally {
      setLoading(false);
    }
  }, [activeStoreId, filter]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((inv) => {
      const p = inv.productId || {};
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.sku || '').toLowerCase().includes(q) ||
        String(p.brand || '').toLowerCase().includes(q)
      );
    });
  }, [items, search]);

  const handleToggle = async (inv: any) => {
    setError('');
    setMsg('');
    try {
      await mutateWithOfflineQueue(
        `/v1/partner/inventory/${inv._id || inv.id}`,
        'PATCH',
        { action: 'toggle_availability' },
        `Toggle ${inv.productId?.name || 'item'}`
      );
      setMsg('Availability updated.');
      await loadInventory();
    } catch (err: any) {
      setError(err?.message || 'Failed to update availability');
    }
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalItem) return;
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await mutateWithOfflineQueue(
        `/v1/partner/inventory/${modalItem._id || modalItem.id}`,
        'PATCH',
        {
          action: modalAction,
          quantity: Number(qty),
          batchNumber: batchNumber || undefined,
          expiryDate: expiryDate || undefined,
          reason: modalAction === 'wastage' ? reason : undefined,
        },
        `${modalAction} ${modalItem.productId?.name || ''}`
      );
      setModalItem(null);
      setMsg('Inventory updated successfully.');
      await loadInventory();
    } catch (err: any) {
      setError(err?.message || 'Failed to update inventory');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Store Inventory</h1>
          <p className="text-xs text-text-secondary">
            Prices are managed centrally by Head Office (read-only). Update stock, batches & availability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'low', 'zero'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold capitalize border ${
                filter === f
                  ? 'bg-primary text-white border-primary'
                  : 'bg-surface text-text-secondary border-border'
              }`}
            >
              {f === 'all' ? 'All SKUs' : f === 'low' ? 'Low Stock' : 'Out of Stock'}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <Search className="h-4 w-4 text-text-secondary absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search product name, SKU or brand..."
          className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-border bg-surface text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </div>

      {msg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium">
          {msg}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 font-medium">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-20 rounded-xl bg-surface border border-border animate-pulse" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-surface rounded-2xl border border-border p-10 text-center space-y-2">
          <Boxes className="h-10 w-10 text-text-secondary mx-auto opacity-60" />
          <p className="font-bold text-text-primary">No inventory items match</p>
        </div>
      ) : (
        <>
          {/* Mobile & Tablet Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:hidden gap-3">
            {filteredItems.map((inv) => {
              const p = inv.productId || {};
              return (
                <div
                  key={inv._id || inv.id}
                  className="bg-surface rounded-2xl border border-border p-4 space-y-3 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-text-primary">{p.name || 'Product'}</p>
                      <p className="text-xs text-text-secondary">
                        {p.packSize} • SKU: {p.sku} • ₹{p.sellingPrice ?? p.mrp ?? 0} (MRP ₹{p.mrp ?? 0})
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        inv.stockQty <= 0
                          ? 'bg-red-100 text-red-700'
                          : inv.stockQty <= (inv.lowStockThreshold || 5)
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      Qty: {inv.stockQty}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setModalItem(inv);
                        setModalAction('stock_in');
                        setQty('10');
                      }}
                      className="min-h-[44px] px-3 rounded-lg bg-primary text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" /> Stock In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModalItem(inv);
                        setModalAction('cycle_count');
                        setQty(String(inv.stockQty));
                      }}
                      className="min-h-[44px] px-3 rounded-lg border border-border text-xs font-semibold flex items-center gap-1"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" /> Count
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModalItem(inv);
                        setModalAction('wastage');
                        setQty('1');
                      }}
                      className="min-h-[44px] px-3 rounded-lg border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Wastage
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggle(inv)}
                      className="min-h-[44px] px-3 rounded-lg border border-border text-xs font-semibold flex items-center gap-1 ml-auto"
                    >
                      {inv.isAvailable ? (
                        <>
                          <ToggleRight className="h-4 w-4 text-primary" /> Available
                        </>
                      ) : (
                        <>
                          <ToggleLeft className="h-4 w-4 text-text-secondary" /> Hidden
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block bg-surface rounded-2xl border border-border overflow-x-auto shadow-sm">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-background/60 text-xs uppercase text-text-secondary">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">SKU</th>
                  <th className="py-3 px-4">Price (Read-Only)</th>
                  <th className="py-3 px-4">Stock</th>
                  <th className="py-3 px-4">Batch / Expiry</th>
                  <th className="py-3 px-4">Availability</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm">
                {filteredItems.map((inv) => {
                  const p = inv.productId || {};
                  return (
                    <tr key={inv._id || inv.id} className="hover:bg-background/40">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-text-primary">{p.name || 'Product'}</p>
                        <p className="text-xs text-text-secondary">
                          {p.brand} • {p.packSize}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-text-secondary">{p.sku}</td>
                      <td className="py-3 px-4">
                        <span className="font-bold">₹{p.sellingPrice ?? p.mrp ?? 0}</span>
                        <span className="text-xs text-text-secondary ml-1.5 line-through">
                          ₹{p.mrp ?? 0}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            inv.stockQty <= 0
                              ? 'bg-red-100 text-red-700'
                              : inv.stockQty <= (inv.lowStockThreshold || 5)
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {inv.stockQty} units
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-text-secondary">
                        {inv.batchNumber || '—'}
                        {inv.expiryDate ? ` • Exp ${new Date(inv.expiryDate).toLocaleDateString('en-IN')}` : ''}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleToggle(inv)}
                          className="min-h-[40px] px-3 rounded-lg border border-border text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          {inv.isAvailable ? (
                            <>
                              <ToggleRight className="h-4 w-4 text-primary" /> Available
                            </>
                          ) : (
                            <>
                              <ToggleLeft className="h-4 w-4 text-text-secondary" /> Hidden
                            </>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setModalItem(inv);
                            setModalAction('stock_in');
                            setQty('10');
                          }}
                          className="min-h-[40px] px-3 rounded-lg bg-primary text-white text-xs font-bold"
                        >
                          + Stock In
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setModalItem(inv);
                            setModalAction('cycle_count');
                            setQty(String(inv.stockQty));
                          }}
                          className="min-h-[40px] px-3 rounded-lg border border-border text-xs font-semibold"
                        >
                          Cycle Count
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setModalItem(inv);
                            setModalAction('wastage');
                            setQty('1');
                          }}
                          className="min-h-[40px] px-3 rounded-lg border border-red-200 text-red-700 text-xs font-semibold"
                        >
                          Wastage
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Stock Action Modal */}
      {modalItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSubmitModal}
            className="w-full sm:max-w-md bg-surface rounded-t-2xl sm:rounded-2xl p-5 space-y-4 shadow-xl border border-border"
          >
            <h2 className="text-lg font-bold text-text-primary capitalize">
              {modalAction.replace('_', ' ')} — {modalItem.productId?.name}
            </h2>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold">
                {modalAction === 'cycle_count' ? 'Counted Physical Quantity' : 'Quantity'}
              </label>
              <input
                type="number"
                min={modalAction === 'cycle_count' ? 0 : 1}
                required
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
              />
            </div>

            {modalAction === 'stock_in' && (
              <>
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold">Batch Number (optional)</label>
                  <input
                    type="text"
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    placeholder="e.g. B-2026-12"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold">Expiry Date (optional)</label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
                  />
                </div>
              </>
            )}

            {modalAction === 'wastage' && (
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold">Wastage Reason</label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm bg-surface"
                >
                  <option value="damaged">Damaged in store</option>
                  <option value="expired">Expired</option>
                  <option value="spillage">Spillage / Spoiled</option>
                </select>
              </div>
            )}

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setModalItem(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-border text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 min-h-[44px] rounded-xl bg-primary text-white text-sm font-bold"
              >
                {busy ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
