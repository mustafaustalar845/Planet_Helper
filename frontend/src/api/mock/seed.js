// Demo fixtures: two plant owners and one provisioned expert (requirements.md, NFR-01).
// Leaf photos are drawn here with a canvas, so no participant images are used (NFR-05).

import { clock } from '../../lib/clock';
import { shortId } from '../../lib/id';
import { putImage } from './store';
import { hashPassword } from './crypto';

export const DEMO_PASSWORD = 'leafguard-demo-2026'; // 19 characters, meets the 15-character rule

export const DEMO_ACCOUNTS = [
  { email: 'demo1@leafguard.test', role: 'owner', labelKey: 'demo.owner1' },
  { email: 'demo2@leafguard.test', role: 'owner', labelKey: 'demo.owner2' },
  { email: 'uzman@leafguard.test', role: 'expert', labelKey: 'demo.expert' },
];

function drawLeaf({ hue = 120, spots = 0, size = 640 }) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#eef2e6';
  g.fillRect(0, 0, size, size);
  g.save();
  g.translate(size / 2, size / 2);
  g.rotate(-0.5);
  g.beginPath();
  g.moveTo(0, -size * 0.42);
  g.bezierCurveTo(size * 0.34, -size * 0.25, size * 0.3, size * 0.25, 0, size * 0.42);
  g.bezierCurveTo(-size * 0.3, size * 0.25, -size * 0.34, -size * 0.25, 0, -size * 0.42);
  g.fillStyle = `hsl(${hue} 55% 38%)`;
  g.fill();
  g.strokeStyle = `hsl(${hue} 45% 62%)`;
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(0, -size * 0.4);
  g.lineTo(0, size * 0.4);
  g.stroke();
  g.lineWidth = 3;
  for (let i = -3; i <= 3; i++) {
    const y = i * size * 0.09;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(size * 0.2, y - size * 0.07);
    g.moveTo(0, y);
    g.lineTo(-size * 0.2, y - size * 0.07);
    g.stroke();
  }
  let seed = hue * 7 + spots;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  for (let i = 0; i < spots; i++) {
    g.beginPath();
    g.arc((rnd() - 0.5) * size * 0.36, (rnd() - 0.5) * size * 0.6, 6 + rnd() * 14, 0, Math.PI * 2);
    g.fillStyle = 'rgba(120, 82, 40, 0.75)';
    g.fill();
  }
  g.restore();
  return c.toDataURL('image/jpeg', 0.82);
}

function storeFixture(opts) {
  const id = shortId('img');
  try {
    putImage(id, drawLeaf(opts));
  } catch {
    return null;
  }
  return id;
}

