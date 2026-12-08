import { useMemo, useState } from 'react';
import { Plus, Trash2, Eye, X } from 'lucide-react';
import {
  InventoryItem,
  PAYMENT_METHODS,
  PaymentMethod,
  RevenueTransaction,
} from '../types/inventory';
import {
  formatDateTime,
  formatNumber,
  formatRupiah,
  formatShortDate,
  getLocalDateString,
  shiftDateString,
} from '../utils/format';
import {
  SaleCartInputLine,
  calculateRevenueSummary,
} from '../utils/inventoryLogic';

interface RevenuePageProps {
  items: InventoryItem[];
  transactions: RevenueTransaction[];
  onRecordItemSale: (params: {
    cartLines: SaleCartInputLine[];
    date: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onRecordManualRevenue: (params: {
    amount: number;
    date: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

type RecordMode = 'barang' | 'manual';
type DateRangeFilter = 'semua' | 'hari-ini' | 'kemarin' | 'mingguan' | 'bulanan' | 'tanggal';

interface CartRow {
  rowKey: string;
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
}

export function RevenuePage({
  items,
  transactions,
  onRecordItemSale,
  onRecordManualRevenue,
}: RevenuePageProps) {
  const todayStr = getLocalDateString();
  const summary = useMemo(
    () => calculateRevenueSummary(transactions, todayStr),
    [transactions, todayStr]
  );

  const [mode, setMode] = useState<RecordMode>('barang');

  // Form A: Penjualan Barang
  const [selectedItemId, setSelectedItemId] = useState('');
  const [lineQty, setLineQty] = useState('1');
  const [linePrice, setLinePrice] = useState('');
  const [cart, setCart] = useState<CartRow[]>([]);
  const [saleDate, setSaleDate] = useState(() => getLocalDateString());
  const [salePayment, setSalePayment] = useState<PaymentMethod>('Tunai');
  const [saleNotes, setSaleNotes] = useState('');
  const [saleError, setSaleError] = useState<string | null>(null);
  const [submittingSale, setSubmittingSale] = useState(false);

  // Form B: Pendapatan Manual
  const [manualAmount, setManualAmount] = useState('');
  const [manualDate, setManualDate] = useState(() => getLocalDateString());
  const [manualPayment, setManualPayment] = useState<PaymentMethod>('Tunai');
  const [manualNotes, setManualNotes] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [submittingManual, setSubmittingManual] = useState(false);

  // Filter Riwayat Transaksi
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('semua');
  const [specificDate, setSpecificDate] = useState(() => getLocalDateString());
  const [detailTx, setDetailTx] = useState<RevenueTransaction | null>(null);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedItemId),
    [items, selectedItemId]
  );

  const cartTotal = useMemo(
    () => cart.reduce((acc, row) => acc + Math.round(row.quantity * row.unitPrice), 0),
    [cart]
  );

  const filteredTransactions = useMemo(() => {
    const yesterdayStr = shiftDateString(todayStr, -1);
    const weekStartStr = shiftDateString(todayStr, -6);
    const monthPrefix = todayStr.slice(0, 7);

    return transactions.filter((tx) => {
      switch (dateFilter) {
        case 'hari-ini':
          return tx.date === todayStr;
        case 'kemarin':
          return tx.date === yesterdayStr;
        case 'mingguan':
          return tx.date >= weekStartStr && tx.date <= todayStr;
        case 'bulanan':
          return tx.date.startsWith(monthPrefix);
        case 'tanggal':
          return specificDate ? tx.date === specificDate : true;
        default:
          return true;
      }
    });
  }, [transactions, dateFilter, specificDate, todayStr]);

  const filteredTotal = useMemo(
    () => filteredTransactions.reduce((sum, tx) => sum + tx.totalAmount, 0),
    [filteredTransactions]
  );

  const handleSelectItem = (newId: string) => {
    setSelectedItemId(newId);
    setSaleError(null);
    const found = items.find((i) => i.id === newId);
    if (found && found.sellPrice !== null) {
      setLinePrice(String(found.sellPrice));
    } else {
      setLinePrice('');
    }
  };

  const handleAddToCart = () => {
    setSaleError(null);
    if (!selectedItem) {
      setSaleError('Pilih barang terlebih dahulu.');
      return;
    }
    if (selectedItem.stock === null) {
      setSaleError(
        `Stok "${selectedItem.name}" masih belum diketahui. Perbarui stok di Data Barang terlebih dahulu.`
      );
      return;
    }

    const qtyNum = Number(lineQty);
    if (!lineQty.trim() || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      setSaleError('Jumlah barang harus lebih dari 0.');
      return;
    }

    const priceNum = Number(linePrice);
    if (linePrice.trim() === '' || !Number.isFinite(priceNum) || priceNum < 0) {
      setSaleError('Masukkan harga satuan yang valid (tidak boleh negatif).');
      return;
    }

    const existingQtyInCart = cart
      .filter((r) => r.itemId === selectedItem.id)
      .reduce((acc, r) => acc + r.quantity, 0);

    if (existingQtyInCart + qtyNum > selectedItem.stock) {
      setSaleError(
        `Total jumlah "${selectedItem.name}" (${formatNumber(existingQtyInCart + qtyNum)} ${selectedItem.unit}) melebihi stok tersedia (${formatNumber(selectedItem.stock)} ${selectedItem.unit}).`
      );
      return;
    }

    setCart((prev) => [
      ...prev,
      {
        rowKey: `${selectedItem.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        itemId: selectedItem.id,
        itemName: selectedItem.name,
        unit: selectedItem.unit,
        quantity: qtyNum,
        unitPrice: priceNum,
      },
    ]);

    setSelectedItemId('');
    setLineQty('1');
    setLinePrice('');
  };

  const handleRemoveCartRow = (rowKey: string) => {
    setCart((prev) => prev.filter((r) => r.rowKey !== rowKey));
  };

  const handleSubmitItemSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingSale) return;
    setSaleError(null);

    if (cart.length === 0) {
      setSaleError('Tambahkan minimal satu barang ke daftar penjualan terlebih dahulu.');
      return;
    }

    setSubmittingSale(true);
    try {
      const res = await onRecordItemSale({
        cartLines: cart.map((r) => ({
          itemId: r.itemId,
          quantity: r.quantity,
          unitPrice: r.unitPrice,
        })),
        date: saleDate,
        paymentMethod: salePayment,
        notes: saleNotes,
      });

      if (!res.ok) {
        setSaleError(res.error ?? 'Gagal menyimpan transaksi penjualan.');
        return;
      }

      setCart([]);
      setSaleNotes('');
      setSelectedItemId('');
      setLineQty('1');
      setLinePrice('');
    } finally {
      setSubmittingSale(false);
    }
  };

  const handleSubmitManualRevenue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingManual) return;
    setManualError(null);

    const amountNum = Number(manualAmount);
    if (!manualAmount.trim() || !Number.isFinite(amountNum) || amountNum <= 0) {
      setManualError('Masukkan nominal pendapatan lebih dari 0.');
      return;
    }
    if (!manualNotes.trim()) {
      setManualError('Masukkan keterangan pendapatan manual.');
      return;
    }

    setSubmittingManual(true);
    try {
      const res = await onRecordManualRevenue({
        amount: amountNum,
        date: manualDate,
        paymentMethod: manualPayment,
        notes: manualNotes,
      });

      if (!res.ok) {
        setManualError(res.error ?? 'Gagal menyimpan pendapatan manual.');
        return;
      }

      setManualAmount('');
      setManualNotes('');
    } finally {
      setSubmittingManual(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171D19]">
          Pendapatan Harian
        </h1>
        <p className="text-xs text-[#5C6660] mt-0.5">
          Catat omzet penjualan barang (otomatis mengurangi stok) atau pendapatan manual (tanpa mengubah stok).
        </p>
      </div>

      {/* Ringkasan Omzet (Hari Ini, Kemarin, Mingguan, Bulanan) */}
      <section
        aria-label="Ringkasan omzet pendapatan"
        className="bg-white border border-[#E2E6E3] rounded-xl overflow-hidden"
      >
        <div className="grid grid-cols-2 lg:grid-cols-4">
          <div className="p-4 border-b border-r border-[#ECEFED] lg:border-b-0 bg-[#FAFBF9]">
            <div className="text-xs font-medium text-[#5C6660]">Omzet Hari Ini</div>
            <div className="mt-1 text-lg sm:text-xl font-bold text-[#164E32] font-mono tabular-nums">
              {formatRupiah(summary.todayTotal)}
            </div>
            <div className="mt-0.5 text-[11px] text-[#5C6660] tabular-nums">
              {summary.todayCount} transaksi
            </div>
          </div>

          <div className="p-4 border-b border-[#ECEFED] lg:border-b-0 lg:border-r">
            <div className="text-xs font-medium text-[#5C6660]">Omzet Kemarin</div>
            <div className="mt-1 text-lg sm:text-xl font-bold text-[#171D19] font-mono tabular-nums">
              {formatRupiah(summary.yesterdayTotal)}
            </div>
            <div className="mt-0.5 text-[11px] text-[#5C6660] tabular-nums">
              {summary.yesterdayCount} transaksi
            </div>
          </div>

          <div className="p-4 border-r border-[#ECEFED]">
            <div className="text-xs font-medium text-[#5C6660]">Total 7 Hari Terakhir</div>
            <div className="mt-1 text-lg sm:text-xl font-bold text-[#171D19] font-mono tabular-nums">
              {formatRupiah(summary.weeklyTotal)}
            </div>
            <div className="mt-0.5 text-[11px] text-[#5C6660] tabular-nums">
              {summary.weeklyCount} transaksi
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs font-medium text-[#5C6660]">Total Bulan Ini</div>
            <div className="mt-1 text-lg sm:text-xl font-bold text-[#171D19] font-mono tabular-nums">
              {formatRupiah(summary.monthlyTotal)}
            </div>
            <div className="mt-0.5 text-[11px] text-[#5C6660] tabular-nums">
              {summary.monthlyCount} transaksi
            </div>
          </div>
        </div>

        {/* Kejujuran Perbedaan Omzet vs Estimasi Margin */}
        <div className="px-4 py-2.5 bg-[#FAFBF9] border-t border-[#ECEFED] text-xs text-[#5C6660] flex flex-wrap items-center justify-between gap-2">
          <span>
            Angka di atas adalah <strong className="text-[#171D19]">omzet (pendapatan kotor)</strong>, bukan keuntungan bersih.
          </span>
          <span className="font-mono tabular-nums">
            {summary.todayEstimatedProfit !== null
              ? `Estimasi margin hari ini${
                  summary.todayHasPartialCostData ? ' (sebagian barang)' : ''
                }: ${formatRupiah(summary.todayEstimatedProfit)}`
              : 'Estimasi margin hari ini: belum tersedia (harga beli belum tercatat)'}
          </span>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Pencatatan */}
        <section className="lg:col-span-5 bg-white border border-[#E2E6E3] rounded-xl overflow-hidden">
          {/* Pilihan Mode Pencatatan */}
          <div className="p-3 border-b border-[#ECEFED] bg-[#FAFBF9]">
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#ECEFED] rounded-lg" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'barang'}
                onClick={() => setMode('barang')}
                className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  mode === 'barang'
                    ? 'bg-white text-[#164E32] shadow-xs'
                    : 'text-[#5C6660] hover:text-[#171D19]'
                }`}
              >
                Penjualan Barang
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'manual'}
                onClick={() => setMode('manual')}
                className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  mode === 'manual'
                    ? 'bg-white text-[#164E32] shadow-xs'
                    : 'text-[#5C6660] hover:text-[#171D19]'
                }`}
              >
                Pendapatan Manual
              </button>
            </div>
          </div>

          {mode === 'barang' ? (
            <form onSubmit={handleSubmitItemSale} className="p-4 sm:p-5 space-y-4">
              {saleError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#B91C1C]/25 rounded-lg"
                >
                  {saleError}
                </div>
              )}

              <p className="text-xs text-[#5C6660]">
                Penjualan barang otomatis mengurangi jumlah stok saat transaksi disimpan.
              </p>

              {/* Pemilih Barang */}
              <div className="space-y-3 pb-4 border-b border-[#ECEFED]">
                <div>
                  <label htmlFor="sale-item" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Pilih Barang
                  </label>
                  <select
                    id="sale-item"
                    value={selectedItemId}
                    onChange={(e) => handleSelectItem(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                  >
                    <option value="">-- Pilih barang terjual --</option>
                    {items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} (Stok:{' '}
                        {item.stock === null
                          ? 'Belum diketahui'
                          : `${formatNumber(item.stock)} ${item.unit}`}
                        {item.sellPrice !== null ? ` · ${formatRupiah(item.sellPrice)}` : ''})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="sale-qty" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                      Jumlah {selectedItem ? `(${selectedItem.unit})` : ''}
                    </label>
                    <input
                      id="sale-qty"
                      type="number"
                      min="0.01"
                      step="any"
                      inputMode="decimal"
                      value={lineQty}
                      onChange={(e) => setLineQty(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                    />
                  </div>
                  <div>
                    <label htmlFor="sale-price" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                      Harga Satuan (Rp)
                    </label>
                    <input
                      id="sale-price"
                      type="number"
                      min="0"
                      step="any"
                      inputMode="numeric"
                      value={linePrice}
                      onChange={(e) => setLinePrice(e.target.value)}
                      placeholder="Otomatis dari data barang"
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#164E32] bg-[#ECF5F0] border border-[#164E32]/25 hover:bg-[#DFEFE6] rounded-lg transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Tambah ke Daftar Penjualan
                </button>
              </div>

              {/* Daftar Barang dalam Transaksi */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#171D19]">Daftar Barang Terjual</span>
                  <span className="text-[#5C6660] tabular-nums">{cart.length} baris</span>
                </div>

                {cart.length === 0 ? (
                  <p className="text-xs text-[#5C6660] py-3 text-center border border-dashed border-[#D4DBD6] rounded-lg">
                    Belum ada barang ditambahkan ke transaksi ini.
                  </p>
                ) : (
                  <div className="divide-y divide-[#ECEFED] border border-[#E2E6E3] rounded-lg">
                    {cart.map((row) => (
                      <div
                        key={row.rowKey}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-[#171D19] truncate">{row.itemName}</div>
                          <div className="text-[#5C6660] font-mono tabular-nums">
                            {formatNumber(row.quantity)} {row.unit} × {formatRupiah(row.unitPrice)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-semibold text-[#171D19] tabular-nums">
                            {formatRupiah(Math.round(row.quantity * row.unitPrice))}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveCartRow(row.rowKey)}
                            aria-label={`Hapus ${row.itemName} dari daftar`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded text-[#5C6660] hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    <div className="flex items-center justify-between px-3 py-2.5 bg-[#FAFBF9] text-sm font-semibold">
                      <span className="text-[#171D19]">Total Pembayaran</span>
                      <span className="font-mono text-[#164E32] tabular-nums">
                        {formatRupiah(cartTotal)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sale-date" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Tanggal <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="sale-date"
                    type="date"
                    required
                    value={saleDate}
                    onChange={(e) => setSaleDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                  />
                </div>
                <div>
                  <label htmlFor="sale-pay" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Metode Pembayaran (opsional)
                  </label>
                  <select
                    id="sale-pay"
                    value={salePayment}
                    onChange={(e) => setSalePayment(e.target.value as PaymentMethod)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                  >
                    <option value="">-- Tidak dicatat --</option>
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="sale-notes" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                  Catatan (opsional)
                </label>
                <input
                  id="sale-notes"
                  type="text"
                  value={saleNotes}
                  onChange={(e) => setSaleNotes(e.target.value)}
                  placeholder="Nama pembeli atau catatan nota..."
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                />
              </div>

              <button
                type="submit"
                disabled={submittingSale || cart.length === 0}
                className="w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-[#164E32] hover:bg-[#113D27] rounded-lg transition-colors disabled:opacity-50"
              >
                {submittingSale
                  ? 'Menyimpan Transaksi...'
                  : `Simpan Penjualan (${formatRupiah(cartTotal)})`}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmitManualRevenue} className="p-4 sm:p-5 space-y-4">
              {manualError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#B91C1C]/25 rounded-lg"
                >
                  {manualError}
                </div>
              )}

              <p className="text-xs text-[#5C6660]">
                Catatan pendapatan manual <strong className="text-[#171D19]">tidak mengurangi stok barang</strong>. Cocok untuk ongkos kirim, jasa potong, atau pendapatan eceran tanpa rincian barang.
              </p>

              <div>
                <label htmlFor="manual-amount" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                  Nominal Pendapatan (Rp) <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="manual-amount"
                  type="number"
                  min="1"
                  step="any"
                  inputMode="numeric"
                  required
                  value={manualAmount}
                  onChange={(e) => setManualAmount(e.target.value)}
                  placeholder="Contoh: 150000"
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="manual-date" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Tanggal <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="manual-date"
                    type="date"
                    required
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                  />
                </div>
                <div>
                  <label htmlFor="manual-pay" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Metode Pembayaran (opsional)
                  </label>
                  <select
                    id="manual-pay"
                    value={manualPayment}
                    onChange={(e) => setManualPayment(e.target.value as PaymentMethod)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                  >
                    <option value="">-- Tidak dicatat --</option>
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="manual-notes" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                  Keterangan <span className="text-[#B91C1C]">*</span>
                </label>
                <textarea
                  id="manual-notes"
                  rows={2}
                  required
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="Contoh: Jasa antar pasir, penjualan eceran paku..."
                  className="w-full px-3 py-2 text-sm border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                />
              </div>

              <button
                type="submit"
                disabled={submittingManual}
                className="w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-[#164E32] hover:bg-[#113D27] rounded-lg transition-colors disabled:opacity-50"
              >
                {submittingManual ? 'Menyimpan...' : 'Simpan Pendapatan Manual'}
              </button>
            </form>
          )}
        </section>

        {/* Riwayat Transaksi Pendapatan */}
        <section className="lg:col-span-7 bg-white border border-[#E2E6E3] rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#ECEFED] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#171D19]">Riwayat Transaksi</h2>
              <div className="text-xs font-mono text-[#164E32] font-semibold tabular-nums">
                Total tampil: {formatRupiah(filteredTotal)} ({filteredTransactions.length})
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="rev-date-filter" className="sr-only">
                Filter periode tanggal
              </label>
              <select
                id="rev-date-filter"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as DateRangeFilter)}
                className="min-h-[40px] px-3 py-1.5 text-xs font-medium bg-[#FAFBF9] border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
              >
                <option value="semua">Semua Tanggal</option>
                <option value="hari-ini">Hari Ini</option>
                <option value="kemarin">Kemarin</option>
                <option value="mingguan">7 Hari Terakhir</option>
                <option value="bulanan">Bulan Ini</option>
                <option value="tanggal">Pilih Tanggal Tertentu</option>
              </select>

              {dateFilter === 'tanggal' && (
                <input
                  type="date"
                  aria-label="Pilih tanggal transaksi"
                  value={specificDate}
                  onChange={(e) => setSpecificDate(e.target.value)}
                  className="min-h-[40px] px-3 py-1.5 text-xs font-mono bg-[#FAFBF9] border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                />
              )}
            </div>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[#5C6660]">
              Belum ada transaksi pada periode yang dipilih.
            </div>
          ) : (
            <div className="divide-y divide-[#ECEFED]">
              {filteredTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="px-4 sm:px-5 py-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-semibold text-[#171D19]">
                      <span className="font-mono text-xs text-[#5C6660] mr-1.5">{tx.id}</span>
                      {tx.type === 'penjualan_barang'
                        ? tx.items.map((i) => `${i.itemName} (${formatNumber(i.quantity)} ${i.unit})`).join(', ')
                        : tx.notes || 'Pendapatan Manual'}
                    </div>
                    <div className="text-xs text-[#5C6660]">
                      {formatShortDate(tx.date)} ·{' '}
                      {tx.type === 'penjualan_barang' ? 'Penjualan Barang' : 'Pendapatan Manual'}
                      {tx.paymentMethod ? ` · ${tx.paymentMethod}` : ''}
                    </div>
                    {tx.type === 'penjualan_barang' && tx.notes && (
                      <div className="text-xs text-[#343D38]">{tx.notes}</div>
                    )}
                    <div className="text-[11px] text-[#7A847E] font-mono">
                      Dicatat: {formatDateTime(tx.recordedAt)}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <div className="text-sm font-mono font-semibold text-[#164E32] tabular-nums">
                      {formatRupiah(tx.totalAmount)}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailTx(tx)}
                      aria-label={`Lihat rincian transaksi ${tx.id}`}
                      className="min-h-[34px] inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#343D38] border border-[#E2E6E3] rounded-md hover:bg-[#F3F5F3]"
                    >
                      <Eye className="w-3 h-3" />
                      Rincian
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Modal Detail Transaksi */}
      {detailTx && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#171D19]/45 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tx-detail-title"
        >
          <div className="w-full sm:max-w-lg max-h-[90vh] flex flex-col bg-white rounded-t-2xl sm:rounded-xl border border-[#E2E6E3] shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#ECEFED]">
              <div>
                <div className="text-xs font-mono text-[#5C6660]">{detailTx.id}</div>
                <h2 id="tx-detail-title" className="text-base font-semibold text-[#171D19]">
                  {detailTx.type === 'penjualan_barang'
                    ? 'Rincian Penjualan Barang'
                    : 'Rincian Pendapatan Manual'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailTx(null)}
                aria-label="Tutup rincian transaksi"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-[#5C6660] hover:bg-[#F3F5F3]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-4 space-y-4 text-sm">
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-[#5C6660]">Tanggal Transaksi</dt>
                  <dd className="font-medium text-[#171D19] mt-0.5">{formatShortDate(detailTx.date)}</dd>
                </div>
                <div>
                  <dt className="text-[#5C6660]">Metode Pembayaran</dt>
                  <dd className="font-medium text-[#171D19] mt-0.5">
                    {detailTx.paymentMethod || 'Tidak dicatat'}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[#5C6660]">Waktu Pencatatan</dt>
                  <dd className="font-mono text-[#343D38] mt-0.5">
                    {formatDateTime(detailTx.recordedAt)}
                  </dd>
                </div>
              </dl>

              {detailTx.items.length > 0 && (
                <div className="border border-[#ECEFED] rounded-lg overflow-hidden">
                  <div className="px-3.5 py-2 bg-[#FAFBF9] border-b border-[#ECEFED] text-xs font-semibold text-[#343D38]">
                    Daftar Barang Terjual
                  </div>
                  <div className="divide-y divide-[#ECEFED]">
                    {detailTx.items.map((li, idx) => (
                      <div key={idx} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-medium text-[#171D19]">{li.itemName}</div>
                          <div className="text-[#5C6660] font-mono tabular-nums">
                            {formatNumber(li.quantity)} {li.unit} × {formatRupiah(li.unitPrice)}
                          </div>
                        </div>
                        <div className="font-mono font-semibold text-[#171D19] tabular-nums">
                          {formatRupiah(li.subtotal)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-[#ECEFED] space-y-1.5">
                <div className="flex items-center justify-between text-sm font-semibold">
                  <span className="text-[#171D19]">Total Omzet</span>
                  <span className="font-mono text-[#164E32] tabular-nums">
                    {formatRupiah(detailTx.totalAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#5C6660]">
                  <span>Estimasi Laba Kotor</span>
                  <span className="font-mono tabular-nums">
                    {detailTx.estimatedGrossProfit !== null
                      ? formatRupiah(detailTx.estimatedGrossProfit)
                      : 'Tidak dihitung (harga beli belum lengkap)'}
                  </span>
                </div>
              </div>

              {detailTx.notes && (
                <div className="text-xs text-[#343D38] pt-2 border-t border-[#ECEFED]">
                  <span className="text-[#5C6660] block mb-0.5">Catatan:</span>
                  {detailTx.notes}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-[#FAFBF9] border-t border-[#ECEFED] flex justify-end">
              <button
                type="button"
                onClick={() => setDetailTx(null)}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-white bg-[#164E32] rounded-lg hover:bg-[#113D27]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
