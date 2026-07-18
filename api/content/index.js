import { authenticate } from '../_lib/auth.js';
import { getContent, saveContent, DEFAULT_CONTENT } from '../_lib/store.js';

// Campos de texto simples con su longitud máxima.
const TEXT_FIELDS = {
  tagline: 300,
  matricula: 40,
  sobreMiTitulo: 80,
  serviciosTitulo: 80,
  contactoTitulo: 80,
  sobreMi: 4000,
  modalidadPresencial: 400,
  modalidadOnline: 400,
  contactoNota: 400,
  telefono: 40,
  whatsapp: 20,
  email: 120,
  ubicacion: 120,
  direccion: 160,
  horario: 200,
};

function sanitize(body) {
  const clean = {};

  for (const [field, max] of Object.entries(TEXT_FIELDS)) {
    if (typeof body[field] === 'string') {
      clean[field] = body[field].trim().slice(0, max);
    }
  }

  if (Array.isArray(body.experiencia)) {
    clean.experiencia = body.experiencia
      .filter(item => typeof item === 'string' && item.trim())
      .map(item => item.trim().slice(0, 200))
      .slice(0, 12);
  }

  if (Array.isArray(body.servicios)) {
    clean.servicios = body.servicios
      .filter(s => s && typeof s === 'object' && typeof s.titulo === 'string' && s.titulo.trim())
      .map(s => ({
        titulo: s.titulo.trim().slice(0, 80),
        detalle: typeof s.detalle === 'string' ? s.detalle.trim().slice(0, 300) : '',
        oculto: Boolean(s.oculto),
      }))
      .slice(0, 8);
  }

  return clean;
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    try {
      const content = await getContent();
      return res.status(200).json({ content });
    } catch (err) {
      console.error('Error loading content:', err);
      return res.status(200).json({ content: { ...DEFAULT_CONTENT } });
    }
  }

  if (req.method === 'PUT' || req.method === 'POST') {
    const user = await authenticate(req);
    if (!user) {
      return res.status(401).json({ error: 'No autorizado' });
    }

    try {
      const clean = sanitize(req.body || {});
      const current = await getContent();
      const content = { ...current, ...clean };
      await saveContent(content);
      return res.status(200).json({ content });
    } catch (err) {
      console.error('Error saving content:', err);
      return res.status(500).json({ error: 'No se pudo guardar el contenido' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
