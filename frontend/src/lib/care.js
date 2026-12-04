// Care rules (FR-03, FR-04).
// Due date = local date of the latest watering + whole-day interval.
// Before the first watering, the plant's creation date is used.

import { addDays, addMonths, diffDays, localDate, todayLocal } from './dates.js';

export const INTERVAL_MIN = 1;
export const INTERVAL_MAX = 365;

/** Returns an error key, or null when the interval is a valid positive whole number of days. */
export function validateInterval(value, { required = true, max = INTERVAL_MAX } = {}) {
  const raw = String(value ?? '').trim();
  if (!raw) return required ? 'validation.required' : null;
  if (!/^\d+$/.test(raw)) return 'validation.wholeDays';
  const n = Number(raw);
  if (n < INTERVAL_MIN || n > max) return 'validation.intervalRange';
  return null;
}

function baseDate(lastAt, createdAt) {
  return localDate(lastAt || createdAt);
}

export function wateringDue(plant) {
  return addDays(baseDate(plant.lastWateredAt, plant.createdAt), plant.wateringIntervalDays);
}

export function fertilizeDue(plant) {
  if (!plant.fertilizeEveryDays) return null;
  return addDays(baseDate(plant.lastFertilizedAt, plant.createdAt), plant.fertilizeEveryDays);
}

export function repotDue(plant) {
  if (!plant.repotEveryMonths) return null;
  return addMonths(baseDate(plant.lastRepottedAt, plant.createdAt), plant.repotEveryMonths);
}

/** { status: 'overdue' | 'today' | 'upcoming', days } where days = due - today */
export function dueStatus(due, today = todayLocal()) {
  const days = diffDays(today, due);
  return { status: days < 0 ? 'overdue' : days === 0 ? 'today' : 'upcoming', days };
}

/** Active plants with at least one task due today or overdue. */
export function dueTasks(plants, today = todayLocal()) {
  const tasks = [];
  plants.filter((p) => !p.archived).forEach((p) => {
    [['water', wateringDue(p)], ['fertilize', fertilizeDue(p)], ['repot', repotDue(p)]].forEach(([type, due]) => {
      if (!due) return;
      const s = dueStatus(due, today);
      if (s.status !== 'upcoming') tasks.push({ plant: p, type, due, ...s });
    });
  });
  const order = { water: 0, fertilize: 1, repot: 2 };
  return tasks.sort((a, b) => a.days - b.days || order[a.type] - order[b.type]);
}

/**
 * Projected calendar entries between start and end (inclusive).
 * Overdue tasks appear on today; later repeats assume the task is done today.
 */
export function projectCalendar(plants, start, end, today = todayLocal()) {
  const out = [];
  const push = (date, plant, type, overdue = false) => {
    if (date >= start && date <= end) out.push({ date, plant, type, overdue });
  };
  plants.filter((p) => !p.archived).forEach((p) => {
    // watering
    let d = wateringDue(p);
    if (d < today) {
      push(today, p, 'water', true);
      d = addDays(today, p.wateringIntervalDays);
    }
    let guard = 0;
    while (d <= end && guard++ < 400) {
      push(d, p, 'water');
      d = addDays(d, p.wateringIntervalDays);
    }
    // fertilizing
    let f = fertilizeDue(p);
    if (f) {
      if (f < today) {
        push(today, p, 'fertilize', true);
        f = addDays(today, p.fertilizeEveryDays);
      }
      guard = 0;
      while (f <= end && guard++ < 400) {
        push(f, p, 'fertilize');
        f = addDays(f, p.fertilizeEveryDays);
      }
    }
    // repotting
    let r = repotDue(p);
    if (r) {
      if (r < today) {
        push(today, p, 'repot', true);
        r = addMonths(today, p.repotEveryMonths);
      }
      guard = 0;
      while (r <= end && guard++ < 50) {
        push(r, p, 'repot');
        r = addMonths(r, p.repotEveryMonths);
      }
    }
  });
  return out;
}
