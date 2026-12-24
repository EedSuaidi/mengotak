import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { EditorCanvas, type EditorCanvasHandle } from './components/EditorCanvas';
import { ExportModal } from './components/ExportModal';
import { StepListPanel } from './components/StepListPanel';
import { StyleInspectorPanel } from './components/StyleInspectorPanel';
import { TopToolbar } from './components/TopToolbar';
import { getDisplayLabel } from './core/geometry';
import { renderExportPngDataUrl } from './core/renderer';
import {
  DEFAULT_PREFERENCES,
  type BoxStyle,
  type ExportFormat,
  type LoadedImage,
  type Rect,
  type ThemeMode,
} from './core/types';
import {
  loadImageFromBlob,
  loadPreferencesNative,
  openImageViaDialog,
  readClipboardImageNative,
  readImageFromPath,
  saveExportedImageViaDialog,
  savePreferencesNative,
  subscribeNativeDragDrop,
  writeClipboardImageNative,
} from './services/nativeBridge';
import {
  createInitialEditorState,
  createSnapshot,
  editorReducer,
  type DocumentSnapshot,
} from './state/editorReducer';

interface ToastState {
  message: string;
  kind: 'info' | 'success' | 'error';
}

function makeBoxId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `box-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function App() {
  const [state, dispatch] = useReducer(editorReducer, undefined, () => createInitialEditorState());
  const [theme, setTheme] = useState<ThemeMode>(DEFAULT_PREFERENCES.theme);
  const [exportFormat, setExportFormat] = useState<ExportFormat>(
    DEFAULT_PREFERENCES.lastExportFormat,
  );
  const [exportQuality, setExportQuality] = useState<number>(
    DEFAULT_PREFERENCES.lastExportQuality,
  );
  const [autoExpandExport, setAutoExpandExport] = useState<boolean>(
    DEFAULT_PREFERENCES.autoExpandExport,
  );
  const [prefsLoaded, setPrefsLoaded] = useState(false);

  const [imageElement, setImageElement] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const canvasRef = useRef<EditorCanvasHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const showToast = useCallback((message: string, kind: ToastState['kind'] = 'info') => {
    setToast({ message, kind });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2800);
  }, []);

  // Apply theme to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Hydrate persisted offline preferences on startup
  useEffect(() => {
    let active = true;
    loadPreferencesNative().then((prefs) => {
      if (!active) return;
      setTheme(prefs.theme === 'light' ? 'light' : 'dark');
      setExportFormat(prefs.lastExportFormat);
      setExportQuality(prefs.lastExportQuality);
      setAutoExpandExport(prefs.autoExpandExport);
      dispatch({
        type: 'HYDRATE_PREFERENCES',
        defaultStyle: prefs.defaultStyle,
        startNumber: prefs.startNumber,
      });
      setPrefsLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Auto-save preferences locally whenever user adjusts defaults/theme/export settings
  useEffect(() => {
    if (!prefsLoaded) return;
    const timer = window.setTimeout(() => {
      savePreferencesNative({
        theme,
        defaultStyle: state.defaultStyle,
        startNumber: state.startNumber,
        autoExpandExport,
        lastExportFormat: exportFormat,
        lastExportQuality: exportQuality,
      }).catch(() => {
        // Silent best-effort preference persistence
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [
    prefsLoaded,
    theme,
    state.defaultStyle,
    state.startNumber,
    autoExpandExport,
    exportFormat,
    exportQuality,
  ]);

  // Load HTMLImageElement whenever LoadedImage changes
  const applyLoadedImage = useCallback(
    (loaded: LoadedImage) => {
      const img = new Image();
      img.onload = () => {
        setImageElement(img);
        dispatch({ type: 'LOAD_IMAGE', image: loaded });
        showToast(`Gambar dimuat: ${loaded.fileName} (${loaded.width}×${loaded.height})`, 'success');
      };
      img.onerror = () => {
        showToast('Gagal merender gambar yang dipilih.', 'error');
      };
      img.src = loaded.dataUrl;
    },
    [showToast],
  );

  const handleOpenImage = useCallback(async () => {
    try {
      const loaded = await openImageViaDialog();
      if (loaded) {
        applyLoadedImage(loaded);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }, [applyLoadedImage, showToast]);

  const handlePasteImage = useCallback(async () => {
    try {
      const loaded = await readClipboardImageNative();
      if (!loaded) {
        showToast('Tidak ada gambar di Clipboard. Ambil screenshot dulu (Win+Shift+S).', 'info');
        return;
      }
      applyLoadedImage(loaded);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }, [applyLoadedImage, showToast]);

  const handleCopyImage = useCallback(async () => {
    if (!imageElement || !stateRef.current.image) return;
    try {
      const rendered = renderExportPngDataUrl(
        imageElement,
        stateRef.current.boxes,
        stateRef.current.startNumber,
        autoExpandExport,
      );
      await writeClipboardImageNative(rendered.pngDataUrl);
      showToast(
        `Gambar disalin ke Clipboard (${rendered.width}×${rendered.height} px)`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }, [imageElement, autoExpandExport, showToast]);

  const handleConfirmSave = useCallback(async () => {
    if (!imageElement || !stateRef.current.image) return;
    setIsExporting(true);
    try {
      const rendered = renderExportPngDataUrl(
        imageElement,
        stateRef.current.boxes,
        stateRef.current.startNumber,
        autoExpandExport,
      );
      const result = await saveExportedImageViaDialog(
        rendered.pngDataUrl,
        stateRef.current.image.fileName,
        exportFormat,
        exportQuality,
      );
      if (result) {
        setExportModalOpen(false);
        const kb = Math.max(1, Math.round(result.bytes / 1024));
        showToast(`Berhasil disimpan (${kb} KB) → ${result.savedPath}`, 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setIsExporting(false);
    }
  }, [imageElement, autoExpandExport, exportFormat, exportQuality, showToast]);

  // Native Tauri Drag & Drop subscription
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    subscribeNativeDragDrop({
      onEnter: () => setIsDraggingFiles(true),
      onLeave: () => setIsDraggingFiles(false),
      onDropPaths: async (paths) => {
        const first = paths[0];
        if (!first) return;
        try {
          const loaded = await readImageFromPath(first);
          applyLoadedImage(loaded);
        } catch (err) {
          showToast(err instanceof Error ? err.message : String(err), 'error');
        }
      },
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, [applyLoadedImage, showToast]);

  // HTML5 Drag & Drop fallback (for browser preview) + Clipboard paste event fallback
  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer?.types.includes('Files')) {
        setIsDraggingFiles(true);
      }
    };
    const onDragLeave = (e: DragEvent) => {
      if (e.relatedTarget === null) {
        setIsDraggingFiles(false);
      }
    };
    const onDrop = async (e: DragEvent) => {
      e.preventDefault();
      setIsDraggingFiles(false);
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        showToast('File yang dijatuhkan bukan gambar.', 'error');
        return;
      }
      try {
        const loaded = await loadImageFromBlob(file, file.name);
        applyLoadedImage(loaded);
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), 'error');
      }
    };
    const onWindowPaste = async (e: ClipboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i++) {
          if (items[i].type.startsWith('image/')) {
            const file = items[i].getAsFile();
            if (file) {
              e.preventDefault();
              try {
                const loaded = await loadImageFromBlob(file, 'screenshot-clipboard.png');
                applyLoadedImage(loaded);
              } catch (err) {
                showToast(err instanceof Error ? err.message : String(err), 'error');
              }
              return;
            }
          }
        }
      }
    };

    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('paste', onWindowPaste);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('paste', onWindowPaste);
    };
  }, [applyLoadedImage, showToast]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      const isTextField =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable);

      const ctrl = e.ctrlKey || e.metaKey;

      if (e.key === 'Escape') {
        if (exportModalOpen) {
          setExportModalOpen(false);
        } else if (stateRef.current.selectedBoxId) {
          dispatch({ type: 'SELECT_BOX', id: null });
        }
        return;
      }

      if (ctrl && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void handleOpenImage();
        return;
      }

      if (ctrl && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (stateRef.current.image) {
          setExportModalOpen(true);
        }
        return;
      }

      if (isTextField) return;

      if (ctrl && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        void handlePasteImage();
        return;
      }

      if (ctrl && e.key.toLowerCase() === 'c') {
        if (stateRef.current.image) {
          e.preventDefault();
          void handleCopyImage();
        }
        return;
      }

      if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        dispatch({ type: 'UNDO' });
        return;
      }

      if ((ctrl && e.key.toLowerCase() === 'y') || (ctrl && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        dispatch({ type: 'REDO' });
        return;
      }

      if (ctrl && e.key === '0') {
        e.preventDefault();
        canvasRef.current?.zoomFit();
        return;
      }

      if (ctrl && e.key === '1') {
        e.preventDefault();
        canvasRef.current?.zoomActual();
        return;
      }

      if (!ctrl && !e.altKey) {
        if (e.key.toLowerCase() === 'r' && stateRef.current.image) {
          dispatch({ type: 'SET_TOOL', tool: 'draw' });
          return;
        }
        if (e.key.toLowerCase() === 'v' && stateRef.current.image) {
          dispatch({ type: 'SET_TOOL', tool: 'select' });
          return;
        }
        if ((e.key === 'Delete' || e.key === 'Backspace') && stateRef.current.selectedBoxId) {
          e.preventDefault();
          dispatch({ type: 'DELETE_BOX', id: stateRef.current.selectedBoxId });
          return;
        }

        // Precision Arrow Key Nudge for selected box
        const selectedId = stateRef.current.selectedBoxId;
        if (
          selectedId &&
          ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
        ) {
          const box = stateRef.current.boxes.find((b) => b.id === selectedId);
          if (box) {
            e.preventDefault();
            const step = e.shiftKey ? 10 : 1;
            const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
            const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
            dispatch({
              type: 'UPDATE_BOX_RECT',
              id: box.id,
              rect: {
                x: box.x + dx,
                y: box.y + dy,
                width: box.width,
                height: box.height,
              },
              recordHistory: true,
            });
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exportModalOpen, handleOpenImage, handlePasteImage, handleCopyImage]);

  const selectedIndex = useMemo(
    () => state.boxes.findIndex((b) => b.id === state.selectedBoxId),
    [state.boxes, state.selectedBoxId],
  );
  const selectedBox = selectedIndex >= 0 ? state.boxes[selectedIndex] : null;
  const selectedLabel = selectedBox
    ? getDisplayLabel(selectedBox, selectedIndex, state.startNumber)
    : null;
  const activeStyle = selectedBox ? selectedBox.style : state.defaultStyle;

  const handleStyleChange = useCallback(
    (patch: Partial<BoxStyle>, recordHistory = true) => {
      if (stateRef.current.selectedBoxId) {
        dispatch({
          type: 'UPDATE_BOX_STYLE',
          id: stateRef.current.selectedBoxId,
          patch,
          recordHistory,
        });
      } else {
        dispatch({ type: 'UPDATE_DEFAULT_STYLE', patch });
      }
    },
    [],
  );

  const handleStartContinuousEdit = useCallback(() => {
    if (stateRef.current.selectedBoxId) {
      dispatch({
        type: 'PUSH_HISTORY_SNAPSHOT',
        snapshot: createSnapshot(stateRef.current),
      });
    }
  }, []);

  const handleAddBox = useCallback((rect: Rect) => {
    dispatch({
      type: 'ADD_BOX',
      box: {
        id: makeBoxId(),
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        customLabel: null,
        style: { ...stateRef.current.defaultStyle },
      },
      selectNew: false,
    });
  }, []);

  const handleCommitHistorySnapshot = useCallback((snapshot: DocumentSnapshot) => {
    dispatch({ type: 'PUSH_HISTORY_SNAPSHOT', snapshot });
  }, []);

  return (
    <div className="app-shell">
      <TopToolbar
        hasImage={Boolean(state.image)}
        tool={state.tool}
        canUndo={state.past.length > 0}
        canRedo={state.future.length > 0}
        zoom={zoom}
        theme={theme}
        onOpenImage={() => void handleOpenImage()}
        onPasteImage={() => void handlePasteImage()}
        onSelectTool={(tool) => dispatch({ type: 'SET_TOOL', tool })}
        onUndo={() => dispatch({ type: 'UNDO' })}
        onRedo={() => dispatch({ type: 'REDO' })}
        onZoomIn={() => canvasRef.current?.zoomIn()}
        onZoomOut={() => canvasRef.current?.zoomOut()}
        onZoomFit={() => canvasRef.current?.zoomFit()}
        onZoomActual={() => canvasRef.current?.zoomActual()}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onCopyImage={() => void handleCopyImage()}
        onOpenExport={() => setExportModalOpen(true)}
      />

      <div className="workspace-body">
        <StepListPanel
          boxes={state.boxes}
          startNumber={state.startNumber}
          selectedBoxId={state.selectedBoxId}
          hasImage={Boolean(state.image)}
          onSelectBox={(id) => dispatch({ type: 'SELECT_BOX', id })}
          onSetStartNumber={(startNumber) => dispatch({ type: 'SET_START_NUMBER', startNumber })}
          onReorderBox={(fromIndex, toIndex) =>
            dispatch({ type: 'REORDER_BOX', fromIndex, toIndex })
          }
          onSetCustomLabel={(id, customLabel) =>
            dispatch({ type: 'SET_CUSTOM_LABEL', id, customLabel })
          }
          onDeleteBox={(id) => dispatch({ type: 'DELETE_BOX', id })}
          onClearAll={() => dispatch({ type: 'CLEAR_ALL_BOXES' })}
        />

        <EditorCanvas
          ref={canvasRef}
          image={state.image}
          imageElement={imageElement}
          boxes={state.boxes}
          startNumber={state.startNumber}
          selectedBoxId={state.selectedBoxId}
          defaultStyle={state.defaultStyle}
          tool={state.tool}
          isDraggingFiles={isDraggingFiles}
          onZoomChange={setZoom}
          onOpenImage={() => void handleOpenImage()}
          onPasteImage={() => void handlePasteImage()}
          onAddBox={handleAddBox}
          onSelectBox={(id) => dispatch({ type: 'SELECT_BOX', id })}
          onUpdateBoxRect={(id, rect) =>
            dispatch({ type: 'UPDATE_BOX_RECT', id, rect, recordHistory: false })
          }
          onCommitHistorySnapshot={handleCommitHistorySnapshot}
        />

        <StyleInspectorPanel
          activeStyle={activeStyle}
          selectedLabel={selectedLabel}
          totalBoxes={state.boxes.length}
          onChangeStyle={handleStyleChange}
          onStartContinuousEdit={handleStartContinuousEdit}
          onApplyToAll={() => {
            dispatch({ type: 'APPLY_STYLE_TO_ALL', style: activeStyle });
            showToast('Gaya diterapkan ke semua kotak.', 'success');
          }}
          onSetDefaultFromSelected={() => {
            dispatch({ type: 'SET_DEFAULT_FROM_SELECTED' });
            showToast('Gaya kotak ini dijadikan default untuk kotak baru.', 'info');
          }}
          onDeselect={() => dispatch({ type: 'SELECT_BOX', id: null })}
        />
      </div>

      <ExportModal
        isOpen={exportModalOpen}
        image={state.image}
        boxes={state.boxes}
        startNumber={state.startNumber}
        format={exportFormat}
        quality={exportQuality}
        autoExpand={autoExpandExport}
        isExporting={isExporting}
        onFormatChange={setExportFormat}
        onQualityChange={setExportQuality}
        onAutoExpandChange={setAutoExpandExport}
        onClose={() => setExportModalOpen(false)}
        onConfirmSave={() => void handleConfirmSave()}
      />

      {isDraggingFiles && state.image && (
        <div className="global-drop-overlay">
          <div className="global-drop-card">
            <ImagePlus size={34} color="var(--accent-brand)" />
            <div style={{ fontSize: 15, fontWeight: 700 }}>
              Lepaskan gambar untuk membukanya di Mengotak
            </div>
            <div className="hint-text">Gambar saat ini akan diganti dengan gambar baru</div>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast-container" role="status" aria-live="polite">
          <div className={`toast-pill ${toast.kind}`}>{toast.message}</div>
        </div>
      )}
    </div>
  );
}

export default App;
