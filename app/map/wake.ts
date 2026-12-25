/** Wakes live windows one after another, best first. Only one window loads at a time; the next starts a short moment after the last one is up,
 *  so the page never takes one block of work. A window that is slow to load is given up on after `limit` ms and the queue moves on. */
export type Job = { id: string; prio: number; run: (done: () => void) => void };

export class Waker {
  private jobs = new Map<string, Job>();
  private busy = false;
  private timer = 0;
  constructor(private gap = 60, private limit = 1400, private quiet = 300) {}

  want(job: Job) { this.jobs.set(job.id, job); this.pump(); }
  drop(id: string) { this.jobs.delete(id); }
  stop() { this.jobs.clear(); window.clearTimeout(this.timer); this.busy = false; }

  private pump() {
    if (this.busy) return;
    let next: Job | undefined;
    for (const j of this.jobs.values()) if (!next || j.prio < next.prio) next = j;
    if (!next) return;
    this.jobs.delete(next.id);
    this.busy = true;
    let over = false;
    const giveUp = window.setTimeout(() => done(), this.limit);
    const done = () => {
      if (over) return;
      over = true;
      window.clearTimeout(giveUp);
      // The next one waits for a short gap, then for the page to be idle (the part that just woke may still be starting up), but never longer than `quiet` ms.
      this.timer = window.setTimeout(() => {
        const go = () => { this.busy = false; this.pump(); };
        if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout: this.quiet }); else go();
      }, this.gap);
    };
    next.run(done);
  }
}
