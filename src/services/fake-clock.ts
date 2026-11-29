import type { Cancelable, Clock } from '../ports/clock';

interface ScheduledTask {
  intervalMs: number;
  nextAt: number;
  callback: () => void;
}

/**
 * Deterministic Clock for service tests. Advancing time runs each due interval
 * tick in order so tick-based state machines behave like the browser.
 */
export class FakeClock implements Clock {
  private current = 0;
  private readonly tasks = new Set<ScheduledTask>();

  now(): number {
    return this.current;
  }

  every(intervalMs: number, callback: () => void): Cancelable {
    if (!(intervalMs > 0)) throw new Error('intervalMs must be positive');
    const task: ScheduledTask = {
      intervalMs,
      nextAt: this.current + intervalMs,
      callback,
    };
    this.tasks.add(task);
    return {
      cancel: () => {
        this.tasks.delete(task);
      },
    };
  }

  advance(ms: number): void {
    if (!(ms >= 0)) return;
    const end = this.current + ms;
    for (;;) {
      const due = [...this.tasks]
        .filter((task) => task.nextAt <= end)
        .sort((a, b) => a.nextAt - b.nextAt)[0];
      if (!due) break;
      this.current = due.nextAt;
      due.nextAt += due.intervalMs;
      due.callback();
    }
    this.current = end;
  }
}
