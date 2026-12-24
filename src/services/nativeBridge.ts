import { invoke } from '@tauri-apps/api/core';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { open, save } from '@tauri-apps/plugin-dialog';
import {
  DEFAULT_BOX_STYLE,
  DEFAULT_PREFERENCES,
  type ExportFormat,
  type LoadedImage,
  type UserPreferences,
} from '../core/types';

const LOCAL_PREFS_KEY = 'mengotak:preferences:v1';

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in (window as unknown as Record<string, unknown>)
  );
}

/**
 * Helper to decode a browser File/Blob into a LoadedImage.
 */
export function loadImageFromBlob(blob: Blob, fileName = 'gambar.png'): Promise<LoadedImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        resolve({
          dataUrl,
          width: img.naturalWidth,
          height: img.naturalHeight,
          fileName,
        });
      };
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.src = dataUrl;
    };
    reader.readAsDataURL(blob);
  });
}

export async function openImageViaDialog(): Promise<LoadedImage | null> {
  if (isTauriRuntime()) {
    const selected = await open({
      title: 'Pilih Gambar / Screenshot',
      multiple: false,
      filters: [
        {
          name: 'Gambar',
          extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'],
        },
      ],
    });

    if (!selected || Array.isArray(selected)) {
      return null;
    }
    return invoke<LoadedImage>('read_image_file', { path: selected });
  }

  // Fallback for browser dev mode
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp,image/bmp';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      try {
        resolve(await loadImageFromBlob(file, file.name));
      } catch (err) {
        reject(err);
      }
    };
    input.click();
  });
}

export async function readImageFromPath(path: string): Promise<LoadedImage> {
  return invoke<LoadedImage>('read_image_file', { path });
}

export async function readClipboardImageNative(): Promise<LoadedImage | null> {
  if (isTauriRuntime()) {
    return invoke<LoadedImage | null>('read_clipboard_image');
  }

  // Browser fallback
  if (navigator.clipboard && 'read' in navigator.clipboard) {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((t) => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          return loadImageFromBlob(blob, 'screenshot-clipboard.png');
        }
      }
    } catch {
      return null;
    }
  }
  return null;
}

export async function writeClipboardImageNative(pngDataUrl: string): Promise<void> {
  if (isTauriRuntime()) {
    await invoke<void>('write_clipboard_image', { pngBase64: pngDataUrl });
    return;
  }

  // Browser fallback
  const res = await fetch(pngDataUrl);
  const blob = await res.blob();
  if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  } else {
    throw new Error('Clipboard gambar tidak tersedia di browser ini.');
  }
}

export function buildDefaultExportFilename(originalName: string, format: ExportFormat): string {
  const base = originalName.replace(/\.[^.]+$/, '') || 'screenshot';
  const ext = format === 'jpeg' ? 'jpg' : format;
  return `${base}-berangka.${ext}`;
}

export async function saveExportedImageViaDialog(
  pngDataUrl: string,
  originalFileName: string,
  format: ExportFormat,
  quality: number,
): Promise<{ savedPath: string; bytes: number } | null> {
  const defaultName = buildDefaultExportFilename(originalFileName, format);
  const ext = format === 'jpeg' ? 'jpg' : format;

  if (isTauriRuntime()) {
    const targetPath = await save({
      title: 'Simpan Gambar Berangka',
      defaultPath: defaultName,
      filters: [
        {
          name:
            format === 'png'
              ? 'Gambar PNG'
              : format === 'jpeg'
                ? 'Gambar JPEG'
                : 'Gambar WebP',
          extensions: format === 'jpeg' ? ['jpg', 'jpeg'] : [ext],
        },
      ],
    });

    if (!targetPath) {
      return null;
    }

    const bytes = await invoke<number>('save_exported_image', {
      path: targetPath,
      pngBase64: pngDataUrl,
      format,
      quality,
    });

    return { savedPath: targetPath, bytes };
  }

  // Browser download fallback
  const link = document.createElement('a');
  link.download = defaultName;
  link.href = pngDataUrl;
  link.click();
  return { savedPath: defaultName, bytes: Math.round((pngDataUrl.length * 3) / 4) };
}

export async function loadPreferencesNative(): Promise<UserPreferences> {
  if (isTauriRuntime()) {
    try {
      const prefs = await invoke<UserPreferences>('load_preferences');
      return {
        ...DEFAULT_PREFERENCES,
        ...prefs,
        defaultStyle: { ...DEFAULT_BOX_STYLE, ...(prefs.defaultStyle ?? {}) },
      };
    } catch {
      return { ...DEFAULT_PREFERENCES, defaultStyle: { ...DEFAULT_BOX_STYLE } };
    }
  }

  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES, defaultStyle: { ...DEFAULT_BOX_STYLE } };
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      defaultStyle: { ...DEFAULT_BOX_STYLE, ...(parsed.defaultStyle ?? {}) },
    };
  } catch {
    return { ...DEFAULT_PREFERENCES, defaultStyle: { ...DEFAULT_BOX_STYLE } };
  }
}

export async function savePreferencesNative(prefs: UserPreferences): Promise<void> {
  if (isTauriRuntime()) {
    await invoke<void>('save_preferences', { prefs });
    return;
  }

  try {
    localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors in fallback mode
  }
}

export interface NativeDropCallbacks {
  onEnter: () => void;
  onLeave: () => void;
  onDropPaths: (paths: string[]) => void;
}

export async function subscribeNativeDragDrop(
  callbacks: NativeDropCallbacks,
): Promise<() => void> {
  if (!isTauriRuntime()) {
    return () => {};
  }

  const unlisten = await getCurrentWebview().onDragDropEvent((event) => {
    const payload = event.payload;
    if (payload.type === 'enter' || payload.type === 'over') {
      callbacks.onEnter();
    } else if (payload.type === 'leave') {
      callbacks.onLeave();
    } else if (payload.type === 'drop') {
      callbacks.onLeave();
      if (payload.paths && payload.paths.length > 0) {
        callbacks.onDropPaths(payload.paths);
      }
    }
  });

  return unlisten;
}
