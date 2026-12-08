import { useMemo, useState } from 'react';
import { InventoryItem, StockInRecord } from '../types/inventory';
import { formatDateTime, formatNumber, formatShortDate, getLocalDateString } from '../utils/format';

interface StockInPageProps {
  items: InventoryItem[];
  records: StockInRecord[];
  onRecordStockIn: (params: {
    itemId: string;
    quantity: number;
    date: string;
    supplier: string;
    notes: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onGoToItems: () => void;
}

export function StockInPage({
  items,
  records,
  onRecordStockIn,
  onGoToItems,
}: StockInPageProps) {
  const [itemId, setItemId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [date, setDate] = useState(() => getLocalDateString());
  const [supplier, setSupplier] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === itemId),
    [items, itemId]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (!itemId) {
      setError('Pilih barang terlebih dahulu.');
      return;
    }
    const qtyNum = Number(quantity);
    if (!quantity.trim() || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError('Masukkan jumlah barang masuk yang valid (lebih dari 0).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await onRecordStockIn({
        itemId,
        quantity: qtyNum,
        date,
        supplier,
        notes,
      });
      if (!res.ok) {
        setError(res.error ?? 'Gagal menyimpan stok masuk.');
        return;
      }
      setQuantity('');
      setSupplier('');
      setNotes('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171D19]">
          Stok Masuk
        </h1>
        <p className="text-xs text-[#5C6660] mt-0.5">
          Catat kiriman barang baru atau penambahan stok dari pemasok.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Stok Masuk */}
        <section className="lg:col-span-5 bg-white border border-[#E2E6E3] rounded-xl p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-[#171D19] pb-3 border-b border-[#ECEFED]">
            Catat Barang Masuk
          </h2>

          {items.length === 0 ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-xs text-[#5C6660]">
                Belum ada data barang. Tambahkan barang terlebih dahulu di menu Data Barang.
              </p>
              <button
                type="button"
                onClick={onGoToItems}
                className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-[#164E32] rounded-lg hover:bg-[#113D27]"
              >
                Buka Data Barang
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="pt-4 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#B91C1C]/25 rounded-lg"
                >
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="in-item" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                  Pilih Barang <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="in-item"
                  value={itemId}
                  onChange={(e) => {
                    setItemId(e.target.value);
                    setError(null);
                  }}
                  required
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                >
                  <option value="">-- Pilih barang --</option>
                  {items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} (Stok:{' '}
                      {item.stock === null
                        ? 'Belum diketahui'
                        : `${formatNumber(item.stock)} ${item.unit}`}
                      )
                    </option>
                  ))}
                </select>
                {selectedItem && (
                  <p className="mt-1.5 text-xs text-[#5C6660]">
                    Stok saat ini:{' '}
                    <span className="font-mono font-semibold text-[#171D19]">
                      {selectedItem.stock === null
                        ? 'Belum diketahui'
                        : `${formatNumber(selectedItem.stock)} ${selectedItem.unit}`}
                    </span>
                    {selectedItem.stock === null && (
                      <span> — akan diatur sesuai jumlah masuk yang dicatat.</span>
                    )}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="in-qty" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Jumlah Masuk {selectedItem ? `(${selectedItem.unit})` : ''}{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="in-qty"
                    type="number"
                    min="0.01"
                    step="any"
                    inputMode="decimal"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="Contoh: 20"
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                  />
                </div>

                <div>
                  <label htmlFor="in-date" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Tanggal <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="in-date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="in-supplier" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                  Sumber Barang / Pemasok (opsional)
                </label>
                <input
                  id="in-supplier"
                  type="text"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  placeholder="Contoh: PT Indocement / Toko Grosir Jaya"
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                />
              </div>

              <div>
                <label htmlFor="in-notes" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                  Catatan
                </label>
                <textarea
                  id="in-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Nomor surat jalan atau keterangan kiriman..."
                  className="w-full px-3 py-2 text-sm border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-[#164E32] hover:bg-[#113D27] rounded-lg transition-colors disabled:opacity-50"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Stok Masuk'}
              </button>
            </form>
          )}
        </section>

        {/* Daftar Riwayat Stok Masuk */}
        <section className="lg:col-span-7 bg-white border border-[#E2E6E3] rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#ECEFED] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#171D19]">Riwayat Barang Masuk</h2>
            <span className="text-xs text-[#5C6660] tabular-nums">{records.length} catatan</span>
          </div>

          {records.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[#5C6660]">
              Belum ada catatan barang masuk.
            </div>
          ) : (
            <div className="divide-y divide-[#ECEFED]">
              {records.slice(0, 50).map((rec) => (
                <div key={rec.id} className="px-4 sm:px-5 py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-semibold text-[#171D19]">{rec.itemName}</div>
                    <div className="text-xs text-[#5C6660]">
                      {formatShortDate(rec.date)}
                      {rec.supplier ? ` · Pemasok: ${rec.supplier}` : ''}
                    </div>
                    <div className="text-xs text-[#5C6660] font-mono tabular-nums">
                      Stok:{' '}
                      {rec.stockBefore === null ? 'Belum diketahui' : formatNumber(rec.stockBefore)}{' '}
                      → {formatNumber(rec.stockAfter)} {rec.unit}
                    </div>
                    {rec.notes && <div className="text-xs text-[#343D38] pt-0.5">{rec.notes}</div>}
                    <div className="text-[11px] text-[#7A847E] font-mono">
                      Dicatat: {formatDateTime(rec.recordedAt)}
                    </div>
                  </div>
                  <div className="text-sm font-mono font-semibold text-[#164E32] tabular-nums shrink-0">
                    +{formatNumber(rec.quantity)} {rec.unit}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
