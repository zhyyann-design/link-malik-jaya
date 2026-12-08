import { useMemo, useState } from 'react';
import {
  ACTIVITY_LABELS,
  ActivityLog,
  ActivityType,
} from '../types/inventory';
import { formatDateTime } from '../utils/format';

interface HistoryPageProps {
  history: ActivityLog[];
}

const ACTIVITY_FILTER_OPTIONS: Array<{ value: 'semua' | ActivityType; label: string }> = [
  { value: 'semua', label: 'Semua Aktivitas' },
  { value: 'barang_ditambah', label: 'Barang Ditambahkan' },
  { value: 'barang_diedit', label: 'Barang Diedit' },
  { value: 'barang_dihapus', label: 'Barang Dihapus' },
  { value: 'stok_masuk', label: 'Stok Masuk' },
  { value: 'stok_keluar', label: 'Stok Keluar' },
  { value: 'penjualan', label: 'Transaksi Penjualan' },
  { value: 'pendapatan_manual', label: 'Pendapatan Manual' },
];

function activityAmountColor(type: ActivityType): string {
  switch (type) {
    case 'stok_masuk':
    case 'penjualan':
    case 'pendapatan_manual':
      return 'text-[#164E32]';
    case 'stok_keluar':
    case 'barang_dihapus':
      return 'text-[#B91C1C]';
    default:
      return 'text-[#343D38]';
  }
}

export function HistoryPage({ history }: HistoryPageProps) {
  const [typeFilter, setTypeFilter] = useState<'semua' | ActivityType>('semua');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const filtered = useMemo(() => {
    return history.filter((log) => {
      if (typeFilter !== 'semua' && log.type !== typeFilter) return false;
      if (dateFrom && log.date < dateFrom) return false;
      if (dateTo && log.date > dateTo) return false;
      return true;
    });
  }, [history, typeFilter, dateFrom, dateTo]);

  const hasFilters = typeFilter !== 'semua' || dateFrom !== '' || dateTo !== '';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171D19]">
          Riwayat Aktivitas
        </h1>
        <p className="text-xs text-[#5C6660] mt-0.5">
          Seluruh catatan perubahan barang, keluar-masuk stok, dan pendapatan tersimpan permanen tanpa penghapusan otomatis.
        </p>
      </div>

      {/* Filter Bar */}
      <section className="bg-white border border-[#E2E6E3] rounded-xl p-3.5 sm:p-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-4">
            <label htmlFor="hist-type" className="block text-xs font-medium text-[#5C6660] mb-1">
              Jenis Aktivitas
            </label>
            <select
              id="hist-type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'semua' | ActivityType)}
              className="w-full min-h-[42px] px-3 py-2 text-sm bg-[#FAFBF9] border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32] focus:bg-white"
            >
              {ACTIVITY_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="hist-from" className="block text-xs font-medium text-[#5C6660] mb-1">
              Dari Tanggal
            </label>
            <input
              id="hist-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-[#FAFBF9] border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32] focus:bg-white"
            />
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="hist-to" className="block text-xs font-medium text-[#5C6660] mb-1">
              Sampai Tanggal
            </label>
            <input
              id="hist-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-[#FAFBF9] border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32] focus:bg-white"
            />
          </div>

          <div className="sm:col-span-2">
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setTypeFilter('semua');
                  setDateFrom('');
                  setDateTo('');
                }}
                className="w-full min-h-[42px] px-3 py-2 text-xs font-medium text-[#343D38] bg-white border border-[#D4DBD6] rounded-lg hover:bg-[#F3F5F3]"
              >
                Reset Filter
              </button>
            ) : (
              <div className="min-h-[42px] flex items-center justify-end text-xs text-[#5C6660] tabular-nums">
                {filtered.length} catatan
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Daftar Riwayat */}
      <section className="bg-white border border-[#E2E6E3] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-[#5C6660]">
            {history.length === 0
              ? 'Belum ada aktivitas yang tercatat.'
              : 'Tidak ada aktivitas yang cocok dengan filter yang dipilih.'}
          </div>
        ) : (
          <>
            {/* Tabel Desktop */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#ECEFED] bg-[#FAFBF9] text-xs font-semibold text-[#5C6660]">
                    <th className="py-3 px-4">Waktu</th>
                    <th className="py-3 px-4">Jenis Aktivitas</th>
                    <th className="py-3 px-4">Barang / Transaksi</th>
                    <th className="py-3 px-4 text-right">Jumlah / Nilai</th>
                    <th className="py-3 px-4">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFED] text-sm">
                  {filtered.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FAFBF9]">
                      <td className="py-3 px-4 text-xs font-mono text-[#5C6660] whitespace-nowrap tabular-nums">
                        {formatDateTime(log.timestamp)}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-[#171D19] whitespace-nowrap">
                        {ACTIVITY_LABELS[log.type]}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#171D19]">{log.targetName}</td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${activityAmountColor(
                          log.type
                        )}`}
                      >
                        {log.quantityText || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#5C6660] max-w-md">{log.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Daftar Mobile */}
            <div className="md:hidden divide-y divide-[#ECEFED]">
              {filtered.map((log) => (
                <div key={log.id} className="p-4 space-y-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#164E32]">
                        {ACTIVITY_LABELS[log.type]}
                      </div>
                      <div className="text-sm font-semibold text-[#171D19] leading-snug mt-0.5">
                        {log.targetName}
                      </div>
                    </div>
                    <div
                      className={`text-xs font-mono font-semibold tabular-nums shrink-0 ${activityAmountColor(
                        log.type
                      )}`}
                    >
                      {log.quantityText || '—'}
                    </div>
                  </div>
                  {log.notes && <div className="text-xs text-[#343D38] leading-snug">{log.notes}</div>}
                  <div className="text-[11px] font-mono text-[#7A847E] tabular-nums">
                    {formatDateTime(log.timestamp)}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
