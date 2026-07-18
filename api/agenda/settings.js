import { authenticate } from '../_lib/auth.js';
import { loadAgenda, saveAgenda, sanitizeSettings, withLock } from '../_lib/agenda.js';

// GET/PUT /api/agenda/settings  (panel — disponibilidad de la profesional)
export default async function handler(req, res) {
  const user = await authenticate(req);
  if (!user) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  if (req.method === 'GET') {
    try {
      const data = await loadAgenda();
      return res.status(200).json({ settings: data.settings });
    } catch (err) {
      console.error('Error loading settings:', err);
      return res.status(500).json({ error: 'No se pudo cargar la disponibilidad' });
    }
  }

  if (req.method === 'PUT') {
    try {
      const settings = sanitizeSettings(req.body || {});
      await withLock(async () => {
        const data = await loadAgenda();
        data.settings = settings;
        await saveAgenda(data);
      });
      return res.status(200).json({ settings });
    } catch (err) {
      console.error('Error saving settings:', err);
      return res.status(500).json({ error: 'No se pudo guardar la disponibilidad' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
