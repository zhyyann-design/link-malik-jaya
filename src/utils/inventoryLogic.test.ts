import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStockIn,
  applyStockOut,
  buildItemSaleTransaction,
  buildManualRevenueTransaction,
  calculateDashboardMetrics,
  calculateRevenueSummary,
  generateNextId,
  getStockStatus,
  validateBackupPayload,
  validateItemInput,
} from './inventoryLogic';
import type { InventoryItem, RevenueTransaction } from '../types/inventory';

const sampleItem: InventoryItem = {
  id: 'BRG-0001',
  name: 'Semen Tiga Roda 50kg',
  category: 'Semen',
  unit: 'Sak',
  buyPrice: 58000,
  sellPrice: 65000,
  stock: 50,
  minStock: 10,
  notes: '',
  createdAt: '2026-12-08T08:00:00.000Z',
  updatedAt: '2026-12-08T08:00:00.000Z',
};

const unknownStockItem: InventoryItem = {
  id: 'BRG-0002',
  name: 'Pasir Cor',
  category: 'Pasir',
  unit: 'm³',
  buyPrice: null,
  sellPrice: 280000,
  stock: null,
  minStock: 2,
  notes: 'Belum diukur ulang',
  createdAt: '2026-12-08T08:00:00.000Z',
  updatedAt: '2026-12-08T08:00:00.000Z',
};

test('getStockStatus membedakan belum diketahui dari nol', () => {
  assert.equal(getStockStatus(null, 5), 'belum_diketahui');
  assert.equal(getStockStatus(0, 5), 'habis');
  assert.equal(getStockStatus(5, 5), 'menipis');
  assert.equal(getStockStatus(6, 5), 'tersedia');
});

test('validateItemInput menolak angka negatif dan field wajib kosong', () => {
  assert.equal(
    validateItemInput({
      name: '',
      category: 'Semen',
      unit: 'Sak',
      buyPrice: 50000,
      sellPrice: 60000,
      stock: 10,
      minStock: 5,
      notes: '',
    }).valid,
    false
  );
  assert.equal(
    validateItemInput({
      name: 'Besi 10mm',
      category: 'Besi',
      unit: 'Batang',
      buyPrice: -100,
      sellPrice: 70000,
      stock: 10,
      minStock: 5,
      notes: '',
    }).valid,
    false
  );
  assert.equal(
    validateItemInput({
      name: 'Besi 10mm',
      category: 'Besi',
      unit: 'Batang',
      buyPrice: null,
      sellPrice: null,
      stock: null,
      minStock: 0,
      notes: '',
    }).valid,
    true
  );
});

test('applyStockIn menambah stok dan menginisialisasi stok belum diketahui', () => {
  const res1 = applyStockIn(
    sampleItem,
    20,
    '2026-12-08',
    'PT Indocement',
    'Kiriman pagi',
    '2026-12-08T09:00:00.000Z'
  );
  assert.equal(res1.ok, true);
  if (res1.ok) {
    assert.equal(res1.updatedItem.stock, 70);
    assert.equal(res1.record.stockBefore, 50);
    assert.equal(res1.record.stockAfter, 70);
  }

  const res2 = applyStockIn(
    unknownStockItem,
    4,
    '2026-12-08',
    'Tambang lokal',
    '',
    '2026-12-08T09:10:00.000Z'
  );
  assert.equal(res2.ok, true);
  if (res2.ok) {
    assert.equal(res2.updatedItem.stock, 4);
    assert.equal(res2.record.stockBefore, null);
  }
});

test('applyStockOut memvalidasi ketersediaan stok dan menolak stok belum diketahui', () => {
  const failExceed = applyStockOut(
    sampleItem,
    51,
    '2026-12-08',
    'Rusak',
    '2026-12-08T10:00:00.000Z'
  );
  assert.equal(failExceed.ok, false);

  const failUnknown = applyStockOut(
    unknownStockItem,
    1,
    '2026-12-08',
    'Dipakai',
    '2026-12-08T10:00:00.000Z'
  );
  assert.equal(failUnknown.ok, false);

  const success = applyStockOut(
    sampleItem,
    10,
    '2026-12-08',
    'Pecah di gudang',
    '2026-12-08T10:00:00.000Z'
  );
  assert.equal(success.ok, true);
  if (success.ok) {
    assert.equal(success.updatedItem.stock, 40);
  }
});

test('buildItemSaleTransaction mengurangi stok multi-barang dan membedakan omzet vs margin', () => {
  const itemNoBuyPrice: InventoryItem = {
    ...sampleItem,
    id: 'BRG-0003',
    name: 'Cat Tembok 5kg',
    category: 'Cat',
    unit: 'Kaleng',
    buyPrice: null,
    sellPrice: 120000,
    stock: 15,
  };

  // Penjualan 2 barang sekaligus (1 punya harga beli, 1 tidak) -> estimatedGrossProfit harus null
  const sale = buildItemSaleTransaction(
    [sampleItem, itemNoBuyPrice],
    [
      { itemId: 'BRG-0001', quantity: 5, unitPrice: 65000 },
      { itemId: 'BRG-0003', quantity: 2, unitPrice: 120000 },
    ],
    '2026-12-08',
    'Tunai',
    'Pembeli Pak Budi',
    '2026-12-08T11:00:00.000Z',
    []
  );
  assert.equal(sale.ok, true);
  if (sale.ok) {
    assert.equal(sale.transaction.totalAmount, 5 * 65000 + 2 * 120000);
    assert.equal(sale.transaction.estimatedGrossProfit, null);
    const s1 = sale.updatedItems.find((i) => i.id === 'BRG-0001');
    const s3 = sale.updatedItems.find((i) => i.id === 'BRG-0003');
    assert.equal(s1?.stock, 45);
    assert.equal(s3?.stock, 13);
  }

  // Penjualan barang dengan harga beli lengkap -> hitung estimasi margin
  const saleWithCost = buildItemSaleTransaction(
    [sampleItem],
    [{ itemId: 'BRG-0001', quantity: 4, unitPrice: 65000 }],
    '2026-12-08',
    'QRIS',
    '',
    '2026-12-08T11:30:00.000Z',
    ['TRX-0001']
  );
  assert.equal(saleWithCost.ok, true);
  if (saleWithCost.ok) {
    assert.equal(saleWithCost.transaction.id, 'TRX-0002');
    assert.equal(saleWithCost.transaction.totalAmount, 260000);
    assert.equal(saleWithCost.transaction.estimatedGrossProfit, (65000 - 58000) * 4);
  }

  // Penjualan melebihi stok pada barang yang sama (gabungan 2 baris) -> ditolak
  const oversell = buildItemSaleTransaction(
    [sampleItem],
    [
      { itemId: 'BRG-0001', quantity: 30, unitPrice: 65000 },
      { itemId: 'BRG-0001', quantity: 25, unitPrice: 65000 },
    ],
    '2026-12-08',
    'Tunai',
    '',
    '2026-12-08T12:00:00.000Z',
    []
  );
  assert.equal(oversell.ok, false);
});

