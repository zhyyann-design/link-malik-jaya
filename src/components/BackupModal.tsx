import { useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileJson,
  FileText,
  Upload,
  X,
  HardDrive,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  AppDatabaseState,
  AutoBackupSnapshot,
  BackupPayload,
} from '../types/inventory';
import { formatDateTime } from '../utils/format';
import {
  exportBackupJson,
  exportExcelWorkbook,
  exportItemsCsv,
  exportRevenueCsv,
  exportSnapshotJson,
} from '../utils/exportData';
import { validateBackupPayload } from '../utils/inventoryLogic';
import { ConfirmDialog } from './ConfirmDialog';

interface BackupModalProps {
  open: boolean;
  state: AppDatabaseState;
  autoBackupEnabled: boolean;
  autoSnapshots: AutoBackupSnapshot[];
  onToggleAutoBackup: (enabled: boolean) => void;
  onCreateSnapshotNow: () => Promise<void>;
  onRestoreBackup: (payload: BackupPayload) => Promise<void>;
  onLoadDemoData: () => Promise<void>;
  onResetAllData: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
  onClose: () => void;
}

export function BackupModal({
  open,
  state,
  autoBackupEnabled,
  autoSnapshots,
  onToggleAutoBackup,
  onCreateSnapshotNow,
  onRestoreBackup,
  onLoadDemoData,
  onResetAllData,
  onNotify,
  onClose,
}: BackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    payload: BackupPayload;
    sourceLabel: string;
  } | null>(null);
  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleExportExcel = () => {
    try {
      const filename = exportExcelWorkbook(state);
      onNotify('success', `Laporan Excel berhasil diunduh (${filename}).`);
    } catch {
      onNotify('error', 'Gagal membuat file Excel. Silakan coba lagi.');
    }
  };

  const handleExportJson = () => {
    try {
      const filename = exportBackupJson(state);
      onNotify('success', `Backup JSON berhasil diunduh (${filename}).`);
    } catch {
      onNotify('error', 'Gagal membuat file backup JSON.');
    }
  };

  const handleExportItemsCsv = () => {
    try {
      const filename = exportItemsCsv(state);
      onNotify('success', `CSV Data Barang berhasil diunduh (${filename}).`);
    } catch {
      onNotify('error', 'Gagal mengekspor CSV Data Barang.');
    }
  };

  const handleExportRevenueCsv = () => {
    try {
      const filename = exportRevenueCsv(state);
      onNotify('success', `CSV Pendapatan berhasil diunduh (${filename}).`);
    } catch {
      onNotify('error', 'Gagal mengekspor CSV Pendapatan.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    // Reset input supaya file yang sama bisa dipilih ulang jika perlu
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        setImportError('File bukan format JSON yang valid. Data lama tidak diubah.');
        return;
      }

      const validation = validateBackupPayload(parsed);
      if (!validation.valid) {
        setImportError(`${validation.error} Data lama tidak diubah.`);
        return;
      }

      setPendingRestore({
        payload: validation.payload,
        sourceLabel: file.name,
      });
    } catch {
      setImportError('Gagal membaca file backup. Pastikan file dapat diakses.');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || busy) return;
    setBusy(true);
    try {
      await onRestoreBackup(pendingRestore.payload);
      setPendingRestore(null);
      setImportError(null);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDemo = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onLoadDemoData();
      setConfirmDemoOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onResetAllData();
      setConfirmResetOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const hasExistingData =
    state.items.length > 0 || state.transactions.length > 0 || state.history.length > 0;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#171D19]/45 p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-modal-title"
      >
        <div className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col bg-white rounded-t-2xl sm:rounded-xl border border-[#E2E6E3] shadow-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#ECEFED] shrink-0">
            <div>
              <h2 id="backup-modal-title" className="text-base font-semibold text-[#171D19]">
                Unduh, Backup &amp; Pulihkan Data
              </h2>
              <p className="text-xs text-[#5C6660] mt-0.5">
                Terakhir tersimpan lokal: {formatDateTime(state.lastSavedAt)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup jendela backup data"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-[#5C6660] hover:bg-[#F3F5F3] hover:text-[#171D19] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="overflow-y-auto px-5 py-5 space-y-6">
            {/* Informasi Penyimpanan Lokal */}
            <div className="p-4 rounded-lg bg-[#F6F7F6] border border-[#E3E7E4] flex items-start gap-3">
              <HardDrive className="w-4 h-4 text-[#164E32] mt-0.5 shrink-0" />
              <div className="text-xs text-[#343D38] leading-relaxed">
                <p className="font-semibold text-[#171D19]">Penyimpanan Lokal Perangkat (IndexedDB)</p>
                <p className="mt-1">
                  Seluruh catatan tersimpan langsung di browser perangkat ini dan tetap ada saat browser ditutup.
                  Data lokal <span className="font-semibold">tidak otomatis tersinkronisasi antarperangkat</span> —
                  unduh file backup JSON atau Excel secara berkala untuk keamanan data.
                </p>
              </div>
            </div>

            {/* Bagian 1: Unduh Data */}
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-[#171D19]">Unduh Laporan &amp; Backup</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="min-h-[52px] flex items-center gap-3 px-4 py-3 text-left bg-[#164E32] text-white rounded-lg hover:bg-[#113D27] transition-colors"
                >
                  <FileSpreadsheet className="w-5 h-5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">Unduh Excel (.xlsx)</div>
                    <div className="text-[11px] text-white/80">
                      5 sheet: Barang, Masuk, Keluar, Pendapatan, Riwayat
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleExportJson}
                  className="min-h-[52px] flex items-center gap-3 px-4 py-3 text-left bg-white text-[#171D19] border border-[#D4DBD6] rounded-lg hover:bg-[#F3F5F3] transition-colors"
                >
                  <FileJson className="w-5 h-5 text-[#164E32] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">Unduh Backup JSON</div>
                    <div className="text-[11px] text-[#5C6660]">
                      Backup penuh untuk pulihkan data
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleExportItemsCsv}
                  className="min-h-[48px] flex items-center gap-3 px-4 py-2.5 text-left bg-white text-[#171D19] border border-[#E2E6E3] rounded-lg hover:bg-[#F6F7F6] transition-colors"
                >
                  <FileText className="w-4 h-4 text-[#5C6660] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium">Ekspor CSV Data Barang</div>
                    <div className="text-[11px] text-[#5C6660] tabular-nums">
                      {state.items.length} jenis barang
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleExportRevenueCsv}
                  className="min-h-[48px] flex items-center gap-3 px-4 py-2.5 text-left bg-white text-[#171D19] border border-[#E2E6E3] rounded-lg hover:bg-[#F6F7F6] transition-colors"
                >
                  <FileText className="w-4 h-4 text-[#5C6660] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium">Ekspor CSV Pendapatan</div>
                    <div className="text-[11px] text-[#5C6660] tabular-nums">
                      {state.transactions.length} transaksi tercatat
                    </div>
                  </div>
                </button>
              </div>
            </section>

            {/* Bagian 2: Pulihkan Data dari JSON */}
            <section className="space-y-3 pt-4 border-t border-[#ECEFED]">
              <div>
                <h3 className="text-sm font-semibold text-[#171D19]">Pulihkan Data (Import JSON)</h3>
                <p className="text-xs text-[#5C6660] mt-0.5">
                  Pilih file backup <span className="font-mono">.json</span> hasil unduhan aplikasi ini.
                  File akan divalidasi terlebih dahulu sebelum mengganti data yang ada.
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="sr-only"
                id="restore-json-input"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#171D19] bg-white border border-[#D4DBD6] rounded-lg hover:bg-[#F3F5F3] transition-colors"
              >
                <Upload className="w-4 h-4 text-[#164E32]" />
                Pilih File Backup JSON
              </button>

              {importError && (
                <p className="text-xs text-[#B91C1C] font-medium" role="alert">
                  {importError}
                </p>
              )}
            </section>

            {/* Bagian 3: Backup Otomatis Lokal */}
            <section className="space-y-3 pt-4 border-t border-[#ECEFED]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#171D19]">Cadangan Otomatis Lokal</h3>
                  <p className="text-xs text-[#5C6660] mt-0.5">
                    Menyimpan salinan cadangan secara otomatis di perangkat setiap kali ada perubahan data (maksimal 5 versi terakhir).
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 shrink-0 min-h-[44px] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoBackupEnabled}
                    onChange={(e) => onToggleAutoBackup(e.target.checked)}
                    className="w-4 h-4 accent-[#164E32] rounded"
                  />
                  <span className="text-xs font-medium text-[#171D19]">Aktif</span>
                </label>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#5C6660] tabular-nums">
                  {autoSnapshots.length} salinan lokal tersimpan
                </span>
                <button
                  type="button"
                  onClick={onCreateSnapshotNow}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-[#164E32] border border-[#164E32]/30 rounded-lg hover:bg-[#ECF5F0] transition-colors whitespace-nowrap"
                >
                  Buat Salinan Sekarang
                </button>
              </div>

              {autoSnapshots.length > 0 && (
                <div className="divide-y divide-[#ECEFED] border border-[#E2E6E3] rounded-lg overflow-hidden">
                  {autoSnapshots.map((snap) => (
                    <div
                      key={snap.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs bg-white"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#171D19] tabular-nums">
                          {formatDateTime(snap.createdAt)}
                        </div>
                        <div className="text-[#5C6660] tabular-nums">
                          {snap.itemCount} barang · {snap.transactionCount} transaksi
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const fn = exportSnapshotJson(snap.payload);
                            onNotify('success', `Salinan backup diunduh (${fn}).`);
                          }}
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#343D38] border border-[#D4DBD6] rounded-md hover:bg-[#F3F5F3]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Unduh
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingRestore({
                              payload: snap.payload,
                              sourceLabel: `Salinan lokal (${formatDateTime(snap.createdAt)})`,
                            })
                          }
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#164E32] border border-[#164E32]/30 rounded-md hover:bg-[#ECF5F0]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Pulihkan
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Bagian 4: Data Contoh Opsional & Reset */}
            <section className="space-y-3 pt-4 border-t border-[#ECEFED]">
              <div>
                <h3 className="text-sm font-semibold text-[#171D19]">Data Contoh (Demo) &amp; Pengaturan Ulang</h3>
                <p className="text-xs text-[#5C6660] mt-0.5">
                  Data contoh tidak aktif secara otomatis agar tidak bercampur dengan catatan asli toko Anda.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmDemoOpen(true)}
                  className="min-h-[40px] px-3.5 py-2 text-xs font-medium text-[#343D38] bg-white border border-[#D4DBD6] rounded-lg hover:bg-[#F3F5F3] transition-colors"
                >
                  Muat Data Contoh (Demo)
                </button>
                {hasExistingData && (
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(true)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#B91C1C] bg-white border border-[#B91C1C]/30 rounded-lg hover:bg-[#FEF2F2] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Kosongkan Semua Data
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Konfirmasi Pulihkan Backup */}
      <ConfirmDialog
        open={Boolean(pendingRestore)}
        title="Konfirmasi Pulihkan Data"
        message="Seluruh data yang tersimpan saat ini (barang, stok masuk/keluar, pendapatan, dan riwayat) akan digantikan sepenuhnya oleh data dari file backup ini."
        details={
          pendingRestore
            ? [
                `Sumber: ${pendingRestore.sourceLabel}`,
                `Waktu backup: ${formatDateTime(pendingRestore.payload.exportedAt)}`,
                `Isi backup: ${pendingRestore.payload.data.items.length} jenis barang, ${pendingRestore.payload.data.transactions.length} transaksi pendapatan, ${pendingRestore.payload.data.history.length} riwayat aktivitas.`,
              ]
            : undefined
        }
        confirmLabel="Ya, Ganti & Pulihkan Data"
        danger
        busy={busy}
        onConfirm={handleConfirmRestore}
        onCancel={() => setPendingRestore(null)}
      />

      {/* Konfirmasi Muat Data Contoh */}
      <ConfirmDialog
        open={confirmDemoOpen}
        title="Muat Data Contoh (Demo)?"
        message={
          hasExistingData
            ? 'Data yang saat ini tersimpan akan digantikan dengan data contoh toko bangunan. Pastikan Anda sudah mengunduh backup terlebih dahulu.'
            : 'Aplikasi akan diisi dengan beberapa contoh barang dan transaksi toko bangunan untuk simulasi penggunaan.'
        }
        confirmLabel="Muat Data Contoh"
        danger={hasExistingData}
        busy={busy}
        onConfirm={handleConfirmDemo}
        onCancel={() => setConfirmDemoOpen(false)}
      />

      {/* Konfirmasi Kosongkan Data */}
      <ConfirmDialog
        open={confirmResetOpen}
        title="Kosongkan Seluruh Data?"
        message="Semua data barang, catatan stok, pendapatan, dan riwayat di perangkat ini akan dihapus. Tindakan ini tidak dapat dibatalkan kecuali Anda memiliki file backup JSON."
        confirmLabel="Ya, Kosongkan Semua"
        danger
        busy={busy}
        onConfirm={handleConfirmReset}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </>
  );
}
