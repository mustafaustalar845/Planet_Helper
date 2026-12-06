// City-level locations only (FR-05). No device location is ever requested.
export const CITIES = [
  { id: 'adana', name: 'Adana', lat: 37.0, lon: 35.32 },
  { id: 'ankara', name: 'Ankara', lat: 39.93, lon: 32.86 },
  { id: 'antalya', name: 'Antalya', lat: 36.9, lon: 30.7 },
  { id: 'bursa', name: 'Bursa', lat: 40.19, lon: 29.06 },
  { id: 'diyarbakir', name: 'Diyarbakır', lat: 37.91, lon: 40.24 },
  { id: 'erzurum', name: 'Erzurum', lat: 39.9, lon: 41.27 },
  { id: 'eskisehir', name: 'Eskişehir', lat: 39.78, lon: 30.52 },
  { id: 'gaziantep', name: 'Gaziantep', lat: 37.07, lon: 37.38 },
  { id: 'istanbul', name: 'İstanbul', lat: 41.01, lon: 28.98 },
  { id: 'izmir', name: 'İzmir', lat: 38.42, lon: 27.14 },
  { id: 'kayseri', name: 'Kayseri', lat: 38.73, lon: 35.49 },
  { id: 'konya', name: 'Konya', lat: 37.87, lon: 32.48 },
  { id: 'mersin', name: 'Mersin', lat: 36.8, lon: 34.63 },
  { id: 'samsun', name: 'Samsun', lat: 41.29, lon: 36.33 },
  { id: 'trabzon', name: 'Trabzon', lat: 41.0, lon: 39.72 },
];

export const cityById = (id) => CITIES.find((c) => c.id === id) || null;
