// Almacén de Blobs en IndexedDB para la YC Universal Workstation.
//
// Por qué existe: localStorage tiene un límite de unos 5 MB por sitio y
// guardar archivos como base64 (data:) ahí no deja entrar ni un video.
// Aquí viven los bytes reales de los archivos importados (audio, video,
// imagen, modelo 3D, ZIP...). En localStorage solo quedan los metadatos
// y el contenido de texto; en memoria cada archivo binario se sirve con
// una URL de objeto (URL.createObjectURL) que se recrea al abrir la app.
//
// Si el navegador no tiene IndexedDB, las funciones rechazan y quien
// llama cae al comportamiento de antes: dataURL solo para la sesión.

const DB_NAME = 'yc-workstation-blobs-v1';
const STORE_NAME = 'blobs';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no está disponible en este navegador.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('No se pudo abrir IndexedDB.'));
    request.onblocked = () => reject(new Error('IndexedDB está bloqueada por otra pestaña.'));
  });
}

function run<T>(mode: IDBTransactionMode, task: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);
        let request: IDBRequest<T>;
        try {
          request = task(store);
        } catch (err) {
          db.close();
          reject(err);
          return;
        }
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Error de IndexedDB.'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => reject(tx.error || new Error('Error de transacción IndexedDB.'));
      })
  );
}

/** Guarda el Blob (o File) de un archivo, con el id del WorkstationFile como clave. */
export const putFileBlob = (fileId: string, blob: Blob): Promise<void> =>
  run('readwrite', (store) => store.put(blob, fileId)).then(() => undefined);

/** Recupera el Blob de un archivo, o null si no está guardado. */
export const getFileBlob = (fileId: string): Promise<Blob | null> =>
  run('readonly', (store) => store.get(fileId)).then((result) => {
    const value = result as unknown;
    return value instanceof Blob ? value : null;
  });

/** Borra el Blob de un archivo (al borrar el archivo de la biblioteca). */
export const deleteFileBlob = (fileId: string): Promise<void> =>
  run('readwrite', (store) => store.delete(fileId)).then(() => undefined);
