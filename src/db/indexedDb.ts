import {
  ActivityLog,
  AppDatabaseState,
  AutoBackupSnapshot,
  BackupPayload,
  InventoryItem,
  RevenueTransaction,
  StockInRecord,
  StockOutRecord,
} from '../types/inventory';

const DB_NAME = 'tb_malik_tiga_jaya_db';
const DB_VERSION = 1;

const STORES = {
  items: 'items',
  stockIn: 'stockIn',
  stockOut: 'stockOut',
  transactions: 'transactions',
  history: 'history',
  meta: 'meta',
} as const;

interface MetaRecord {
  key: string;
  value: unknown;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia pada browser ini.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.items)) {
        db.createObjectStore(STORES.items, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.stockIn)) {
        db.createObjectStore(STORES.stockIn, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.stockOut)) {
        db.createObjectStore(STORES.stockOut, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.transactions)) {
        db.createObjectStore(STORES.transactions, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.history)) {
        db.createObjectStore(STORES.history, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Gagal membuka database lokal IndexedDB.'));
  });
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Operasi IndexedDB gagal.'));
  });
}

function waitTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Transaksi penyimpanan gagal.'));
    tx.onabort = () => reject(tx.error ?? new Error('Transaksi penyimpanan dibatalkan.'));
  });
}

export async function loadFullDatabaseState(): Promise<AppDatabaseState> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(
      [
        STORES.items,
        STORES.stockIn,
        STORES.stockOut,
        STORES.transactions,
        STORES.history,
        STORES.meta,
      ],
      'readonly'
    );

    const [items, stockIn, stockOut, transactions, history, lastSavedMeta] = await Promise.all([
      requestToPromise<InventoryItem[]>(tx.objectStore(STORES.items).getAll()),
      requestToPromise<StockInRecord[]>(tx.objectStore(STORES.stockIn).getAll()),
      requestToPromise<StockOutRecord[]>(tx.objectStore(STORES.stockOut).getAll()),
      requestToPromise<RevenueTransaction[]>(tx.objectStore(STORES.transactions).getAll()),
      requestToPromise<ActivityLog[]>(tx.objectStore(STORES.history).getAll()),
      requestToPromise<MetaRecord | undefined>(tx.objectStore(STORES.meta).get('lastSavedAt')),
    ]);

    return {
      items: items.sort((a, b) => a.name.localeCompare(b.name, 'id-ID')),
      stockIn: stockIn.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)),
      stockOut: stockOut.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)),
      transactions: transactions.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)),
      history: history.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
      lastSavedAt: typeof lastSavedMeta?.value === 'string' ? lastSavedMeta.value : null,
    };
  } finally {
    db.close();
  }
}

export async function saveItemAtomic(
  item: InventoryItem,
  activity: ActivityLog
): Promise<string> {
  const db = await openDatabase();
  const savedAt = new Date().toISOString();
  try {
    const tx = db.transaction([STORES.items, STORES.history, STORES.meta], 'readwrite');
    tx.objectStore(STORES.items).put(item);
    tx.objectStore(STORES.history).put(activity);
    tx.objectStore(STORES.meta).put({ key: 'lastSavedAt', value: savedAt });
    await waitTransaction(tx);
    return savedAt;
  } finally {
    db.close();
  }
}

export async function deleteItemAtomic(
  itemId: string,
  activity: ActivityLog
): Promise<string> {
  const db = await openDatabase();
  const savedAt = new Date().toISOString();
  try {
    const tx = db.transaction([STORES.items, STORES.history, STORES.meta], 'readwrite');
    tx.objectStore(STORES.items).delete(itemId);
    tx.objectStore(STORES.history).put(activity);
    tx.objectStore(STORES.meta).put({ key: 'lastSavedAt', value: savedAt });
    await waitTransaction(tx);
    return savedAt;
  } finally {
    db.close();
  }
}

export async function saveStockInAtomic(
  updatedItem: InventoryItem,
  record: StockInRecord,
  activity: ActivityLog
): Promise<string> {
  const db = await openDatabase();
  const savedAt = new Date().toISOString();
  try {
    const tx = db.transaction(
      [STORES.items, STORES.stockIn, STORES.history, STORES.meta],
      'readwrite'
    );
    tx.objectStore(STORES.items).put(updatedItem);
    tx.objectStore(STORES.stockIn).put(record);
    tx.objectStore(STORES.history).put(activity);
    tx.objectStore(STORES.meta).put({ key: 'lastSavedAt', value: savedAt });
    await waitTransaction(tx);
    return savedAt;
  } finally {
    db.close();
  }
}

export async function saveStockOutAtomic(
  updatedItem: InventoryItem,
  record: StockOutRecord,
  activity: ActivityLog
): Promise<string> {
  const db = await openDatabase();
  const savedAt = new Date().toISOString();
  try {
    const tx = db.transaction(
      [STORES.items, STORES.stockOut, STORES.history, STORES.meta],
      'readwrite'
    );
    tx.objectStore(STORES.items).put(updatedItem);
    tx.objectStore(STORES.stockOut).put(record);
    tx.objectStore(STORES.history).put(activity);
    tx.objectStore(STORES.meta).put({ key: 'lastSavedAt', value: savedAt });
    await waitTransaction(tx);
    return savedAt;
  } finally {
    db.close();
  }
}

