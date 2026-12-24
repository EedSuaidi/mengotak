import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { getDisplayLabel, resolveBadgeTextColor } from '../core/geometry';
import { BADGE_ANCHOR_LABELS, type NumberedBox } from '../core/types';
import { NumericInput } from './NumericInput';

interface StepListPanelProps {
  boxes: readonly NumberedBox[];
  startNumber: number;
  selectedBoxId: string | null;
  hasImage: boolean;
  onSelectBox: (id: string | null) => void;
  onSetStartNumber: (start: number) => void;
  onReorderBox: (fromIndex: number, toIndex: number) => void;
  onSetCustomLabel: (id: string, customLabel: string | null) => void;
  onDeleteBox: (id: string) => void;
  onClearAll: () => void;
}

export function StepListPanel({
  boxes,
  startNumber,
  selectedBoxId,
  hasImage,
  onSelectBox,
  onSetStartNumber,
  onReorderBox,
  onSetCustomLabel,
  onDeleteBox,
  onClearAll,
}: StepListPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const startEditing = (box: NumberedBox, index: number) => {
    setEditingId(box.id);
    setDraftLabel(box.customLabel ?? getDisplayLabel(box, index, startNumber));
  };

  const commitEdit = (id: string) => {
    onSetCustomLabel(id, draftLabel.trim() || null);
    setEditingId(null);
  };

  return (
    <aside className="side-panel left-panel" aria-label="Daftar Langkah">
      <div className="panel-header">
        <span className="panel-title">Daftar Langkah</span>
        <span className="panel-count">{boxes.length}</span>
      </div>

      <div className="panel-scroll">
        <div className="start-number-row">
          <label className="start-number-label" htmlFor="start-number-input">
            Mulai dari angka
          </label>
          <NumericInput
            id="start-number-input"
            className="number-input"
            ariaLabel="Mulai dari angka"
            min={0}
            max={9999}
            value={startNumber}
            onCommit={onSetStartNumber}
          />
        </div>

        {boxes.length === 0 ? (
          <div className="empty-steps">
            {hasImage
              ? 'Klik dan seret pada gambar di tengah untuk membuat kotak berangka pertama.'
              : 'Muat gambar terlebih dahulu untuk mulai menambahkan kotak berangka.'}
          </div>
        ) : (
          <div className="step-list">
            {boxes.map((box, index) => {
              const label = getDisplayLabel(box, index, startNumber);
              const isSelected = box.id === selectedBoxId;
              const isEditing = editingId === box.id;
              const textColor = resolveBadgeTextColor(box.style);

              return (
                <div
                  key={box.id}
                  className={`step-item ${isSelected ? 'selected' : ''}`}
                  onClick={() => onSelectBox(box.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectBox(box.id);
                    }
                  }}
                >
                  <span
                    className="step-badge-chip"
                    style={{
                      backgroundColor: box.style.color,
                      color: textColor,
                      borderRadius:
                        box.style.badgeShape === 'circle'
                          ? '999px'
                          : box.style.badgeShape === 'rounded'
                            ? '6px'
                            : '2px',
                    }}
                  >
                    {label}
                  </span>

                  {isEditing ? (
                    <form
                      className="inline-label-form"
                      onClick={(e) => e.stopPropagation()}
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitEdit(box.id);
                      }}
                    >
                      <input
                        className="inline-label-input"
                        value={draftLabel}
                        maxLength={12}
                        autoFocus
                        onChange={(e) => setDraftLabel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.stopPropagation();
                            setEditingId(null);
                          }
                        }}
                      />
                      <button
                        type="submit"
                        className="mini-icon-btn"
                        title="Simpan angka"
                      >
                        <Check size={13} />
                      </button>
                      <button
                        type="button"
                        className="mini-icon-btn"
                        title="Batal"
                        onClick={() => setEditingId(null)}
                      >
                        <X size={13} />
                      </button>
                    </form>
                  ) : (
                    <>
                      <div className="step-meta">
                        <span className="step-name">
                          Langkah {label}
                          {box.customLabel ? ' (manual)' : ''}
                        </span>
                        <span className="step-dims">
                          {Math.round(box.width)}×{Math.round(box.height)} •{' '}
                          {BADGE_ANCHOR_LABELS[box.style.badgeAnchor]}
                        </span>
                      </div>

                      <div
                        className="step-actions"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {box.customLabel && (
                          <button
                            type="button"
                            className="mini-icon-btn"
                            title="Kembalikan ke nomor otomatis"
                            onClick={() => onSetCustomLabel(box.id, null)}
                          >
                            <RotateCcw size={12} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="mini-icon-btn"
                          title="Ubah angka/label manual"
                          onClick={() => startEditing(box, index)}
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          type="button"
                          className="mini-icon-btn"
                          title="Pindah ke atas"
                          disabled={index === 0}
                          onClick={() => onReorderBox(index, index - 1)}
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          className="mini-icon-btn"
                          title="Pindah ke bawah"
                          disabled={index === boxes.length - 1}
                          onClick={() => onReorderBox(index, index + 1)}
                        >
                          <ArrowDown size={12} />
                        </button>
                        <button
                          type="button"
                          className="mini-icon-btn danger"
                          title="Hapus kotak (Del)"
                          onClick={() => onDeleteBox(box.id)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {boxes.length > 0 && (
        <div className="panel-footer">
          {confirmClear ? (
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                style={{ flex: 1 }}
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
              >
                Ya, Hapus Semua
              </button>
              <button
                type="button"
                className="btn btn-sm btn-subtle"
                onClick={() => setConfirmClear(false)}
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-sm btn-danger-ghost btn-block"
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 size={13} />
              <span>Hapus Semua Kotak</span>
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
