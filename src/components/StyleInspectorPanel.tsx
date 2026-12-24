import { Layers, Sparkles, X } from 'lucide-react';
import { NumericInput } from './NumericInput';
import {
  BADGE_ANCHOR_GRID,
  BADGE_ANCHOR_LABELS,
  COLOR_PRESETS,
  type BadgeAnchor,
  type BadgePlacement,
  type BadgeShape,
  type BoxStyle,
  type TextColorMode,
} from '../core/types';

interface StyleInspectorPanelProps {
  activeStyle: BoxStyle;
  selectedLabel: string | null;
  totalBoxes: number;
  onChangeStyle: (patch: Partial<BoxStyle>, recordHistory?: boolean) => void;
  onStartContinuousEdit: () => void;
  onApplyToAll: () => void;
  onSetDefaultFromSelected: () => void;
  onDeselect: () => void;
}

export function StyleInspectorPanel({
  activeStyle,
  selectedLabel,
  totalBoxes,
  onChangeStyle,
  onStartContinuousEdit,
  onApplyToAll,
  onSetDefaultFromSelected,
  onDeselect,
}: StyleInspectorPanelProps) {
  const isSelected = selectedLabel !== null;
  const isCenterAnchor = activeStyle.badgeAnchor === 'center';

  const handleHexChange = (raw: string) => {
    const cleaned = raw.startsWith('#') ? raw : `#${raw}`;
    if (/^#[0-9A-Fa-f]{0,6}$/.test(cleaned)) {
      onChangeStyle({ color: cleaned });
    }
  };

  return (
    <aside className="side-panel right-panel" aria-label="Pengaturan Gaya Kotak">
      <div className="panel-header">
        <span className="panel-title">Pengaturan Kotak</span>
      </div>

      <div className="panel-scroll">
        <div className={`context-banner ${isSelected ? 'selected' : ''}`}>
          <div>
            <div className="context-banner-title">
              {isSelected ? `Kotak #${selectedLabel} Terpilih` : 'Gaya Default (Kotak Baru)'}
            </div>
            <div className="context-banner-sub">
              {isSelected
                ? 'Perubahan hanya berlaku pada kotak ini'
                : 'Berlaku untuk kotak berikutnya'}
            </div>
          </div>
          {isSelected && (
            <button
              type="button"
              className="mini-icon-btn"
              onClick={onDeselect}
              title="Lepas pilihan (Esc)"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Warna Kotak */}
        <section className="inspector-section">
          <div className="field-header">
            <span className="field-label">Warna Kotak & Badge</span>
            <span className="field-value">{activeStyle.color.toUpperCase()}</span>
          </div>

          <div className="swatch-grid">
            {COLOR_PRESETS.map((preset) => (
              <button
                key={preset.hex}
                type="button"
                className={`color-swatch ${
                  activeStyle.color.toLowerCase() === preset.hex.toLowerCase() ? 'active' : ''
                }`}
                style={{ backgroundColor: preset.hex }}
                title={`${preset.name} (${preset.hex})`}
                onClick={() => onChangeStyle({ color: preset.hex })}
              />
            ))}
          </div>

          <div className="color-custom-row">
            <input
              type="color"
              className="color-picker-input"
              aria-label="Pilih warna kustom"
              value={/^#[0-9A-Fa-f]{6}$/.test(activeStyle.color) ? activeStyle.color : '#E51919'}
              onPointerDown={onStartContinuousEdit}
              onChange={(e) => onChangeStyle({ color: e.target.value }, false)}
            />
            <input
              type="text"
              className="hex-input"
              aria-label="Kode warna Hex"
              value={activeStyle.color}
              maxLength={7}
              onChange={(e) => handleHexChange(e.target.value)}
            />
          </div>
        </section>

        {/* Ketebalan Garis */}
        <section className="inspector-section">
          <div className="field-header">
            <label className="field-label" htmlFor="stroke-width-range">
              Ketebalan Kotak
            </label>
            <span className="field-value">{activeStyle.strokeWidth} px</span>
          </div>
          <div className="slider-row">
            <input
              id="stroke-width-range"
              type="range"
              className="range-slider"
              min={1}
              max={30}
              step={1}
              value={activeStyle.strokeWidth}
              onPointerDown={onStartContinuousEdit}
              onChange={(e) => onChangeStyle({ strokeWidth: Number(e.target.value) }, false)}
            />
            <NumericInput
              className="slider-num-input"
              ariaLabel="Ketebalan kotak (px)"
              min={1}
              max={40}
              value={activeStyle.strokeWidth}
              onCommit={(v) => onChangeStyle({ strokeWidth: v })}
            />
          </div>
        </section>

        {/* Radius Sudut */}
        <section className="inspector-section">
          <div className="field-header">
            <label className="field-label" htmlFor="border-radius-range">
              Radius Sudut
            </label>
            <span className="field-value">{activeStyle.borderRadius} px</span>
          </div>
          <div className="slider-row">
            <input
              id="border-radius-range"
              type="range"
              className="range-slider"
              min={0}
              max={60}
              step={1}
              value={activeStyle.borderRadius}
              onPointerDown={onStartContinuousEdit}
              onChange={(e) => onChangeStyle({ borderRadius: Number(e.target.value) }, false)}
            />
            <NumericInput
              className="slider-num-input"
              ariaLabel="Radius sudut (px)"
              min={0}
              max={100}
              value={activeStyle.borderRadius}
              onCommit={(v) => onChangeStyle({ borderRadius: v })}
            />
          </div>
        </section>

        {/* Ukuran Nomor */}
        <section className="inspector-section">
          <div className="field-header">
            <label className="field-label" htmlFor="font-size-range">
              Ukuran Nomor
            </label>
            <span className="field-value">{activeStyle.badgeFontSize} px</span>
          </div>
          <div className="slider-row">
            <input
              id="font-size-range"
              type="range"
              className="range-slider"
              min={10}
              max={96}
              step={1}
              value={activeStyle.badgeFontSize}
              onPointerDown={onStartContinuousEdit}
              onChange={(e) => onChangeStyle({ badgeFontSize: Number(e.target.value) }, false)}
            />
            <NumericInput
              className="slider-num-input"
              ariaLabel="Ukuran nomor (px)"
              min={8}
              max={160}
              value={activeStyle.badgeFontSize}
              onCommit={(v) => onChangeStyle({ badgeFontSize: v })}
            />
          </div>
        </section>

        {/* Penempatan Nomor (Grid 9 Posisi + Mode Tempel) */}
        <section className="inspector-section">
          <div className="field-header">
            <span className="field-label">Penempatan Nomor</span>
            <span className="field-value">{BADGE_ANCHOR_LABELS[activeStyle.badgeAnchor]}</span>
          </div>

          <div className="anchor-grid-frame">
            <div className="anchor-grid" role="radiogroup" aria-label="Grid 9 posisi nomor">
              {BADGE_ANCHOR_GRID.map((anchor: BadgeAnchor) => {
                const active = activeStyle.badgeAnchor === anchor;
                return (
                  <button
                    key={anchor}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`anchor-cell ${active ? 'active' : ''}`}
                    title={BADGE_ANCHOR_LABELS[anchor]}
                    onClick={() => onChangeStyle({ badgeAnchor: anchor })}
                  >
                    {active ? '1' : <span className="anchor-dot" />}
                  </button>
                );
              })}
            </div>

            <div>
              <div className="segmented-control full-width" role="group" aria-label="Mode tempel">
                {(
                  [
                    { value: 'outside', label: 'Luar' },
                    { value: 'on-border', label: 'Garis' },
                    { value: 'inside', label: 'Dalam' },
                  ] as Array<{ value: BadgePlacement; label: string }>
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`segmented-btn ${
                      activeStyle.badgePlacement === item.value ? 'active' : ''
                    }`}
                    disabled={isCenterAnchor}
                    onClick={() => onChangeStyle({ badgePlacement: item.value })}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              {isCenterAnchor && (
                <div className="hint-text" style={{ marginTop: 6 }}>
                  Posisi Tengah selalu berada tepat di pusat kotak.
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Bentuk Badge */}
        <section className="inspector-section">
          <span className="field-label">Bentuk Badge Nomor</span>
          <div className="segmented-control full-width" role="group" aria-label="Bentuk badge">
            {(
              [
                { value: 'square', label: 'Kotak' },
                { value: 'rounded', label: 'Melengkung' },
                { value: 'circle', label: 'Bulat' },
              ] as Array<{ value: BadgeShape; label: string }>
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                className={`segmented-btn ${activeStyle.badgeShape === item.value ? 'active' : ''}`}
                onClick={() => onChangeStyle({ badgeShape: item.value })}
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>

        {/* Warna Teks Nomor */}
        <section className="inspector-section">
          <span className="field-label">Warna Angka</span>
          <div className="segmented-control full-width" role="group" aria-label="Mode warna angka">
            {(
              [
                { value: 'auto', label: 'Otomatis (Kontras)' },
                { value: 'custom', label: 'Manual' },
              ] as Array<{ value: TextColorMode; label: string }>
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                className={`segmented-btn ${
                  activeStyle.textColorMode === item.value ? 'active' : ''
                }`}
                onClick={() => onChangeStyle({ textColorMode: item.value })}
              >
                {item.label}
              </button>
            ))}
          </div>

          {activeStyle.textColorMode === 'custom' && (
            <div className="color-custom-row">
              <input
                type="color"
                className="color-picker-input"
                aria-label="Warna teks manual"
                value={activeStyle.customTextColor}
                onPointerDown={onStartContinuousEdit}
                onChange={(e) => onChangeStyle({ customTextColor: e.target.value }, false)}
              />
              <input
                type="text"
                className="hex-input"
                value={activeStyle.customTextColor}
                maxLength={7}
                onChange={(e) => {
                  const val = e.target.value.startsWith('#')
                    ? e.target.value
                    : `#${e.target.value}`;
                  if (/^#[0-9A-Fa-f]{0,6}$/.test(val)) {
                    onChangeStyle({ customTextColor: val });
                  }
                }}
              />
            </div>
          )}
        </section>
      </div>

      {/* Footer Actions */}
      <div className="panel-footer">
        {isSelected && (
          <button
            type="button"
            className="btn btn-sm btn-subtle btn-block"
            onClick={onSetDefaultFromSelected}
            title="Gunakan gaya kotak terpilih sebagai default untuk kotak selanjutnya"
          >
            <Sparkles size={13} />
            <span>Jadikan Gaya Default</span>
          </button>
        )}

        <button
          type="button"
          className="btn btn-sm btn-subtle btn-block"
          disabled={totalBoxes === 0}
          onClick={onApplyToAll}
          title="Terapkan seluruh pengaturan ini ke semua kotak di gambar"
        >
          <Layers size={13} />
          <span>Terapkan ke Semua Kotak ({totalBoxes})</span>
        </button>
      </div>
    </aside>
  );
}
