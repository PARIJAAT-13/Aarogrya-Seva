// Explicit opt-in device storage (IndexedDB) for offline health articles, user-saved documents, and offline action sync queue.
// Tokens and unrequested medical records are NEVER stored here automatically.

const DB_NAME = 'aarogyaseva_offline_db';
const DB_VERSION = 1;
const STORE_ARTICLES = 'saved_articles';
const STORE_DOCUMENTS = 'saved_documents';
const STORE_SYNC_QUEUE = 'sync_queue';

export interface OfflineArticleRecord {
  id: number;
  title_en: string;
  title_hi?: string;
  title_te?: string;
  category: string;
  content_en: string;
  content_hi?: string;
  content_te?: string;
  saved_at: string;
}

export interface OfflineDocumentRecord {
  id: number;
  title: string;
  document_type: string;
  patient_name?: string;
  family_member_id?: number | null;
  original_filename: string;
  description?: string | null;
  created_at: string;
  saved_at: string;
}

export type SyncQueueStatus = 'Pending' | 'Synced' | 'Failed';
export type SyncActionType =
  | 'medication_reminder_create'
  | 'medication_action'
  | 'appointment_create'
  | 'appointment_update';

export interface SyncQueueItem {
  client_sync_id: string;
  action_type: SyncActionType;
  label: string;
  payload: Record<string, any>;
  status: SyncQueueStatus;
  error_message?: string;
  created_at: string;
}

export function generateClientSyncId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sync-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function openOfflineDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported on this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ARTICLES)) {
        db.createObjectStore(STORE_ARTICLES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_DOCUMENTS)) {
        db.createObjectStore(STORE_DOCUMENTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SYNC_QUEUE)) {
        db.createObjectStore(STORE_SYNC_QUEUE, { keyPath: 'client_sync_id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open offline storage.'));
  });
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openOfflineDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result || []) as T[]);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function putInStore<T>(storeName: string, record: T): Promise<void> {
  const db = await openOfflineDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(storeName: string, key: IDBValidKey): Promise<void> {
  const db = await openOfflineDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function clearStore(storeName: string): Promise<void> {
  const db = await openOfflineDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Saved Health Articles
export async function getSavedArticles(): Promise<OfflineArticleRecord[]> {
  return getAllFromStore<OfflineArticleRecord>(STORE_ARTICLES);
}

export async function saveArticleOffline(article: Omit<OfflineArticleRecord, 'saved_at'>): Promise<void> {
  await putInStore<OfflineArticleRecord>(STORE_ARTICLES, {
    ...article,
    saved_at: new Date().toISOString(),
  });
}

export async function removeSavedArticle(articleId: number): Promise<void> {
  await deleteFromStore(STORE_ARTICLES, articleId);
}

// Explicitly Saved Documents
export async function getSavedDocuments(): Promise<OfflineDocumentRecord[]> {
  return getAllFromStore<OfflineDocumentRecord>(STORE_DOCUMENTS);
}

export async function saveDocumentOffline(doc: Omit<OfflineDocumentRecord, 'saved_at'>): Promise<void> {
  await putInStore<OfflineDocumentRecord>(STORE_DOCUMENTS, {
    ...doc,
    saved_at: new Date().toISOString(),
  });
}

export async function removeSavedDocument(docId: number): Promise<void> {
  await deleteFromStore(STORE_DOCUMENTS, docId);
}

// Offline Action Sync Queue
export async function getSyncQueue(): Promise<SyncQueueItem[]> {
  const items = await getAllFromStore<SyncQueueItem>(STORE_SYNC_QUEUE);
  return items.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function enqueueOfflineAction(
  action_type: SyncActionType,
  label: string,
  payload: Record<string, any>
): Promise<SyncQueueItem> {
  const client_sync_id = payload.client_sync_id || generateClientSyncId();
  const item: SyncQueueItem = {
    client_sync_id,
    action_type,
    label,
    payload: { ...payload, client_sync_id },
    status: 'Pending',
    created_at: new Date().toISOString(),
  };
  await putInStore(STORE_SYNC_QUEUE, item);
  return item;
}

export async function updateSyncQueueItem(item: SyncQueueItem): Promise<void> {
  await putInStore(STORE_SYNC_QUEUE, item);
}

export async function removeSyncQueueItem(clientSyncId: string): Promise<void> {
  await deleteFromStore(STORE_SYNC_QUEUE, clientSyncId);
}

export async function clearAllOfflineData(): Promise<void> {
  await Promise.all([
    clearStore(STORE_ARTICLES),
    clearStore(STORE_DOCUMENTS),
    clearStore(STORE_SYNC_QUEUE),
  ]);
  if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) {
    navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_STATIC_CACHE' });
  }
}
