import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  forwardRef,
} from 'react';
import { ClipboardPaste, FolderOpen, ImagePlus } from 'lucide-react';
import {
  applyResizeHandle,
  getCursorForHandle,
  getDisplayLabel,
  hitTestBox,
  hitTestResizeHandle,
  MIN_BOX_SIZE,
  normalizeRect,
} from '../core/geometry';
import {
  createCanvasTextMeasurer,
  renderBoxAndBadge,
  renderSelectionOverlay,
} from '../core/renderer';
import type {
  BoxStyle,
  EditorTool,
  LoadedImage,
  NumberedBox,
  Point,
  Rect,
  ResizeHandle,
} from '../core/types';
import { createSnapshot, type DocumentSnapshot } from '../state/editorReducer';

export interface EditorCanvasHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  zoomFit: () => void;
  zoomActual: () => void;
}

interface EditorCanvasProps {
  image: LoadedImage | null;
  imageElement: HTMLImageElement | null;
  boxes: readonly NumberedBox[];
  startNumber: number;
  selectedBoxId: string | null;
  defaultStyle: BoxStyle;
  tool: EditorTool;
  isDraggingFiles: boolean;
  onZoomChange: (zoom: number) => void;
  onOpenImage: () => void;
  onPasteImage: () => void;
  onAddBox: (rect: Rect) => void;
  onSelectBox: (id: string | null) => void;
  onUpdateBoxRect: (id: string, rect: Rect) => void;
  onCommitHistorySnapshot: (snapshot: DocumentSnapshot) => void;
}

type InteractionState =
  | { kind: 'idle' }
  | { kind: 'pan'; startClient: Point; startPan: Point }
  | { kind: 'draw'; startImg: Point; currentImg: Point }
  | {
      kind: 'move';
      boxId: string;
      startImg: Point;
      initialRect: Rect;
      snapshot: DocumentSnapshot;
      moved: boolean;
    }
  | {
      kind: 'resize';
      boxId: string;
      handle: ResizeHandle;
      startImg: Point;
      initialRect: Rect;
      snapshot: DocumentSnapshot;
      moved: boolean;
    };

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;

