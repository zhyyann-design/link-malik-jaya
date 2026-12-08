import { useMemo, useState } from 'react';
import { InventoryItem, StockOutRecord } from '../types/inventory';
import { formatDateTime, formatNumber, formatShortDate, getLocalDateString } from '../utils/format';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface StockOutPageProps {
  items: InventoryItem[];
  records: StockOutRecord[];
  onRecordStockOut: (params: {
    itemId: string;
    quantity: number;
    date: string;
    reason: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onGoToItems: () => void;
}

export function StockOutPage({
  items,
  records,
  onRecordStockOut,
  onGoToItems,
}: StockOutPageProps) {
  const [itemId, setItemId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [date, setDate] = useState(() => getLocalDateString());
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === itemId),
    [items, itemId]
  );

  const parsedQty = Number(quantity);

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (!selectedItem) {
      setError('Pilih barang terlebih dahulu.');
      return;
    }
    if (selectedItem.stock === null) {
      setError(
        `Stok "${selectedItem.name}" masih belum diketahui. Perbarui jumlah stok di Data Barang terlebih dahulu.`
      );
      return;
    }
    if (!quantity.trim() || !Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError('Masukkan jumlah barang keluar yang valid (lebih dari 0).');
      return;
    }
    if (parsedQty > selectedItem.stock) {
      setError(
        `Jumlah keluar (${formatNumber(parsedQty)} ${selectedItem.unit}) melebihi stok tersedia (${formatNumber(selectedItem.stock)} ${selectedItem.unit}).`
      );
      return;
    }
    if (!date.trim()) {
      setError('Tanggal wajib diisi.');
      return;
    }

    setConfirmOpen(true);
  };

  const handleConfirmSave = async () => {
    if (!selectedItem || submitting) return;
    setSubmitting(true);
    try {
      const res = await onRecordStockOut({
        itemId: selectedItem.id,
        quantity: parsedQty,
        date,
        reason,
      });
      setConfirmOpen(false);
      if (!res.ok) {
        setError(res.error ?? 'Gagal menyimpan stok keluar.');
        return;
      }
      setQuantity('');
      setReason('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171D19]">
          Stok Keluar
        </h1>
        <p className="text-xs text-[#5C6660] mt-0.5">
          Catat pengurangan stok di luar penjualan (barang rusak, pemakaian toko, retur, atau penyesuaian).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Stok Keluar */}
        <section className="lg:col-span-5 bg-white border border-[#E2E6E3] rounded-xl p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-[#171D19] pb-3 border-b border-[#ECEFED]">
            Catat Barang Keluar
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
            <form onSubmit={handleRequestSubmit} className="pt-4 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#B91C1C]/25 rounded-lg"
                >
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="out-item" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                  Pilih Barang <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="out-item"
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
                      {item.name} (Tersedia:{' '}
                      {item.stock === null
                        ? 'Belum diketahui'
                        : `${formatNumber(item.stock)} ${item.unit}`}
                      )
                    </option>
                  ))}
                </select>

                {selectedItem && (
                  <p className="mt-1.5 text-xs text-[#5C6660]">
                    Stok tersedia:{' '}
                    <span
                      className={`font-mono font-semibold ${
                        selectedItem.stock === null || selectedItem.stock <= 0
                          ? 'text-[#B91C1C]'
                          : 'text-[#171D19]'
                      }`}
                    >
                      {selectedItem.stock === null
                        ? 'Belum diketahui'
                        : `${formatNumber(selectedItem.stock)} ${selectedItem.unit}`}
                    </span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="out-qty" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Jumlah Keluar {selectedItem ? `(${selectedItem.unit})` : ''}{' '}
                    <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="out-qty"
                    type="number"
                    min="0.01"
                    step="any"
                    inputMode="decimal"
                    required
                    value={quantity}
                    onChange={(e) => {
                      setQuantity(e.target.value);
                      setError(null);
                    }}
                    placeholder="Contoh: 5"
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                  />
                </div>

                <div>
                  <label htmlFor="out-date" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Tanggal <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="out-date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="out-reason" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                  Keterangan / Alasan (opsional)
                </label>
                <textarea
                  id="out-reason"
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Contoh: Kemasan robek, retur ke pemasok, dipakai perbaikan toko..."
                  className="w-full px-3 py-2 text-sm border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-[#164E32] hover:bg-[#113D27] rounded-lg transition-colors disabled:opacity-50"
              >
                Lanjutkan &amp; Konfirmasi
              </button>
            </form>
          )}
        </section>

        {/* Daftar Riwayat Stok Keluar */}
        <section className="lg:col-span-7 bg-white border border-[#E2E6E3] rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#ECEFED] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#171D19]">Riwayat Barang Keluar</h2>
            <span className="text-xs text-[#5C6660] tabular-nums">{records.length} catatan</span>
          </div>

          {records.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[#5C6660]">
              Belum ada catatan barang keluar.
            </div>
          ) : (
            <div className="divide-y divide-[#ECEFED]">
              {records.slice(0, 50).map((rec) => (
                <div key={rec.id} className="px-4 sm:px-5 py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-semibold text-[#171D19]">{rec.itemName}</div>
                    <div className="text-xs text-[#5C6660]">
                      {formatShortDate(rec.date)}
                      {rec.reason ? ` · ${rec.reason}` : ''}
                    </div>
                    <div className="text-xs text-[#5C6660] font-mono tabular-nums">
                      Stok: {formatNumber(rec.stockBefore)} → {formatNumber(rec.stockAfter)} {rec.unit}
                    </div>
                    <div className="text-[11px] text-[#7A847E] font-mono">
                      Dicatat: {formatDateTime(rec.recordedAt)}
                    </div>
                  </div>
                  <div className="text-sm font-mono font-semibold text-[#B91C1C] tabular-nums shrink-0">
                    -{formatNumber(rec.quantity)} {rec.unit}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Dialog Konfirmasi Sebelum Simpan Stok Keluar */}
      <ConfirmDialog
        open={confirmOpen}
        title="Konfirmasi Stok Keluar"
        message="Pastikan data pengurangan stok di bawah ini sudah benar sebelum disimpan."
        details={
          selectedItem && selectedItem.stock !== null
            ? [
                `Barang: ${selectedItem.name}`,
                `Jumlah keluar: ${formatNumber(parsedQty)} ${selectedItem.unit}`,
                `Perubahan stok: ${formatNumber(selectedItem.stock)} → ${formatNumber(
                  selectedItem.stock - parsedQty
                )} ${selectedItem.unit}`,
                `Tanggal: ${formatShortDate(date)}`,
                ...(reason.trim() ? [`Keterangan: ${reason.trim()}`] : []),
              ]
            : undefined
        }
        confirmLabel="Ya, Simpan Stok Keluar"
        busy={submitting}
        onConfirm={handleConfirmSave}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
