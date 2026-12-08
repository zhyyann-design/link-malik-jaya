import { BackupPayload, InventoryItem, RevenueTransaction, StockInRecord, StockOutRecord, ActivityLog } from '../types/inventory';
import { getLocalDateString, shiftDateString } from './format';

/**
 * Data contoh opsional — HANYA dimuat jika pengguna secara sengaja mengaktifkannya.
 * Tidak pernah dicampur secara otomatis ke data asli.
 */
export function buildDemoBackupPayload(): BackupPayload {
  const today = getLocalDateString();
  const yesterday = shiftDateString(today, -1);
  const nowIso = new Date().toISOString();
  const yesterdayIso = new Date(Date.now() - 86400000).toISOString();

  const items: InventoryItem[] = [
    {
      id: 'BRG-0001',
      name: 'Semen Tiga Roda 50kg',
      category: 'Semen',
      unit: 'Sak',
      buyPrice: 58000,
      sellPrice: 65000,
      stock: 42,
      minStock: 15,
      notes: 'Simpan di gudang kering belakang',
      createdAt: yesterdayIso,
      updatedAt: nowIso,
    },
    {
      id: 'BRG-0002',
      name: 'Besi Beton 10mm Full (12m)',
      category: 'Besi',
      unit: 'Batang',
      buyPrice: 64000,
      sellPrice: 73000,
      stock: 8,
      minStock: 10,
      notes: 'Stok menipis, perlu pesan ke distributor',
      createdAt: yesterdayIso,
      updatedAt: nowIso,
    },
    {
      id: 'BRG-0003',
      name: 'Pipa PVC Wavin 3 Inch (4m)',
      category: 'Pipa',
      unit: 'Batang',
      buyPrice: 48000,
      sellPrice: 57000,
      stock: 25,
      minStock: 8,
      notes: 'Tipe AW',
      createdAt: yesterdayIso,
      updatedAt: nowIso,
    },
    {
      id: 'BRG-0004',
      name: 'Cat Tembok Nippon Vinilex 5kg Putih',
      category: 'Cat',
      unit: 'Kaleng',
      buyPrice: null,
      sellPrice: 125000,
      stock: 0,
      minStock: 5,
      notes: 'Harga beli belum dicatat',
      createdAt: yesterdayIso,
      updatedAt: nowIso,
    },
    {
      id: 'BRG-0005',
      name: 'Pasir Cor Lumajang',
      category: 'Pasir',
      unit: 'm³',
      buyPrice: 230000,
      sellPrice: 285000,
      stock: null,
      minStock: 3,
      notes: 'Stok fisik belum diukur ulang',
      createdAt: yesterdayIso,
      updatedAt: nowIso,
    },
    {
      id: 'BRG-0006',
      name: 'Keramik Lantai 40x40 Motif Polos',
      category: 'Keramik',
      unit: 'Dus',
      buyPrice: 44000,
      sellPrice: 52000,
      stock: 19,
      minStock: 10,
      notes: '1 dus isi 6 keping',
      createdAt: yesterdayIso,
      updatedAt: nowIso,
    },
  ];

  const stockIn: StockInRecord[] = [
    {
      id: 'IN-DEMO-001',
      itemId: 'BRG-0001',
      itemName: 'Semen Tiga Roda 50kg',
      unit: 'Sak',
      quantity: 30,
      date: yesterday,
      supplier: 'PT Indocement Distributor',
      notes: 'Kiriman rutin mingguan',
      stockBefore: 20,
      stockAfter: 50,
      recordedAt: yesterdayIso,
    },
  ];

  const stockOut: StockOutRecord[] = [
    {
      id: 'OUT-DEMO-001',
      itemId: 'BRG-0001',
      itemName: 'Semen Tiga Roda 50kg',
      unit: 'Sak',
      quantity: 2,
      date: today,
      reason: 'Kemasan robek saat bongkar muat',
      stockBefore: 44,
      stockAfter: 42,
      recordedAt: nowIso,
    },
  ];

  const transactions: RevenueTransaction[] = [
    {
      id: 'TRX-0001',
      type: 'penjualan_barang',
      date: yesterday,
      items: [
        {
          itemId: 'BRG-0001',
          itemName: 'Semen Tiga Roda 50kg',
          unit: 'Sak',
          quantity: 6,
          unitPrice: 65000,
          buyPriceSnapshot: 58000,
          subtotal: 390000,
        },
        {
          itemId: 'BRG-0003',
          itemName: 'Pipa PVC Wavin 3 Inch (4m)',
          unit: 'Batang',
          quantity: 3,
          unitPrice: 57000,
          buyPriceSnapshot: 48000,
          subtotal: 171000,
        },
      ],
      totalAmount: 561000,
      estimatedGrossProfit: 69000,
      paymentMethod: 'Tunai',
      notes: 'Pembelian proyek rumah Pak Hendra',
      recordedAt: yesterdayIso,
    },
    {
      id: 'TRX-0002',
      type: 'pendapatan_manual',
      date: today,
      items: [],
      totalAmount: 100000,
      estimatedGrossProfit: null,
      paymentMethod: 'Tunai',
      notes: 'Ongkos antar material ke lokasi proyek',
      recordedAt: nowIso,
    },
  ];

  const history: ActivityLog[] = [
    {
      id: 'LOG-DEMO-003',
      timestamp: nowIso,
      date: today,
      type: 'pendapatan_manual',
      targetName: 'Pendapatan Manual TRX-0002',
      referenceId: 'TRX-0002',
      quantityText: 'Rp 100.000',
      notes: 'Ongkos antar material ke lokasi proyek · Bayar: Tunai · Tanpa pengurangan stok',
    },
    {
      id: 'LOG-DEMO-002',
      timestamp: nowIso,
      date: today,
      type: 'stok_keluar',
      targetName: 'Semen Tiga Roda 50kg',
      itemId: 'BRG-0001',
      referenceId: 'OUT-DEMO-001',
      quantityText: '-2 Sak',
      notes: 'Stok 44 → 42 Sak · Kemasan robek saat bongkar muat',
    },
    {
      id: 'LOG-DEMO-001',
      timestamp: yesterdayIso,
      date: yesterday,
      type: 'penjualan',
      targetName: 'Penjualan TRX-0001',
      referenceId: 'TRX-0001',
      quantityText: 'Rp 561.000',
      notes: 'Semen Tiga Roda 50kg (6 Sak), Pipa PVC Wavin 3 Inch (4m) (3 Batang) · Bayar: Tunai',
    },
  ];

  return {
    appName: 'TB. MALIK TIGA JAYA',
    schemaVersion: 1,
    exportedAt: nowIso,
    data: {
      items,
      stockIn,
      stockOut,
      transactions,
      history,
    },
  };
}
