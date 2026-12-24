import { Download, X } from 'lucide-react';
import { computeExportBounds } from '../core/geometry';
import type { ExportFormat, LoadedImage, NumberedBox } from '../core/types';

interface ExportModalProps {
  isOpen: boolean;
  image: LoadedImage | null;
  boxes: readonly NumberedBox[];
  startNumber: number;
  format: ExportFormat;
  quality: number;
  autoExpand: boolean;
  isExporting: boolean;
  onFormatChange: (format: ExportFormat) => void;
  onQualityChange: (quality: number) => void;
  onAutoExpandChange: (autoExpand: boolean) => void;
  onClose: () => void;
  onConfirmSave: () => void;
}

export function ExportModal({
  isOpen,
  image,
  boxes,
  startNumber,
  format,
  quality,
  autoExpand,
  isExporting,
  onFormatChange,
  onQualityChange,
  onAutoExpandChange,
  onClose,
  onConfirmSave,
}: ExportModalProps) {
  if (!isOpen || !image) return null;

  const bounds = computeExportBounds(image.width, image.height, boxes, startNumber, autoExpand);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="export-modal-title" className="modal-title">
            Simpan Gambar Berangka
          </h2>
          <button type="button" className="mini-icon-btn" onClick={onClose} aria-label="Tutup">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="inspector-section">
            <span className="field-label">Format File</span>
            <div className="segmented-control full-width" role="group" aria-label="Format ekspor">
              {(
                [
                  { value: 'png', label: 'PNG (Tajam)' },
                  { value: 'jpeg', label: 'JPG (Ringan)' },
                  { value: 'webp', label: 'WebP' },
                ] as Array<{ value: ExportFormat; label: string }>
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`segmented-btn ${format === opt.value ? 'active' : ''}`}
                  onClick={() => onFormatChange(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {format === 'jpeg' && (
            <div className="inspector-section">
              <div className="field-header">
                <label className="field-label" htmlFor="export-quality-range">
                  Kualitas JPG
                </label>
                <span className="field-value">{quality}%</span>
              </div>
              <div className="slider-row">
                <input
                  id="export-quality-range"
                  type="range"
                  className="range-slider"
                  min={60}
                  max={100}
                  step={1}
                  value={quality}
                  onChange={(e) => onQualityChange(Number(e.target.value))}
                />
              </div>
            </div>
          )}

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={autoExpand}
              onChange={(e) => onAutoExpandChange(e.target.checked)}
            />
            <div>
              <div style={{ fontWeight: 600, fontSize: 12.5 }}>
                Perluas kanvas otomatis jika badge keluar tepi
              </div>
              <div className="hint-text" style={{ marginTop: 2 }}>
                Menambahkan margin ekstra secara otomatis agar nomor di tepi atas/samping gambar
                tidak terpotong saat disimpan.
              </div>
            </div>
          </label>

          <div className="export-summary-box">
            <span style={{ color: 'var(--text-secondary)' }}>Dimensi Hasil Akhir</span>
            <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
              {bounds.width} × {bounds.height} px
              {bounds.expanded ? ' (diperluas)' : ' (asli)'}
            </strong>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-subtle" onClick={onClose} disabled={isExporting}>
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onConfirmSave}
            disabled={isExporting}
          >
            <Download size={15} />
            <span>{isExporting ? 'Menyimpan...' : 'Simpan ke File...'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
