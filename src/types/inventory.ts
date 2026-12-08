export type NavPage =
  | 'beranda'
  | 'barang'
  | 'stok-masuk'
  | 'stok-keluar'
  | 'pendapatan'
  | 'riwayat';

export const ITEM_CATEGORIES = [
  'Semen',
  'Pasir',
  'Batu',
  'Besi',
  'Cat',
  'Pipa',
  'Listrik',
  'Peralatan',
  'Keramik',
  'Kayu',
  'Lainnya',
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const COMMON_UNITS = [
  'Sak',
  'Kg',
  'm³',
  'Batang',
  'Kaleng',
  'Pcs',
  'Meter',
  'Dus',
  'Lembar',
  'Roll',
  'Set',
  'Unit',
  'Bungkus',
  'Karung',
] as const;

export const PAYMENT_METHODS = [
  'Tunai',
  'Transfer',
  'QRIS',
  'Tempo / Bon',
  'Lainnya',
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number] | '';

export type StockStatus = 'tersedia' | 'menipis' | 'habis' | 'belum_diketahui';

export interface InventoryItem {
  id: string;
  name: string;
  category: ItemCategory;
  unit: string;
  buyPrice: number | null;
  sellPrice: number | null;
  /** null berarti stok belum diketahui (tidak dianggap nol) */
  stock: number | null;
  minStock: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockInRecord {
  id: string;
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  date: string; // YYYY-MM-DD
  supplier: string;
  notes: string;
  stockBefore: number | null;
  stockAfter: number;
  recordedAt: string; // ISO timestamp
}

export interface StockOutRecord {
  id: string;
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  date: string; // YYYY-MM-DD
  reason: string;
  stockBefore: number;
  stockAfter: number;
  recordedAt: string; // ISO timestamp
}

export interface SaleLineItem {
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  buyPriceSnapshot: number | null;
  subtotal: number;
}

export type RevenueTransactionType = 'penjualan_barang' | 'pendapatan_manual';

export interface RevenueTransaction {
  id: string;
  type: RevenueTransactionType;
  date: string; // YYYY-MM-DD
  items: SaleLineItem[];
  totalAmount: number;
  /** Diisi hanya jika seluruh barang terjual memiliki harga beli; jika tidak, null */
  estimatedGrossProfit: number | null;
  paymentMethod: PaymentMethod;
  notes: string;
  recordedAt: string; // ISO timestamp
}

export type ActivityType =
  | 'barang_ditambah'
  | 'barang_diedit'
  | 'barang_dihapus'
  | 'stok_masuk'
  | 'stok_keluar'
  | 'penjualan'
  | 'pendapatan_manual';

export interface ActivityLog {
  id: string;
  timestamp: string; // ISO
  date: string; // YYYY-MM-DD
  type: ActivityType;
  targetName: string;
  itemId?: string;
  referenceId?: string;
  quantityText: string;
  notes: string;
}

export interface AppDatabaseState {
  items: InventoryItem[];
  stockIn: StockInRecord[];
  stockOut: StockOutRecord[];
  transactions: RevenueTransaction[];
  history: ActivityLog[];
  lastSavedAt: string | null;
}

export interface BackupPayload {
  appName: 'TB. MALIK TIGA JAYA';
  schemaVersion: 1;
  exportedAt: string;
  data: {
    items: InventoryItem[];
    stockIn: StockInRecord[];
    stockOut: StockOutRecord[];
    transactions: RevenueTransaction[];
    history: ActivityLog[];
  };
}

export interface AutoBackupSnapshot {
  id: string;
  createdAt: string;
  itemCount: number;
  transactionCount: number;
  payload: BackupPayload;
}

export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  barang_ditambah: 'Barang Ditambahkan',
  barang_diedit: 'Barang Diedit',
  barang_dihapus: 'Barang Dihapus',
  stok_masuk: 'Stok Masuk',
  stok_keluar: 'Stok Keluar',
  penjualan: 'Transaksi Penjualan',
  pendapatan_manual: 'Pendapatan Manual',
};
