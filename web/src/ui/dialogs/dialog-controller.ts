type FocusTarget = HTMLElement | (() => HTMLElement | null | undefined);

export interface DialogOptions {
  /** Element that is shown/hidden and traps focus (overlay or panel). */
  element: HTMLElement;
  /** Separate backdrop element; defaults to `element` when dismissible. */
  backdrop?: HTMLElement;
  /** Close when the backdrop itself is clicked. */
  dismissOnBackdrop?: boolean;
  initialFocus?: FocusTarget;
  /** Where focus returns when the dialog closes. */
  returnFocus?: FocusTarget;
  /** Side effect for Escape/backdrop closes (programmatic closes skip it). */
  onClose?: () => void;
}

interface OpenDialog {
  element: HTMLElement;
  returnFocus?: FocusTarget;
  onClose?: () => void;
  cleanupBackdrop?: () => void;
}

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function resolveTarget(target?: FocusTarget): HTMLElement | undefined {
  if (typeof target === 'function') return target() ?? undefined;
  return target;
}

function isVisible(element: HTMLElement | undefined): element is HTMLElement {
  if (!element || !element.isConnected) return false;
  if (element.closest('[hidden]')) return false;
  return element.getClientRects().length > 0;
}

function focusableWithin(element: HTMLElement): HTMLElement[] {
  return [...element.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (candidate) => isVisible(candidate),
  );
}

/**
 * Shared modal/menu lifecycle: visible topmost dialog, Escape, backdrop
 * activation, focus capture, Tab trap, and focus restoration.
 */
export class DialogController {
  private readonly open: OpenDialog[] = [];

  constructor(private readonly doc: Document = document) {
    doc.addEventListener('keydown', this.onKeydown, true);
  }

  isOpen(element: HTMLElement): boolean {
    return this.open.some((dialog) => dialog.element === element);
  }

  show(options: DialogOptions): void {
    if (this.isOpen(options.element)) return;
    const returnFocus =
      options.returnFocus ??
      (this.doc.activeElement instanceof HTMLElement
        ? this.doc.activeElement
        : undefined);
    const dialog: OpenDialog = {
      element: options.element,
      returnFocus,
      onClose: options.onClose,
    };

    if (options.dismissOnBackdrop) {
      const backdrop = options.backdrop ?? options.element;
      const onClick = (event: MouseEvent): void => {
        if (event.target === backdrop) {
          this.closeFromUi(dialog);
        }
      };
      backdrop.addEventListener('click', onClick);
      dialog.cleanupBackdrop = () =>
        backdrop.removeEventListener('click', onClick);
    }

    this.open.push(dialog);
    options.element.hidden = false;
    const initial =
      resolveTarget(options.initialFocus) ??
      focusableWithin(options.element)[0] ??
      options.element;
    initial.focus();
  }

  /** Programmatic close; does not invoke `onClose`. */
  close(element?: HTMLElement, restoreFocus = true): void {
    const dialog = this.find(element);
    if (!dialog) return;
    this.remove(dialog, restoreFocus);
  }

  closeAll(restoreFocus = true): void {
    while (this.open.length > 0) {
      const dialog = this.open[this.open.length - 1];
      this.remove(dialog, restoreFocus);
    }
  }

  dispose(): void {
    this.closeAll(false);
    this.doc.removeEventListener('keydown', this.onKeydown, true);
  }

  private find(element?: HTMLElement): OpenDialog | undefined {
    if (!element) return this.open[this.open.length - 1];
    return this.open.find((dialog) => dialog.element === element);
  }

  private closeFromUi(dialog: OpenDialog): void {
    if (!this.open.includes(dialog)) return;
    this.remove(dialog, true);
    dialog.onClose?.();
  }

  private remove(dialog: OpenDialog, restoreFocus: boolean): void {
    dialog.cleanupBackdrop?.();
    dialog.element.hidden = true;
    const index = this.open.indexOf(dialog);
    if (index >= 0) this.open.splice(index, 1);
    if (!restoreFocus) return;
    const target = resolveTarget(dialog.returnFocus);
    if (isVisible(target)) target.focus();
  }

  private readonly onKeydown = (event: KeyboardEvent): void => {
    const top = this.open[this.open.length - 1];
    if (!top) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.closeFromUi(top);
      return;
    }

    if (event.key !== 'Tab') return;
    const focusable = focusableWithin(top.element);
    if (focusable.length === 0) {
      event.preventDefault();
      top.element.focus();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = this.doc.activeElement;
    const inside = active instanceof Node && top.element.contains(active);

    if (event.shiftKey && (!inside || active === first)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (!inside || active === last)) {
      event.preventDefault();
      first.focus();
    }
  };
}
