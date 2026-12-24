import {
  ClipboardCopy,
  ClipboardPaste,
  Download,
  FolderOpen,
  Maximize2,
  Moon,
  MousePointer2,
  Redo2,
  Square,
  Sun,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { EditorTool, ThemeMode } from '../core/types';

interface TopToolbarProps {
  hasImage: boolean;
  tool: EditorTool;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  theme: ThemeMode;
  onOpenImage: () => void;
  onPasteImage: () => void;
  onSelectTool: (tool: EditorTool) => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomFit: () => void;
  onZoomActual: () => void;
  onToggleTheme: () => void;
  onCopyImage: () => void;
  onOpenExport: () => void;
}

export function TopToolbar({
  hasImage,
  tool,
  canUndo,
  canRedo,
  zoom,
  theme,
  onOpenImage,
  onPasteImage,
  onSelectTool,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onZoomFit,
  onZoomActual,
  onToggleTheme,
  onCopyImage,
  onOpenExport,
}: TopToolbarProps) {
  return (
    <header className="top-toolbar">
      <div className="toolbar-group">
        <div className="brand-mark" title="Mengotak">
          <div className="brand-icon" aria-hidden="true">
            <div className="brand-icon-frame" />
            <div className="brand-icon-badge">1</div>
          </div>
          <span className="brand-title">Mengotak</span>
        </div>

        <div className="toolbar-divider" />

        <button
          type="button"
          className="btn btn-subtle"
          onClick={onOpenImage}
          title="Buka gambar dari komputer (Ctrl+O)"
        >
          <FolderOpen size={15} />
          <span>Buka</span>
        </button>

        <button
          type="button"
          className="btn btn-subtle"
          onClick={onPasteImage}
          title="Tempel screenshot dari Clipboard (Ctrl+V)"
        >
          <ClipboardPaste size={15} />
          <span>Tempel</span>
        </button>

        <div className="toolbar-divider" />

        <div className="segmented-control" role="group" aria-label="Mode alat">
          <button
            type="button"
            className={`segmented-btn ${tool === 'draw' ? 'active' : ''}`}
            onClick={() => onSelectTool('draw')}
            disabled={!hasImage}
            title="Mode Gambar Kotak (R)"
          >
            <Square size={14} />
            <span>Gambar</span>
          </button>
          <button
            type="button"
            className={`segmented-btn ${tool === 'select' ? 'active' : ''}`}
            onClick={() => onSelectTool('select')}
            disabled={!hasImage}
            title="Mode Pilih, Geser & Ubah Ukuran (V)"
          >
            <MousePointer2 size={14} />
            <span>Pilih</span>
          </button>
        </div>

        <div className="toolbar-divider" />

        <button
          type="button"
          className="btn btn-icon"
          onClick={onUndo}
          disabled={!canUndo}
          title="Batalkan (Ctrl+Z)"
          aria-label="Undo"
        >
          <Undo2 size={16} />
        </button>

        <button
          type="button"
          className="btn btn-icon"
          onClick={onRedo}
          disabled={!canRedo}
          title="Ulangi (Ctrl+Y)"
          aria-label="Redo"
        >
          <Redo2 size={16} />
        </button>
      </div>

      <div className="toolbar-group">
        <button
          type="button"
          className="btn btn-icon"
          onClick={onZoomOut}
          disabled={!hasImage}
          title="Perkecil"
          aria-label="Perkecil"
        >
          <ZoomOut size={15} />
        </button>

        <button
          type="button"
          className="btn zoom-readout"
          onClick={onZoomActual}
          disabled={!hasImage}
          title="Klik untuk ukuran asli 100% (Ctrl+1)"
        >
          {Math.round(zoom * 100)}%
        </button>

        <button
          type="button"
          className="btn btn-icon"
          onClick={onZoomIn}
          disabled={!hasImage}
          title="Perbesar"
          aria-label="Perbesar"
        >
          <ZoomIn size={15} />
        </button>

        <button
          type="button"
          className="btn btn-sm btn-subtle"
          onClick={onZoomFit}
          disabled={!hasImage}
          title="Sesuaikan ke layar (Ctrl+0)"
        >
          <Maximize2 size={13} />
          <span>Pas</span>
        </button>

        <div className="toolbar-divider" />

        <button
          type="button"
          className="btn btn-icon"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Ganti ke Tema Terang' : 'Ganti ke Tema Gelap'}
          aria-label="Ganti Tema"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        <div className="toolbar-divider" />

        <button
          type="button"
          className="btn btn-subtle"
          onClick={onCopyImage}
          disabled={!hasImage}
          title="Salin gambar berangka ke Clipboard (Ctrl+C)"
        >
          <ClipboardCopy size={15} />
          <span>Salin</span>
        </button>

        <button
          type="button"
          className="btn btn-primary"
          onClick={onOpenExport}
          disabled={!hasImage}
          title="Simpan gambar hasil editan (Ctrl+S)"
        >
          <Download size={15} />
          <span>Simpan</span>
        </button>
      </div>
    </header>
  );
}
