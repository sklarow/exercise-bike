/** Set text and shrink the placeholder so a missing metric isn't a giant bar. */
export function setValue(element: HTMLElement, text: string): void {
  element.textContent = text;
  element.classList.toggle('placeholder', text === '—');
}
