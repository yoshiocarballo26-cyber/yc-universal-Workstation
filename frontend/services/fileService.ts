import { WorkstationFile, ProjectItem, ClipboardItem, PDFAnnotation } from '../types';
import { INITIAL_FILES } from '../constants';
import { putFileBlob, getFileBlob } from './blobStore';

const FILES_STORAGE_KEY = 'yc_universal_workstation_files_v2';
const PROJECTS_STORAGE_KEY = 'yc_workstation_projects_v1';
const CLIPBOARD_STORAGE_KEY = 'yc_workstation_clipboard_v1';
const ANNOTATIONS_STORAGE_KEY = 'yc_workstation_annotations_v1';

// Ids de los archivos de ejemplo que traía la app y que ya no se
// incluyen. Si un usuario los tiene guardados de antes, se retiran
// solos al cargar (migración de una vez, sin borrar nada del usuario).
const REMOVED_DEMO_FILE_IDS = [
  'f-code-demo',
  'f-csv-data',
  'f-sample-pdf',
  'f-sample-audio',
  'f-sample-image',
  'f-sample-3d',
  'f-sample-archive',
];

export const getStoredFiles = (): WorkstationFile[] => {
  try {
    const raw = localStorage.getItem(FILES_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(FILES_STORAGE_KEY, JSON.stringify(INITIAL_FILES));
      return INITIAL_FILES;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_FILES;
    const cleaned = parsed.filter((f: WorkstationFile) => !REMOVED_DEMO_FILE_IDS.includes(f.id));
    if (cleaned.length !== parsed.length) {
      // Se retiraron archivos de ejemplo viejos: se guarda la lista limpia.
      try {
        localStorage.setItem(FILES_STORAGE_KEY, JSON.stringify(cleaned));
      } catch (err) {
        console.error('Error saving cleaned files to localStorage', err);
      }
    }
    return cleaned.length > 0 ? cleaned : INITIAL_FILES;
  } catch (err) {
    console.error('Error loading files from localStorage', err);
    return INITIAL_FILES;
  }
};

export const saveStoredFiles = (files: WorkstationFile[]): boolean => {
  try {
    // En localStorage solo van metadatos y texto. El contenido binario
    // ya vive en IndexedDB (ver blobStore) y las URLs de objeto (blob:)
    // mueren al cerrar la app: guardarlas solo gastaría el límite de
    // unos 5 MB y dejaría URLs muertas al volver a abrir.
    const serializable = files.map((f) => {
      let content = f.content;
      if (content?.startsWith('blob:')) {
        content = '';
      } else if (content?.startsWith('data:') && f.blob && isBinaryContentFile(f)) {
        // data: de un archivo binario que ya tiene su Blob en IndexedDB.
        content = '';
      }
      const { blob: _blob, ...rest } = f;
      return { ...rest, content };
    });
    localStorage.setItem(FILES_STORAGE_KEY, JSON.stringify(serializable));
    return true;
  } catch (err) {
    // Suele ser QuotaExceededError con archivos grandes: localStorage
    // tiene un límite de unos 5 MB por sitio. Se avisa a quien llama.
    console.error('Error saving files to localStorage', err);
    return false;
  }
};

export const getStoredProjects = (): ProjectItem[] => {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error('Error loading projects', e);
    return [];
  }
};

export const saveStoredProjects = (projects: ProjectItem[]): boolean => {
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
    return true;
  } catch (e) {
    console.error('Error saving projects', e);
    return false;
  }
};

