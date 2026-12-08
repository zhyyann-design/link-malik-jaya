import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutGrid,
  Package,
  ArrowDownToLine,
  ArrowUpFromLine,
  Wallet,
  History,
  Save,
  Download,
  Check,
  AlertCircle,
} from 'lucide-react';
import {
  ActivityLog,
  AppDatabaseState,
  AutoBackupSnapshot,
  BackupPayload,
  InventoryItem,
  NavPage,
  PaymentMethod,
} from './types/inventory';
import {
  deleteItemAtomic,
  getAutoBackupSnapshots,
  loadFullDatabaseState,
  restoreFromBackupAtomic,
  saveAutoBackupSnapshot,
  saveItemAtomic,
  saveManualRevenueAtomic,
  saveSaleTransactionAtomic,
  saveStockInAtomic,
  saveStockOutAtomic,
  syncAndVerifyFullState,
} from './db/indexedDb';
import {
  ItemInput,
  SaleCartInputLine,
  applyStockIn,
  applyStockOut,
  buildItemSaleTransaction,
  buildManualRevenueTransaction,
  createUniqueRecordId,
  generateNextId,
} from './utils/inventoryLogic';
import { formatNumber, formatRupiah, getLocalDateString } from './utils/format';
import { createBackupPayload } from './utils/exportData';
import { buildDemoBackupPayload } from './utils/demoData';
import { BrandLogo } from './components/BrandLogo';
import { BackupModal } from './components/BackupModal';
import { ToastBanner, ToastMessage } from './components/ToastBanner';
import { DashboardPage } from './pages/DashboardPage';
import { ItemsPage } from './pages/ItemsPage';
import { StockInPage } from './pages/StockInPage';
import { StockOutPage } from './pages/StockOutPage';
import { RevenuePage } from './pages/RevenuePage';
import { HistoryPage } from './pages/HistoryPage';

const PREF_AUTO_BACKUP_KEY = 'tb_mtj_auto_backup_enabled';

const NAV_ITEMS: Array<{
  id: NavPage;
  label: string;
  mobileLabel: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'beranda', label: 'Beranda', mobileLabel: 'Beranda', icon: LayoutGrid },
  { id: 'barang', label: 'Data Barang', mobileLabel: 'Barang', icon: Package },
  { id: 'stok-masuk', label: 'Stok Masuk', mobileLabel: 'Masuk', icon: ArrowDownToLine },
  { id: 'stok-keluar', label: 'Stok Keluar', mobileLabel: 'Keluar', icon: ArrowUpFromLine },
  { id: 'pendapatan', label: 'Pendapatan', mobileLabel: 'Omzet', icon: Wallet },
  { id: 'riwayat', label: 'Riwayat', mobileLabel: 'Riwayat', icon: History },
];

type SaveStatus = 'tersimpan' | 'menyimpan' | 'gagal';

