import {
  ActivityLog,
  BackupPayload,
  ITEM_CATEGORIES,
  InventoryItem,
  ItemCategory,
  PaymentMethod,
  RevenueTransaction,
  SaleLineItem,
  StockInRecord,
  StockOutRecord,
  StockStatus,
} from '../types/inventory';
import { formatNumber, formatRupiah, shiftDateString } from './format';

export interface ItemInput {
  name: string;
  category: ItemCategory;
  unit: string;
  buyPrice: number | null;
  sellPrice: number | null;
  stock: number | null;
  minStock: number;
  notes: string;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function getStockStatus(stock: number | null, minStock: number): StockStatus {
  if (stock === null) return 'belum_diketahui';
  if (stock <= 0) return 'habis';
  if (stock <= minStock) return 'menipis';
  return 'tersedia';
}

export function getStockStatusLabel(status: StockStatus): string {
  switch (status) {
    case 'tersedia':
      return 'Stok tersedia';
    case 'menipis':
      return 'Stok menipis';
    case 'habis':
      return 'Stok habis';
    case 'belum_diketahui':
      return 'Belum diketahui';
  }
}

export function generateNextId(prefix: string, existingIds: string[]): string {
  let maxNum = 0;
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escaped}-(\\d+)$`);
  for (const id of existingIds) {
    const match = pattern.exec(id);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!Number.isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function createUniqueRecordId(prefix: string, nowIso: string): string {
  const compactDate = nowIso.slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  const ms = String(Date.now()).slice(-4);
  return `${prefix}-${compactDate}-${ms}${rand}`;
}

export function validateItemInput(input: ItemInput): ValidationResult {
  const name = input.name.trim();
  if (!name) {
    return { valid: false, error: 'Nama barang wajib diisi.' };
  }
  if (!ITEM_CATEGORIES.includes(input.category)) {
    return { valid: false, error: 'Kategori barang tidak valid.' };
  }
  const unit = input.unit.trim();
  if (!unit) {
    return { valid: false, error: 'Satuan barang wajib diisi.' };
  }
  if (input.buyPrice !== null) {
    if (!Number.isFinite(input.buyPrice) || input.buyPrice < 0) {
      return { valid: false, error: 'Harga beli tidak boleh negatif.' };
    }
  }
  if (input.sellPrice !== null) {
    if (!Number.isFinite(input.sellPrice) || input.sellPrice < 0) {
      return { valid: false, error: 'Harga jual tidak boleh negatif.' };
    }
  }
  if (input.stock !== null) {
    if (!Number.isFinite(input.stock) || input.stock < 0) {
      return { valid: false, error: 'Jumlah stok tidak boleh negatif.' };
    }
  }
  if (!Number.isFinite(input.minStock) || input.minStock < 0) {
    return { valid: false, error: 'Batas minimum stok tidak boleh negatif.' };
  }
  return { valid: true };
}

export interface StockInResult {
  ok: true;
  updatedItem: InventoryItem;
  record: StockInRecord;
  activity: ActivityLog;
}

export interface OperationError {
  ok: false;
  error: string;
}

export function applyStockIn(
  item: InventoryItem | undefined,
  quantity: number,
  date: string,
  supplier: string,
  notes: string,
  nowIso: string
): StockInResult | OperationError {
  if (!item) {
    return { ok: false, error: 'Pilih barang terlebih dahulu.' };
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return { ok: false, error: 'Jumlah barang masuk harus lebih dari 0.' };
  }
  if (!date.trim()) {
    return { ok: false, error: 'Tanggal wajib diisi.' };
  }

  const stockBefore = item.stock;
  const stockAfter = Number(((stockBefore ?? 0) + quantity).toFixed(4));

  const updatedItem: InventoryItem = {
    ...item,
    stock: stockAfter,
    updatedAt: nowIso,
  };

  const recordId = createUniqueRecordId('IN', nowIso);
  const cleanSupplier = supplier.trim();
  const cleanNotes = notes.trim();

  const record: StockInRecord = {
    id: recordId,
    itemId: item.id,
    itemName: item.name,
    unit: item.unit,
    quantity,
    date,
    supplier: cleanSupplier,
    notes: cleanNotes,
    stockBefore,
    stockAfter,
    recordedAt: nowIso,
  };

  const noteParts: string[] = [];
  if (cleanSupplier) noteParts.push(`Pemasok: ${cleanSupplier}`);
  if (stockBefore === null) {
    noteParts.push(`Stok awal sebelumnya belum diketahui, kini ${formatNumber(stockAfter)} ${item.unit}`);
  } else {
    noteParts.push(`Stok ${formatNumber(stockBefore)} → ${formatNumber(stockAfter)} ${item.unit}`);
  }
  if (cleanNotes) noteParts.push(cleanNotes);

  const activity: ActivityLog = {
    id: createUniqueRecordId('LOG', nowIso),
    timestamp: nowIso,
    date,
    type: 'stok_masuk',
    targetName: item.name,
    itemId: item.id,
    referenceId: recordId,
    quantityText: `+${formatNumber(quantity)} ${item.unit}`,
    notes: noteParts.join(' · '),
  };

  return { ok: true, updatedItem, record, activity };
}

export interface StockOutResult {
  ok: true;
  updatedItem: InventoryItem;
  record: StockOutRecord;
  activity: ActivityLog;
}

export function applyStockOut(
  item: InventoryItem | undefined,
  quantity: number,
  date: string,
  reason: string,
  nowIso: string
): StockOutResult | OperationError {
  if (!item) {
    return { ok: false, error: 'Pilih barang terlebih dahulu.' };
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return { ok: false, error: 'Jumlah barang keluar harus lebih dari 0.' };
  }
  if (!date.trim()) {
    return { ok: false, error: 'Tanggal wajib diisi.' };
  }
  if (item.stock === null) {
    return {
      ok: false,
      error: `Stok "${item.name}" masih berstatus belum diketahui. Perbarui jumlah stok di Data Barang terlebih dahulu sebelum mencatat stok keluar.`,
    };
  }
  if (quantity > item.stock) {
    return {
      ok: false,
      error: `Jumlah keluar (${formatNumber(quantity)} ${item.unit}) melebihi stok tersedia (${formatNumber(item.stock)} ${item.unit}).`,
    };
  }

  const stockBefore = item.stock;
  const stockAfter = Number((stockBefore - quantity).toFixed(4));

  const updatedItem: InventoryItem = {
    ...item,
    stock: stockAfter,
    updatedAt: nowIso,
  };

  const recordId = createUniqueRecordId('OUT', nowIso);
  const cleanReason = reason.trim();

  const record: StockOutRecord = {
    id: recordId,
    itemId: item.id,
    itemName: item.name,
    unit: item.unit,
    quantity,
    date,
    reason: cleanReason,
    stockBefore,
    stockAfter,
    recordedAt: nowIso,
  };

  const noteParts: string[] = [
    `Stok ${formatNumber(stockBefore)} → ${formatNumber(stockAfter)} ${item.unit}`,
  ];
  if (cleanReason) noteParts.push(cleanReason);

  const activity: ActivityLog = {
    id: createUniqueRecordId('LOG', nowIso),
    timestamp: nowIso,
    date,
    type: 'stok_keluar',
    targetName: item.name,
    itemId: item.id,
    referenceId: recordId,
    quantityText: `-${formatNumber(quantity)} ${item.unit}`,
    notes: noteParts.join(' · '),
  };

  return { ok: true, updatedItem, record, activity };
}

export interface SaleCartInputLine {
  itemId: string;
  quantity: number;
  unitPrice: number;
}

export interface SaleTransactionResult {
  ok: true;
  updatedItems: InventoryItem[];
  transaction: RevenueTransaction;
  activity: ActivityLog;
}

export function buildItemSaleTransaction(
  items: InventoryItem[],
  cartLines: SaleCartInputLine[],
  date: string,
  paymentMethod: PaymentMethod,
  notes: string,
  nowIso: string,
  existingTransactionIds: string[]
): SaleTransactionResult | OperationError {
  if (!date.trim()) {
    return { ok: false, error: 'Tanggal transaksi wajib diisi.' };
  }
  if (cartLines.length === 0) {
    return { ok: false, error: 'Tambahkan minimal satu barang ke daftar penjualan.' };
  }

  const itemMap = new Map<string, InventoryItem>();
  for (const item of items) {
    itemMap.set(item.id, item);
  }

  // Hitung total kebutuhan stok per itemId untuk mencegah overselling bila barang sama muncul >1 baris
  const requestedQtyByItem = new Map<string, number>();

  for (const line of cartLines) {
    const item = itemMap.get(line.itemId);
    if (!item) {
      return { ok: false, error: 'Salah satu barang dalam daftar tidak ditemukan.' };
    }
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
      return { ok: false, error: `Jumlah untuk "${item.name}" harus lebih dari 0.` };
    }
    if (!Number.isFinite(line.unitPrice) || line.unitPrice < 0) {
      return { ok: false, error: `Harga satuan untuk "${item.name}" tidak boleh negatif.` };
    }
    requestedQtyByItem.set(
      item.id,
      Number(((requestedQtyByItem.get(item.id) ?? 0) + line.quantity).toFixed(4))
    );
  }

  for (const [itemId, totalQty] of requestedQtyByItem.entries()) {
    const item = itemMap.get(itemId)!;
    if (item.stock === null) {
      return {
        ok: false,
        error: `Stok "${item.name}" belum diketahui. Perbarui jumlah stok di Data Barang terlebih dahulu.`,
      };
    }
    if (totalQty > item.stock) {
      return {
        ok: false,
        error: `Stok "${item.name}" tidak mencukupi (tersedia ${formatNumber(item.stock)} ${item.unit}, diminta ${formatNumber(totalQty)} ${item.unit}).`,
      };
    }
  }

  const saleItems: SaleLineItem[] = [];
  let totalAmount = 0;
  let allHaveBuyPrice = true;
  let totalCost = 0;

  for (const line of cartLines) {
    const item = itemMap.get(line.itemId)!;
    const subtotal = Math.round(line.quantity * line.unitPrice);
    totalAmount += subtotal;
    if (item.buyPrice === null) {
      allHaveBuyPrice = false;
    } else {
      totalCost += Math.round(line.quantity * item.buyPrice);
    }

    saleItems.push({
      itemId: item.id,
      itemName: item.name,
      unit: item.unit,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      buyPriceSnapshot: item.buyPrice,
      subtotal,
    });
  }

  // Kurangi stok setiap barang yang terjual secara konsisten
  const updatedItems: InventoryItem[] = [];
  for (const [itemId, totalQty] of requestedQtyByItem.entries()) {
    const item = itemMap.get(itemId)!;
    updatedItems.push({
      ...item,
      stock: Number(((item.stock as number) - totalQty).toFixed(4)),
      updatedAt: nowIso,
    });
  }

  const txId = generateNextId('TRX', existingTransactionIds);
  const cleanNotes = notes.trim();
  const estimatedGrossProfit = allHaveBuyPrice ? totalAmount - totalCost : null;

  const transaction: RevenueTransaction = {
    id: txId,
    type: 'penjualan_barang',
    date,
    items: saleItems,
    totalAmount,
    estimatedGrossProfit,
    paymentMethod,
    notes: cleanNotes,
    recordedAt: nowIso,
  };

  const summaryItems = saleItems
    .map((li) => `${li.itemName} (${formatNumber(li.quantity)} ${li.unit})`)
    .join(', ');

  const noteParts: string[] = [summaryItems];
  if (paymentMethod) noteParts.push(`Bayar: ${paymentMethod}`);
  if (cleanNotes) noteParts.push(cleanNotes);

  const activity: ActivityLog = {
    id: createUniqueRecordId('LOG', nowIso),
    timestamp: nowIso,
    date,
    type: 'penjualan',
    targetName: `Penjualan ${txId}`,
    itemId: saleItems.length === 1 ? saleItems[0].itemId : undefined,
    referenceId: txId,
    quantityText: formatRupiah(totalAmount),
    notes: noteParts.join(' · '),
  };

  return { ok: true, updatedItems, transaction, activity };
}

export interface ManualRevenueResult {
  ok: true;
  transaction: RevenueTransaction;
  activity: ActivityLog;
}

export function buildManualRevenueTransaction(
  amount: number,
  date: string,
  paymentMethod: PaymentMethod,
  notes: string,
  nowIso: string,
  existingTransactionIds: string[]
): ManualRevenueResult | OperationError {
  if (!date.trim()) {
    return { ok: false, error: 'Tanggal pendapatan wajib diisi.' };
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'Nominal pendapatan harus lebih dari 0.' };
  }
  const cleanNotes = notes.trim();
  if (!cleanNotes) {
    return { ok: false, error: 'Keterangan pendapatan manual wajib diisi.' };
  }

  const txId = generateNextId('TRX', existingTransactionIds);
  const roundedAmount = Math.round(amount);

  const transaction: RevenueTransaction = {
    id: txId,
    type: 'pendapatan_manual',
    date,
    items: [],
    totalAmount: roundedAmount,
    estimatedGrossProfit: null,
    paymentMethod,
    notes: cleanNotes,
    recordedAt: nowIso,
  };

  const noteParts: string[] = [cleanNotes];
  if (paymentMethod) noteParts.push(`Bayar: ${paymentMethod}`);
  noteParts.push('Tanpa pengurangan stok');

  const activity: ActivityLog = {
    id: createUniqueRecordId('LOG', nowIso),
    timestamp: nowIso,
    date,
    type: 'pendapatan_manual',
    targetName: `Pendapatan Manual ${txId}`,
    referenceId: txId,
    quantityText: formatRupiah(roundedAmount),
    notes: noteParts.join(' · '),
  };

  return { ok: true, transaction, activity };
}

export interface RevenueSummary {
  todayTotal: number;
  todayCount: number;
  yesterdayTotal: number;
  yesterdayCount: number;
  weeklyTotal: number;
  weeklyCount: number;
  monthlyTotal: number;
  monthlyCount: number;
  todayEstimatedProfit: number | null;
  todayHasPartialCostData: boolean;
}

export function calculateRevenueSummary(
  transactions: RevenueTransaction[],
  todayStr: string
): RevenueSummary {
  const yesterdayStr = shiftDateString(todayStr, -1);
  const weekStartStr = shiftDateString(todayStr, -6); // 7 hari termasuk hari ini
  const monthPrefix = todayStr.slice(0, 7); // YYYY-MM

  let todayTotal = 0;
  let todayCount = 0;
  let yesterdayTotal = 0;
  let yesterdayCount = 0;
  let weeklyTotal = 0;
  let weeklyCount = 0;
  let monthlyTotal = 0;
  let monthlyCount = 0;

  let todayProfitSum = 0;
  let todayProfitTxCount = 0;
  let todayMissingCost = false;

  // Pastikan setiap ID transaksi hanya dihitung satu kali
  const seenIds = new Set<string>();

  for (const tx of transactions) {
    if (seenIds.has(tx.id)) continue;
    seenIds.add(tx.id);

    if (tx.date === todayStr) {
      todayTotal += tx.totalAmount;
      todayCount += 1;
      if (tx.type === 'penjualan_barang' && tx.estimatedGrossProfit !== null) {
        todayProfitSum += tx.estimatedGrossProfit;
        todayProfitTxCount += 1;
      } else {
        todayMissingCost = true;
      }
    }

    if (tx.date === yesterdayStr) {
      yesterdayTotal += tx.totalAmount;
      yesterdayCount += 1;
    }

    if (tx.date >= weekStartStr && tx.date <= todayStr) {
      weeklyTotal += tx.totalAmount;
      weeklyCount += 1;
    }

    if (tx.date.startsWith(monthPrefix)) {
      monthlyTotal += tx.totalAmount;
      monthlyCount += 1;
    }
  }

  return {
    todayTotal,
    todayCount,
    yesterdayTotal,
    yesterdayCount,
    weeklyTotal,
    weeklyCount,
    monthlyTotal,
    monthlyCount,
    todayEstimatedProfit: todayProfitTxCount > 0 ? todayProfitSum : null,
    todayHasPartialCostData: todayProfitTxCount > 0 && todayMissingCost,
  };
}

export interface DashboardMetrics {
  totalItemTypes: number;
  totalKnownStock: number;
  unknownStockCount: number;
  lowStockItems: InventoryItem[];
  outOfStockItems: InventoryItem[];
  todayRevenue: number;
  todayTransactionCount: number;
}

export function calculateDashboardMetrics(
  items: InventoryItem[],
  transactions: RevenueTransaction[],
  todayStr: string
): DashboardMetrics {
  let totalKnownStock = 0;
  let unknownStockCount = 0;
  const lowStockItems: InventoryItem[] = [];
  const outOfStockItems: InventoryItem[] = [];

  for (const item of items) {
    const status = getStockStatus(item.stock, item.minStock);
    if (item.stock === null) {
      unknownStockCount += 1;
    } else {
      totalKnownStock += item.stock;
    }

    if (status === 'menipis') {
      lowStockItems.push(item);
    } else if (status === 'habis') {
      outOfStockItems.push(item);
    }
  }

  const rev = calculateRevenueSummary(transactions, todayStr);

  return {
    totalItemTypes: items.length,
    totalKnownStock: Number(totalKnownStock.toFixed(2)),
    unknownStockCount,
    lowStockItems,
    outOfStockItems,
    todayRevenue: rev.todayTotal,
    todayTransactionCount: rev.todayCount,
  };
}

export interface BackupValidationSuccess {
  valid: true;
  payload: BackupPayload;
}

export interface BackupValidationFailure {
  valid: false;
  error: string;
}

export function validateBackupPayload(
  raw: unknown
): BackupValidationSuccess | BackupValidationFailure {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Format file JSON tidak valid.' };
  }

  const obj = raw as Record<string, unknown>;
  if (obj.appName !== 'TB. MALIK TIGA JAYA') {
    return {
      valid: false,
      error: 'File backup bukan berasal dari aplikasi TB. MALIK TIGA JAYA.',
    };
  }
  if (obj.schemaVersion !== 1) {
    return { valid: false, error: 'Versi format backup tidak didukung.' };
  }

  const data = obj.data as Record<string, unknown> | undefined;
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Bagian data pada file backup tidak ditemukan.' };
  }

  const arrayKeys = ['items', 'stockIn', 'stockOut', 'transactions', 'history'] as const;
  for (const key of arrayKeys) {
    if (!Array.isArray(data[key])) {
      return {
        valid: false,
        error: `Struktur backup rusak: daftar "${key}" tidak valid.`,
      };
    }
  }

  const items = data.items as InventoryItem[];
  const seenItemIds = new Set<string>();
  for (const item of items) {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      typeof item.name !== 'string' ||
      !item.name.trim() ||
      typeof item.unit !== 'string' ||
      !item.unit.trim()
    ) {
      return { valid: false, error: 'Terdapat data barang yang tidak lengkap pada file backup.' };
    }
    if (seenItemIds.has(item.id)) {
      return { valid: false, error: `Terdapat ID barang duplikat (${item.id}) pada file backup.` };
    }
    seenItemIds.add(item.id);
    if (item.stock !== null && (typeof item.stock !== 'number' || item.stock < 0)) {
      return { valid: false, error: `Nilai stok untuk "${item.name}" tidak valid.` };
    }
    if (typeof item.minStock !== 'number' || item.minStock < 0) {
      return { valid: false, error: `Batas minimum stok untuk "${item.name}" tidak valid.` };
    }
    if (item.buyPrice !== null && (typeof item.buyPrice !== 'number' || item.buyPrice < 0)) {
      return { valid: false, error: `Harga beli untuk "${item.name}" tidak valid.` };
    }
    if (item.sellPrice !== null && (typeof item.sellPrice !== 'number' || item.sellPrice < 0)) {
      return { valid: false, error: `Harga jual untuk "${item.name}" tidak valid.` };
    }
  }

  const transactions = data.transactions as RevenueTransaction[];
  const seenTxIds = new Set<string>();
  for (const tx of transactions) {
    if (
      !tx ||
      typeof tx !== 'object' ||
      typeof tx.id !== 'string' ||
      !tx.id.trim() ||
      typeof tx.date !== 'string' ||
      typeof tx.totalAmount !== 'number' ||
      tx.totalAmount < 0 ||
      (tx.type !== 'penjualan_barang' && tx.type !== 'pendapatan_manual')
    ) {
      return { valid: false, error: 'Terdapat data transaksi pendapatan yang tidak valid.' };
    }
    if (seenTxIds.has(tx.id)) {
      return { valid: false, error: `Terdapat ID transaksi duplikat (${tx.id}) pada file backup.` };
    }
    seenTxIds.add(tx.id);
  }

  return {
    valid: true,
    payload: raw as BackupPayload,
  };
}