export const getStoredClipboard = (): ClipboardItem[] => {
  try {
    const raw = localStorage.getItem(CLIPBOARD_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error('Error loading clipboard', e);
    return [];
  }
};

export const saveStoredClipboard = (items: ClipboardItem[]): boolean => {
  try {
    localStorage.setItem(CLIPBOARD_STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch (e) {
    console.error('Error saving clipboard', e);
    return false;
  }
};

// --- Anotaciones y firmas de documentos, persistentes por archivo ---
// Antes vivían solo en el estado del componente y se perdían al cambiar
// de vista. Ahora se guardan en localStorage, con clave por id de archivo.
export interface StoredAnnotations {
  annotations: PDFAnnotation[];
  signed: boolean;
  signatureText: string;
}

export const getStoredAnnotations = (fileId: string): StoredAnnotations => {
  const empty: StoredAnnotations = { annotations: [], signed: false, signatureText: 'YC Workstation' };
  try {
    const raw = localStorage.getItem(ANNOTATIONS_STORAGE_KEY);
    if (!raw) return empty;
    const map = JSON.parse(raw);
    const entry = map[fileId];
    if (!entry) return empty;
    return {
      annotations: Array.isArray(entry.annotations) ? entry.annotations : [],
      signed: !!entry.signed,
      signatureText: typeof entry.signatureText === 'string' ? entry.signatureText : 'YC Workstation',
    };
  } catch (e) {
    console.error('Error loading annotations', e);
    return empty;
  }
};

export const saveStoredAnnotations = (fileId: string, data: StoredAnnotations): boolean => {
  try {
    const raw = localStorage.getItem(ANNOTATIONS_STORAGE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[fileId] = data;
    localStorage.setItem(ANNOTATIONS_STORAGE_KEY, JSON.stringify(map));
    return true;
  } catch (e) {
    console.error('Error saving annotations', e);
    return false;
  }
};

export const detectFileType = (fileName: string, mimeType?: string): { category: WorkstationFile['type']; extension: string } => {
  const parts = fileName.split('.');
  const ext = parts.length > 1 ? parts.pop()!.toLowerCase() : '';

  if (['mp3', 'wav', 'ogg', 'flac', 'm4a', 'opus', 'aac'].includes(ext)) {
    return { category: 'audio', extension: ext };
  }
  if (['mp4', 'webm', 'mov', 'mkv', 'avi'].includes(ext)) {
    return { category: 'video', extension: ext };
  }
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'avif', 'tiff'].includes(ext)) {
    return { category: 'image', extension: ext };
  }
  if (['pdf'].includes(ext)) {
    return { category: 'document', extension: ext };
  }
  if (['docx', 'doc', 'odt', 'rtf', 'epub'].includes(ext)) {
    return { category: 'document', extension: ext };
  }
  if (['csv', 'tsv', 'xlsx', 'xls', 'ods'].includes(ext)) {
    return { category: 'spreadsheet', extension: ext };
  }
  if (['stl', 'obj', 'gltf', 'glb', 'ply'].includes(ext)) {
    return { category: 'model3d', extension: ext };
  }
  if (['zip', 'tar', 'gz', '7z', 'bz2', 'rar'].includes(ext)) {
    return { category: 'archive', extension: ext };
  }
  if (['js', 'ts', 'jsx', 'tsx', 'json', 'html', 'css', 'xml', 'yaml', 'yml', 'md', 'txt', 'log', 'sh', 'py', 'sql', 'srt', 'vtt'].includes(ext)) {
    return { category: 'code', extension: ext };
  }

  // Fallback check on MIME
  if (mimeType?.startsWith('audio/')) return { category: 'audio', extension: ext || 'mp3' };
  if (mimeType?.startsWith('video/')) return { category: 'video', extension: ext || 'mp4' };
  if (mimeType?.startsWith('image/')) return { category: 'image', extension: ext || 'png' };

  return { category: 'unknown', extension: ext };
};

export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};

export const sanitizeFileName = (name: string): string => {
  return name.replace(/[^a-zA-Z0-9._\- \(\)]/g, '_').trim();
};

export const downloadBlobAsFile = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const downloadTextAsFile = (content: string, filename: string, mimeType: string = 'text/plain') => {
  const blob = new Blob([content], { type: mimeType });
  downloadBlobAsFile(blob, filename);
};

// --- Archivos binarios: Blob en IndexedDB + URL de objeto en sesión ---
// Antes, importar un archivo lo convertía a base64 (data:) y lo guardaba
// en localStorage: con el límite de unos 5 MB, un video no cabía y se
// perdía al cerrar la app. Ahora el Blob vive en IndexedDB y en memoria
// se sirve con URL.createObjectURL; en localStorage solo quedan metadatos.

const BINARY_CONTENT_TYPES: WorkstationFile['type'][] = ['audio', 'video', 'image', 'model3d', 'archive'];

/** True si el contenido del archivo es binario (va a IndexedDB, no a localStorage). */
export const isBinaryContentFile = (file: WorkstationFile): boolean =>
  BINARY_CONTENT_TYPES.includes(file.type);

export const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(blob);
  });

