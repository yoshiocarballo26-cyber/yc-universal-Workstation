import React, { useState, useEffect } from 'react';
import { 
  WorkstationFile, TabItem, ModuleCategory, FileTypeCategory, ProjectItem, ClipboardItem 
} from './types';
import { 
  COMPATIBILITY_MATRIX, INITIAL_FILES 
} from './constants';
import { 
  getStoredProjects,
  saveStoredProjects, getStoredClipboard, saveStoredClipboard,
  loadStoredFiles, saveStoredFiles, detectFileType, importFileAsWorkstationFile
} from './services/fileService';
import { deleteFileBlob } from './services/blobStore';
import { MEMBERSHIP_PLANS, PAYPAL_EXCLUSIVE_BENEFIT, isMembershipActive } from './services/membership';
import { FileManager } from './components/FileManager';
import { MediaPlayer } from './components/MediaPlayer';
import { DocumentViewer } from './components/DocumentViewer';
import { CodeEditor } from './components/CodeEditor';
import { ImageViewer } from './components/ImageViewer';
import { ThreeViewer } from './components/ThreeViewer';
import { ArchiveViewer } from './components/ArchiveViewer';
import { UtilityTools } from './components/UtilityTools';
import { ProjectManager } from './components/ProjectManager';
import { ClipboardManager } from './components/ClipboardManager';
import { HomeScreen, YC_EDITOR_URL } from './components/HomeScreen';
import { Guides } from './components/Guides';
import { MediaEditor, EditorRequest, EditorMode } from './components/MediaEditor';
import { PodcastStudio } from './components/PodcastStudio';
import { Comments } from './components/Comments';
import { CommunityChat } from './components/CommunityChat';
import { SecurityPrivacy } from './components/SecurityPrivacy';

import { 
  FolderGit2, Disc, FileText, Code2, Image as ImgIcon, Box, 
  Archive, Wrench, X, Plus, Kanban, ClipboardList, Upload, Home, BookOpen,
  Sparkles, Mic, MessageSquare, MessagesSquare, ShieldCheck, Download, Lock, FolderUp
} from 'lucide-react';

// Navegación agrupada por tarea, con nombres cortos y claros.
// No se elimina ningún módulo: los 10 de antes siguen visibles, más los nuevos.
const NAV_GROUPS: {
  label: string;
  items: { id: ModuleCategory; label: string; icon: React.ReactNode }[];
}[] = [
  {
    label: 'Inicio',
    items: [
      { id: 'inicio', label: 'Inicio', icon: <Home className="w-4 h-4" /> },
      { id: 'comments', label: 'Comentarios', icon: <MessageSquare className="w-4 h-4" /> },
      { id: 'chat', label: 'Chat comunidad', icon: <MessagesSquare className="w-4 h-4" /> },
      { id: 'seguridad', label: 'Seguridad', icon: <ShieldCheck className="w-4 h-4" /> },
      { id: 'guides', label: 'Guías', icon: <BookOpen className="w-4 h-4" /> },
    ],
  },
  {
    label: 'Escuchar y ver',
    items: [
      { id: 'media', label: 'Reproductor', icon: <Disc className="w-4 h-4" /> },
      { id: 'podcast', label: 'Podcast', icon: <Mic className="w-4 h-4" /> },
      { id: 'images', label: 'Imágenes', icon: <ImgIcon className="w-4 h-4" /> },
    ],
  },
  {
    label: 'Crear',
    items: [
      { id: 'editor', label: 'Editor foto/video', icon: <Sparkles className="w-4 h-4" /> },
      { id: 'documents', label: 'Documentos', icon: <FileText className="w-4 h-4" /> },
      { id: 'code', label: 'Código', icon: <Code2 className="w-4 h-4" /> },
      { id: '3d', label: 'Modelos 3D', icon: <Box className="w-4 h-4" /> },
    ],
  },
  {
    label: 'Organizar',
    items: [
      { id: 'files', label: 'Archivos', icon: <FolderGit2 className="w-4 h-4" /> },
      { id: 'projects', label: 'Proyectos', icon: <Kanban className="w-4 h-4" /> },
      { id: 'clipboard', label: 'Portapapeles', icon: <ClipboardList className="w-4 h-4" /> },
      { id: 'archive', label: 'ZIP', icon: <Archive className="w-4 h-4" /> },
      { id: 'tools', label: 'Herramientas', icon: <Wrench className="w-4 h-4" /> },
    ],
  },
];

type UploadStatus = { kind: 'idle' | 'loading' | 'success' | 'error'; message: string };

