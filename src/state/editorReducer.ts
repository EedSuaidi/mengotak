import {
  DEFAULT_BOX_STYLE,
  type BoxStyle,
  type EditorTool,
  type LoadedImage,
  type NumberedBox,
  type Rect,
} from '../core/types';

export const MAX_HISTORY = 100;

export interface DocumentSnapshot {
  boxes: NumberedBox[];
  startNumber: number;
}

export interface EditorState {
  image: LoadedImage | null;
  boxes: NumberedBox[];
  startNumber: number;
  selectedBoxId: string | null;
  defaultStyle: BoxStyle;
  tool: EditorTool;
  past: DocumentSnapshot[];
  future: DocumentSnapshot[];
}

export type EditorAction =
  | { type: 'LOAD_IMAGE'; image: LoadedImage }
  | { type: 'CLEAR_IMAGE' }
  | { type: 'ADD_BOX'; box: NumberedBox; selectNew?: boolean }
  | { type: 'UPDATE_BOX_RECT'; id: string; rect: Rect; recordHistory?: boolean }
  | { type: 'PUSH_HISTORY_SNAPSHOT'; snapshot: DocumentSnapshot }
  | { type: 'UPDATE_BOX_STYLE'; id: string; patch: Partial<BoxStyle>; recordHistory?: boolean }
  | { type: 'UPDATE_DEFAULT_STYLE'; patch: Partial<BoxStyle> }
  | { type: 'APPLY_STYLE_TO_ALL'; style: BoxStyle }
  | { type: 'SET_DEFAULT_FROM_SELECTED' }
  | { type: 'DELETE_BOX'; id: string }
  | { type: 'CLEAR_ALL_BOXES' }
  | { type: 'REORDER_BOX'; fromIndex: number; toIndex: number }
  | { type: 'SET_CUSTOM_LABEL'; id: string; customLabel: string | null }
  | { type: 'SET_START_NUMBER'; startNumber: number }
  | { type: 'SELECT_BOX'; id: string | null }
  | { type: 'SET_TOOL'; tool: EditorTool }
  | { type: 'HYDRATE_PREFERENCES'; defaultStyle: BoxStyle; startNumber: number }
  | { type: 'UNDO' }
  | { type: 'REDO' };

function cloneSnapshot(state: Pick<EditorState, 'boxes' | 'startNumber'>): DocumentSnapshot {
  return {
    boxes: state.boxes.map((b) => ({ ...b, style: { ...b.style } })),
    startNumber: state.startNumber,
  };
}

function pushHistory(
  past: DocumentSnapshot[],
  snapshot: DocumentSnapshot,
): DocumentSnapshot[] {
  const next = [...past, snapshot];
  if (next.length > MAX_HISTORY) {
    return next.slice(next.length - MAX_HISTORY);
  }
  return next;
}

