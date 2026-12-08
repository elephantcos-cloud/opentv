// Builds slim JSON files from the public iptv-org API into site/data/.
import { mkdir, writeFile } from 'node:fs/promises';
const API = 'https://iptv-org.github.io/api/';
const get = async n => { const r = await fetch(`${API}${n}.json`); if (!r.ok) throw new Error(`${n}: ${r.status}`); return r.json(); };
const [countries, channels, streams, logos] = await Promise.all([...['countries', 'channels', 'streams'].map(get), get('logos').catch(() => [])]);

// pick the best logo per channel (newer API keeps logos in logos.json)
const logoOf = {};
for (const x of logos) {
  if (!x.channel || !x.url?.startsWith('https://')) continue;
  const score = (x.in_use ? 1e6 : 0) + (x.feed ? 0 : 1e5) + Math.min(x.width || 0, 512);
  if (!logoOf[x.channel] || score > logoOf[x.channel].score) logoOf[x.channel] = { url: x.url, score };
}

const byChannel = {};
for (const s of streams) {
  // browser-playable only: HTTPS, no custom headers required
  if (!s.channel || !s.url?.startsWith('https://') || s.user_agent || s.referrer || s.http_referrer) continue;
  (byChannel[s.channel] ??= []).push({ u: s.url, q: s.quality || '' });
}
const byCountry = {}, searchIdx = [];
for (const c of channels) {
  if (c.is_nsfw || c.closed || !byChannel[c.id]) continue;
  (byCountry[c.country] ??= []).push({ id: c.id, n: c.name, l: logoOf[c.id]?.url || c.logo || '', s: byChannel[c.id] });
  searchIdx.push([c.name, c.country, c.id]);
}
await mkdir('site/data', { recursive: true });
const index = [];
for (const co of countries) {
  const list = byCountry[co.code]; if (!list) continue;
  list.sort((a, b) => a.n.localeCompare(b.n));
  index.push({ code: co.code, name: co.name, flag: co.flag, count: list.length });
  await writeFile(`site/data/${co.code}.json`, JSON.stringify(list));
}
index.sort((a, b) => a.name.localeCompare(b.name));
await writeFile('site/data/countries.json', JSON.stringify(index));
await writeFile('site/data/search.json', JSON.stringify(searchIdx));
console.log(`${index.length} countries, ${searchIdx.length} channels`);