test('buildManualRevenueTransaction tidak mengubah stok dan membutuhkan keterangan', () => {
  const failNoNote = buildManualRevenueTransaction(
    150000,
    '2026-12-08',
    'Tunai',
    '   ',
    '2026-12-08T13:00:00.000Z',
    []
  );
  assert.equal(failNoNote.ok, false);

  const okManual = buildManualRevenueTransaction(
    150000,
    '2026-12-08',
    'Tunai',
    'Ongkos kirim material',
    '2026-12-08T13:00:00.000Z',
    ['TRX-0001']
  );
  assert.equal(okManual.ok, true);
  if (okManual.ok) {
    assert.equal(okManual.transaction.type, 'pendapatan_manual');
    assert.equal(okManual.transaction.items.length, 0);
    assert.equal(okManual.transaction.estimatedGrossProfit, null);
    assert.equal(okManual.transaction.totalAmount, 150000);
  }
});

test('calculateRevenueSummary dan calculateDashboardMetrics menghitung rentang waktu tanpa duplikasi', () => {
  const txs: RevenueTransaction[] = [
    {
      id: 'TRX-0001',
      type: 'penjualan_barang',
      date: '2026-12-08',
      items: [],
      totalAmount: 300000,
      estimatedGrossProfit: 40000,
      paymentMethod: 'Tunai',
      notes: '',
      recordedAt: '2026-12-08T09:00:00.000Z',
    },
    // Duplikat ID yang tidak boleh dihitung 2x
    {
      id: 'TRX-0001',
      type: 'penjualan_barang',
      date: '2026-12-08',
      items: [],
      totalAmount: 300000,
      estimatedGrossProfit: 40000,
      paymentMethod: 'Tunai',
      notes: '',
      recordedAt: '2026-12-08T09:00:00.000Z',
    },
    {
      id: 'TRX-0002',
      type: 'pendapatan_manual',
      date: '2026-12-07',
      items: [],
      totalAmount: 200000,
      estimatedGrossProfit: null,
      paymentMethod: 'Transfer',
      notes: 'Manual',
      recordedAt: '2026-12-07T14:00:00.000Z',
    },
    {
      id: 'TRX-0003',
      type: 'pendapatan_manual',
      date: '2026-12-01',
      items: [],
      totalAmount: 500000,
      estimatedGrossProfit: null,
      paymentMethod: 'Tunai',
      notes: 'Awal bulan',
      recordedAt: '2026-12-01T10:00:00.000Z',
    },
  ];

  const summary = calculateRevenueSummary(txs, '2026-12-08');
  assert.equal(summary.todayTotal, 300000);
  assert.equal(summary.todayCount, 1);
  assert.equal(summary.yesterdayTotal, 200000);
  assert.equal(summary.weeklyTotal, 500000);
  assert.equal(summary.monthlyTotal, 1000000);

  const dash = calculateDashboardMetrics([sampleItem, unknownStockItem], txs, '2026-12-08');
  assert.equal(dash.totalItemTypes, 2);
  assert.equal(dash.totalKnownStock, 50);
  assert.equal(dash.unknownStockCount, 1);
  assert.equal(dash.todayRevenue, 300000);
});

test('validateBackupPayload menerima backup valid dan menolak file rusak', () => {
  assert.equal(validateBackupPayload({ foo: 'bar' }).valid, false);
  assert.equal(
    validateBackupPayload({
      appName: 'TB. MALIK TIGA JAYA',
      schemaVersion: 1,
      exportedAt: '2026-12-08T10:00:00.000Z',
      data: {
        items: [{ ...sampleItem, stock: -5 }],
        stockIn: [],
        stockOut: [],
        transactions: [],
        history: [],
      },
    }).valid,
    false
  );

  const valid = validateBackupPayload({
    appName: 'TB. MALIK TIGA JAYA',
    schemaVersion: 1,
    exportedAt: '2026-12-08T10:00:00.000Z',
    data: {
      items: [sampleItem, unknownStockItem],
      stockIn: [],
      stockOut: [],
      transactions: [],
      history: [],
    },
  });
  assert.equal(valid.valid, true);
});

test('generateNextId membuat ID urut dengan benar', () => {
  assert.equal(generateNextId('BRG', []), 'BRG-0001');
  assert.equal(generateNextId('BRG', ['BRG-0001', 'BRG-0009']), 'BRG-0010');
});
