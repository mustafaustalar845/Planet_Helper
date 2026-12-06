// Time source for the whole app.
// In demo mode the demo panel can move the clock forward (e.g. +24 h) to test
// due dates and the 24-hour photo purge (NFR-05). The real backend ignores this.

const KEY = 'lg_demo_clock_offset';
let offsetMs = 0;
try {
  offsetMs = Number(localStorage.getItem(KEY)) || 0;
} catch {
  offsetMs = 0;
}

export const clock = {
  now: () => Date.now() + offsetMs,
  getOffset: () => offsetMs,
  setOffset(ms) {
    offsetMs = ms;
    try {
      localStorage.setItem(KEY, String(ms));
    } catch {
      /* storage unavailable: keep in memory */
    }
  },
};
