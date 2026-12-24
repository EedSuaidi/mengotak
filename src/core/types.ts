export type BadgeAnchor =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type BadgePlacement = 'outside' | 'on-border' | 'inside';

export type BadgeShape = 'square' | 'rounded' | 'circle';

export type TextColorMode = 'auto' | 'custom';

export type EditorTool = 'draw' | 'select';

export type ThemeMode = 'dark' | 'light';

export type ExportFormat = 'png' | 'jpeg' | 'webp';

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface BoxStyle {
  color: string;
  strokeWidth: number;
  borderRadius: number;
  badgeFontSize: number;
  badgeAnchor: BadgeAnchor;
  badgePlacement: BadgePlacement;
  badgeShape: BadgeShape;
  textColorMode: TextColorMode;
  customTextColor: string;
}

export interface NumberedBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  customLabel: string | null;
  style: BoxStyle;
}

export interface LoadedImage {
  dataUrl: string;
  width: number;
  height: number;
  fileName: string;
}

export interface UserPreferences {
  theme: ThemeMode;
  defaultStyle: BoxStyle;
  startNumber: number;
  autoExpandExport: boolean;
  lastExportFormat: ExportFormat;
  lastExportQuality: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BadgeLayout {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  textX: number;
  textY: number;
  textColor: string;
  fontSize: number;
}

export interface ExportBounds {
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  expanded: boolean;
}

export const COLOR_PRESETS: ReadonlyArray<{ name: string; hex: string }> = [
  { name: 'Merah', hex: '#E51919' },
  { name: 'Oranye', hex: '#F97316' },
  { name: 'Kuning', hex: '#EAB308' },
  { name: 'Hijau', hex: '#16A34A' },
  { name: 'Biru', hex: '#2563EB' },
  { name: 'Indigo', hex: '#4F46E5' },
  { name: 'Ungu', hex: '#9333EA' },
  { name: 'Pink', hex: '#EC4899' },
  { name: 'Hitam', hex: '#111827' },
];

export const DEFAULT_BOX_STYLE: BoxStyle = {
  color: '#E51919',
  strokeWidth: 3,
  borderRadius: 0,
  badgeFontSize: 20,
  badgeAnchor: 'top-right',
  badgePlacement: 'outside',
  badgeShape: 'square',
  textColorMode: 'auto',
  customTextColor: '#FFFFFF',
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'dark',
  defaultStyle: { ...DEFAULT_BOX_STYLE },
  startNumber: 1,
  autoExpandExport: true,
  lastExportFormat: 'png',
  lastExportQuality: 92,
};

export const BADGE_ANCHOR_LABELS: Record<BadgeAnchor, string> = {
  'top-left': 'Kiri Atas',
  'top-center': 'Tengah Atas',
  'top-right': 'Kanan Atas',
  'middle-left': 'Kiri Tengah',
  center: 'Tengah',
  'middle-right': 'Kanan Tengah',
  'bottom-left': 'Kiri Bawah',
  'bottom-center': 'Tengah Bawah',
  'bottom-right': 'Kanan Bawah',
};

export const BADGE_ANCHOR_GRID: readonly BadgeAnchor[] = [
  'top-left',
  'top-center',
  'top-right',
  'middle-left',
  'center',
  'middle-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
];