export async function saveSaleTransactionAtomic(
  updatedItems: InventoryItem[],
  transaction: RevenueTransaction,
  activity: ActivityLog
): Promise<string> {
  const db = await openDatabase();
  const savedAt = new Date().toISOString();
  try {
    const tx = db.transaction(
      [STORES.items, STORES.transactions, STORES.history, STORES.meta],
      'readwrite'
    );
    const itemsStore = tx.objectStore(STORES.items);
    for (const item of updatedItems) {
      itemsStore.put(item);
    }
    tx.objectStore(STORES.transactions).put(transaction);
    tx.objectStore(STORES.history).put(activity);
    tx.objectStore(STORES.meta).put({ key: 'lastSavedAt', value: savedAt });
    await waitTransaction(tx);
    return savedAt;
  } finally {
    db.close();
  }
}

export async function saveManualRevenueAtomic(
  transaction: RevenueTransaction,
  activity: ActivityLog
): Promise<string> {
  const db = await openDatabase();
  const savedAt = new Date().toISOString();
  try {
    const tx = db.transaction(
      [STORES.transactions, STORES.history, STORES.meta],
      'readwrite'
    );
    tx.objectStore(STORES.transactions).put(transaction);
    tx.objectStore(STORES.history).put(activity);
    tx.objectStore(STORES.meta).put({ key: 'lastSavedAt', value: savedAt });
    await waitTransaction(tx);
    return savedAt;
  } finally {
    db.close();
  }
}

/**
 * Menyimpan dan memverifikasi integritas seluruh state aplikasi ke IndexedDB
 * (digunakan oleh tombol SIMPAN DATA agar konfirmasi sukses benar-benar terverifikasi).
 */
export async function syncAndVerifyFullState(state: AppDatabaseState): Promise<string> {
  const db = await openDatabase();
  const savedAt = new Date().toISOString();
  try {
    const tx = db.transaction(
      [
        STORES.items,
        STORES.stockIn,
        STORES.stockOut,
        STORES.transactions,
        STORES.history,
        STORES.meta,
      ],
      'readwrite'
    );

    const replaceStore = <T,>(storeName: string, records: T[]) => {
      const store = tx.objectStore(storeName);
      store.clear();
      for (const rec of records) {
        store.put(rec);
      }
    };

    replaceStore(STORES.items, state.items);
    replaceStore(STORES.stockIn, state.stockIn);
    replaceStore(STORES.stockOut, state.stockOut);
    replaceStore(STORES.transactions, state.transactions);
    replaceStore(STORES.history, state.history);
    tx.objectStore(STORES.meta).put({ key: 'lastSavedAt', value: savedAt });

    await waitTransaction(tx);

    // Verifikasi baca ulang untuk memastikan penulisan benar-benar tersimpan
    const verifyTx = db.transaction([STORES.items, STORES.transactions, STORES.meta], 'readonly');
    const [itemCount, txCount, metaSaved] = await Promise.all([
      requestToPromise<number>(verifyTx.objectStore(STORES.items).count()),
      requestToPromise<number>(verifyTx.objectStore(STORES.transactions).count()),
      requestToPromise<MetaRecord | undefined>(verifyTx.objectStore(STORES.meta).get('lastSavedAt')),
    ]);

    if (
      itemCount !== state.items.length ||
      txCount !== state.transactions.length ||
      metaSaved?.value !== savedAt
    ) {
      throw new Error('Verifikasi penyimpanan lokal tidak cocok. Silakan coba lagi.');
    }

    return savedAt;
  } finally {
    db.close();
  }
}

export async function restoreFromBackupAtomic(payload: BackupPayload): Promise<string> {
  return syncAndVerifyFullState({
    items: payload.data.items,
    stockIn: payload.data.stockIn,
    stockOut: payload.data.stockOut,
    transactions: payload.data.transactions,
    history: payload.data.history,
    lastSavedAt: new Date().toISOString(),
  });
}

export async function getAutoBackupSnapshots(): Promise<AutoBackupSnapshot[]> {
  const db = await openDatabase();
  try {
    const tx = db.transaction([STORES.meta], 'readonly');
    const record = await requestToPromise<MetaRecord | undefined>(
      tx.objectStore(STORES.meta).get('autoBackups')
    );
    if (Array.isArray(record?.value)) {
      return record.value as AutoBackupSnapshot[];
    }
    return [];
  } finally {
    db.close();
  }
}

export async function saveAutoBackupSnapshot(
  payload: BackupPayload
): Promise<AutoBackupSnapshot[]> {
  const db = await openDatabase();
  try {
    const readTx = db.transaction([STORES.meta], 'readonly');
    const existing = await requestToPromise<MetaRecord | undefined>(
      readTx.objectStore(STORES.meta).get('autoBackups')
    );
    const currentList = Array.isArray(existing?.value)
      ? (existing.value as AutoBackupSnapshot[])
      : [];

    const snapshot: AutoBackupSnapshot = {
      id: `AUTO-${Date.now()}`,
      createdAt: payload.exportedAt,
      itemCount: payload.data.items.length,
      transactionCount: payload.data.transactions.length,
      payload,
    };

    const nextList = [snapshot, ...currentList].slice(0, 5);
    const writeTx = db.transaction([STORES.meta], 'readwrite');
    writeTx.objectStore(STORES.meta).put({ key: 'autoBackups', value: nextList });
    await waitTransaction(writeTx);
    return nextList;
  } finally {
    db.close();
  }
}
