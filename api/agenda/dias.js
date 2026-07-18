import { loadAgenda, daysWithSlots, nowAR, addDays, DATE_RE } from '../_lib/agenda.js';

// GET /api/agenda/dias?from=YYYY-MM-DD&to=YYYY-MM-DD  (público)
// Devuelve cuántos horarios libres hay por fecha (para pintar el calendario).
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { date: hoy } = nowAR();
  const from = DATE_RE.test(req.query.from || '') ? req.query.from : hoy;
  const to = DATE_RE.test(req.query.to || '') ? req.query.to : addDays(from, 34);

  try {
    const data = await loadAgenda();
    res.status(200).json({
      hoy,
      maxDate: addDays(hoy, data.settings.bookingWindowDays),
      dias: daysWithSlots(data, from, to),
    });
  } catch (err) {
    console.error('Error computing days:', err);
    res.status(500).json({ error: 'No se pudo cargar el calendario' });
  }
}
