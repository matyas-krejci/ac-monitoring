// Vercel serverless funkce: denní seznam codeshare letů na letišti PRG (AeroDataBox).
// Vrací mapu "obchodní číslo letu" -> IATA kód provozovatele. Výsledek se cachuje na den
// (nové datum = nový seznam, tj. po půlnoci se seznam automaticky obnoví).
const HOST = 'aerodatabox.p.rapidapi.com';
const ICAO = { KLM: 'KL', AFR: 'AF', TVS: 'QS', CSA: 'OK' };
function norm(fn) {
  fn = String(fn || '').toUpperCase().replace(/\s+/g, '');
  let m = fn.match(/^([A-Z]{3})(\d+)([A-Z]?)$/);
  if (m && ICAO[m[1]]) return ICAO[m[1]] + parseInt(m[2], 10) + m[3];
  m = fn.match(/^([A-Z0-9]{2})(\d+)([A-Z]?)$/);
  return m ? m[1] + parseInt(m[2], 10) + m[3] : fn;
}
module.exports = async (req, res) => {
  const key = process.env.AERODATABOX_KEY;
  if (!key) return res.status(500).json({ error: 'Chybí API klíč AERODATABOX_KEY ve Vercelu' });
  const { date } = req.query || {};
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'Neplatné datum' });
  const get = async (from, to) => {
    const url = `https://${HOST}/flights/airports/iata/PRG/${date}T${from}/${date}T${to}?withLeg=false&direction=Both&withCancelled=true&withCodeshared=true&withCargo=false&withPrivate=false&withLocation=false`;
    const r = await fetch(url, { headers: { 'X-RapidAPI-Key': key, 'X-RapidAPI-Host': HOST } });
    if (r.status === 204) return {};
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  };
  try {
    const parts = await Promise.all([get('00:00', '11:59'), get('12:00', '23:59')]);
    const groups = {};
    for (const part of parts) for (const dir of ['arrivals', 'departures']) for (const f of (part[dir] || [])) {
      const mv = f.movement || {}, ap = mv.airport || {}, t = (mv.scheduledTime || {}).utc || '';
      const k = dir + '|' + t + '|' + (ap.iata || ap.icao || '');
      (groups[k] = groups[k] || []).push(f);
    }
    const map = {};
    for (const items of Object.values(groups)) {
      const op = items.find(i => i.codeshareStatus === 'IsOperator') || (items.length === 1 ? items[0] : null);
      if (!op) continue;
      const opCode = (op.airline && op.airline.iata) || norm(op.number).slice(0, 2);
      for (const i of items) map[norm(i.number)] = opCode;
    }
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=3600');
    return res.status(200).json({ date, count: Object.keys(map).length, map });
  } catch (e) {
    return res.status(502).json({ error: 'Codeshare seznam se nepodařilo načíst (' + e.message + ')' });
  }
};
