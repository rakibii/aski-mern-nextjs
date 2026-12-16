import test from 'node:test';
import assert from 'node:assert/strict';
import { rowClickAction } from './rowLink.ts';

// Tiny stand-ins for DOM nodes: each knows its parent and which selectors it matches.
type FakeNode = { parent: FakeNode | null; isControl: boolean; closest: (s: string) => FakeNode | null };

const node = (parent: FakeNode | null, isControl = false): FakeNode => {
  const n: FakeNode = {
    parent,
    isControl,
    closest() {
      for (let cur: FakeNode | null = n; cur; cur = cur.parent) {
        if (cur.isControl) return cur;
      }
      return null;
    },
  };
  return n;
};

const rowOf = (root: FakeNode) => ({
  contains(other: FakeNode) {
    for (let cur: FakeNode | null = other; cur; cur = cur.parent) {
      if (cur === root) return true;
    }
    return false;
  },
});

const click = (target: unknown, extra: Partial<Record<string, unknown>> = {}) => ({
  button: 0,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  defaultPrevented: false,
  target,
  ...extra,
});

const page = node(null);
const tr = node(page);
const row = rowOf(tr);
const cell = node(tr);
const title = node(cell);
const button = node(cell, true);
const buttonIcon = node(button);
const menuItemInPortal = node(page, true);

test('a click anywhere on the row opens the assignment', () => {
  assert.equal(rowClickAction(click(cell), row), 'open');
  assert.equal(rowClickAction(click(title), row), 'open');
  assert.equal(rowClickAction(click(tr), row), 'open');
});

test('buttons and links inside the row keep their own job', () => {
  assert.equal(rowClickAction(click(button), row), 'ignore');
  assert.equal(rowClickAction(click(buttonIcon), row), 'ignore');
});

test('clicks in a menu or dialog opened from the row do not open the assignment', () => {
  assert.equal(rowClickAction(click(menuItemInPortal), row), 'ignore');
});

test('Ctrl, Cmd, Shift or the middle button open a new tab', () => {
  assert.equal(rowClickAction(click(title, { ctrlKey: true }), row), 'open-in-new-tab');
  assert.equal(rowClickAction(click(title, { metaKey: true }), row), 'open-in-new-tab');
  assert.equal(rowClickAction(click(title, { shiftKey: true }), row), 'open-in-new-tab');
  assert.equal(rowClickAction(click(title, { button: 1 }), row), 'open-in-new-tab');
});

test('right clicks, handled clicks and text selection are left alone', () => {
  assert.equal(rowClickAction(click(title, { button: 2 }), row), 'ignore');
  assert.equal(rowClickAction(click(title, { defaultPrevented: true }), row), 'ignore');
  assert.equal(rowClickAction(click(title), row, 'math solve'), 'ignore');
  assert.equal(rowClickAction(click(title), row, '   '), 'open');
  assert.equal(rowClickAction(click(null), row), 'ignore');
});
