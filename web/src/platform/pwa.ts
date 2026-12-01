/**
 * Browser PWA/platform adapter: install prompt, standalone detection, Chrome
 * intent fallback, wake lock, and service-worker registration/update state.
 */
import { APP_CONFIG } from '../config/app.config';
import { PWA_CONFIG } from '../config/pwa.config';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/** Build the Android Chrome intent URL for an already-open page. */
export function androidIntentUrl(
  href: string,
  chromePackage: string,
): string {
  const target = new URL(href);
  target.search = '';
  target.hash = '';
  const scheme = target.protocol.replace(':', '');
  return `intent://${target.host}${target.pathname}#Intent;scheme=${scheme};package=${chromePackage};S.browser_fallback_url=${encodeURIComponent(target.href)};end`;
}

export class PwaPlatform {
  private installPrompt?: BeforeInstallPromptEvent;
  private readonly installListeners = new Set<(available: boolean) => void>();
  private readonly updateListeners = new Set<() => void>();
  private wakeLock?: WakeLockSentinel;

  private readonly onBeforeInstall = (event: Event): void => {
    event.preventDefault();
    this.installPrompt = event as BeforeInstallPromptEvent;
    this.notifyInstall(true);
  };

  private readonly onInstalled = (): void => {
    this.installPrompt = undefined;
    this.notifyInstall(false);
  };

  constructor(
    private readonly win: Window = window,
    private readonly nav: Navigator = navigator,
  ) {}

  init(): void {
    this.win.addEventListener('beforeinstallprompt', this.onBeforeInstall);
    this.win.addEventListener('appinstalled', this.onInstalled);
  }

  dispose(): void {
    this.win.removeEventListener('beforeinstallprompt', this.onBeforeInstall);
    this.win.removeEventListener('appinstalled', this.onInstalled);
    void this.releaseWakeLock();
  }

  installAvailable(): boolean {
    return this.installPrompt !== undefined;
  }

  onInstallChange(listener: (available: boolean) => void): () => void {
    this.installListeners.add(listener);
    return () => {
      this.installListeners.delete(listener);
    };
  }

  /** Prompt the browser install UI; false when it is unavailable/declined. */
  async promptInstall(): Promise<boolean> {
    const prompt = this.installPrompt;
    if (!prompt) return false;
    // A deferred prompt is single-use; keep the button visible so the user can
    // open the install help after dismissing the browser UI.
    this.installPrompt = undefined;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      return choice.outcome === 'accepted';
    } catch {
      return false;
    }
  }

  isStandalone(): boolean {
    return (
      this.win.matchMedia('(display-mode: standalone)').matches ||
      this.win.matchMedia('(display-mode: fullscreen)').matches ||
      (this.nav as Navigator & { standalone?: boolean }).standalone === true
    );
  }

  /** Android Chrome intent URL, or undefined on other platforms. */
  androidIntentUrl(href: string): string | undefined {
    if (!/Android/i.test(this.nav.userAgent)) return undefined;
    return androidIntentUrl(href, APP_CONFIG.androidChromePackage);
  }

  get wakeLockActive(): boolean {
    return this.wakeLock !== undefined;
  }

  async acquireWakeLock(): Promise<void> {
    if (this.wakeLock || !('wakeLock' in this.nav)) return;
    try {
      const lock = await this.nav.wakeLock.request(APP_CONFIG.wakeLockType);
      this.wakeLock = lock;
      lock.addEventListener('release', () => {
        if (this.wakeLock === lock) this.wakeLock = undefined;
      });
    } catch {
      this.wakeLock = undefined;
    }
  }

  async releaseWakeLock(): Promise<void> {
    const lock = this.wakeLock;
    this.wakeLock = undefined;
    await lock?.release().catch(() => undefined);
  }

  onUpdateReady(listener: () => void): () => void {
    this.updateListeners.add(listener);
    return () => {
      this.updateListeners.delete(listener);
    };
  }

  /** Register the generated service worker; errors are logged, not thrown. */
  async registerServiceWorker(baseUrl: string): Promise<void> {
    if (!('serviceWorker' in this.nav)) return;
    try {
      const registration = await this.nav.serviceWorker.register(
        `${baseUrl}${PWA_CONFIG.serviceWorkerPath}`,
      );
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (
            worker.state === 'installed' &&
            this.nav.serviceWorker.controller
          ) {
            this.notifyUpdate();
          }
        });
      });
    } catch (error) {
      console.warn('Service worker registration failed', error);
    }
  }

  private notifyInstall(available: boolean): void {
    for (const listener of this.installListeners) listener(available);
  }

  private notifyUpdate(): void {
    for (const listener of this.updateListeners) listener();
  }
}
