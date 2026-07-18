import { loadAgenda, computeSlots, nowAR, DATE_RE } from '../_lib/agenda.js';

// GET /api/agenda/slots?date=YYYY-MM-DD  (público)
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const date = req.query.date || '';
  if (!DATE_RE.test(date)) {
    return res.status(400).json({ error: 'Parámetro date inválido (YYYY-MM-DD)' });
  }

  try {
    const data = await loadAgenda();
    const slots = computeSlots(data, date);
    res.status(200).json({
      date,
      hoy: nowAR().date,
      slotMinutes: data.settings.slotMinutes,
      slots,
    });
  } catch (err) {
    console.error('Error computing slots:', err);
    res.status(500).json({ error: 'No se pudieron cargar los horarios' });
  }
}