const EMPTY_STATE: AppDatabaseState = {
  items: [],
  stockIn: [],
  stockOut: [],
  transactions: [],
  history: [],
  lastSavedAt: null,
};

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>('beranda');
  const [dbState, setDbState] = useState<AppDatabaseState>(EMPTY_STATE);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('tersimpan');
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [autoSnapshots, setAutoSnapshots] = useState<AutoBackupSnapshot[]>([]);
  const [autoBackupEnabled, setAutoBackupEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(PREF_AUTO_BACKUP_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), type, text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4200);
  }, []);

  // Muat data awal dari IndexedDB
  const reloadFromDb = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [loaded, snapshots] = await Promise.all([
        loadFullDatabaseState(),
        getAutoBackupSnapshots(),
      ]);
      setDbState(loaded);
      setAutoSnapshots(snapshots);
      setSaveStatus('tersimpan');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memuat database lokal IndexedDB.';
      setLoadError(msg);
      setSaveStatus('gagal');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reloadFromDb();
  }, [reloadFromDb]);

  const maybeSaveAutoSnapshot = useCallback(
    async (nextState: AppDatabaseState) => {
      if (!autoBackupEnabled) return;
      try {
        const payload = createBackupPayload(nextState);
        const list = await saveAutoBackupSnapshot(payload);
        setAutoSnapshots(list);
      } catch {
        // Jangan gagalkan operasi utama jika snapshot sekunder gagal
      }
    },
    [autoBackupEnabled]
  );

  // Tombol utama: SIMPAN DATA (verifikasi baca-ulang IndexedDB sebelum tampilkan notifikasi sukses)
  const handleExplicitSave = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setSaveStatus('menyimpan');
    try {
      const savedAt = await syncAndVerifyFullState(dbState);
      const nextState: AppDatabaseState = { ...dbState, lastSavedAt: savedAt };
      setDbState(nextState);
      setSaveStatus('tersimpan');
      await maybeSaveAutoSnapshot(nextState);
      notify('success', 'Seluruh data berhasil disimpan dan terverifikasi di penyimpanan lokal.');
    } catch (err) {
      setSaveStatus('gagal');
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan data ke IndexedDB. Coba lagi atau unduh backup.';
      notify('error', msg);
    } finally {
      inFlightRef.current = false;
    }
  };

  const handleToggleAutoBackup = (enabled: boolean) => {
    setAutoBackupEnabled(enabled);
    try {
      localStorage.setItem(PREF_AUTO_BACKUP_KEY, String(enabled));
    } catch {
      // Abaikan jika storage preferensi dibatasi
    }
    notify(
      'success',
      enabled ? 'Cadangan otomatis lokal diaktifkan.' : 'Cadangan otomatis lokal dinonaktifkan.'
    );
  };

  const handleCreateSnapshotNow = async () => {
    try {
      const payload = createBackupPayload(dbState);
      const list = await saveAutoBackupSnapshot(payload);
      setAutoSnapshots(list);
      notify('success', 'Salinan cadangan lokal berhasil dibuat.');
    } catch {
      notify('error', 'Gagal membuat salinan cadangan lokal.');
    }
  };

  // CRUD Barang
  const handleAddItem = async (input: ItemInput): Promise<boolean> => {
    if (inFlightRef.current) return false;
    inFlightRef.current = true;
    setSaveStatus('menyimpan');
    try {
      const nowIso = new Date().toISOString();
      const today = getLocalDateString();
      const newId = generateNextId(
        'BRG',
        dbState.items.map((i) => i.id)
      );

      const newItem: InventoryItem = {
        id: newId,
        name: input.name.trim(),
        category: input.category,
        unit: input.unit.trim(),
        buyPrice: input.buyPrice,
        sellPrice: input.sellPrice,
        stock: input.stock,
        minStock: input.minStock,
        notes: input.notes.trim(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const activity: ActivityLog = {
        id: createUniqueRecordId('LOG', nowIso),
        timestamp: nowIso,
        date: today,
        type: 'barang_ditambah',
        targetName: newItem.name,
        itemId: newItem.id,
        referenceId: newItem.id,
        quantityText:
          newItem.stock === null
            ? 'Stok belum diketahui'
            : `${formatNumber(newItem.stock)} ${newItem.unit}`,
        notes: `Kategori: ${newItem.category}${
          newItem.sellPrice !== null ? ` · Harga jual: ${formatRupiah(newItem.sellPrice)}` : ''
        }`,
      };

      const savedAt = await saveItemAtomic(newItem, activity);
      const nextState: AppDatabaseState = {
        ...dbState,
        items: [...dbState.items, newItem].sort((a, b) => a.name.localeCompare(b.name, 'id-ID')),
        history: [activity, ...dbState.history],
        lastSavedAt: savedAt,
      };
      setDbState(nextState);
      setSaveStatus('tersimpan');
      await maybeSaveAutoSnapshot(nextState);
      notify('success', `Barang "${newItem.name}" (${newItem.id}) berhasil ditambahkan.`);
      return true;
    } catch {
      setSaveStatus('gagal');
      notify('error', 'Gagal menyimpan barang baru ke penyimpanan lokal.');
      return false;
    } finally {
      inFlightRef.current = false;
    }
  };

  const handleUpdateItem = async (id: string, input: ItemInput): Promise<boolean> => {
    if (inFlightRef.current) return false;
    const existing = dbState.items.find((i) => i.id === id);
    if (!existing) return false;

    inFlightRef.current = true;
    setSaveStatus('menyimpan');
    try {
      const nowIso = new Date().toISOString();
      const today = getLocalDateString();

      const updatedItem: InventoryItem = {
        ...existing,
        name: input.name.trim(),
        category: input.category,
        unit: input.unit.trim(),
        buyPrice: input.buyPrice,
        sellPrice: input.sellPrice,
        stock: input.stock,
        minStock: input.minStock,
        notes: input.notes.trim(),
        updatedAt: nowIso,
      };

      const changes: string[] = [];
      if (existing.name !== updatedItem.name) {
        changes.push(`Nama: "${existing.name}" → "${updatedItem.name}"`);
      }
      if (existing.stock !== updatedItem.stock) {
        const beforeStr = existing.stock === null ? 'Belum diketahui' : formatNumber(existing.stock);
        const afterStr =
          updatedItem.stock === null ? 'Belum diketahui' : formatNumber(updatedItem.stock);
        changes.push(`Stok: ${beforeStr} → ${afterStr} ${updatedItem.unit}`);
      }
      if (existing.sellPrice !== updatedItem.sellPrice) {
        changes.push(`Harga jual: ${formatRupiah(updatedItem.sellPrice)}`);
      }
      if (existing.category !== updatedItem.category) {
        changes.push(`Kategori: ${updatedItem.category}`);
      }

      const activity: ActivityLog = {
        id: createUniqueRecordId('LOG', nowIso),
        timestamp: nowIso,
        date: today,
        type: 'barang_diedit',
        targetName: updatedItem.name,
        itemId: updatedItem.id,
        referenceId: updatedItem.id,
        quantityText:
          updatedItem.stock === null
            ? 'Belum diketahui'
            : `${formatNumber(updatedItem.stock)} ${updatedItem.unit}`,
        notes: changes.length > 0 ? changes.join(' · ') : 'Detail barang diperbarui',
      };

      const savedAt = await saveItemAtomic(updatedItem, activity);
      const nextState: AppDatabaseState = {
        ...dbState,
        items: dbState.items
          .map((i) => (i.id === id ? updatedItem : i))
          .sort((a, b) => a.name.localeCompare(b.name, 'id-ID')),
        history: [activity, ...dbState.history],
        lastSavedAt: savedAt,
      };
      setDbState(nextState);
      setSaveStatus('tersimpan');
      await maybeSaveAutoSnapshot(nextState);
      notify('success', `Perubahan barang "${updatedItem.name}" tersimpan.`);
      return true;
    } catch {
      setSaveStatus('gagal');
      notify('error', 'Gagal menyimpan perubahan barang.');
      return false;
    } finally {
      inFlightRef.current = false;
    }
  };

  const handleDeleteItem = async (item: InventoryItem): Promise<boolean> => {
    if (inFlightRef.current) return false;
    inFlightRef.current = true;
    setSaveStatus('menyimpan');
    try {
      const nowIso = new Date().toISOString();
      const today = getLocalDateString();

      const activity: ActivityLog = {
        id: createUniqueRecordId('LOG', nowIso),
        timestamp: nowIso,
        date: today,
        type: 'barang_dihapus',
        targetName: item.name,
        itemId: item.id,
        referenceId: item.id,
        quantityText:
          item.stock === null ? 'Belum diketahui' : `${formatNumber(item.stock)} ${item.unit}`,
        notes: `Barang (${item.id}, ${item.category}) dihapus dari daftar aktif`,
      };

      const savedAt = await deleteItemAtomic(item.id, activity);
      const nextState: AppDatabaseState = {
        ...dbState,
        items: dbState.items.filter((i) => i.id !== item.id),
        history: [activity, ...dbState.history],
        lastSavedAt: savedAt,
      };
      setDbState(nextState);
      setSaveStatus('tersimpan');
      await maybeSaveAutoSnapshot(nextState);
      notify('success', `Barang "${item.name}" telah dihapus.`);
      return true;
    } catch {
      setSaveStatus('gagal');
      notify('error', 'Gagal menghapus barang dari penyimpanan lokal.');
      return false;
    } finally {
      inFlightRef.current = false;
    }
  };

  // Stok Masuk
  const handleRecordStockIn = async (params: {
    itemId: string;
    quantity: number;
    date: string;
    supplier: string;
    notes: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (inFlightRef.current) return { ok: false, error: 'Sedang memproses transaksi lain.' };
    const target = dbState.items.find((i) => i.id === params.itemId);
    const nowIso = new Date().toISOString();
    const res = applyStockIn(
      target,
      params.quantity,
      params.date,
      params.supplier,
      params.notes,
      nowIso
    );
    if (!res.ok) return res;

    inFlightRef.current = true;
    setSaveStatus('menyimpan');
    try {
      const savedAt = await saveStockInAtomic(res.updatedItem, res.record, res.activity);
      const nextState: AppDatabaseState = {
        ...dbState,
        items: dbState.items.map((i) => (i.id === res.updatedItem.id ? res.updatedItem : i)),
        stockIn: [res.record, ...dbState.stockIn],
        history: [res.activity, ...dbState.history],
        lastSavedAt: savedAt,
      };
      setDbState(nextState);
      setSaveStatus('tersimpan');
      await maybeSaveAutoSnapshot(nextState);
      notify(
        'success',
        `Stok masuk ${res.record.itemName} (+${formatNumber(res.record.quantity)} ${res.record.unit}) tersimpan.`
      );
      return { ok: true };
    } catch {
      setSaveStatus('gagal');
      notify('error', 'Gagal menyimpan stok masuk. Stok tidak berubah.');
      return { ok: false, error: 'Gagal menyimpan stok masuk ke IndexedDB.' };
    } finally {
      inFlightRef.current = false;
    }
  };

  // Stok Keluar
  const handleRecordStockOut = async (params: {
    itemId: string;
    quantity: number;
    date: string;
    reason: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (inFlightRef.current) return { ok: false, error: 'Sedang memproses transaksi lain.' };
    const target = dbState.items.find((i) => i.id === params.itemId);
    const nowIso = new Date().toISOString();
    const res = applyStockOut(target, params.quantity, params.date, params.reason, nowIso);
    if (!res.ok) return res;

    inFlightRef.current = true;
    setSaveStatus('menyimpan');
    try {
      const savedAt = await saveStockOutAtomic(res.updatedItem, res.record, res.activity);
      const nextState: AppDatabaseState = {
        ...dbState,
        items: dbState.items.map((i) => (i.id === res.updatedItem.id ? res.updatedItem : i)),
        stockOut: [res.record, ...dbState.stockOut],
        history: [res.activity, ...dbState.history],
        lastSavedAt: savedAt,
      };
      setDbState(nextState);
      setSaveStatus('tersimpan');
      await maybeSaveAutoSnapshot(nextState);
      notify(
        'success',
        `Stok keluar ${res.record.itemName} (-${formatNumber(res.record.quantity)} ${res.record.unit}) tersimpan.`
      );
      return { ok: true };
    } catch {
      setSaveStatus('gagal');
      notify('error', 'Gagal menyimpan stok keluar. Stok tidak berubah.');
      return { ok: false, error: 'Gagal menyimpan stok keluar ke IndexedDB.' };
    } finally {
      inFlightRef.current = false;
    }
  };

  // Penjualan Barang (atomik dengan pengurangan stok)
  const handleRecordItemSale = async (params: {
    cartLines: SaleCartInputLine[];
    date: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (inFlightRef.current) return { ok: false, error: 'Sedang memproses transaksi lain.' };
    const nowIso = new Date().toISOString();
    const res = buildItemSaleTransaction(
      dbState.items,
      params.cartLines,
      params.date,
      params.paymentMethod,
      params.notes,
      nowIso,
      dbState.transactions.map((t) => t.id)
    );
    if (!res.ok) return res;

    inFlightRef.current = true;
    setSaveStatus('menyimpan');
    try {
      const savedAt = await saveSaleTransactionAtomic(
        res.updatedItems,
        res.transaction,
        res.activity
      );
      const updatedMap = new Map(res.updatedItems.map((i) => [i.id, i]));
      const nextState: AppDatabaseState = {
        ...dbState,
        items: dbState.items.map((i) => updatedMap.get(i.id) ?? i),
        transactions: [res.transaction, ...dbState.transactions],
        history: [res.activity, ...dbState.history],
        lastSavedAt: savedAt,
      };
      setDbState(nextState);
      setSaveStatus('tersimpan');
      await maybeSaveAutoSnapshot(nextState);
      notify(
        'success',
        `Penjualan ${res.transaction.id} (${formatRupiah(res.transaction.totalAmount)}) tersimpan dan stok otomatis berkurang.`
      );
      return { ok: true };
    } catch {
      setSaveStatus('gagal');
      notify('error', 'Transaksi penjualan gagal disimpan. Stok barang tidak berubah.');
      return { ok: false, error: 'Gagal menyimpan transaksi penjualan ke IndexedDB.' };
    } finally {
      inFlightRef.current = false;
    }
  };

  // Pendapatan Manual (TIDAK mengubah stok)
  const handleRecordManualRevenue = async (params: {
    amount: number;
    date: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (inFlightRef.current) return { ok: false, error: 'Sedang memproses transaksi lain.' };
    const nowIso = new Date().toISOString();
    const res = buildManualRevenueTransaction(
      params.amount,
      params.date,
      params.paymentMethod,
      params.notes,
      nowIso,
      dbState.transactions.map((t) => t.id)
    );
    if (!res.ok) return res;

    inFlightRef.current = true;
    setSaveStatus('menyimpan');
    try {
      const savedAt = await saveManualRevenueAtomic(res.transaction, res.activity);
      const nextState: AppDatabaseState = {
        ...dbState,
        transactions: [res.transaction, ...dbState.transactions],
        history: [res.activity, ...dbState.history],
        lastSavedAt: savedAt,
      };
      setDbState(nextState);
      setSaveStatus('tersimpan');
      await maybeSaveAutoSnapshot(nextState);
      notify(
        'success',
        `Pendapatan manual ${res.transaction.id} (${formatRupiah(res.transaction.totalAmount)}) tersimpan tanpa mengubah stok.`
      );
      return { ok: true };
    } catch {
      setSaveStatus('gagal');
      notify('error', 'Gagal menyimpan pendapatan manual.');
      return { ok: false, error: 'Gagal menyimpan pendapatan manual ke IndexedDB.' };
    } finally {
      inFlightRef.current = false;
    }
  };

  // Restore Backup JSON
  const handleRestoreBackup = async (payload: BackupPayload) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setSaveStatus('menyimpan');
    try {
      const savedAt = await restoreFromBackupAtomic(payload);
      const nextState: AppDatabaseState = {
        items: [...payload.data.items].sort((a, b) => a.name.localeCompare(b.name, 'id-ID')),
        stockIn: [...payload.data.stockIn].sort((a, b) =>
          b.recordedAt.localeCompare(a.recordedAt)
        ),
        stockOut: [...payload.data.stockOut].sort((a, b) =>
          b.recordedAt.localeCompare(a.recordedAt)
        ),
        transactions: [...payload.data.transactions].sort((a, b) =>
          b.recordedAt.localeCompare(a.recordedAt)
        ),
        history: [...payload.data.history].sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
        lastSavedAt: savedAt,
      };
      setDbState(nextState);
      setSaveStatus('tersimpan');
      notify(
        'success',
        `Data berhasil dipulihkan (${nextState.items.length} barang, ${nextState.transactions.length} transaksi).`
      );
      setBackupModalOpen(false);
    } catch {
      setSaveStatus('gagal');
      notify('error', 'Gagal memulihkan data backup. Data sebelumnya tetap aman.');
    } finally {
      inFlightRef.current = false;
    }
  };

  const handleLoadDemoData = async () => {
    const demoPayload = buildDemoBackupPayload();
    await handleRestoreBackup(demoPayload);
  };

  const handleResetAllData = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setSaveStatus('menyimpan');
    try {
      const savedAt = await syncAndVerifyFullState(EMPTY_STATE);
      setDbState({ ...EMPTY_STATE, lastSavedAt: savedAt });
      setSaveStatus('tersimpan');
      notify('success', 'Seluruh data berhasil dikosongkan.');
      setBackupModalOpen(false);
    } catch {
      setSaveStatus('gagal');
      notify('error', 'Gagal mengosongkan data.');
    } finally {
      inFlightRef.current = false;
    }
  };

  const currentNavMeta = NAV_ITEMS.find((n) => n.id === activePage) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#F6F7F6] text-[#171D19] flex flex-col lg:flex-row">
      {/* Sidebar Navigasi Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#E2E6E3] z-30">
        <div className="px-5 py-5 border-b border-[#ECEFED]">
          <BrandLogo />
        </div>

        <nav aria-label="Navigasi utama" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#ECF5F0] text-[#164E32] font-semibold'
                    : 'text-[#343D38] hover:bg-[#F3F5F3] hover:text-[#171D19]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#164E32]' : 'text-[#5C6660]'}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-4 border-t border-[#ECEFED] space-y-2.5 text-xs text-[#5C6660]">
          <div className="flex items-center gap-1.5 font-medium text-[#171D19]">
            {saveStatus === 'gagal' ? (
              <AlertCircle className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" />
            ) : (
              <Check className="w-3.5 h-3.5 text-[#164E32] shrink-0" />
            )}
            <span>
              {saveStatus === 'menyimpan'
                ? 'Menyimpan lokal...'
                : saveStatus === 'gagal'
                  ? 'Penyimpanan gagal'
                  : 'Tersimpan di perangkat'}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-[#5C6660]">
            Penyimpanan lokal IndexedDB. Tidak sinkron otomatis antarperangkat.
          </p>
        </div>
      </aside>

      {/* Area Konten Utama */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Top Bar Sticky (Kompak di mobile: 52px agar total sticky <= 15% tinggi layar) */}
        <header className="sticky top-0 z-30 h-[52px] lg:h-[60px] bg-white/95 backdrop-blur-xs border-b border-[#E2E6E3] px-3.5 sm:px-6 flex items-center justify-between gap-3">
          {/* Kiri: Logo pada mobile, Judul halaman pada desktop */}
          <div className="min-w-0 flex items-center gap-3">
            <div className="lg:hidden min-w-0">
              <BrandLogo compact showSubtitle={false} />
            </div>
            <div className="hidden lg:flex items-center gap-2 text-sm font-semibold text-[#171D19] whitespace-nowrap">
              <span>{currentNavMeta.label}</span>
              <span className="text-[#C5CEC8]" aria-hidden="true">
                /
              </span>
              <span className="text-xs font-normal text-[#5C6660]">
                {saveStatus === 'menyimpan'
                  ? 'Menyimpan...'
                  : saveStatus === 'gagal'
                    ? 'Gagal menyimpan'
                    : 'Semua perubahan tersimpan'}
              </span>
            </div>
          </div>

          {/* Kanan: Dua Tombol Utama yang Mudah Ditemukan: SIMPAN DATA & UNDUH DATA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExplicitSave}
              disabled={saveStatus === 'menyimpan' || loading}
              aria-label="Simpan Data"
              className="min-h-[38px] lg:min-h-[40px] inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-1.5 text-xs font-semibold text-white bg-[#164E32] hover:bg-[#113D27] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Simpan</span>
              <span className="hidden sm:inline">Simpan Data</span>
            </button>

            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              aria-label="Unduh Data dan Backup"
              className="min-h-[38px] lg:min-h-[40px] inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-1.5 text-xs font-semibold text-[#171D19] bg-white border border-[#D4DBD6] hover:bg-[#F3F5F3] rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#164E32] shrink-0" />
              <span className="sm:hidden">Unduh</span>
              <span className="hidden sm:inline">Unduh Data</span>
            </button>
          </div>
        </header>

        {/* Konten Halaman */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 lg:pb-10">
          {loading ? (
            <div className="py-16 text-center text-sm text-[#5C6660]">
              Memuat catatan dari penyimpanan lokal...
            </div>
          ) : loadError ? (
            <div className="bg-white border border-[#B91C1C]/30 rounded-xl p-6 text-center space-y-3 max-w-md mx-auto">
              <p className="text-sm font-semibold text-[#B91C1C]">Gagal Memuat Database Lokal</p>
              <p className="text-xs text-[#5C6660]">{loadError}</p>
              <button
                type="button"
                onClick={reloadFromDb}
                className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-[#164E32] rounded-lg hover:bg-[#113D27]"
              >
                Coba Muat Ulang
              </button>
            </div>
          ) : (
            <>
              {activePage === 'beranda' && (
                <DashboardPage
                  state={dbState}
                  onNavigate={setActivePage}
                  onOpenBackupModal={() => setBackupModalOpen(true)}
                />
              )}
              {activePage === 'barang' && (
                <ItemsPage
                  items={dbState.items}
                  history={dbState.history}
                  onAddItem={handleAddItem}
                  onUpdateItem={handleUpdateItem}
                  onDeleteItem={handleDeleteItem}
                />
              )}
              {activePage === 'stok-masuk' && (
                <StockInPage
                  items={dbState.items}
                  records={dbState.stockIn}
                  onRecordStockIn={handleRecordStockIn}
                  onGoToItems={() => setActivePage('barang')}
                />
              )}
              {activePage === 'stok-keluar' && (
                <StockOutPage
                  items={dbState.items}
                  records={dbState.stockOut}
                  onRecordStockOut={handleRecordStockOut}
                  onGoToItems={() => setActivePage('barang')}
                />
              )}
              {activePage === 'pendapatan' && (
                <RevenuePage
                  items={dbState.items}
                  transactions={dbState.transactions}
                  onRecordItemSale={handleRecordItemSale}
                  onRecordManualRevenue={handleRecordManualRevenue}
                />
              )}
              {activePage === 'riwayat' && <HistoryPage history={dbState.history} />}
            </>
          )}
        </main>
      </div>

      {/* Navigasi Bawah Mobile (60px tinggi, total sticky mobile = 52 + 60 = 112px <= 15% layar) */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xs border-t border-[#E2E6E3] pb-safe"
      >
        <div className="grid grid-cols-6 h-[60px]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                  isActive ? 'text-[#164E32] font-semibold' : 'text-[#5C6660]'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={isActive ? 2.25 : 1.75} />
                <span className="text-[10px] leading-tight whitespace-nowrap truncate max-w-full">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modal Unduh, Backup & Pulihkan Data */}
      <BackupModal
        open={backupModalOpen}
        state={dbState}
        autoBackupEnabled={autoBackupEnabled}
        autoSnapshots={autoSnapshots}
        onToggleAutoBackup={handleToggleAutoBackup}
        onCreateSnapshotNow={handleCreateSnapshotNow}
        onRestoreBackup={handleRestoreBackup}
        onLoadDemoData={handleLoadDemoData}
        onResetAllData={handleResetAllData}
        onNotify={notify}
        onClose={() => setBackupModalOpen(false)}
      />

      {/* Notifikasi Status */}
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
