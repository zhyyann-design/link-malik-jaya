import { useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, Eye, X } from 'lucide-react';
import {
  ACTIVITY_LABELS,
  ActivityLog,
  COMMON_UNITS,
  ITEM_CATEGORIES,
  InventoryItem,
  ItemCategory,
  StockStatus,
} from '../types/inventory';
import { formatDateTime, formatNumber, formatRupiah } from '../utils/format';
import {
  ItemInput,
  getStockStatus,
  getStockStatusLabel,
  validateItemInput,
} from '../utils/inventoryLogic';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface ItemsPageProps {
  items: InventoryItem[];
  history: ActivityLog[];
  onAddItem: (input: ItemInput) => Promise<boolean>;
  onUpdateItem: (id: string, input: ItemInput) => Promise<boolean>;
  onDeleteItem: (item: InventoryItem) => Promise<boolean>;
}

type SortKey = 'name-asc' | 'name-desc' | 'stock-asc' | 'stock-desc';
type StatusFilter = 'semua' | StockStatus;

interface ItemFormState {
  name: string;
  category: ItemCategory;
  unit: string;
  buyPrice: string;
  sellPrice: string;
  stock: string;
  stockUnknown: boolean;
  minStock: string;
  notes: string;
}

const emptyForm: ItemFormState = {
  name: '',
  category: 'Semen',
  unit: 'Sak',
  buyPrice: '',
  sellPrice: '',
  stock: '',
  stockUnknown: false,
  minStock: '5',
  notes: '',
};

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isNaN(num) ? Number.NaN : num;
}

function stockStatusTextClass(status: StockStatus): string {
  switch (status) {
    case 'tersedia':
      return 'text-[#166534]';
    case 'menipis':
      return 'text-[#B45309]';
    case 'habis':
      return 'text-[#B91C1C]';
    case 'belum_diketahui':
      return 'text-[#5C6660] italic';
  }
}

