// Vercel serverless funkce: dohledání letu / letadla přes AeroDataBox (RapidAPI).
// API klíč se nastavuje ve Vercelu: Settings → Environment Variables → AERODATABOX_KEY
module.exports = async (req, res) => {
  const key = process.env.AERODATABOX_KEY;
  if (!key) return res.status(500).json({ error: 'Chybí API klíč AERODATABOX_KEY ve Vercelu' });
  const { type, q, date } = req.query || {};
  if (!q || !/^[A-Za-z0-9-]{2,10}$/.test(q)) return res.status(400).json({ error: 'Neplatné číslo letu / imatrikulace' });
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'Neplatné datum' });
  const by = type === 'reg' ? 'reg' : 'number';
  const url = `https://aerodatabox.p.rapidapi.com/flights/${by}/${encodeURIComponent(q.toUpperCase())}${date ? '/' + date : ''}?withAircraftImage=false&withLocation=false`;
  try {
    const r = await fetch(url, { headers: { 'X-RapidAPI-Key': key, 'X-RapidAPI-Host': 'aerodatabox.p.rapidapi.com' } });
    if (r.status === 204 || r.status === 404) return res.status(200).json([]);
    if (!r.ok) return res.status(r.status).json({ error: r.status === 429 ? 'Vyčerpán měsíční limit dotazů' : 'Chyba služby (' + r.status + ')' });
    res.setHeader('Cache-Control', 's-maxage=120');
    return res.status(200).json(await r.json());
  } catch (e) {
    return res.status(502).json({ error: 'Služba nedostupná' });
  }
};
