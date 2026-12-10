/**
 * IndexedDB — metadados dos jogos e blobs dos arquivos importados.
 * Dados ficam apenas neste navegador; não há sincronização entre visitantes.
 */

const DB_NAME = "jon-portal";
const DB_VERSION = 1;
const STORE_GAMES = "games";
const STORE_FILES = "files";

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_GAMES)) {
        const games = db.createObjectStore(STORE_GAMES, { keyPath: "id" });
        games.createIndex("published", "published", { unique: false });
        games.createIndex("createdAt", "createdAt", { unique: false });
        games.createIndex("name", "name", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        const files = db.createObjectStore(STORE_FILES, { keyPath: ["gameId", "path"] });
        files.createIndex("gameId", "gameId", { unique: false });
      }
    };
  });
  return dbPromise;
}

function tx(storeNames, mode = "readonly") {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const transaction = db.transaction(storeNames, mode);
        transaction.onerror = () => reject(transaction.error);
        transaction.oncomplete = () => resolve();
        resolve({ transaction, stores: storeNames.map((n) => transaction.objectStore(n)) });
      })
  );
}

export async function getAllGames() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE_GAMES, "readonly").objectStore(STORE_GAMES).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function getGame(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE_GAMES, "readonly").objectStore(STORE_GAMES).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function putGame(game) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE_GAMES, "readwrite").objectStore(STORE_GAMES).put(game);
    req.onsuccess = () => resolve(game);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteGame(id) {
  const db = await openDb();
  await deleteAllFilesForGame(id);
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE_GAMES, "readwrite").objectStore(STORE_GAMES).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function putGameFile(gameId, path, blob) {
  const db = await openDb();
  const normalized = normalizePath(path);
  return new Promise((resolve, reject) => {
    const req = db
      .transaction(STORE_FILES, "readwrite")
      .objectStore(STORE_FILES)
      .put({ gameId, path: normalized, blob });
    req.onsuccess = () => resolve(normalized);
    req.onerror = () => reject(req.error);
  });
}

export async function getGameFiles(gameId) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const store = db.transaction(STORE_FILES, "readonly").objectStore(STORE_FILES);
    const index = store.index("gameId");
    const req = index.getAll(IDBKeyRange.only(gameId));
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteAllFilesForGame(gameId) {
  const db = await openDb();
  const files = await getGameFiles(gameId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, "readwrite");
    const store = tx.objectStore(STORE_FILES);
    files.forEach((f) => store.delete([gameId, f.path]));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function normalizePath(p) {
  return p.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+/g, "/");
}

export function generateId() {
  return `game_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export async function seedBundledGamesIfEmpty(bundledMetaList) {
  const existing = await getAllGames();
  if (existing.length > 0) return;
  for (const meta of bundledMetaList) {
    await putGame(meta);
  }
}