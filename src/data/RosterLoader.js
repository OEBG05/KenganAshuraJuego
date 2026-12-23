import { normalizeFighterData } from './FighterSchema.js';

export async function loadRoster(manifestUrl = './roster/index.json') {
  const response = await fetch(manifestUrl, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`No se pudo cargar el manifiesto del roster (${response.status} ${response.statusText})`);
  }

  const manifest = await response.json();
  const files = Array.isArray(manifest?.fighters) ? manifest.fighters : [];

  const results = await Promise.allSettled(
    files.map(async (fileName) => {
      const fighterUrl = new URL(`./${fileName}`, new URL(manifestUrl, window.location.href)).href;
      const res = await fetch(fighterUrl, { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`${fileName}: HTTP ${res.status}`);
      }
      const rawJson = await res.json();
      return normalizeFighterData(rawJson, fileName);
    })
  );

  const fighters = [];
  const errors = [];

  for (let i = 0; i < results.length; i += 1) {
    const result = results[i];
    if (result.status === 'fulfilled') {
      fighters.push(result.value);
    } else {
      errors.push(`${files[i]}: ${result.reason?.message || result.reason}`);
    }
  }

  return { fighters, errors };
}
