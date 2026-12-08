import * as XLSX from 'xlsx';
import {
  ACTIVITY_LABELS,
  AppDatabaseState,
  BackupPayload,
} from '../types/inventory';
import { formatDateTime, formatNumber, getLocalDateString } from './format';
import { getStockStatus, getStockStatusLabel } from './inventoryLogic';

function buildTimestampSuffix(): string {
  const now = new Date();
  const datePart = getLocalDateString(now);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${datePart}_${hh}${mm}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function createBackupPayload(state: AppDatabaseState): BackupPayload {
  return {
    appName: 'TB. MALIK TIGA JAYA',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    data: {
      items: state.items,
      stockIn: state.stockIn,
      stockOut: state.stockOut,
      transactions: state.transactions,
      history: state.history,
    },
  };
}

export function exportBackupJson(state: AppDatabaseState): string {
  const payload = createBackupPayload(state);
  const jsonText = JSON.stringify(payload, null, 2);
  const filename = `TB_Malik_Tiga_Jaya_Backup_${buildTimestampSuffix()}.json`;
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  triggerBlobDownload(blob, filename);
  return filename;
}

export function exportSnapshotJson(payload: BackupPayload): string {
  const jsonText = JSON.stringify(payload, null, 2);
  const stamp = payload.exportedAt.slice(0, 16).replace(/[:T]/g, '-');
  const filename = `TB_Malik_Tiga_Jaya_Snapshot_${stamp}.json`;
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  triggerBlobDownload(blob, filename);
  return filename;
}

export function exportExcelWorkbook(state: AppDatabaseState): string {
  const wb = XLSX.utils.book_new();

  // 1. Sheet Data Barang
  const itemsRows =
    state.items.length > 0
      ? state.items.map((item) => ({
          'ID Barang': item.id,
          'Nama Barang': item.name,
          Kategori: item.category,
          Satuan: item.unit,
          'Jumlah Stok': item.stock === null ? 'Belum diketahui' : item.stock,
          'Batas Minimum': item.minStock,
          'Status Stok': getStockStatusLabel(getStockStatus(item.stock, item.minStock)),
          'Harga Beli (Rp)': item.buyPrice ?? '',
          'Harga Jual (Rp)': item.sellPrice ?? '',
          Catatan: item.notes,
          'Terakhir Diperbarui': formatDateTime(item.updatedAt),
        }))
      : [
          {
            'ID Barang': '',
            'Nama Barang': 'Belum ada data barang',
            Kategori: '',
            Satuan: '',
            'Jumlah Stok': '',
            'Batas Minimum': '',
            'Status Stok': '',
            'Harga Beli (Rp)': '',
            'Harga Jual (Rp)': '',
            Catatan: '',
            'Terakhir Diperbarui': '',
          },
        ];

  // 2. Sheet Stok Masuk
  const stockInRows =
    state.stockIn.length > 0
      ? state.stockIn.map((rec) => ({
          'ID Catatan': rec.id,
          Tanggal: rec.date,
          'Waktu Dicatat': formatDateTime(rec.recordedAt),
          'ID Barang': rec.itemId,
          'Nama Barang': rec.itemName,
          Jumlah: rec.quantity,
          Satuan: rec.unit,
          'Stok Sebelum': rec.stockBefore === null ? 'Belum diketahui' : rec.stockBefore,
          'Stok Sesudah': rec.stockAfter,
          'Sumber / Pemasok': rec.supplier,
          Catatan: rec.notes,
        }))
      : [
          {
            'ID Catatan': '',
            Tanggal: '',
            'Waktu Dicatat': '',
            'ID Barang': '',
            'Nama Barang': 'Belum ada catatan stok masuk',
            Jumlah: '',
            Satuan: '',
            'Stok Sebelum': '',
            'Stok Sesudah': '',
            'Sumber / Pemasok': '',
            Catatan: '',
          },
        ];

  // 3. Sheet Stok Keluar
  const stockOutRows =
    state.stockOut.length > 0
      ? state.stockOut.map((rec) => ({
          'ID Catatan': rec.id,
          Tanggal: rec.date,
          'Waktu Dicatat': formatDateTime(rec.recordedAt),
          'ID Barang': rec.itemId,
          'Nama Barang': rec.itemName,
          Jumlah: rec.quantity,
          Satuan: rec.unit,
          'Stok Sebelum': rec.stockBefore,
          'Stok Sesudah': rec.stockAfter,
          'Keterangan / Alasan': rec.reason,
        }))
      : [
          {
            'ID Catatan': '',
            Tanggal: '',
            'Waktu Dicatat': '',
            'ID Barang': '',
            'Nama Barang': 'Belum ada catatan stok keluar',
            Jumlah: '',
            Satuan: '',
            'Stok Sebelum': '',
            'Stok Sesudah': '',
            'Keterangan / Alasan': '',
          },
        ];

  // 4. Sheet Pendapatan
  const revenueRows =
    state.transactions.length > 0
      ? state.transactions.map((tx) => ({
          'ID Transaksi': tx.id,
          Tanggal: tx.date,
          'Waktu Dicatat': formatDateTime(tx.recordedAt),
          Jenis: tx.type === 'penjualan_barang' ? 'Penjualan Barang' : 'Pendapatan Manual',
          'Rincian Barang':
            tx.items.length > 0
              ? tx.items
                  .map(
                    (li) =>
                      `${li.itemName} (${formatNumber(li.quantity)} ${li.unit} x Rp ${formatNumber(li.unitPrice)})`
                  )
                  .join('; ')
              : '-',
          'Total Omzet (Rp)': tx.totalAmount,
          'Estimasi Laba Kotor (Rp)':
            tx.estimatedGrossProfit === null ? 'Belum tersedia' : tx.estimatedGrossProfit,
          'Metode Pembayaran': tx.paymentMethod || '-',
          Catatan: tx.notes,
        }))
      : [
          {
            'ID Transaksi': '',
            Tanggal: '',
            'Waktu Dicatat': '',
            Jenis: '',
            'Rincian Barang': 'Belum ada catatan pendapatan',
            'Total Omzet (Rp)': '',
            'Estimasi Laba Kotor (Rp)': '',
            'Metode Pembayaran': '',
            Catatan: '',
          },
        ];

  // 5. Sheet Riwayat
  const historyRows =
    state.history.length > 0
      ? state.history.map((log) => ({
          'Waktu Dicatat': formatDateTime(log.timestamp),
          Tanggal: log.date,
          'Jenis Aktivitas': ACTIVITY_LABELS[log.type] ?? log.type,
          'Barang / Transaksi': log.targetName,
          'Jumlah / Nilai': log.quantityText,
          Keterangan: log.notes,
        }))
      : [
          {
            'Waktu Dicatat': '',
            Tanggal: '',
            'Jenis Aktivitas': '',
            'Barang / Transaksi': 'Belum ada riwayat aktivitas',
            'Jumlah / Nilai': '',
            Keterangan: '',
          },
        ];

  const sheetDefs: Array<{ name: string; rows: Record<string, unknown>[] }> = [
    { name: 'Data Barang', rows: itemsRows },
    { name: 'Stok Masuk', rows: stockInRows },
    { name: 'Stok Keluar', rows: stockOutRows },
    { name: 'Pendapatan', rows: revenueRows },
    { name: 'Riwayat', rows: historyRows },
  ];

  for (const def of sheetDefs) {
    const sheet = XLSX.utils.json_to_sheet(def.rows);
    const headers = Object.keys(def.rows[0] ?? {});
    sheet['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 4, 18) }));
    XLSX.utils.book_append_sheet(wb, sheet, def.name);
  }

  const filename = `TB_Malik_Tiga_Jaya_Laporan_${buildTimestampSuffix()}.xlsx`;
  const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, filename);
  return filename;
}

export function exportItemsCsv(state: AppDatabaseState): string {
  const headers = [
    'ID Barang',
    'Nama Barang',
    'Kategori',
    'Satuan',
    'Jumlah Stok',
    'Batas Minimum',
    'Status Stok',
    'Harga Beli',
    'Harga Jual',
    'Catatan',
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];

  for (const item of state.items) {
    const status = getStockStatusLabel(getStockStatus(item.stock, item.minStock));
    lines.push(
      [
        item.id,
        item.name,
        item.category,
        item.unit,
        item.stock === null ? 'Belum diketahui' : item.stock,
        item.minStock,
        status,
        item.buyPrice ?? '',
        item.sellPrice ?? '',
        item.notes,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const filename = `TB_Malik_Tiga_Jaya_Data_Barang_${buildTimestampSuffix()}.csv`;
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  });
  triggerBlobDownload(blob, filename);
  return filename;
}

export function exportRevenueCsv(state: AppDatabaseState): string {
  const headers = [
    'ID Transaksi',
    'Tanggal',
    'Waktu Dicatat',
    'Jenis',
    'Rincian Barang',
    'Total Omzet',
    'Estimasi Laba Kotor',
    'Metode Pembayaran',
    'Catatan',
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];

  for (const tx of state.transactions) {
    const detail =
      tx.items.length > 0
        ? tx.items
            .map((li) => `${li.itemName} (${li.quantity} ${li.unit} x ${li.unitPrice})`)
            .join('; ')
        : '-';
    lines.push(
      [
        tx.id,
        tx.date,
        formatDateTime(tx.recordedAt),
        tx.type === 'penjualan_barang' ? 'Penjualan Barang' : 'Pendapatan Manual',
        detail,
        tx.totalAmount,
        tx.estimatedGrossProfit === null ? 'Belum tersedia' : tx.estimatedGrossProfit,
        tx.paymentMethod || '-',
        tx.notes,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const filename = `TB_Malik_Tiga_Jaya_Pendapatan_${buildTimestampSuffix()}.csv`;
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  });
  triggerBlobDownload(blob, filename);
  return filename;
}