let uploadCounter = 0;

/**
 * Convierte un File recién elegido en un WorkstationFile listo para la
 * biblioteca. Texto (código, documento, hoja de cálculo, SVG) se lee
 * como texto, como antes. Binario (audio, video, imagen, modelo 3D,
 * ZIP) se guarda en IndexedDB y se sirve en sesión con una URL de objeto.
 * Si IndexedDB no está disponible, cae a dataURL solo para la sesión.
 */
export const importFileAsWorkstationFile = async (
  rawFile: File,
  displayPath?: string
): Promise<WorkstationFile> => {
  const { category, extension } = detectFileType(rawFile.name, rawFile.type);
  const id = `f-uploaded-${Date.now()}-${(uploadCounter++).toString(36)}`;
  const base: WorkstationFile = {
    id,
    name: rawFile.name,
    path: displayPath ?? `/Importados/${rawFile.name}`,
    size: rawFile.size,
    type: category,
    extension,
    mimeType: rawFile.type || 'application/octet-stream',
    lastModified: rawFile.lastModified || Date.now(),
  };

  if (category === 'code' || category === 'document' || category === 'spreadsheet' || extension === 'svg') {
    return { ...base, content: await rawFile.text() };
  }

  try {
    await putFileBlob(id, rawFile);
    if (category === 'image') {
      // ImageViewer solo acepta data: o http: en content: en memoria la
      // imagen sigue siendo dataURL; en localStorage no se guarda (el
      // Blob ya está en IndexedDB y se rehidrata al abrir la app).
      return { ...base, content: await blobToDataUrl(rawFile), blob: rawFile };
    }
    return { ...base, content: URL.createObjectURL(rawFile), blob: rawFile };
  } catch (err) {
    console.warn('IndexedDB no disponible: el archivo solo vivirá en esta sesión', err);
    return { ...base, content: await blobToDataUrl(rawFile) };
  }
};

/**
 * Migración de una vez: archivos viejos guardados como data: en
 * localStorage pasan su Blob a IndexedDB y sueltan el contenido, para
 * liberar el límite de 5 MB. Si IndexedDB falla, el archivo queda como estaba.
 */
const migrateLegacyDataUrls = async (files: WorkstationFile[]): Promise<WorkstationFile[]> => {
  let changed = false;
  const migrated = await Promise.all(
    files.map(async (f) => {
      if (!isBinaryContentFile(f) || !f.content?.startsWith('data:')) return f;
      try {
        const blob = await (await fetch(f.content)).blob();
        await putFileBlob(f.id, blob);
        changed = true;
        return { ...f, content: '', blob };
      } catch (err) {
        console.warn(`No se pudo migrar «${f.name}» a IndexedDB, queda como estaba`, err);
        return f;
      }
    })
  );
  if (changed) saveStoredFiles(migrated);
  return migrated;
};

/**
 * Hidratación al abrir la app: para cada archivo binario sin contenido
 * en localStorage, recupera su Blob de IndexedDB y recrea su URL de
 * objeto (audio/video/modelo 3D/ZIP) o su dataURL (imagen, para que
 * ImageViewer la siga mostrando). Sin Blob guardado, el archivo queda
 * sin contenido y los visores lo dicen con honestidad.
 */
const hydrateStoredFiles = async (files: WorkstationFile[]): Promise<WorkstationFile[]> =>
  Promise.all(
    files.map(async (f) => {
      if (!isBinaryContentFile(f) || f.content) return f;
      try {
        const blob = await getFileBlob(f.id);
        if (!blob) return f;
        if (f.type === 'image') {
          return { ...f, content: await blobToDataUrl(blob), blob };
        }
        return { ...f, content: URL.createObjectURL(blob), blob };
      } catch (err) {
        console.warn(`No se pudo rehidratar «${f.name}» desde IndexedDB`, err);
        return f;
      }
    })
  );

/** Carga de archivos al arrancar: metadatos de localStorage + migración + hidratación. */
export const loadStoredFiles = async (): Promise<WorkstationFile[]> => {
  const stored = getStoredFiles();
  const migrated = await migrateLegacyDataUrls(stored);
  return hydrateStoredFiles(migrated);
};
