import {
  loadAgenda, saveAgenda, computeSlots, newAppointment, withLock, DATE_RE, TIME_RE,
} from '../_lib/agenda.js';

// POST /api/agenda/reservar  (público — reserva de turno por el paciente)
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const b = req.body || {};
  const fecha = b.fecha || '';
  const hora = b.hora || '';
  const nombre = typeof b.nombre === 'string' ? b.nombre.trim().slice(0, 100) : '';
  const telefono = typeof b.telefono === 'string' ? b.telefono.trim().slice(0, 30) : '';
  const email = typeof b.email === 'string' ? b.email.trim().slice(0, 120) : '';
  const notas = typeof b.notas === 'string' ? b.notas.trim().slice(0, 500) : '';
  const modalidad = b.modalidad === 'presencial' ? 'presencial' : 'online';

  if (!DATE_RE.test(fecha) || !TIME_RE.test(hora)) {
    return res.status(400).json({ error: 'Fecha u horario inválidos' });
  }
  if (!nombre) {
    return res.status(400).json({ error: 'El nombre es obligatorio' });
  }
  if (!telefono) {
    return res.status(400).json({ error: 'El teléfono es obligatorio' });
  }

  try {
    const result = await withLock(async () => {
      const data = await loadAgenda();

      // re-chequeo server-side: el slot tiene que seguir disponible
      const slot = computeSlots(data, fecha).find(s => s.hora === hora);
      if (!slot) {
        return { status: 409, body: { error: 'Ese horario ya no está disponible. Elegí otro.' } };
      }
      // la modalidad pedida tiene que estar permitida en esa franja
      if (slot.modalidad !== 'ambas' && slot.modalidad !== modalidad) {
        return { status: 400, body: { error: `Ese horario es solo ${slot.modalidad}.` } };
      }

      const turno = newAppointment({
        fecha, hora,
        duracion: data.settings.slotMinutes,
        nombre, telefono, email, notas, modalidad,
        origen: 'paciente',
      });
      data.appointments.push(turno);
      await saveAgenda(data);
      return { status: 201, body: { turno } };
    });

    res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Error booking:', err);
    res.status(500).json({ error: 'No se pudo reservar el turno' });
  }
}
