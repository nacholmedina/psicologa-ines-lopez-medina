// Lógica de agenda/turnos, adaptada de la lógica de booking de Wellvio:
// reglas semanales por día (varias franjas, cada una con modalidad),
// días libres (bloqueo de fecha completa), generación de slots con
// filtrado de pasado/ventana/superposición, y re-chequeo server-side al reservar.
// Todos los horarios son hora local argentina (America/Argentina/Cordoba).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const PROJECT_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA_DIR = process.env.DATA_DIR || path.join(PROJECT_ROOT, 'data');
const FILE = path.join(DATA_DIR, 'agenda.json');
const TZ = 'America/Argentina/Cordoba';

export const MODALIDADES = ['ambas', 'online', 'presencial'];

// Días con clave getDay(): 0=domingo … 6=sábado.
export const DEFAULT_SETTINGS = {
  slotMinutes: 50,
  bookingWindowDays: 30,
  weekly: {
    0: [],
    1: [{ start: '09:00', end: '17:00', modalidad: 'ambas' }],
    2: [{ start: '09:00', end: '17:00', modalidad: 'ambas' }],
    3: [{ start: '09:00', end: '17:00', modalidad: 'ambas' }],
    4: [{ start: '09:00', end: '17:00', modalidad: 'ambas' }],
    5: [{ start: '09:00', end: '17:00', modalidad: 'ambas' }],
    6: [],
  },
  offDays: [],
};

// ── Persistencia (con lock simple para evitar carreras al reservar) ──
let lock = Promise.resolve();
export function withLock(fn) {
  const run = () => fn();
  const p = lock.then(run, run);
  lock = p.then(() => {}, () => {});
  return p;
}

export async function loadAgenda() {
  try {
    const raw = JSON.parse(await readFile(FILE, 'utf8'));
    return {
      settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}), weekly: { ...DEFAULT_SETTINGS.weekly, ...((raw.settings || {}).weekly || {}) } },
      appointments: Array.isArray(raw.appointments) ? raw.appointments : [],
    };
  } catch {
    return { settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), appointments: [] };
  }
}

export async function saveAgenda(data) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(FILE, JSON.stringify(data, null, 2), 'utf8');
}

// ── Fechas / horas (hora local AR) ───────────────────────────────
export function nowAR() {
  // sv-SE => "2026-07-18 14:23:45"
  const s = new Date().toLocaleString('sv-SE', { timeZone: TZ });
  const [date, time] = s.split(' ');
  return { date, time: time.slice(0, 5) };
}

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function toMin(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function toHHMM(min) {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

export function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekday(dateStr) {
  return new Date(dateStr + 'T00:00:00Z').getUTCDay(); // 0=domingo
}

// ── Cálculo de slots disponibles ─────────────────────────────────
export function computeSlots(data, dateStr) {
  const { settings, appointments } = data;
  const { date: today, time: now } = nowAR();

  if (!DATE_RE.test(dateStr)) return [];
  if (dateStr < today) return [];
  if (dateStr > addDays(today, settings.bookingWindowDays)) return [];
  if ((settings.offDays || []).includes(dateStr)) return [];

  const windows = settings.weekly[weekday(dateStr)] || [];
  const dur = settings.slotMinutes;
  const slots = [];

  for (const w of windows) {
    if (!TIME_RE.test(w.start) || !TIME_RE.test(w.end)) continue;
    let m = toMin(w.start);
    const end = toMin(w.end);
    while (m + dur <= end) {
      const hora = toHHMM(m);
      // saltear horarios ya pasados si es hoy
      if (dateStr > today || hora > now) {
        slots.push({ hora, modalidad: MODALIDADES.includes(w.modalidad) ? w.modalidad : 'ambas' });
      }
      m += dur;
    }
  }

  // sacar slots que se superponen con turnos agendados
  const booked = appointments.filter(a => a.estado === 'agendado' && a.fecha === dateStr);
  const free = slots.filter(s => {
    const start = toMin(s.hora);
    return !booked.some(a => {
      const aStart = toMin(a.hora);
      const aEnd = aStart + (a.duracion || dur);
      return start < aEnd && start + dur > aStart;
    });
  });

  // dedupe por hora (por si hay franjas superpuestas) y ordenar
  const seen = new Set();
  return free
    .filter(s => (seen.has(s.hora) ? false : seen.add(s.hora)))
    .sort((a, b) => a.hora.localeCompare(b.hora));
}

// Conteo de slots libres por fecha en un rango (para el calendario).
export function daysWithSlots(data, fromStr, toStr) {
  const out = {};
  let d = fromStr;
  let guard = 0;
  while (d <= toStr && guard < 62) {
    out[d] = computeSlots(data, d).length;
    d = addDays(d, 1);
    guard++;
  }
  return out;
}

export function overlapsExisting(data, fecha, hora, duracion) {
  const start = toMin(hora);
  const end = start + duracion;
  return data.appointments.some(a => {
    if (a.estado !== 'agendado' || a.fecha !== fecha) return false;
    const aStart = toMin(a.hora);
    const aEnd = aStart + (a.duracion || data.settings.slotMinutes);
    return start < aEnd && end > aStart;
  });
}

export function newAppointment(fields) {
  return {
    id: randomUUID(),
    estado: 'agendado',
    createdAt: new Date().toISOString(),
    ...fields,
  };
}

// ── Validación de settings (PUT del panel) ───────────────────────
export function sanitizeSettings(body) {
  const s = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));

  const slot = parseInt(body.slotMinutes, 10);
  if (slot >= 10 && slot <= 180) s.slotMinutes = slot;

  const win = parseInt(body.bookingWindowDays, 10);
  if (win >= 1 && win <= 180) s.bookingWindowDays = win;

  if (body.weekly && typeof body.weekly === 'object') {
    for (let day = 0; day <= 6; day++) {
      const ranges = body.weekly[day] ?? body.weekly[String(day)];
      if (!Array.isArray(ranges)) { s.weekly[day] = []; continue; }
      s.weekly[day] = ranges
        .filter(r => r && TIME_RE.test(r.start) && TIME_RE.test(r.end) && r.start < r.end)
        .map(r => ({
          start: r.start,
          end: r.end,
          modalidad: MODALIDADES.includes(r.modalidad) ? r.modalidad : 'ambas',
        }))
        .sort((a, b) => a.start.localeCompare(b.start))
        .slice(0, 4);
    }
  }

  if (Array.isArray(body.offDays)) {
    s.offDays = [...new Set(body.offDays.filter(d => typeof d === 'string' && DATE_RE.test(d)))]
      .sort()
      .slice(0, 100);
  }

  return s;
}
