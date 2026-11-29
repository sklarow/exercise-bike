import type {
  AppStorage,
  ThemePreference,
} from '../../../src/ports/storage';

/**
 * Persisted theme preference and document/meta synchronization. Initial theme
 * is also stamped by the prepaint script; this controller owns runtime changes.
 */
export class ThemeController {
  private readonly media: MediaQueryList;
  private readonly onSystemChange = (): void => {
    if (this.storage.loadTheme()) return;
    this.apply(this.systemTheme());
  };

  constructor(
    private readonly storage: AppStorage,
    private readonly root: HTMLElement = document.documentElement,
    private readonly meta: HTMLMetaElement | null = document.querySelector(
      'meta[name="theme-color"]',
    ),
  ) {
    this.media = window.matchMedia('(prefers-color-scheme: dark)');
  }

  init(): void {
    this.apply(this.storage.loadTheme() ?? this.systemTheme());
    this.media.addEventListener('change', this.onSystemChange);
  }

  effective(): ThemePreference {
    const stamped = this.root.dataset.theme;
    if (stamped === 'light' || stamped === 'dark') return stamped;
    return this.systemTheme();
  }

  toggle(): ThemePreference {
    const next = this.effective() === 'dark' ? 'light' : 'dark';
    this.storage.saveTheme(next);
    this.apply(next);
    return next;
  }

  dispose(): void {
    this.media.removeEventListener('change', this.onSystemChange);
  }

  private systemTheme(): ThemePreference {
    return this.media.matches ? 'dark' : 'light';
  }

  private apply(theme: ThemePreference): void {
    this.root.dataset.theme = theme;
    this.updateMeta();
  }

  private updateMeta(): void {
    if (!this.meta) return;
    const color = getComputedStyle(this.root)
      .getPropertyValue('--plane')
      .trim();
    if (color) this.meta.content = color;
  }
}