// Tipos que acepta el importador global (lo que la Workstation sabe abrir).
// No se restringe a un formato: es la lista amplia de audio, video, imagen,
// documento, hoja de cálculo, código, modelo 3D y ZIP.
const ACCEPT_FILES =
  'audio/*,video/*,image/*,.pdf,.doc,.docx,.odt,.rtf,.epub,.csv,.tsv,.xls,.xlsx,.ods,.stl,.obj,.gltf,.glb,.ply,.zip,.tar,.gz,.7z,.bz2,.rar,.js,.ts,.jsx,.tsx,.json,.html,.css,.xml,.yaml,.yml,.md,.txt,.log,.sh,.py,.sql,.srt,.vtt';

export default function App() {
  const [files, setFiles] = useState<WorkstationFile[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [clipboardItems, setClipboardItems] = useState<ClipboardItem[]>([]);
  const [activeModule, setActiveModule] = useState<ModuleCategory>('inicio');
  const [openTabs, setOpenTabs] = useState<TabItem[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>({ kind: 'idle', message: '' });
  const [editorRequest, setEditorRequest] = useState<EditorRequest | null>(null);
  // Reproductor persistente: el archivo que suena aunque se cambie de módulo.
  const [nowPlayingId, setNowPlayingId] = useState<string | null>(null);
  const [showExportLock, setShowExportLock] = useState(false);
  // Membresía: hoy siempre es false; la activación se conecta cuando
  // Yoshio pase los enlaces de pago y defina cómo se verifica (ver services/membership.ts).
  const isMember = isMembershipActive();

  // Input de carpeta: webkitdirectory no existe como atributo JSX, se
  // activa por ref cuando el input se monta.
  const setFolderInputRef = (el: HTMLInputElement | null) => {
    if (el) el.webkitdirectory = true;
  };

  const handleOpenEditor = (file: WorkstationFile, mode: EditorMode) => {
    setEditorRequest({ file, mode });
    setActiveModule('editor');
  };

  // Initialize stored state
  useEffect(() => {
    let cancelled = false;
    // Archivos: carga asíncrona, porque los Blobs viven en IndexedDB
    // y hay que rehidratarlos (ver services/fileService.ts).
    loadStoredFiles().then((loadedFiles) => {
      if (cancelled) return;
      setFiles(loadedFiles);

      // Open initial README tab
      const readme = loadedFiles.find((f) => f.name.includes('BIENVENIDO'));
      if (readme) {
        setOpenTabs([
          {
            id: `tab-${readme.id}`,
            fileId: readme.id,
            title: readme.name,
            category: readme.type,
            extension: readme.extension
          }
        ]);
        setActiveTabId(`tab-${readme.id}`);
      }
    });

    const loadedProjects = getStoredProjects();
    setProjects(loadedProjects);

    const loadedClipboard = getStoredClipboard();
    setClipboardItems(loadedClipboard);

    return () => {
      cancelled = true;
    };
  }, []);

  const handleOpenFile = (file: WorkstationFile, opts?: { switchModule?: boolean }) => {
    const existing = openTabs.find((t) => t.fileId === file.id);
    if (existing) {
      setActiveTabId(existing.id);
    } else {
      const newTab: TabItem = {
        id: `tab-${file.id}-${Date.now()}`,
        fileId: file.id,
        title: file.name,
        category: file.type,
        extension: file.extension
      };
      setOpenTabs([...openTabs, newTab]);
      setActiveTabId(newTab.id);
    }

    // Audio/video que se abre queda sonando en el reproductor persistente,
    // aunque luego se cambie de módulo.
    if (file.type === 'audio' || file.type === 'video') setNowPlayingId(file.id);

    // Switch view module to match file type (salvo avance automático de
    // pista, que no debe sacar al usuario del módulo donde está).
    if (opts?.switchModule === false) return;
    if (file.type === 'audio' || file.type === 'video') setActiveModule('media');
    else if (file.type === 'document' || file.type === 'spreadsheet') setActiveModule('documents');
    else if (file.type === 'code') setActiveModule('code');
    else if (file.type === 'image') setActiveModule('images');
    else if (file.type === 'model3d') setActiveModule('3d');
    else if (file.type === 'archive') setActiveModule('archive');
  };

  const handleCloseTab = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation();
    const updated = openTabs.filter((t) => t.id !== tabId);
    setOpenTabs(updated);
    if (activeTabId === tabId) {
      setActiveTabId(updated.length > 0 ? updated[updated.length - 1].id : null);
    }
  };

  const handleCreateNewFile = (name: string, category: FileTypeCategory, customContent?: string) => {
    const { extension } = detectFileType(name);
    const newFile: WorkstationFile = {
      id: `f-${Date.now()}`,
      name: name,
      path: `/${name}`,
      size: customContent ? customContent.length : 120,
      type: category,
      extension: extension || 'txt',
      mimeType: 'text/plain',
      lastModified: Date.now(),
      content: customContent || (category === 'code' ? '// Nuevo archivo YC Workstation\n' : 'Documento en blanco creado.')
    };

    const nextFiles = [newFile, ...files];
    setFiles(nextFiles);
    saveStoredFiles(nextFiles);
    handleOpenFile(newFile);
  };

  const handleDeleteFile = (id: string) => {
    const target = files.find((f) => f.id === id);
    // Liberar la URL de objeto y el Blob guardado en IndexedDB.
    if (target?.content?.startsWith('blob:')) URL.revokeObjectURL(target.content);
    void deleteFileBlob(id);
    if (nowPlayingId === id) setNowPlayingId(null);
    const nextFiles = files.filter((f) => f.id !== id);
    setFiles(nextFiles);
    saveStoredFiles(nextFiles);
    setOpenTabs(openTabs.filter((t) => t.fileId !== id));
  };

  const handleToggleFavorite = (id: string) => {
    const nextFiles = files.map((f) => (f.id === id ? { ...f, favorite: !f.favorite } : f));
    setFiles(nextFiles);
    saveStoredFiles(nextFiles);
  };

  // Importación: varios archivos o una carpeta completa de una vez.
  // Los binarios van a IndexedDB + URL de objeto en sesión (ver
  // services/fileService.ts): ya no se guarda base64 en localStorage.
  const handleUploadLocalFiles = async (
    rawFiles: File[],
    pathFor?: (file: File) => string
  ) => {
    if (rawFiles.length === 0) return;
    setUploadStatus({
      kind: 'loading',
      message:
        rawFiles.length === 1
          ? `Importando «${rawFiles[0].name}»…`
          : `Importando ${rawFiles.length} archivos…`,
    });
    const imported: WorkstationFile[] = [];
    const failed: string[] = [];
    for (const rawFile of rawFiles) {
      try {
        imported.push(await importFileAsWorkstationFile(rawFile, pathFor?.(rawFile)));
      } catch (err) {
        console.error('Error importing file', rawFile.name, err);
        failed.push(rawFile.name);
      }
    }
    if (imported.length === 0) {
      setUploadStatus({
        kind: 'error',
        message: `No se pudo importar ${failed.length === 1 ? `«${failed[0]}»` : `${failed.length} archivos`}. Inténtalo de nuevo.`,
      });
      return;
    }
    const nextFiles = [...imported, ...files];
    setFiles(nextFiles);
    // Si el guardado falla (límite de localStorage con textos grandes),
    // los archivos igual se abren solo para esta sesión.
    const saved = saveStoredFiles(nextFiles);
    if (!saved) {
      setUploadStatus({
        kind: 'error',
        message: `Se importaron ${imported.length} archivos solo para esta sesión: son demasiado grandes para guardarse en este navegador. Descarga una copia fuera de la app.`,
      });
    } else if (failed.length > 0) {
      setUploadStatus({
        kind: 'error',
        message: `Se importaron ${imported.length} archivos; ${failed.length} no se pudieron importar (${failed.slice(0, 3).join(', ')}).`,
      });
    } else {
      setUploadStatus({
        kind: 'success',
        message:
          imported.length === 1
            ? `Archivo importado: ${imported[0].name}`
            : `Se importaron ${imported.length} archivos.`,
      });
      window.setTimeout(() => setUploadStatus({ kind: 'idle', message: '' }), 5000);
    }
    // Abrir el primer audio/video importado (o el primer archivo) para
    // que el reproductor arranque si hay música o video en la tanda.
    const firstToOpen =
      imported.find((f) => f.type === 'audio' || f.type === 'video') ?? imported[0];
    handleOpenFile(firstToOpen);
  };

  // Un solo archivo (la usan Archivos e Inicio con su propio input).
  const handleUploadLocalFile = (rawFile: File) => {
    void handleUploadLocalFiles([rawFile]);
  };

  // Importador global del encabezado: acepta varios archivos a la vez.
  // El <label> apunta directo al input: en celular abre el selector sin
  // pasar por .click() de JavaScript (ese patrón falla en móvil).
  const handleGlobalImportChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    if (list.length > 0) void handleUploadLocalFiles(list);
    e.target.value = '';
  };

  // Subir una carpeta completa de una vez (webkitdirectory): cada archivo
  // conserva su ruta relativa dentro de la carpeta.
  const handleGlobalFolderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    if (list.length > 0) {
      void handleUploadLocalFiles(list, (f) => `/Importados/${f.webkitRelativePath || f.name}`);
    }
    e.target.value = '';
  };

  // Cerrar el reproductor persistente: al desmontarse se detiene la pista.
  const handleStopPlayback = () => {
    setNowPlayingId(null);
  };

  // Exportar va con candado: sin membresía activa muestra la pantalla de
  // bloqueo con los planes. La exportación en sí se conecta cuando se
  // defina qué se exporta y se active la membresía.
  const handleExportClick = () => {
    if (isMember) {
      // TODO(membresía): aquí va la exportación real cuando se defina.
      setUploadStatus({ kind: 'success', message: 'Exportar (miembro): función por definir.' });
      window.setTimeout(() => setUploadStatus({ kind: 'idle', message: '' }), 5000);
    } else {
      setShowExportLock(true);
    }
  };

  const handleUpdateFileContent = (newContent: string) => {
    const activeTab = openTabs.find((t) => t.id === activeTabId);
    if (!activeTab) return;

    const nextFiles = files.map((f) => {
      if (f.id === activeTab.fileId) {
        return {
          ...f,
          content: newContent,
          size: newContent.length,
          lastModified: Date.now()
        };
      }
      return f;
    });

    setFiles(nextFiles);
    saveStoredFiles(nextFiles);
  };

  const handleUpdateProjects = (updated: ProjectItem[]) => {
    setProjects(updated);
    saveStoredProjects(updated);
  };

  const handleUpdateClipboard = (updated: ClipboardItem[]) => {
    setClipboardItems(updated);
    saveStoredClipboard(updated);
  };

  const activeTab = openTabs.find((t) => t.id === activeTabId);
  const activeFile = activeTab ? files.find((f) => f.id === activeTab.fileId) : null;

  // Reproductor persistente: la pista que suena es la del archivo activo
  // si es audio/video, o la última que se abrió si se cambió de módulo.
  const mediaFiles = files.filter((f) => f.type === 'audio' || f.type === 'video');
  const nowPlayingFile = nowPlayingId ? files.find((f) => f.id === nowPlayingId) ?? null : null;
  const activeMediaFile =
    activeFile && (activeFile.type === 'audio' || activeFile.type === 'video') ? activeFile : null;
  const playerFile = activeMediaFile ?? nowPlayingFile;

  const renderNavButton = (item: { id: ModuleCategory; label: string; icon: React.ReactNode }) => {
    const isActive = activeModule === item.id;
    return (
      <button
        key={item.id}
        onClick={() => setActiveModule(item.id as ModuleCategory)}
        className={`w-full flex items-center px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
          isActive
            ? 'bg-gradient-to-r from-gold-500/20 to-gold-500/5 text-gold-300 border border-gold-500/30 shadow-[0_0_20px_rgba(212,175,55,0.1)]'
            : 'text-slate-400 hover:text-white hover:bg-obsidian-850'
        }`}
        title={item.label}
      >
        <span className={`${isActive ? 'text-gold-400' : 'text-slate-400'}`}>
          {item.icon}
        </span>
        <span className="ml-3 hidden md:block">{item.label}</span>
      </button>
    );
  };

  return (
    <div className="flex h-screen w-screen bg-obsidian-950 text-slate-100 overflow-hidden font-sans">
      {/* 1. Global Left Navigation Sidebar (escritorio) */}
      <aside className="hidden md:flex w-64 bg-obsidian-900 border-r border-obsidian-800 flex-col justify-between shrink-0 select-none z-20">
        <div>
          {/* Brand Header */}
          <div className="h-14 flex items-center px-4 border-b border-obsidian-800 bg-obsidian-950/40">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-gold-400 to-gold-600 flex items-center justify-center shadow-[0_0_15px_rgba(212,175,55,0.35)] shrink-0">
              <span className="font-bold text-obsidian-950 text-sm tracking-tighter">YC</span>
            </div>
            <div className="ml-3">
              <h1 className="text-xs font-bold text-white tracking-widest uppercase">WORKSTATION</h1>
              <p className="text-[10px] text-gold-400 font-mono tracking-tight">UNIVERSAL SYSTEM</p>
            </div>
          </div>

          {/* Module Nav Links, agrupados por tarea */}
          <nav className="p-2 space-y-3 mt-2 overflow-y-auto">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <p className="px-3 pb-1 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                  {group.label}
                </p>
                <div className="space-y-1">
                  {group.items.map((item) => renderNavButton(item))}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* System Status Footer */}
        <div className="p-3 border-t border-obsidian-800 bg-obsidian-950/60 text-[11px] font-mono text-slate-400">
          <div className="flex items-center justify-between mb-1.5">
            <span className="flex items-center gap-1.5 text-gold-400">
              <span className="w-2 h-2 rounded-full bg-gold-400 animate-pulse" />
              Local primero
            </span>
            <span className="text-gold-400">PWA Lista</span>
          </div>
          <div className="text-[10px] text-slate-500">
            Tus archivos se quedan en tu dispositivo
          </div>
          <div className="text-[10px] text-slate-500">
            {files.length} archivos • {projects.length} proyectos activos
          </div>
        </div>
      </aside>

      {/* 2. Main Central Workstation Area */}
      <main className="flex-1 flex flex-col h-full overflow-hidden bg-obsidian-950 pb-16 md:pb-0">
        {/* Top Header Tabs Bar */}
        <header className="h-12 bg-obsidian-900 border-b border-obsidian-800 flex items-center justify-between px-3 shrink-0 gap-2">
          {/* Mobile brand */}
          <div className="md:hidden flex items-center gap-2 shrink-0">
            <img
              src="./logo-yc.png"
              alt="Logo YC"
              className="h-7 w-7 object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-gold-400 to-gold-600 flex items-center justify-center shrink-0">
              <span className="font-bold text-obsidian-950 text-[11px]">YC</span>
            </div>
          </div>

          {/* Scrollable Tabs */}
          <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar flex-1 max-w-4xl py-1">
            {openTabs.map((tab) => {
              const isCurrent = tab.id === activeTabId;
              return (
                <div
                  key={tab.id}
                  onClick={() => {
                    setActiveTabId(tab.id);
                    if (tab.category === 'audio' || tab.category === 'video') setActiveModule('media');
                    else if (tab.category === 'document' || tab.category === 'spreadsheet') setActiveModule('documents');
                    else if (tab.category === 'code') setActiveModule('code');
                    else if (tab.category === 'image') setActiveModule('images');
                    else if (tab.category === 'model3d') setActiveModule('3d');
                    else if (tab.category === 'archive') setActiveModule('archive');
                  }}
                  className={`group flex items-center space-x-2 px-3 py-1.5 rounded-lg text-xs font-mono cursor-pointer transition-all border shrink-0 ${
                    isCurrent
                      ? 'bg-obsidian-800 text-gold-300 border-gold-500/40 shadow-sm'
                      : 'bg-obsidian-900 text-slate-400 hover:text-white border-transparent hover:bg-obsidian-850'
                  }`}
                >
                  <span className="truncate max-w-[140px]">{tab.title}</span>
                  <button
                    onClick={(e) => handleCloseTab(e, tab.id)}
                    className="p-0.5 rounded hover:bg-obsidian-700 text-slate-500 hover:text-rose-400 transition"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}

            <button
              onClick={() => setActiveModule('files')}
              className="p-1.5 rounded-lg text-slate-400 hover:text-gold-300 hover:bg-obsidian-850 transition"
              title="Abrir nuevo archivo"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {/* Global Import — siempre visible.
              Los <label> apuntan directo a los inputs: en celular el toque
              abre el selector sin pasar por .click() de JavaScript (ese
              patrón falla en móvil). Los inputs no usan display:none. */}
          <input
            id="yc-global-file-input"
            type="file"
            multiple
            accept={ACCEPT_FILES}
            onChange={handleGlobalImportChange}
            className="sr-only"
          />
          <input
            id="yc-global-folder-input"
            type="file"
            ref={setFolderInputRef}
            onChange={handleGlobalFolderChange}
            className="sr-only"
          />
          <label
            htmlFor="yc-global-file-input"
            className="shrink-0 px-3 py-1.5 text-xs font-bold bg-gold-500 text-obsidian-950 hover:bg-gold-400 rounded-xl flex items-center gap-1.5 transition cursor-pointer"
            title="Importar archivos desde tu dispositivo"
          >
            <Upload className="w-4 h-4" />
            <span className="hidden sm:inline">Importar</span>
          </label>
          <label
            htmlFor="yc-global-folder-input"
            className="shrink-0 px-3 py-1.5 text-xs font-bold bg-obsidian-800 text-gold-300 hover:text-gold-200 border border-gold-500/40 rounded-xl flex items-center gap-1.5 transition cursor-pointer"
            title="Subir una carpeta completa de una vez"
          >
            <FolderUp className="w-4 h-4" />
            <span className="hidden sm:inline">Carpeta</span>
          </label>

          {/* Quick System Badge */}
          <div className="hidden lg:flex items-center space-x-3 text-xs font-mono shrink-0">
            <img
              src="./logo-yc.png"
              alt="Logo YC"
              className="h-7 w-7 object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <span className="text-slate-500">YC Station OS</span>
            <span className="px-2 py-0.5 rounded bg-gold-500/10 text-gold-400 border border-gold-500/20 text-[10px]">
              OBSIDIAN & GOLD
            </span>
          </div>
        </header>

        {/* Upload / action status banner */}
        {uploadStatus.kind !== 'idle' && (
          <div
            className={`shrink-0 px-4 py-2 text-xs font-mono flex items-center justify-between gap-3 ${
              uploadStatus.kind === 'error'
                ? 'bg-rose-500/15 text-rose-300 border-b border-rose-500/30'
                : uploadStatus.kind === 'success'
                ? 'bg-emerald-500/15 text-emerald-300 border-b border-emerald-500/30'
                : 'bg-gold-500/15 text-gold-300 border-b border-gold-500/30'
            }`}
          >
            <span>{uploadStatus.message}</span>
            <button
              onClick={() => setUploadStatus({ kind: 'idle', message: '' })}
              className="shrink-0 px-1 text-current opacity-70 hover:opacity-100"
              title="Cerrar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Workspace Display Area Based on Module.
            Cuando el módulo es el reproductor y hay pista sonando, esta
            sección se oculta y el reproductor ocupa su lugar abajo: el
            componente MediaPlayer es el mismo en ambos casos y NO se
            desmonta al cambiar de módulo (la música y el video siguen). */}
        <section className={activeModule === 'media' && playerFile ? 'hidden' : 'flex-1 flex overflow-hidden'}>
          {activeModule === 'inicio' && (
            <HomeScreen
              files={files}
              onOpenFile={handleOpenFile}
              onUploadLocalFile={handleUploadLocalFile}
              onNavigate={setActiveModule}
            />
          )}

          {activeModule === 'guides' && <Guides />}


          {activeModule === 'comments' && <Comments />}

          {activeModule === 'chat' && <CommunityChat />}

          {activeModule === 'seguridad' && <SecurityPrivacy />}

          {activeModule === 'editor' && (
            <MediaEditor
              files={files}
              request={editorRequest}
              onRequestConsumed={() => setEditorRequest(null)}
            />
          )}

          {activeModule === 'podcast' && (
            <PodcastStudio
              files={files}
              onFileGenerated={(newF) => {
                const nextFiles = [newF, ...files];
                setFiles(nextFiles);
                saveStoredFiles(nextFiles);
              }}
            />
          )}


          {activeModule === 'files' && (
            <FileManager
              files={files}
              onOpenFile={handleOpenFile}
              onCreateNewFile={handleCreateNewFile}
              onDeleteFile={handleDeleteFile}
              onToggleFavorite={handleToggleFavorite}
              onUploadLocalFile={handleUploadLocalFile}
            />
          )}

          {activeModule === 'projects' && (
            <ProjectManager
              projects={projects}
              allFiles={files}
              onUpdateProjects={handleUpdateProjects}
              onOpenFile={handleOpenFile}
            />
          )}

          {activeModule === 'clipboard' && (
            <ClipboardManager
              items={clipboardItems}
              onUpdateItems={handleUpdateClipboard}
            />
          )}

          {activeModule === 'media' && !playerFile && (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <Disc className="w-16 h-16 text-slate-700 mb-4 animate-spin-slow" />
              <h3 className="text-lg font-bold text-white">Reproductor Multimedia YC</h3>
              <p className="text-xs text-slate-400 font-mono mt-1 max-w-md">
                Abra una pista de audio (MP3, WAV, FLAC, OGG) o video (MP4, WebM) desde el explorador.
              </p>
              <button
                onClick={() => setActiveModule('files')}
                className="mt-4 px-4 py-2 text-xs font-bold bg-gold-500 text-obsidian-950 rounded-xl"
              >
                Ir al Explorador
              </button>
            </div>
          )}

          {activeModule === 'documents' && (
            activeFile ? (
              <DocumentViewer
                file={activeFile}
                onUpdateFileContent={handleUpdateFileContent}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <FileText className="w-16 h-16 text-slate-700 mb-4" />
                <h3 className="text-lg font-bold text-white">Lector & Editor Universal de Documentos</h3>
                <p className="text-xs text-slate-400 font-mono mt-1 max-w-md">
                  Compatible con PDF, DOCX, CSV, RTF y libros digitales.
                </p>
                <button
                  onClick={() => setActiveModule('files')}
                  className="mt-4 px-4 py-2 text-xs font-bold bg-gold-500 text-obsidian-950 rounded-xl"
                >
                  Seleccionar Documento
                </button>
              </div>
            )
          )}

          {activeModule === 'code' && (
            activeFile ? (
              <CodeEditor
                file={activeFile}
                onSaveContent={handleUpdateFileContent}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <Code2 className="w-16 h-16 text-slate-700 mb-4" />
                <h3 className="text-lg font-bold text-white">Editor de Código & Texto</h3>
                <p className="text-xs text-slate-400 font-mono mt-1 max-w-md">
                  Soporte Markdown, JavaScript, HTML, CSS, JSON, YAML y LOG.
                </p>
                <button
                  onClick={() => setActiveModule('files')}
                  className="mt-4 px-4 py-2 text-xs font-bold bg-gold-500 text-obsidian-950 rounded-xl"
                >
                  Abrir Archivo de Código
                </button>
              </div>
            )
          )}

          {activeModule === 'images' && (
            activeFile ? (
              <ImageViewer file={activeFile} />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <ImgIcon className="w-16 h-16 text-slate-700 mb-4" />
                <h3 className="text-lg font-bold text-white">Visor & Conversor de Imágenes</h3>
                <p className="text-xs text-slate-400 font-mono mt-1 max-w-md">
                  Zoom suave, rotación, ajuste de brillo y soporte SVG nativo.
                </p>
                <button
                  onClick={() => setActiveModule('files')}
                  className="mt-4 px-4 py-2 text-xs font-bold bg-gold-500 text-obsidian-950 rounded-xl"
                >
                  Elegir Imagen
                </button>
              </div>
            )
          )}

          {activeModule === '3d' && (
            activeFile ? (
              <ThreeViewer file={activeFile} />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <Box className="w-16 h-16 text-slate-700 mb-4" />
                <h3 className="text-lg font-bold text-white">Visor Tridimensional Three.js</h3>
                <p className="text-xs text-slate-400 font-mono mt-1 max-w-md">
                  Visualice archivos STL, OBJ y geometrías tridimensionales interactivas.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                  <button
                    onClick={() => setActiveModule('files')}
                    className="px-4 py-2 text-xs font-bold bg-gold-500 text-obsidian-950 rounded-xl"
                  >
                    Explorar Modelos 3D
                  </button>
                  <a
                    href={YC_EDITOR_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2 text-xs font-bold bg-gold-500/20 text-gold-300 border border-gold-500/40 rounded-xl"
                  >
                    Abrir en YC Editor 3D
                  </a>
                </div>
                <p className="text-[11px] text-slate-500 font-mono mt-3">
                  La edición 3D se hace en YC Editor 3D.
                </p>
              </div>
            )
          )}

          {activeModule === 'archive' && (
            activeFile ? (
              <ArchiveViewer file={activeFile} />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <Archive className="w-16 h-16 text-slate-700 mb-4" />
                <h3 className="text-lg font-bold text-white">Compresión & Extracción Segura</h3>
                <p className="text-xs text-slate-400 font-mono mt-1 max-w-md">
                  Inspeccione contenedores ZIP y extraiga elementos sin salir de su navegador.
                </p>
                <button
                  onClick={() => setActiveModule('files')}
                  className="mt-4 px-4 py-2 text-xs font-bold bg-gold-500 text-obsidian-950 rounded-xl"
                >
                  Abrir Archivo Comprimido
                </button>
              </div>
            )
          )}

          {activeModule === 'tools' && (
            <UtilityTools 
              files={files} 
              onFileGenerated={(newF) => {
                const nextFiles = [newF, ...files];
                setFiles(nextFiles);
                saveStoredFiles(nextFiles);
              }}
            />
          )}
        </section>

        {/* Reproductor persistente: una sola instancia de MediaPlayer, montada
            a nivel de App. En el módulo Reproductor se ve completo; en los
            demás módulos se ve como barra compacta y la pista sigue sonando. */}
        {playerFile && (
          <div className={activeModule === 'media' ? 'flex-1 flex flex-col overflow-hidden min-h-0' : 'shrink-0'}>
            <MediaPlayer
              file={playerFile}
              allMediaFiles={mediaFiles}
              onSelectTrack={(f) => handleOpenFile(f, { switchModule: false })}
              compact={activeModule !== 'media'}
              onOpenFull={() => handleOpenFile(playerFile)}
              onClose={handleStopPlayback}
            />
          </div>
        )}
      </main>

      {/* 3. Navegación móvil propia (barra inferior) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-obsidian-900/95 backdrop-blur border-t border-obsidian-800 flex items-stretch justify-around px-1 py-1.5">
        <button
          onClick={() => setActiveModule('inicio')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-semibold ${activeModule === 'inicio' ? 'text-gold-300' : 'text-slate-400'}`}
        >
          <Home className="w-5 h-5" /> Inicio
        </button>
        <button
          onClick={() => setActiveModule('editor')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-semibold ${activeModule === 'editor' ? 'text-gold-300' : 'text-slate-400'}`}
        >
          <Sparkles className="w-5 h-5" /> Editor
        </button>
        <label
          htmlFor="yc-global-file-input"
          className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-bold text-obsidian-950 cursor-pointer"
          title="Importar archivo"
        >
          <span className="w-10 h-10 -mt-6 rounded-full bg-gold-500 border-4 border-obsidian-950 flex items-center justify-center shadow-[0_0_20px_rgba(212,175,55,0.4)]">
            <Upload className="w-5 h-5" />
          </span>
          Importar
        </label>
        <button
          onClick={() => setActiveModule('files')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-semibold ${activeModule === 'files' ? 'text-gold-300' : 'text-slate-400'}`}
        >
          <FolderGit2 className="w-5 h-5" /> Archivos
        </button>
        <button
          onClick={() => setActiveModule('guides')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-semibold ${activeModule === 'guides' ? 'text-gold-300' : 'text-slate-400'}`}
        >
          <BookOpen className="w-5 h-5" /> Guías
        </button>
      </nav>

      {/* Botones flotantes: Importar y Exportar (con candado). */}
      <div className="fixed right-4 bottom-20 md:bottom-6 z-40 flex flex-col items-center gap-3">
        <label
          htmlFor="yc-global-file-input"
          title="Importar archivos"
          className="w-12 h-12 rounded-full bg-gold-500 text-obsidian-950 hover:bg-gold-400 shadow-[0_0_20px_rgba(212,175,55,0.45)] flex items-center justify-center cursor-pointer transition"
        >
          <Upload className="w-5 h-5" />
        </label>
        <button
          onClick={handleExportClick}
          title="Exportar (membresía)"
          className="relative w-12 h-12 rounded-full bg-obsidian-800 text-gold-300 hover:text-gold-200 border border-gold-500/40 shadow-[0_0_20px_rgba(212,175,55,0.25)] flex items-center justify-center transition"
        >
          <Download className="w-5 h-5" />
          {!isMember && (
            <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-gold-500 text-obsidian-950 flex items-center justify-center border-2 border-obsidian-950">
              <Lock className="w-3 h-3" />
            </span>
          )}
        </button>
      </div>

      {/* Pantalla de bloqueo de Exportar (membresía). */}
      {showExportLock && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setShowExportLock(false)}
        >
          <div
            className="w-full max-w-md bg-obsidian-900 border border-gold-500/30 rounded-2xl shadow-2xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-gold-500/10 border border-gold-500/30 rounded-xl text-gold-400">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Exportar es de miembros</h3>
                  <p className="text-xs text-slate-400 font-mono mt-0.5">
                    Para sacar tu trabajo de la Workstation necesitas la membresía.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowExportLock(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-obsidian-800 transition"
                title="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 mt-5">
              {MEMBERSHIP_PLANS.map((plan) => (
                <div
                  key={plan.id}
                  className="p-4 rounded-xl border border-obsidian-700 bg-obsidian-850/60 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-bold text-white">
                      {plan.name} · <span className="text-gold-300">{plan.price}</span>
                    </p>
                    <p className="text-xs text-slate-400 font-mono mt-0.5">{plan.cadence}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{plan.note}</p>
                  </div>
                  {plan.paymentUrl ? (
                    <a
                      href={plan.paymentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 px-3.5 py-2 text-xs font-bold bg-gold-500 text-obsidian-950 hover:bg-gold-400 rounded-xl transition"
                    >
                      Pagar
                    </a>
                  ) : (
                    <span className="shrink-0 px-3.5 py-2 text-xs font-bold bg-obsidian-800 text-slate-500 border border-obsidian-700 rounded-xl">
                      Enlace pendiente
                    </span>
                  )}
                </div>
              ))}
            </div>

            <p className="text-[11px] text-slate-500 font-mono mt-4">
              Beneficio exclusivo por PayPal:{' '}
              {PAYPAL_EXCLUSIVE_BENEFIT ?? 'pendiente de definir.'}
            </p>
            <p className="text-[11px] text-slate-500 font-mono mt-1">
              Los enlaces de pago los publicará Yoshio. Nada se cobra desde aquí.
            </p>
          </div>
        </div>
      )}

    </div>
  );
}