export const EditorCanvas = forwardRef<EditorCanvasHandle, EditorCanvasProps>(
  function EditorCanvas(
    {
      image,
      imageElement,
      boxes,
      startNumber,
      selectedBoxId,
      defaultStyle,
      tool,
      isDraggingFiles,
      onZoomChange,
      onOpenImage,
      onPasteImage,
      onAddBox,
      onSelectBox,
      onUpdateBoxRect,
      onCommitHistorySnapshot,
    },
    ref,
  ) {
    const viewportRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
    const [spacePressed, setSpacePressed] = useState(false);
    const [cursor, setCursor] = useState('crosshair');
    const [draftRect, setDraftRect] = useState<Rect | null>(null);

    const interactionRef = useRef<InteractionState>({ kind: 'idle' });
    const zoomRef = useRef(zoom);
    const panRef = useRef(pan);
    zoomRef.current = zoom;
    panRef.current = pan;

    useEffect(() => {
      onZoomChange(zoom);
    }, [zoom, onZoomChange]);

    // Observe viewport size for crisp HiDPI canvas scaling
    useEffect(() => {
      const el = viewportRef.current;
      if (!el) return;
      const updateSize = () => {
        const rect = el.getBoundingClientRect();
        setViewportSize({
          width: Math.max(1, Math.floor(rect.width)),
          height: Math.max(1, Math.floor(rect.height)),
        });
      };
      updateSize();
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }, []);

    // Track Space key for canvas panning
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        if (
          e.code === 'Space' &&
          !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
        ) {
          e.preventDefault();
          setSpacePressed(true);
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'Space') {
          setSpacePressed(false);
        }
      };
      const onBlur = () => setSpacePressed(false);

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
      };
    }, []);

    const fitImageToViewport = useCallback(
      (imgW: number, imgH: number, vw: number, vh: number) => {
        if (imgW <= 0 || imgH <= 0 || vw <= 0 || vh <= 0) return;
        const margin = 80;
        const availW = Math.max(120, vw - margin);
        const availH = Math.max(120, vh - margin);
        const fitZoom = Math.min(availW / imgW, availH / imgH, 1.5);
        const clampedZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, fitZoom));
        setZoom(clampedZoom);
        setPan({
          x: (vw - imgW * clampedZoom) / 2,
          y: (vh - imgH * clampedZoom) / 2,
        });
      },
      [],
    );

    // Auto-fit when a new image loads
    const lastFittedSrcRef = useRef<string | null>(null);
    useEffect(() => {
      if (!image || viewportSize.width <= 1 || viewportSize.height <= 1) return;
      if (lastFittedSrcRef.current !== image.dataUrl) {
        lastFittedSrcRef.current = image.dataUrl;
        fitImageToViewport(image.width, image.height, viewportSize.width, viewportSize.height);
      }
    }, [image, viewportSize.width, viewportSize.height, fitImageToViewport]);

    const zoomAroundCenter = useCallback(
      (factor: number) => {
        if (!image) return;
        const cx = viewportSize.width / 2;
        const cy = viewportSize.height / 2;
        const prevZoom = zoomRef.current;
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prevZoom * factor));
        const imgX = (cx - panRef.current.x) / prevZoom;
        const imgY = (cy - panRef.current.y) / prevZoom;
        setZoom(nextZoom);
        setPan({
          x: cx - imgX * nextZoom,
          y: cy - imgY * nextZoom,
        });
      },
      [image, viewportSize.width, viewportSize.height],
    );

    useImperativeHandle(
      ref,
      () => ({
        zoomIn: () => zoomAroundCenter(1.25),
        zoomOut: () => zoomAroundCenter(1 / 1.25),
        zoomFit: () => {
          if (image) {
            fitImageToViewport(image.width, image.height, viewportSize.width, viewportSize.height);
          }
        },
        zoomActual: () => {
          if (!image) return;
          setZoom(1);
          setPan({
            x: (viewportSize.width - image.width) / 2,
            y: (viewportSize.height - image.height) / 2,
          });
        },
      }),
      [image, viewportSize.width, viewportSize.height, fitImageToViewport, zoomAroundCenter],
    );

    const clientToCanvasCss = useCallback((clientX: number, clientY: number): Point => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      };
    }, []);

    const clientToImage = useCallback(
      (clientX: number, clientY: number): Point => {
        const css = clientToCanvasCss(clientX, clientY);
        return {
          x: (css.x - panRef.current.x) / zoomRef.current,
          y: (css.y - panRef.current.y) / zoomRef.current,
        };
      },
      [clientToCanvasCss],
    );

    // Non-passive wheel zoom centered at pointer (avoids passive listener warning)
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas || !image) return;
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const css = clientToCanvasCss(e.clientX, e.clientY);
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        const prevZoom = zoomRef.current;
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prevZoom * factor));
        const imgX = (css.x - panRef.current.x) / prevZoom;
        const imgY = (css.y - panRef.current.y) / prevZoom;
        setZoom(nextZoom);
        setPan({
          x: css.x - imgX * nextZoom,
          y: css.y - imgY * nextZoom,
        });
      };
      canvas.addEventListener('wheel', onWheel, { passive: false });
      return () => canvas.removeEventListener('wheel', onWheel);
    }, [image, clientToCanvasCss]);

    // Compute dynamic hover cursor
    const updateHoverCursor = useCallback(
      (imgPt: Point) => {
        if (spacePressed) {
          setCursor('grab');
          return;
        }
        const selected = boxes.find((b) => b.id === selectedBoxId) ?? null;
        if (selected) {
          const handle = hitTestResizeHandle(imgPt, selected, zoomRef.current);
          if (handle) {
            setCursor(getCursorForHandle(handle));
            return;
          }
        }
        const canvasCtx = canvasRef.current?.getContext('2d');
        const measure = canvasCtx ? createCanvasTextMeasurer(canvasCtx) : undefined;
        const hit = hitTestBox(
          imgPt,
          boxes,
          startNumber,
          zoomRef.current,
          tool === 'select',
          measure,
        );
        if (hit) {
          setCursor('move');
          return;
        }
        setCursor(tool === 'draw' ? 'crosshair' : 'default');
      },
      [boxes, selectedBoxId, startNumber, tool, spacePressed],
    );

    useEffect(() => {
      if (spacePressed) {
        setCursor('grab');
      } else {
        setCursor(tool === 'draw' ? 'crosshair' : 'default');
      }
    }, [spacePressed, tool]);

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!image) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.setPointerCapture(e.pointerId);

      // Middle mouse or Space+Left initiates panning
      if (e.button === 1 || (e.button === 0 && spacePressed)) {
        interactionRef.current = {
          kind: 'pan',
          startClient: { x: e.clientX, y: e.clientY },
          startPan: { ...panRef.current },
        };
        setCursor('grabbing');
        return;
      }

      if (e.button !== 0) return;

      const imgPt = clientToImage(e.clientX, e.clientY);
      const ctx = canvas.getContext('2d');
      const measure = ctx ? createCanvasTextMeasurer(ctx) : undefined;

      // 1. Resize handles on currently selected box always take priority
      const selected = boxes.find((b) => b.id === selectedBoxId) ?? null;
      if (selected) {
        const handle = hitTestResizeHandle(imgPt, selected, zoomRef.current);
        if (handle) {
          interactionRef.current = {
            kind: 'resize',
            boxId: selected.id,
            handle,
            startImg: imgPt,
            initialRect: {
              x: selected.x,
              y: selected.y,
              width: selected.width,
              height: selected.height,
            },
            snapshot: createSnapshot({ boxes: [...boxes], startNumber }),
            moved: false,
          };
          setCursor(getCursorForHandle(handle));
          return;
        }
      }

      // 2. Hit test existing boxes
      // In 'select' mode: badge, border, or interior hits select/move.
      // In 'draw' mode: only badge or border hits select/move; empty interior starts a fresh box (allows nested boxes!).
      const hit = hitTestBox(
        imgPt,
        boxes,
        startNumber,
        zoomRef.current,
        tool === 'select',
        measure,
      );

      if (hit) {
        onSelectBox(hit.id);
        interactionRef.current = {
          kind: 'move',
          boxId: hit.id,
          startImg: imgPt,
          initialRect: { x: hit.x, y: hit.y, width: hit.width, height: hit.height },
          snapshot: createSnapshot({ boxes: [...boxes], startNumber }),
          moved: false,
        };
        setCursor('move');
        return;
      }

      // 3. Empty space click
      if (tool === 'draw') {
        onSelectBox(null);
        interactionRef.current = {
          kind: 'draw',
          startImg: imgPt,
          currentImg: imgPt,
        };
        setDraftRect({ x: imgPt.x, y: imgPt.y, width: 0, height: 0 });
      } else {
        onSelectBox(null);
        interactionRef.current = { kind: 'idle' };
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!image) return;
      const interaction = interactionRef.current;

      if (interaction.kind === 'pan') {
        setPan({
          x: interaction.startPan.x + (e.clientX - interaction.startClient.x),
          y: interaction.startPan.y + (e.clientY - interaction.startClient.y),
        });
        return;
      }

      const imgPt = clientToImage(e.clientX, e.clientY);

      if (interaction.kind === 'draw') {
        interaction.currentImg = imgPt;
        setDraftRect(normalizeRect(interaction.startImg, imgPt));
        return;
      }

      if (interaction.kind === 'move') {
        const dx = imgPt.x - interaction.startImg.x;
        const dy = imgPt.y - interaction.startImg.y;
        if (!interaction.moved && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
          interaction.moved = true;
        }
        if (interaction.moved) {
          onUpdateBoxRect(interaction.boxId, {
            x: interaction.initialRect.x + dx,
            y: interaction.initialRect.y + dy,
            width: interaction.initialRect.width,
            height: interaction.initialRect.height,
          });
        }
        return;
      }

      if (interaction.kind === 'resize') {
        const dx = imgPt.x - interaction.startImg.x;
        const dy = imgPt.y - interaction.startImg.y;
        if (!interaction.moved && (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5)) {
          interaction.moved = true;
        }
        if (interaction.moved) {
          const nextRect = applyResizeHandle(
            interaction.initialRect,
            interaction.handle,
            dx,
            dy,
            MIN_BOX_SIZE,
          );
          onUpdateBoxRect(interaction.boxId, nextRect);
        }
        return;
      }

      updateHoverCursor(imgPt);
    };

    const finishPointerInteraction = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (canvas && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }

      const interaction = interactionRef.current;
      interactionRef.current = { kind: 'idle' };

      if (interaction.kind === 'draw') {
        const rect = normalizeRect(interaction.startImg, interaction.currentImg);
        setDraftRect(null);
        if (rect.width >= 8 && rect.height >= 8) {
          onAddBox({
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.max(MIN_BOX_SIZE, Math.round(rect.width)),
            height: Math.max(MIN_BOX_SIZE, Math.round(rect.height)),
          });
        }
      } else if (interaction.kind === 'move' || interaction.kind === 'resize') {
        if (interaction.moved) {
          onCommitHistorySnapshot(interaction.snapshot);
        }
      }

      if (image) {
        updateHoverCursor(clientToImage(e.clientX, e.clientY));
      }
    };

    // High-DPI Render Loop
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas || !imageElement || !image) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const cssW = viewportSize.width;
      const cssH = viewportSize.height;
      const targetW = Math.max(1, Math.round(cssW * dpr));
      const targetH = Math.max(1, Math.round(cssH * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      // Apply viewport pan & zoom
      ctx.translate(pan.x, pan.y);
      ctx.scale(zoom, zoom);

      // Subtle card shadow behind image
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
      ctx.shadowBlur = 28 / Math.max(zoom, 0.35);
      ctx.shadowOffsetY = 8 / Math.max(zoom, 0.35);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, image.width, image.height);
      ctx.restore();

      // Checkerboard backdrop for transparent PNG areas
      const tile = Math.max(8, Math.round(12 / Math.max(zoom, 0.5)));
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, image.width, image.height);
      ctx.clip();
      ctx.fillStyle = '#E5E7EB';
      ctx.fillRect(0, 0, image.width, image.height);
      ctx.fillStyle = '#CBD5E1';
      for (let y = 0; y < image.height; y += tile * 2) {
        for (let x = 0; x < image.width; x += tile * 2) {
          ctx.fillRect(x, y, tile, tile);
          ctx.fillRect(x + tile, y + tile, tile, tile);
        }
      }
      ctx.restore();

      // Draw original image crisp at 1:1 image coordinates
      ctx.imageSmoothingEnabled = zoom < 3;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(imageElement, 0, 0, image.width, image.height);

      // Draw all committed numbered boxes
      boxes.forEach((box, index) => {
        const label = getDisplayLabel(box, index, startNumber);
        renderBoxAndBadge(ctx, box, label);
      });

      // Draw live rubber-band draft box with next automatic number preview
      if (draftRect && (draftRect.width >= 3 || draftRect.height >= 3)) {
        const nextLabel = String(Math.max(0, Math.floor(startNumber)) + boxes.length);
        const draftBox: NumberedBox = {
          id: '__draft__',
          x: draftRect.x,
          y: draftRect.y,
          width: draftRect.width,
          height: draftRect.height,
          customLabel: null,
          style: defaultStyle,
        };
        renderBoxAndBadge(ctx, draftBox, nextLabel, { isDraft: true });
      }

      // Draw selection outline & 8 resize handles for selected box
      const selected = boxes.find((b) => b.id === selectedBoxId);
      if (selected) {
        renderSelectionOverlay(ctx, selected, zoom);
      }

      ctx.restore();
    }, [
      image,
      imageElement,
      boxes,
      startNumber,
      selectedBoxId,
      defaultStyle,
      draftRect,
      pan,
      zoom,
      viewportSize,
    ]);

    return (
      <main className="canvas-stage">
        <div className="canvas-viewport" ref={viewportRef}>
          {image ? (
            <canvas
              ref={canvasRef}
              className="editor-canvas"
              style={{ cursor }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishPointerInteraction}
              onPointerCancel={finishPointerInteraction}
            />
          ) : (
            <div className={`empty-dropzone ${isDraggingFiles ? 'dragging' : ''}`}>
              <div className="dropzone-icon-wrap">
                <ImagePlus size={28} />
              </div>
              <h1 className="dropzone-title">Seret & Lepaskan Screenshot di Sini</h1>
              <p className="dropzone-sub">
                Unggah gambar dari komputer atau tekan <span className="kbd">Ctrl+V</span> untuk
                menempel langsung screenshot dari Clipboard (<span className="kbd">Win+Shift+S</span>
                ).
              </p>
              <div className="dropzone-actions">
                <button type="button" className="btn btn-primary" onClick={onOpenImage}>
                  <FolderOpen size={15} />
                  <span>Pilih Gambar</span>
                </button>
                <button type="button" className="btn btn-subtle" onClick={onPasteImage}>
                  <ClipboardPaste size={15} />
                  <span>Tempel dari Clipboard</span>
                </button>
              </div>
              <span className="dropzone-badge">PNG • JPG • WebP • BMP — 100% Offline</span>
            </div>
          )}
        </div>

        <footer className="status-bar">
          <div className="status-group">
            {image ? (
              <>
                <span className="status-item status-item-ellipsis status-filename" title={image.fileName}>
                  {image.fileName}
                </span>
                <span className="status-item">
                  {image.width}×{image.height} px
                </span>
                <span className="status-item">{boxes.length} kotak</span>
              </>
            ) : (
              <span className="status-item">Siap • 100% Offline</span>
            )}
          </div>

          <div className="status-group status-group-hint">
            <span className="status-item-ellipsis">
              {image
                ? tool === 'draw'
                  ? 'Seret: gambar kotak • Spasi+Seret: geser kanvas'
                  : 'Klik: pilih/geser • Panah: geser 1px • Del: hapus'
                : 'Ctrl+O Buka • Ctrl+V Tempel'}
            </span>
          </div>
        </footer>
      </main>
    );
  },
);
