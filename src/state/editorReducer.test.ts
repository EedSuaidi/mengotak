import { describe, expect, it } from 'vitest';
import { getDisplayLabel } from '../core/geometry';
import { DEFAULT_BOX_STYLE, type NumberedBox } from '../core/types';
import { createInitialEditorState, editorReducer } from './editorReducer';

function box(id: string, x = 10): NumberedBox {
  return {
    id,
    x,
    y: 20,
    width: 120,
    height: 50,
    customLabel: null,
    style: { ...DEFAULT_BOX_STYLE },
  };
}

describe('editorReducer', () => {
  it('auto-increments and auto-renumbers on delete and reorder', () => {
    let state = createInitialEditorState();
    state = editorReducer(state, { type: 'ADD_BOX', box: box('a') });
    state = editorReducer(state, { type: 'ADD_BOX', box: box('b') });
    state = editorReducer(state, { type: 'ADD_BOX', box: box('c') });

    expect(state.boxes.map((b, i) => getDisplayLabel(b, i, state.startNumber))).toEqual([
      '1',
      '2',
      '3',
    ]);

    // Delete middle box 'b' -> 'c' renumbers from 3 to 2
    state = editorReducer(state, { type: 'DELETE_BOX', id: 'b' });
    expect(state.boxes.map((b) => b.id)).toEqual(['a', 'c']);
    expect(state.boxes.map((b, i) => getDisplayLabel(b, i, state.startNumber))).toEqual([
      '1',
      '2',
    ]);

    // Reorder 'c' before 'a' -> 'c' becomes 1, 'a' becomes 2
    state = editorReducer(state, { type: 'REORDER_BOX', fromIndex: 1, toIndex: 0 });
    expect(state.boxes.map((b) => b.id)).toEqual(['c', 'a']);
    expect(state.boxes.map((b, i) => getDisplayLabel(b, i, state.startNumber))).toEqual([
      '1',
      '2',
    ]);
  });

  it('supports custom startNumber and per-box customLabel override', () => {
    let state = createInitialEditorState();
    state = editorReducer(state, { type: 'ADD_BOX', box: box('a') });
    state = editorReducer(state, { type: 'ADD_BOX', box: box('b') });
    state = editorReducer(state, { type: 'SET_START_NUMBER', startNumber: 5 });
    expect(state.boxes.map((b, i) => getDisplayLabel(b, i, state.startNumber))).toEqual([
      '5',
      '6',
    ]);

    state = editorReducer(state, { type: 'SET_CUSTOM_LABEL', id: 'b', customLabel: '5b' });
    expect(state.boxes.map((b, i) => getDisplayLabel(b, i, state.startNumber))).toEqual([
      '5',
      '5b',
    ]);
  });

  it('supports hybrid per-box styling, apply-to-all, and undo/redo', () => {
    let state = createInitialEditorState();
    state = editorReducer(state, { type: 'ADD_BOX', box: box('a') });
    state = editorReducer(state, { type: 'ADD_BOX', box: box('b') });
    state = editorReducer(state, { type: 'SELECT_BOX', id: 'b' });

    // Edit only selected box 'b'
    state = editorReducer(state, {
      type: 'UPDATE_BOX_STYLE',
      id: 'b',
      patch: { color: '#2563EB', badgeAnchor: 'top-left' },
    });
    expect(state.boxes[0].style.color).toBe('#E51919');
    expect(state.boxes[1].style.color).toBe('#2563EB');
    expect(state.boxes[1].style.badgeAnchor).toBe('top-left');

    // Set default from selected
    state = editorReducer(state, { type: 'SET_DEFAULT_FROM_SELECTED' });
    expect(state.defaultStyle.color).toBe('#2563EB');

    // Apply style to all boxes
    state = editorReducer(state, {
      type: 'APPLY_STYLE_TO_ALL',
      style: { ...DEFAULT_BOX_STYLE, color: '#16A34A', strokeWidth: 5 },
    });
    expect(state.boxes.every((b) => b.style.color === '#16A34A')).toBe(true);
    expect(state.boxes.every((b) => b.style.strokeWidth === 5)).toBe(true);

    // Undo restores previous individual colors
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.boxes[0].style.color).toBe('#E51919');
    expect(state.boxes[1].style.color).toBe('#2563EB');

    // Redo re-applies green to all
    state = editorReducer(state, { type: 'REDO' });
    expect(state.boxes.every((b) => b.style.color === '#16A34A')).toBe(true);
  });
});
