// Frost / heat advisory rules (FR-05, FR-06, NFR-03).
// Thresholds are the provisional demo values from requirements.md.

export const FROST_MAX_C = 0;    // frost when a sample is <= 0 °C
export const HEAT_MIN_C = 35;    // heat when a sample is >= 35 °C
export const WINDOW_MS = 24 * 3600 * 1000;
export const MAX_AGE_MS = 3 * 3600 * 1000;
export const SAMPLE_STEP_MS = 3 * 3600 * 1000;

/**
 * Decide what the advisory area shows.
 * forecast = { fetchedAt, samples: [{ at, tempC }] } or null
 * returns { state, reason?, advisories }
 *   state: 'no_city' | 'no_outdoor' | 'unavailable' | 'ok'
 */
export function evaluateForecast({ forecast, now, hasCity, hasActiveOutdoor }) {
  if (!hasCity) return { state: 'no_city', advisories: [] };
  if (!hasActiveOutdoor) return { state: 'no_outdoor', advisories: [] };
  if (!forecast) return { state: 'unavailable', reason: 'missing', advisories: [] };
  if (now - forecast.fetchedAt > MAX_AGE_MS) return { state: 'unavailable', reason: 'stale', advisories: [] };

  const end = now + WINDOW_MS;
  const inWindow = forecast.samples.filter((s) => s.at >= now - SAMPLE_STEP_MS && s.at <= end).sort((a, b) => a.at - b.at);
  // Samples must cover the whole next 24 hours (no gap longer than one step).
  const covers = inWindow.length > 0
    && inWindow[0].at <= now + SAMPLE_STEP_MS
    && inWindow[inWindow.length - 1].at >= end - SAMPLE_STEP_MS
    && inWindow.every((s, i) => i === 0 || s.at - inWindow[i - 1].at <= SAMPLE_STEP_MS);
  if (!covers) return { state: 'unavailable', reason: 'gap', advisories: [] };

  const advisories = [];
  const frost = inWindow.filter((s) => s.tempC <= FROST_MAX_C);
  if (frost.length) {
    const coldest = Math.min(...frost.map((s) => s.tempC));
    advisories.push({ type: 'frost', at: frost[0].at, tempC: coldest });
  }
  const heat = inWindow.filter((s) => s.tempC >= HEAT_MIN_C);
  if (heat.length) {
    const hottest = Math.max(...heat.map((s) => s.tempC));
    advisories.push({ type: 'heat', at: heat[0].at, tempC: hottest });
  }
  return { state: 'ok', advisories, windowStart: now, windowEnd: end };
}