export function createInitialEditorState(
  defaultStyle: BoxStyle = DEFAULT_BOX_STYLE,
  startNumber = 1,
): EditorState {
  return {
    image: null,
    boxes: [],
    startNumber,
    selectedBoxId: null,
    defaultStyle: { ...defaultStyle },
    tool: 'draw',
    past: [],
    future: [],
  };
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'LOAD_IMAGE':
      return {
        ...state,
        image: action.image,
        boxes: [],
        selectedBoxId: null,
        tool: 'draw',
        past: [],
        future: [],
      };

    case 'CLEAR_IMAGE':
      return {
        ...state,
        image: null,
        boxes: [],
        selectedBoxId: null,
        past: [],
        future: [],
      };

    case 'ADD_BOX': {
      const snapshot = cloneSnapshot(state);
      return {
        ...state,
        boxes: [...state.boxes, { ...action.box, style: { ...action.box.style } }],
        selectedBoxId: action.selectNew ? action.box.id : state.selectedBoxId,
        past: pushHistory(state.past, snapshot),
        future: [],
      };
    }

    case 'PUSH_HISTORY_SNAPSHOT':
      return {
        ...state,
        past: pushHistory(state.past, action.snapshot),
        future: [],
      };

    case 'UPDATE_BOX_RECT': {
      const exists = state.boxes.some((b) => b.id === action.id);
      if (!exists) return state;
      const past = action.recordHistory
        ? pushHistory(state.past, cloneSnapshot(state))
        : state.past;
      const future = action.recordHistory ? [] : state.future;
      return {
        ...state,
        boxes: state.boxes.map((b) =>
          b.id === action.id
            ? {
                ...b,
                x: action.rect.x,
                y: action.rect.y,
                width: action.rect.width,
                height: action.rect.height,
              }
            : b,
        ),
        past,
        future,
      };
    }

    case 'UPDATE_BOX_STYLE': {
      const exists = state.boxes.some((b) => b.id === action.id);
      if (!exists) return state;
      const record = action.recordHistory !== false;
      const past = record ? pushHistory(state.past, cloneSnapshot(state)) : state.past;
      const future = record ? [] : state.future;
      return {
        ...state,
        boxes: state.boxes.map((b) =>
          b.id === action.id ? { ...b, style: { ...b.style, ...action.patch } } : b,
        ),
        past,
        future,
      };
    }

    case 'UPDATE_DEFAULT_STYLE':
      return {
        ...state,
        defaultStyle: { ...state.defaultStyle, ...action.patch },
      };

    case 'APPLY_STYLE_TO_ALL': {
      if (state.boxes.length === 0) {
        return {
          ...state,
          defaultStyle: { ...action.style },
        };
      }
      const snapshot = cloneSnapshot(state);
      return {
        ...state,
        defaultStyle: { ...action.style },
        boxes: state.boxes.map((b) => ({ ...b, style: { ...action.style } })),
        past: pushHistory(state.past, snapshot),
        future: [],
      };
    }

    case 'SET_DEFAULT_FROM_SELECTED': {
      const selected = state.boxes.find((b) => b.id === state.selectedBoxId);
      if (!selected) return state;
      return {
        ...state,
        defaultStyle: { ...selected.style },
      };
    }

    case 'DELETE_BOX': {
      if (!state.boxes.some((b) => b.id === action.id)) return state;
      const snapshot = cloneSnapshot(state);
      return {
        ...state,
        boxes: state.boxes.filter((b) => b.id !== action.id),
        selectedBoxId: state.selectedBoxId === action.id ? null : state.selectedBoxId,
        past: pushHistory(state.past, snapshot),
        future: [],
      };
    }

    case 'CLEAR_ALL_BOXES': {
      if (state.boxes.length === 0) return state;
      const snapshot = cloneSnapshot(state);
      return {
        ...state,
        boxes: [],
        selectedBoxId: null,
        past: pushHistory(state.past, snapshot),
        future: [],
      };
    }

    case 'REORDER_BOX': {
      const { fromIndex, toIndex } = action;
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= state.boxes.length ||
        toIndex >= state.boxes.length
      ) {
        return state;
      }
      const snapshot = cloneSnapshot(state);
      const next = [...state.boxes];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return {
        ...state,
        boxes: next,
        past: pushHistory(state.past, snapshot),
        future: [],
      };
    }

    case 'SET_CUSTOM_LABEL': {
      const target = state.boxes.find((b) => b.id === action.id);
      if (!target) return state;
      const normalized = action.customLabel?.trim() ? action.customLabel.trim() : null;
      if (target.customLabel === normalized) return state;
      const snapshot = cloneSnapshot(state);
      return {
        ...state,
        boxes: state.boxes.map((b) =>
          b.id === action.id ? { ...b, customLabel: normalized } : b,
        ),
        past: pushHistory(state.past, snapshot),
        future: [],
      };
    }

    case 'SET_START_NUMBER': {
      const sanitized = Math.max(0, Math.min(9999, Math.floor(action.startNumber || 0)));
      if (sanitized === state.startNumber) return state;
      const snapshot = cloneSnapshot(state);
      return {
        ...state,
        startNumber: sanitized,
        past: pushHistory(state.past, snapshot),
        future: [],
      };
    }

    case 'SELECT_BOX':
      return {
        ...state,
        selectedBoxId: action.id,
      };

    case 'SET_TOOL':
      return {
        ...state,
        tool: action.tool,
      };

    case 'HYDRATE_PREFERENCES':
      return {
        ...state,
        defaultStyle: { ...DEFAULT_BOX_STYLE, ...action.defaultStyle },
        startNumber: Math.max(0, Math.floor(action.startNumber)),
      };

    case 'UNDO': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const current = cloneSnapshot(state);
      const stillSelected = previous.boxes.some((b) => b.id === state.selectedBoxId)
        ? state.selectedBoxId
        : null;
      return {
        ...state,
        boxes: previous.boxes,
        startNumber: previous.startNumber,
        selectedBoxId: stillSelected,
        past: state.past.slice(0, -1),
        future: [current, ...state.future].slice(0, MAX_HISTORY),
      };
    }

    case 'REDO': {
      if (state.future.length === 0) return state;
      const [next, ...restFuture] = state.future;
      const current = cloneSnapshot(state);
      const stillSelected = next.boxes.some((b) => b.id === state.selectedBoxId)
        ? state.selectedBoxId
        : null;
      return {
        ...state,
        boxes: next.boxes,
        startNumber: next.startNumber,
        selectedBoxId: stillSelected,
        past: pushHistory(state.past, current),
        future: restFuture,
      };
    }

    default:
      return state;
  }
}

export function createSnapshot(state: Pick<EditorState, 'boxes' | 'startNumber'>): DocumentSnapshot {
  return cloneSnapshot(state);
}