export async function buildSeed() {
  const now = clock.now();
  const H = 3600000;
  const D = 24 * H;
  const salt = () => shortId('s');

  const mkUser = async (id, email, role, displayName, cityId) => {
    const s = salt();
    return { id, email, role, displayName, cityId, salt: s, passwordHash: await hashPassword(DEMO_PASSWORD, s), createdAt: now - 60 * D };
  };

  const users = [
    await mkUser('u_ayse', 'demo1@leafguard.test', 'owner', 'Ayşe D.', 'istanbul'),
    await mkUser('u_mert', 'demo2@leafguard.test', 'owner', 'Mert K.', 'istanbul'),
    await mkUser('u_elif', 'uzman@leafguard.test', 'expert', 'Dr. Elif Y.', null),
  ];

  const plant = (id, ownerId, name, speciesId, location, interval, source, createdDaysAgo, extra = {}) => ({
    id, ownerId, name, speciesId, location,
    wateringIntervalDays: interval, intervalSource: source,
    fertilizeEveryDays: null, repotEveryMonths: null,
    note: '', photoId: null, archived: false,
    createdAt: now - createdDaysAgo * D, updatedAt: now - createdDaysAgo * D,
    lastWateredAt: null, lastFertilizedAt: null, lastRepottedAt: null,
    ...extra,
  });

  const plants = [
    plant('p_basil', 'u_ayse', 'Balkon fesleğeni', 'basil', 'outdoor', 2, 'suggested', 30, { lastWateredAt: now - 3 * D, note: 'Güney cephesi, öğleden sonra güneş alıyor.' }),
    plant('p_tomato', 'u_ayse', 'Cherry domates', 'tomato', 'outdoor', 2, 'manual', 40, { lastWateredAt: now - 2 * D, fertilizeEveryDays: 14, lastFertilizedAt: now - 15 * D }),
    plant('p_monstera', 'u_ayse', 'Salon monsterası', 'monstera', 'indoor', 7, 'suggested', 90, { lastWateredAt: now - 2 * D, repotEveryMonths: 12, lastRepottedAt: now - 300 * D }),
    plant('p_succulent', 'u_ayse', 'Adını bilmediğim sukulent', 'unknown', 'indoor', 10, 'manual', 5),
    plant('p_pepper', 'u_ayse', 'Eski biber', 'pepper', 'outdoor', 3, 'suggested', 120, { archived: true, lastWateredAt: now - 50 * D }),
    plant('p_lavender', 'u_mert', 'Lavanta saksısı', 'lavender', 'outdoor', 7, 'suggested', 20, { lastWateredAt: now - 1 * D }),
    plant('p_aloe', 'u_mert', 'Aloe', 'aloe', 'indoor', 14, 'suggested', 20, { lastWateredAt: now - 6 * D }),
  ];

  const careEvents = [];
  plants.forEach((p) => {
    if (p.lastWateredAt) careEvents.push({ id: shortId('ev'), plantId: p.id, ownerId: p.ownerId, type: 'water', at: p.lastWateredAt });
    if (p.lastWateredAt) careEvents.push({ id: shortId('ev'), plantId: p.id, ownerId: p.ownerId, type: 'water', at: p.lastWateredAt - p.wateringIntervalDays * D });
    if (p.lastFertilizedAt) careEvents.push({ id: shortId('ev'), plantId: p.id, ownerId: p.ownerId, type: 'fertilize', at: p.lastFertilizedAt });
    if (p.lastRepottedAt) careEvents.push({ id: shortId('ev'), plantId: p.id, ownerId: p.ownerId, type: 'repot', at: p.lastRepottedAt });
  });

  const outcome = (rule, code, at) => ({ rule, code, at, modelVersion: null, label: null, simulated: false });
  const photo = (opts, at) => ({ id: storeFixture(opts), at, width: 640, height: 640 });

  const cases = [
    {
      id: 'c_tomato', ownerId: 'u_ayse', plantId: 'p_tomato', plantName: 'Cherry domates', speciesId: 'tomato', location: 'outdoor',
      createdAt: now - 4 * D, photos: [photo({ hue: 95, spots: 14 }, now - 4 * D)], outcome: outcome('D4', 'unavailable', now - 4 * D),
      review: {
        status: 'reviewed',
        history: [
          { type: 'requested', at: now - 4 * D + H, note: 'Alt yapraklarda kahverengi lekeler var.' },
          { type: 'response', at: now - 3 * D, by: 'Dr. Elif Y.', text: 'Fotoğrafta alt yapraklarda halkalı kahverengi lekeler görülüyor; erken yanıklık (Alternaria) olabilir. Lekeli yaprakları kesin, toprağa yakın sulayın ve yaprakları ıslatmayın. Bir hafta içinde yayılırsa bir ziraat mühendisine danışın.' },
        ],
      },
    },
    {
      id: 'c_basil', ownerId: 'u_ayse', plantId: 'p_basil', plantName: 'Balkon fesleğeni', speciesId: 'basil', location: 'outdoor',
      createdAt: now - 1 * D, photos: [photo({ hue: 110, spots: 6 }, now - 1 * D)], outcome: outcome('D3', 'unsupported', now - 1 * D),
      review: { status: 'requested', history: [{ type: 'requested', at: now - 20 * H, note: 'Yapraklarda beyaz bir tabaka oluştu.' }] },
    },
    {
      id: 'c_pepper', ownerId: 'u_ayse', plantId: 'p_pepper', plantName: 'Eski biber', speciesId: 'pepper', location: 'outdoor',
      createdAt: now - 55 * D, photos: [photo({ hue: 70, spots: 3, size: 200 }, now - 55 * D)], outcome: outcome('D2', 'retake', now - 55 * D),
      review: { status: 'not_requested', history: [] },
    },
    {
      id: 'c_lavender', ownerId: 'u_mert', plantId: 'p_lavender', plantName: 'Lavanta saksısı', speciesId: 'lavender', location: 'outdoor',
      createdAt: now - 6 * H, photos: [photo({ hue: 130, spots: 9 }, now - 6 * H)], outcome: outcome('D3', 'unsupported', now - 6 * H),
      review: { status: 'requested', history: [{ type: 'requested', at: now - 5 * H, note: 'Uçları kurumaya başladı.' }] },
    },
    {
      id: 'c_aloe_private', ownerId: 'u_mert', plantId: 'p_aloe', plantName: 'Aloe', speciesId: 'aloe', location: 'indoor',
      createdAt: now - 2 * D, photos: [photo({ hue: 140, spots: 2 }, now - 2 * D)], outcome: outcome('D3', 'unsupported', now - 2 * D),
      review: { status: 'not_requested', history: [] }, // not shared: must never appear in the expert queue
    },
  ];

  const listings = [
    { id: 'l_lavender', ownerId: 'u_mert', title: 'Lavanta fideleri (3 adet)', speciesText: 'Lavanta', kind: 'seedling', quantity: 3, description: 'Çelikten köklendirdim, küçük saksılarda.', cityId: 'istanbul', photoId: storeFixture({ hue: 130, spots: 0, size: 480 }), status: 'open', createdAt: now - 2 * D },
    { id: 'l_tomato_ank', ownerId: 'u_mert', title: 'Domates tohumu (yaklaşık 30)', speciesText: 'Domates', kind: 'seed', quantity: 30, description: 'Geçen yazdan kalan, kendi kuruttuğum tohumlar.', cityId: 'ankara', photoId: null, status: 'open', createdAt: now - 5 * D },
    { id: 'l_aloe', ownerId: 'u_ayse', title: 'Aloe yavruları', speciesText: 'Aloe vera', kind: 'seedling', quantity: 2, description: 'Ana bitkiden ayırdım, köklü.', cityId: 'istanbul', photoId: null, status: 'open', createdAt: now - 1 * D },
  ];

  const requests = [
    { id: 'r_1', listingId: 'l_aloe', requesterId: 'u_mert', status: 'pending', createdAt: now - 20 * H },
  ];
  const messages = [
    { id: shortId('m'), requestId: 'r_1', senderId: 'u_mert', text: 'Merhaba, bir yavruyu alabilir miyim? Karşılığında lavanta fidesi verebilirim.', at: now - 20 * H },
    { id: shortId('m'), requestId: 'r_1', senderId: 'u_ayse', text: 'Olur, hafta sonu Kadıköy iskelesinde buluşabiliriz.', at: now - 18 * H },
  ];

  return {
    version: 2,
    users, sessions: {}, loginAttempts: {}, resetTokens: {},
    plants, careEvents, cases, purgeQueue: [],
    listings, requests, messages, reports: [], blocks: [],
    weatherCache: {}, idem: {},
  };
}
