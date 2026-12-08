import flowHtml from './flow.html?raw';
import overlaysHtml from './overlays.html?raw';
import shellHtml from './shell.html?raw';
import simulationHtml from './simulation.html?raw';
import viewsHtml from './views.html?raw';

/** Mount the app markup into the minimal document shell before element lookup. */
export function mountTemplates(root: HTMLElement): void {
  root.innerHTML = `${shellHtml}\n${viewsHtml}\n${flowHtml}\n${overlaysHtml}\n${simulationHtml}`;
}
