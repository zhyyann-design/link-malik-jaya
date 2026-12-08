import { ArrowDownToLine, ArrowUpFromLine, PackagePlus, ReceiptText, ChevronRight } from 'lucide-react';
import {
  AppDatabaseState,
  NavPage,
} from '../types/inventory';
import {
  formatDateTime,
  formatLongDateIndonesian,
  formatNumber,
  formatRupiah,
  formatShortDate,
  getLocalDateString,
} from '../utils/format';
import {
  calculateDashboardMetrics,
  getStockStatus,
  getStockStatusLabel,
} from '../utils/inventoryLogic';

interface DashboardPageProps {
  state: AppDatabaseState;
  onNavigate: (page: NavPage) => void;
  onOpenBackupModal: () => void;
}

export function DashboardPage({
  state,
  onNavigate,
  onOpenBackupModal,
}: DashboardPageProps) {
  const todayStr = getLocalDateString();
  const todayLong = formatLongDateIndonesian();
  const metrics = calculateDashboardMetrics(state.items, state.transactions, todayStr);

  const recentStockIn = state.stockIn.slice(0, 4);
  const recentStockOut = state.stockOut.slice(0, 4);
  const recentSales = state.transactions.slice(0, 5);
  const attentionItems = [...metrics.outOfStockItems, ...metrics.lowStockItems].slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Header Tanggal & Ringkasan */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-[#5C6660]">{todayLong}</p>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171D19] mt-0.5">
            Ringkasan Toko Hari Ini
          </h1>
        </div>
        <p className="text-xs text-[#5C6660] tabular-nums">
          Terakhir disimpan: {formatDateTime(state.lastSavedAt)}
        </p>
      </div>

      {/* Ringkasan Utama (Single-level flat bordered strip, tanpa nested card & tanpa grafik) */}
      <section
        aria-label="Ringkasan stok dan pendapatan hari ini"
        className="bg-white border border-[#E2E6E3] rounded-xl overflow-hidden"
      >
        <div className="grid grid-cols-2 lg:grid-cols-5">
          <div className="p-4 sm:p-5 col-span-2 lg:col-span-2 bg-[#FAFBF9] border-b border-[#ECEFED] lg:border-b-0 lg:border-r">
            <div className="text-xs font-medium text-[#5C6660]">Omzet Pendapatan Hari Ini</div>
            <div className="mt-1.5 text-2xl sm:text-[26px] font-bold tracking-tight text-[#164E32] font-mono tabular-nums">
              {formatRupiah(metrics.todayRevenue)}
            </div>
            <div className="mt-1 text-xs text-[#5C6660] tabular-nums">
              {metrics.todayTransactionCount} transaksi tercatat hari ini
            </div>
          </div>

          <div className="p-4 sm:p-5 border-b border-r border-[#ECEFED] lg:border-b-0">
            <div className="text-xs font-medium text-[#5C6660]">Total Jenis Barang</div>
            <div className="mt-1.5 text-xl sm:text-2xl font-bold text-[#171D19] font-mono tabular-nums">
              {formatNumber(metrics.totalItemTypes)}
            </div>
            <div className="mt-1 text-xs text-[#5C6660]">Item terdaftar</div>
          </div>

          <div className="p-4 sm:p-5 border-b border-[#ECEFED] lg:border-b-0 lg:border-r">
            <div className="text-xs font-medium text-[#5C6660]">Total Keseluruhan Stok</div>
            <div className="mt-1.5 text-xl sm:text-2xl font-bold text-[#171D19] font-mono tabular-nums">
              {formatNumber(metrics.totalKnownStock)}
            </div>
            <div className="mt-1 text-xs text-[#5C6660] tabular-nums">
              {metrics.unknownStockCount > 0
                ? `${metrics.unknownStockCount} barang belum diketahui`
                : 'Semua stok tercatat'}
            </div>
          </div>

          <div className="p-4 sm:p-5 col-span-2 lg:col-span-1">
            <div className="text-xs font-medium text-[#5C6660]">Stok Menipis / Habis</div>
            <div
              className={`mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums ${
                metrics.outOfStockItems.length > 0
                  ? 'text-[#B91C1C]'
                  : metrics.lowStockItems.length > 0
                    ? 'text-[#B45309]'
                    : 'text-[#171D19]'
              }`}
            >
              {formatNumber(metrics.lowStockItems.length + metrics.outOfStockItems.length)}
            </div>
            <div className="mt-1 text-xs text-[#5C6660] tabular-nums">
              {metrics.outOfStockItems.length} habis · {metrics.lowStockItems.length} menipis
            </div>
          </div>
        </div>
      </section>

      {/* Aksi Cepat (Nyaman di HP Android) */}
      <section aria-label="Aksi cepat pencatatan" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate('pendapatan')}
          className="min-h-[52px] flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#164E32] hover:bg-[#113D27] rounded-xl transition-colors whitespace-nowrap"
        >
          <ReceiptText className="w-4 h-4 shrink-0" />
          Catat Penjualan
        </button>
        <button
          type="button"
          onClick={() => onNavigate('stok-masuk')}
          className="min-h-[52px] flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-[#171D19] bg-white border border-[#D4DBD6] hover:bg-[#F3F5F3] rounded-xl transition-colors whitespace-nowrap"
        >
          <ArrowDownToLine className="w-4 h-4 text-[#164E32] shrink-0" />
          Stok Masuk
        </button>
        <button
          type="button"
          onClick={() => onNavigate('stok-keluar')}
          className="min-h-[52px] flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-[#171D19] bg-white border border-[#D4DBD6] hover:bg-[#F3F5F3] rounded-xl transition-colors whitespace-nowrap"
        >
          <ArrowUpFromLine className="w-4 h-4 text-[#5C6660] shrink-0" />
          Stok Keluar
        </button>
        <button
          type="button"
          onClick={() => onNavigate('barang')}
          className="min-h-[52px] flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-[#171D19] bg-white border border-[#D4DBD6] hover:bg-[#F3F5F3] rounded-xl transition-colors whitespace-nowrap"
        >
          <PackagePlus className="w-4 h-4 text-[#5C6660] shrink-0" />
          Data Barang
        </button>
      </section>

      {/* Daftar Barang Stok Menipis / Habis */}
      {attentionItems.length > 0 && (
        <section className="bg-white border border-[#E2E6E3] rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#ECEFED]">
            <h2 className="text-sm font-semibold text-[#171D19]">
              Perlu Perhatian Stok ({metrics.outOfStockItems.length + metrics.lowStockItems.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('barang')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#164E32] hover:underline whitespace-nowrap"
            >
              Lihat semua
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#ECEFED]">
            {attentionItems.map((item) => {
              const status = getStockStatus(item.stock, item.minStock);
              const isEmpty = status === 'habis';
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[#171D19] truncate">{item.name}</div>
                    <div className="text-xs text-[#5C6660] mt-0.5">
                      {item.category} · Min. {formatNumber(item.minStock)} {item.unit}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono font-semibold tabular-nums text-[#171D19]">
                      {formatNumber(item.stock)} {item.unit}
                    </div>
                    <div
                      className={`text-xs font-medium ${
                        isEmpty ? 'text-[#B91C1C]' : 'text-[#B45309]'
                      }`}
                    >
                      {getStockStatusLabel(status)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Aktivitas Terbaru: Penjualan Terakhir + Barang Masuk + Barang Keluar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Penjualan Terakhir */}
        <section className="bg-white border border-[#E2E6E3] rounded-xl overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#ECEFED]">
            <h2 className="text-sm font-semibold text-[#171D19]">Penjualan Terakhir</h2>
            <button
              type="button"
              onClick={() => onNavigate('pendapatan')}
              className="text-xs font-medium text-[#164E32] hover:underline whitespace-nowrap"
            >
              Buka
            </button>
          </div>
          {recentSales.length === 0 ? (
            <div className="px-4 sm:px-5 py-8 text-center text-xs text-[#5C6660]">
              Belum ada penjualan atau pendapatan tercatat.
            </div>
          ) : (
            <div className="divide-y divide-[#ECEFED]">
              {recentSales.map((tx) => (
                <div key={tx.id} className="px-4 sm:px-5 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#171D19] truncate">
                      {tx.type === 'penjualan_barang'
                        ? tx.items.map((i) => i.itemName).join(', ')
                        : tx.notes || 'Pendapatan Manual'}
                    </div>
                    <div className="text-xs text-[#5C6660] mt-0.5 tabular-nums">
                      {formatShortDate(tx.date)} ·{' '}
                      {tx.type === 'penjualan_barang' ? 'Penjualan' : 'Manual'}
                      {tx.paymentMethod ? ` · ${tx.paymentMethod}` : ''}
                    </div>
                  </div>
                  <div className="text-sm font-mono font-semibold text-[#164E32] tabular-nums shrink-0">
                    {formatRupiah(tx.totalAmount)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Barang Masuk Terbaru */}
        <section className="bg-white border border-[#E2E6E3] rounded-xl overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#ECEFED]">
            <h2 className="text-sm font-semibold text-[#171D19]">Barang Masuk Terbaru</h2>
            <button
              type="button"
              onClick={() => onNavigate('stok-masuk')}
              className="text-xs font-medium text-[#164E32] hover:underline whitespace-nowrap"
            >
              Buka
            </button>
          </div>
          {recentStockIn.length === 0 ? (
            <div className="px-4 sm:px-5 py-8 text-center text-xs text-[#5C6660]">
              Belum ada catatan barang masuk.
            </div>
          ) : (
            <div className="divide-y divide-[#ECEFED]">
              {recentStockIn.map((rec) => (
                <div key={rec.id} className="px-4 sm:px-5 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#171D19] truncate">{rec.itemName}</div>
                    <div className="text-xs text-[#5C6660] mt-0.5 truncate">
                      {formatShortDate(rec.date)}
                      {rec.supplier ? ` · ${rec.supplier}` : ''}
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

        {/* Barang Keluar Terbaru */}
        <section className="bg-white border border-[#E2E6E3] rounded-xl overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#ECEFED]">
            <h2 className="text-sm font-semibold text-[#171D19]">Barang Keluar Terbaru</h2>
            <button
              type="button"
              onClick={() => onNavigate('stok-keluar')}
              className="text-xs font-medium text-[#164E32] hover:underline whitespace-nowrap"
            >
              Buka
            </button>
          </div>
          {recentStockOut.length === 0 ? (
            <div className="px-4 sm:px-5 py-8 text-center text-xs text-[#5C6660]">
              Belum ada catatan barang keluar.
            </div>
          ) : (
            <div className="divide-y divide-[#ECEFED]">
              {recentStockOut.map((rec) => (
                <div key={rec.id} className="px-4 sm:px-5 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#171D19] truncate">{rec.itemName}</div>
                    <div className="text-xs text-[#5C6660] mt-0.5 truncate">
                      {formatShortDate(rec.date)}
                      {rec.reason ? ` · ${rec.reason}` : ''}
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

      {/* Catatan Penyimpanan Lokal & Panduan Awal */}
      <section className="px-4 sm:px-5 py-4 bg-white border border-[#E2E6E3] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-[#5C6660] leading-relaxed">
          <span className="font-semibold text-[#171D19]">Catatan Penyimpanan Lokal:</span>{' '}
          Data tersimpan di perangkat ini dan tidak tersinkronisasi otomatis antarperangkat. Lakukan backup rutin melalui menu Unduh Data.
        </div>
        <button
          type="button"
          onClick={onOpenBackupModal}
          className="min-h-[40px] px-3.5 py-2 text-xs font-medium text-[#164E32] border border-[#164E32]/30 rounded-lg hover:bg-[#ECF5F0] transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
        >
          Kelola Backup &amp; Data
        </button>
      </section>
    </div>
  );
}
