import { authenticate } from '../_lib/auth.js';
import {
  loadAgenda, saveAgenda, newAppointment, overlapsExisting, withLock,
  DATE_RE, TIME_RE, MODALIDADES,
} from '../_lib/agenda.js';

// Panel de la profesional:
//   GET    /api/agenda/turnos?from&to   → turnos en el rango
//   POST   /api/agenda/turnos           → agendar turno manualmente
//   DELETE /api/agenda/turnos?id=...    → cancelar turno
export default async function handler(req, res) {
  const user = await authenticate(req);
  if (!user) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  if (req.method === 'GET') {
    const from = DATE_RE.test(req.query.from || '') ? req.query.from : '0000-00-00';
    const to = DATE_RE.test(req.query.to || '') ? req.query.to : '9999-99-99';
    try {
      const data = await loadAgenda();
      const turnos = data.appointments
        .filter(a => a.fecha >= from && a.fecha <= to)
        .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
      return res.status(200).json({ turnos });
    } catch (err) {
      console.error('Error listing turnos:', err);
      return res.status(500).json({ error: 'No se pudieron cargar los turnos' });
    }
  }

  if (req.method === 'POST') {
    const b = req.body || {};
    const fecha = b.fecha || '';
    const hora = b.hora || '';
    const nombre = typeof b.nombre === 'string' ? b.nombre.trim().slice(0, 100) : '';
    const telefono = typeof b.telefono === 'string' ? b.telefono.trim().slice(0, 30) : '';
    const notas = typeof b.notas === 'string' ? b.notas.trim().slice(0, 500) : '';
    const modalidad = MODALIDADES.includes(b.modalidad) && b.modalidad !== 'ambas' ? b.modalidad : 'presencial';
    const duracion = parseInt(b.duracion, 10);

    if (!DATE_RE.test(fecha) || !TIME_RE.test(hora)) {
      return res.status(400).json({ error: 'Fecha u horario inválidos' });
    }
    if (!nombre) {
      return res.status(400).json({ error: 'El nombre es obligatorio' });
    }

    try {
      const result = await withLock(async () => {
        const data = await loadAgenda();
        const dur = duracion >= 10 && duracion <= 240 ? duracion : data.settings.slotMinutes;

        if (overlapsExisting(data, fecha, hora, dur)) {
          return { status: 409, body: { error: 'Ese horario se superpone con otro turno agendado.' } };
        }

        const turno = newAppointment({
          fecha, hora, duracion: dur, nombre, telefono, email: '', notas, modalidad,
          origen: 'profesional',
        });
        data.appointments.push(turno);
        await saveAgenda(data);
        return { status: 201, body: { turno } };
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error('Error creating turno:', err);
      return res.status(500).json({ error: 'No se pudo agendar el turno' });
    }
  }

  if (req.method === 'DELETE') {
    const id = req.query.id || '';
    if (!id) {
      return res.status(400).json({ error: 'id requerido' });
    }
    try {
      const result = await withLock(async () => {
        const data = await loadAgenda();
        const turno = data.appointments.find(a => a.id === id);
        if (!turno) {
          return { status: 404, body: { error: 'Turno no encontrado' } };
        }
        turno.estado = 'cancelado';
        turno.canceladoAt = new Date().toISOString();
        await saveAgenda(data);
        return { status: 200, body: { turno } };
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error('Error cancelling turno:', err);
      return res.status(500).json({ error: 'No se pudo cancelar el turno' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