export function ItemsPage({
  items,
  history,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
}: ItemsPageProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('semua');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('semua');
  const [sortBy, setSortBy] = useState<SortKey>('name-asc');

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [form, setForm] = useState<ItemFormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [detailItem, setDetailItem] = useState<InventoryItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<InventoryItem | null>(null);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      if (q && !item.name.toLowerCase().includes(q) && !item.id.toLowerCase().includes(q)) {
        return false;
      }
      if (categoryFilter !== 'semua' && item.category !== categoryFilter) {
        return false;
      }
      if (statusFilter !== 'semua') {
        const st = getStockStatus(item.stock, item.minStock);
        if (st !== statusFilter) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      switch (sortBy) {
        case 'name-asc':
          return a.name.localeCompare(b.name, 'id-ID');
        case 'name-desc':
          return b.name.localeCompare(a.name, 'id-ID');
        case 'stock-asc': {
          // Belum diketahui ditempatkan di akhir agar tidak dianggap 0
          const sa = a.stock === null ? Number.POSITIVE_INFINITY : a.stock;
          const sb = b.stock === null ? Number.POSITIVE_INFINITY : b.stock;
          return sa - sb || a.name.localeCompare(b.name, 'id-ID');
        }
        case 'stock-desc': {
          const sa = a.stock === null ? Number.NEGATIVE_INFINITY : a.stock;
          const sb = b.stock === null ? Number.NEGATIVE_INFINITY : b.stock;
          return sb - sa || a.name.localeCompare(b.name, 'id-ID');
        }
      }
    });

    return list;
  }, [items, search, categoryFilter, statusFilter, sortBy]);

  const itemHistory = useMemo(() => {
    if (!detailItem) return [];
    return history.filter((log) => log.itemId === detailItem.id).slice(0, 20);
  }, [detailItem, history]);

  const openAddModal = () => {
    setEditingItem(null);
    setForm(emptyForm);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (item: InventoryItem) => {
    setEditingItem(item);
    setForm({
      name: item.name,
      category: item.category,
      unit: item.unit,
      buyPrice: item.buyPrice !== null ? String(item.buyPrice) : '',
      sellPrice: item.sellPrice !== null ? String(item.sellPrice) : '',
      stock: item.stock !== null ? String(item.stock) : '',
      stockUnknown: item.stock === null,
      minStock: String(item.minStock),
      notes: item.notes,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    const buyPrice = parseOptionalNumber(form.buyPrice);
    const sellPrice = parseOptionalNumber(form.sellPrice);
    const minStockNum = form.minStock.trim() === '' ? 0 : Number(form.minStock);

    let stockVal: number | null;
    if (form.stockUnknown) {
      stockVal = null;
    } else {
      if (form.stock.trim() === '') {
        setFormError(
          'Masukkan jumlah stok, atau centang "Stok belum diketahui" jika stok belum dihitung.'
        );
        return;
      }
      stockVal = Number(form.stock);
    }

    const input: ItemInput = {
      name: form.name,
      category: form.category,
      unit: form.unit,
      buyPrice,
      sellPrice,
      stock: stockVal,
      minStock: minStockNum,
      notes: form.notes,
    };

    const validation = validateItemInput(input);
    if (!validation.valid) {
      setFormError(validation.error ?? 'Data barang tidak valid.');
      return;
    }

    setSubmitting(true);
    try {
      const ok = editingItem
        ? await onUpdateItem(editingItem.id, input)
        : await onAddItem(input);
      if (ok) {
        setFormOpen(false);
        setEditingItem(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onDeleteItem(deletingItem);
      if (ok) {
        if (detailItem?.id === deletingItem.id) {
          setDetailItem(null);
        }
        setDeletingItem(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171D19]">
            Data Barang
          </h1>
          <p className="text-xs text-[#5C6660] mt-0.5 tabular-nums">
            Menampilkan {filteredItems.length} dari {items.length} jenis barang terdaftar
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#164E32] hover:bg-[#113D27] rounded-lg transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4 shrink-0" />
          Tambah Barang
        </button>
      </div>

      {/* Filter & Pencarian */}
      <section className="bg-white border border-[#E2E6E3] rounded-xl p-3.5 sm:p-4">
        <div className="grid grid-cols-2 md:grid-cols-12 gap-2.5">
          <div className="col-span-2 md:col-span-5 relative">
            <label htmlFor="item-search" className="sr-only">
              Cari nama atau ID barang
            </label>
            <Search className="w-4 h-4 text-[#5C6660] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="item-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama barang atau ID..."
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-[#FAFBF9] border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32] focus:bg-white"
            />
          </div>

          <div className="col-span-1 md:col-span-3">
            <label htmlFor="category-filter" className="sr-only">
              Filter kategori
            </label>
            <select
              id="category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full min-h-[44px] px-2.5 sm:px-3 py-2 text-xs sm:text-sm bg-[#FAFBF9] border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32] focus:bg-white"
            >
              <option value="semua">Semua Kategori</option>
              {ITEM_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-1 md:col-span-2">
            <label htmlFor="status-filter" className="sr-only">
              Filter status stok
            </label>
            <select
              id="status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="w-full min-h-[44px] px-2.5 sm:px-3 py-2 text-xs sm:text-sm bg-[#FAFBF9] border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32] focus:bg-white"
            >
              <option value="semua">Semua Status</option>
              <option value="tersedia">Stok tersedia</option>
              <option value="menipis">Stok menipis</option>
              <option value="habis">Stok habis</option>
              <option value="belum_diketahui">Belum diketahui</option>
            </select>
          </div>

          <div className="col-span-2 md:col-span-2">
            <label htmlFor="sort-items" className="sr-only">
              Urutkan barang
            </label>
            <select
              id="sort-items"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm bg-[#FAFBF9] border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32] focus:bg-white"
            >
              <option value="name-asc">Urut: Nama A–Z</option>
              <option value="name-desc">Urut: Nama Z–A</option>
              <option value="stock-asc">Urut: Stok Tersedikit</option>
              <option value="stock-desc">Urut: Stok Terbanyak</option>
            </select>
          </div>
        </div>
      </section>

      {/* Daftar Barang */}
      {items.length === 0 ? (
        <div className="bg-white border border-[#E2E6E3] rounded-xl px-6 py-12 text-center space-y-3">
          <p className="text-sm font-semibold text-[#171D19]">Belum ada data barang</p>
          <p className="text-xs text-[#5C6660] max-w-sm mx-auto leading-relaxed">
            Tambahkan barang toko bangunan pertama Anda untuk mulai memantau stok dan mencatat penjualan harian.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#164E32] hover:bg-[#113D27] rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            Tambah Barang Pertama
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white border border-[#E2E6E3] rounded-xl px-6 py-10 text-center space-y-2">
          <p className="text-sm font-medium text-[#171D19]">Barang tidak ditemukan</p>
          <p className="text-xs text-[#5C6660]">
            Ubah kata kunci pencarian atau reset filter kategori dan status stok.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#E2E6E3] rounded-xl overflow-hidden">
          {/* Tabel Desktop */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#ECEFED] bg-[#FAFBF9] text-xs font-semibold text-[#5C6660]">
                  <th className="py-3 px-4">Barang</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4 text-right">Harga Beli</th>
                  <th className="py-3 px-4 text-right">Harga Jual</th>
                  <th className="py-3 px-4 text-right">Stok</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFED] text-sm">
                {filteredItems.map((item) => {
                  const status = getStockStatus(item.stock, item.minStock);
                  return (
                    <tr key={item.id} className="hover:bg-[#FAFBF9] transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#171D19]">{item.name}</div>
                        <div className="text-xs text-[#5C6660] font-mono tabular-nums mt-0.5">
                          {item.id} · Min. {formatNumber(item.minStock)} {item.unit}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#343D38]">{item.category}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#5C6660]">
                        {formatRupiah(item.buyPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#171D19]">
                        {formatRupiah(item.sellPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#171D19]">
                        {item.stock === null ? '—' : `${formatNumber(item.stock)} ${item.unit}`}
                      </td>
                      <td className={`py-3 px-4 text-xs font-medium ${stockStatusTextClass(status)}`}>
                        {getStockStatusLabel(status)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailItem(item)}
                            aria-label={`Lihat detail ${item.name}`}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#5C6660] hover:bg-[#ECEFED] hover:text-[#171D19] transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label={`Edit ${item.name}`}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#5C6660] hover:bg-[#ECEFED] hover:text-[#164E32] transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingItem(item)}
                            aria-label={`Hapus ${item.name}`}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#5C6660] hover:bg-[#FEF2F2] hover:text-[#B91C1C] transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Daftar Ringkas Mobile */}
          <div className="md:hidden divide-y divide-[#ECEFED]">
            {filteredItems.map((item) => {
              const status = getStockStatus(item.stock, item.minStock);
              return (
                <div key={item.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#171D19] leading-snug">
                        {item.name}
                      </div>
                      <div className="text-xs text-[#5C6660] mt-0.5">
                        {item.category} · <span className="font-mono">{item.id}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-mono font-semibold tabular-nums text-[#171D19]">
                        {item.stock === null ? '—' : `${formatNumber(item.stock)} ${item.unit}`}
                      </div>
                      <div className={`text-xs font-medium ${stockStatusTextClass(status)}`}>
                        {getStockStatusLabel(status)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="text-xs text-[#5C6660] font-mono tabular-nums">
                      Jual: <span className="text-[#171D19] font-medium">{formatRupiah(item.sellPrice)}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setDetailItem(item)}
                        aria-label={`Lihat detail ${item.name}`}
                        className="min-h-[40px] px-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#343D38] border border-[#E2E6E3] rounded-lg hover:bg-[#F3F5F3]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Detail
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        aria-label={`Edit ${item.name}`}
                        className="min-h-[40px] px-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#164E32] border border-[#164E32]/30 rounded-lg hover:bg-[#ECF5F0]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingItem(item)}
                        aria-label={`Hapus ${item.name}`}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-[#B91C1C] border border-[#B91C1C]/25 rounded-lg hover:bg-[#FEF2F2]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Barang */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#171D19]/45 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="item-form-title"
        >
          <div className="w-full sm:max-w-lg max-h-[92vh] flex flex-col bg-white rounded-t-2xl sm:rounded-xl border border-[#E2E6E3] shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#ECEFED] shrink-0">
              <h2 id="item-form-title" className="text-base font-semibold text-[#171D19]">
                {editingItem ? `Edit Barang (${editingItem.id})` : 'Tambah Barang Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Tutup form barang"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-[#5C6660] hover:bg-[#F3F5F3]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="overflow-y-auto px-5 py-4 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#B91C1C]/25 rounded-lg"
                >
                  {formError}
                </div>
              )}

              <div>
                <label htmlFor="f-item-name" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                  Nama Barang <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="f-item-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Contoh: Semen Tiga Roda 50kg"
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="f-item-category" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Kategori <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    id="f-item-category"
                    value={form.category}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, category: e.target.value as ItemCategory }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32] bg-white"
                  >
                    {ITEM_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="f-item-unit" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Satuan <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="f-item-unit"
                    type="text"
                    list="unit-suggestions"
                    required
                    value={form.unit}
                    onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                    placeholder="Sak, Batang, Kg, m³..."
                    className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                  />
                  <datalist id="unit-suggestions">
                    {COMMON_UNITS.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="f-item-buy" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Harga Beli (opsional)
                  </label>
                  <input
                    id="f-item-buy"
                    type="number"
                    min="0"
                    step="any"
                    inputMode="numeric"
                    value={form.buyPrice}
                    onChange={(e) => setForm((f) => ({ ...f, buyPrice: e.target.value }))}
                    placeholder="Kosongkan jika belum tahu"
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                  />
                </div>

                <div>
                  <label htmlFor="f-item-sell" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Harga Jual (opsional)
                  </label>
                  <input
                    id="f-item-sell"
                    type="number"
                    min="0"
                    step="any"
                    inputMode="numeric"
                    value={form.sellPrice}
                    onChange={(e) => setForm((f) => ({ ...f, sellPrice: e.target.value }))}
                    placeholder="Contoh: 65000"
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
                <div>
                  <label htmlFor="f-item-stock" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Jumlah Stok
                  </label>
                  <input
                    id="f-item-stock"
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    disabled={form.stockUnknown}
                    value={form.stockUnknown ? '' : form.stock}
                    onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
                    placeholder={form.stockUnknown ? 'Belum diketahui' : 'Contoh: 50'}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32] disabled:bg-[#F3F5F3] disabled:text-[#5C6660]"
                  />
                  <label className="mt-2 inline-flex items-center gap-2 text-xs text-[#343D38] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={form.stockUnknown}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          stockUnknown: e.target.checked,
                          stock: e.target.checked ? '' : f.stock,
                        }))
                      }
                      className="w-4 h-4 accent-[#164E32] rounded"
                    />
                    Tandai stok sebagai belum diketahui
                  </label>
                </div>

                <div>
                  <label htmlFor="f-item-min" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                    Batas Minimum Stok
                  </label>
                  <input
                    id="f-item-min"
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    value={form.minStock}
                    onChange={(e) => setForm((f) => ({ ...f, minStock: e.target.value }))}
                    placeholder="Contoh: 10"
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                  />
                  <p className="mt-1.5 text-[11px] text-[#5C6660]">
                    Ditandai menipis jika stok ≤ batas ini.
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor="f-item-notes" className="block text-xs font-semibold text-[#343D38] mb-1.5">
                  Catatan Tambahan
                </label>
                <textarea
                  id="f-item-notes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Lokasi penyimpanan, merek, atau catatan khusus..."
                  className="w-full px-3 py-2 text-sm border border-[#D4DBD6] rounded-lg focus:outline-none focus:border-[#164E32]"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-3 border-t border-[#ECEFED]">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  disabled={submitting}
                  className="min-h-[44px] px-4 py-2 text-sm font-medium text-[#343D38] bg-white border border-[#D4DBD6] rounded-lg hover:bg-[#F3F5F3]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-[#164E32] hover:bg-[#113D27] rounded-lg disabled:opacity-50"
                >
                  {submitting
                    ? 'Menyimpan...'
                    : editingItem
                      ? 'Simpan Perubahan'
                      : 'Simpan Barang'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detail Barang */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#171D19]/45 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="item-detail-title"
        >
          <div className="w-full sm:max-w-lg max-h-[90vh] flex flex-col bg-white rounded-t-2xl sm:rounded-xl border border-[#E2E6E3] shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#ECEFED]">
              <div className="min-w-0">
                <div className="text-xs font-mono text-[#5C6660]">{detailItem.id}</div>
                <h2 id="item-detail-title" className="text-base font-semibold text-[#171D19] truncate">
                  {detailItem.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                aria-label="Tutup detail barang"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-[#5C6660] hover:bg-[#F3F5F3]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-4 space-y-5">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div>
                  <dt className="text-xs text-[#5C6660]">Kategori</dt>
                  <dd className="font-medium text-[#171D19] mt-0.5">{detailItem.category}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#5C6660]">Status Stok</dt>
                  <dd
                    className={`font-medium mt-0.5 ${stockStatusTextClass(
                      getStockStatus(detailItem.stock, detailItem.minStock)
                    )}`}
                  >
                    {getStockStatusLabel(getStockStatus(detailItem.stock, detailItem.minStock))}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#5C6660]">Stok Saat Ini</dt>
                  <dd className="font-mono font-semibold text-[#171D19] tabular-nums mt-0.5">
                    {detailItem.stock === null
                      ? 'Belum diketahui'
                      : `${formatNumber(detailItem.stock)} ${detailItem.unit}`}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#5C6660]">Batas Minimum</dt>
                  <dd className="font-mono text-[#171D19] tabular-nums mt-0.5">
                    {formatNumber(detailItem.minStock)} {detailItem.unit}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#5C6660]">Harga Beli</dt>
                  <dd className="font-mono text-[#171D19] tabular-nums mt-0.5">
                    {formatRupiah(detailItem.buyPrice)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#5C6660]">Harga Jual</dt>
                  <dd className="font-mono font-semibold text-[#164E32] tabular-nums mt-0.5">
                    {formatRupiah(detailItem.sellPrice)}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs text-[#5C6660]">Catatan</dt>
                  <dd className="text-[#343D38] mt-0.5">{detailItem.notes || '—'}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs text-[#5C6660]">Terakhir Diperbarui</dt>
                  <dd className="text-xs font-mono text-[#5C6660] mt-0.5">
                    {formatDateTime(detailItem.updatedAt)}
                  </dd>
                </div>
              </dl>

              <div className="pt-4 border-t border-[#ECEFED] space-y-2.5">
                <h3 className="text-xs font-semibold text-[#171D19]">Riwayat Barang Ini</h3>
                {itemHistory.length === 0 ? (
                  <p className="text-xs text-[#5C6660]">Belum ada riwayat aktivitas untuk barang ini.</p>
                ) : (
                  <div className="divide-y divide-[#ECEFED] border border-[#ECEFED] rounded-lg">
                    {itemHistory.map((log) => (
                      <div key={log.id} className="px-3 py-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#171D19]">
                            {ACTIVITY_LABELS[log.type]}
                          </span>
                          <span className="font-mono font-medium text-[#164E32] tabular-nums">
                            {log.quantityText}
                          </span>
                        </div>
                        <div className="text-[#5C6660] mt-0.5">{log.notes}</div>
                        <div className="text-[11px] text-[#7A847E] font-mono mt-0.5">
                          {formatDateTime(log.timestamp)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 px-5 py-3.5 bg-[#FAFBF9] border-t border-[#ECEFED]">
              <button
                type="button"
                onClick={() => {
                  const target = detailItem;
                  setDetailItem(null);
                  openEditModal(target);
                }}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-[#164E32] border border-[#164E32]/30 bg-white rounded-lg hover:bg-[#ECF5F0]"
              >
                Edit Barang
              </button>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-white bg-[#164E32] rounded-lg hover:bg-[#113D27]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Konfirmasi Hapus Barang */}
      <ConfirmDialog
        open={Boolean(deletingItem)}
        title="Hapus Barang?"
        message={
          deletingItem
            ? `Anda akan menghapus "${deletingItem.name}" (${deletingItem.id}) dari daftar barang aktif. Riwayat transaksi sebelumnya tetap tersimpan.`
            : ''
        }
        confirmLabel="Ya, Hapus Barang"
        danger
        busy={submitting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingItem(null)}
      />
    </div>
  );
}
