// Decides what a click on a clickable row or card should do.
// Kept free of React and Next so it can be unit tested with plain objects.

/** Things inside a clickable row that keep their own job when clicked. */
export const ROW_CONTROLS = [
  'a[href]',
  'button',
  'input',
  'select',
  'textarea',
  'label',
  'summary',
  '[role="button"]',
  '[role="menuitem"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="tab"]',
  '[data-row-link-ignore]',
].join(',');

export type RowClickAction = 'ignore' | 'open' | 'open-in-new-tab';

interface ClickLike {
  button: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  defaultPrevented: boolean;
  target: unknown;
}

interface RowLike {
  contains(node: any): boolean;
}

export function rowClickAction(
  event: ClickLike,
  row: RowLike,
  selectedText = ''
): RowClickAction {
  if (event.defaultPrevented) return 'ignore';
  // Left click opens, middle click opens a new tab, right click is left alone.
  if (event.button !== 0 && event.button !== 1) return 'ignore';

  const target = event.target as { closest?: (selector: string) => unknown } | null;
  // React passes clicks from menus and dialogs (rendered elsewhere on the page)
  // up to the row. Those are not clicks on the row.
  if (!target || !row.contains(target)) return 'ignore';

  const control = typeof target.closest === 'function' ? target.closest(ROW_CONTROLS) : null;
  if (control && control !== row && row.contains(control)) return 'ignore';

  // Letting go after selecting some text is not a click on the row.
  if (selectedText.trim()) return 'ignore';

  if (event.button === 1 || event.ctrlKey || event.metaKey || event.shiftKey) {
    return 'open-in-new-tab';
  }
  return 'open';
}
