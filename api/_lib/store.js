import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Almacenamiento: archivo local por defecto (ideal para VPS).
// Si están configuradas TODAS las variables R2_*, se usa Cloudflare R2.
const useR2 = Boolean(
  process.env.R2_ACCOUNT_ID &&
  process.env.R2_ACCESS_KEY_ID &&
  process.env.R2_SECRET_ACCESS_KEY &&
  process.env.R2_BUCKET_NAME
);

const PROJECT_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA_DIR = process.env.DATA_DIR || path.join(PROJECT_ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'content.json');

const s3 = useR2
  ? new S3Client({
      region: 'auto',
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    })
  : null;

const BUCKET = process.env.R2_BUCKET_NAME;
// Permite compartir bucket con otro proyecto usando una key propia.
const KEY = process.env.CONTENT_KEY || 'content.json';

// Textos por defecto del sitio: el sitio funciona con esto aunque
// Inés nunca haya guardado nada desde el panel de administración.
export const DEFAULT_CONTENT = {
  tagline:
    'Espacio de escucha y acompañamiento psicológico para jóvenes y adultos, con atención presencial en Río Cuarto y online.',
  matricula: 'M.P. 16431',
  sobreMiTitulo: 'Un espacio para vos',
  serviciosTitulo: '¿Cómo puedo acompañarte?',
  contactoTitulo: 'Demos el primer paso',
  sobreMi:
    'Cuento con experiencia en el desarrollo e implementación de intervenciones en salud mental en ámbitos comunitarios, educativos y clínicos. He participado en proyectos territoriales vinculados a consumos problemáticos junto a SEDRONAR y en actividades comunitarias como voluntaria en Cruz Roja Argentina.\n\nAsimismo, me desempeñé como disertante en charlas de salud mental en instituciones educativas y realicé prácticas profesionales en contextos clínicos y escolares, incluyendo la participación en equipos de orientación escolar.',
  experiencia: [
    'Proyectos territoriales sobre consumos problemáticos junto a SEDRONAR',
    'Voluntariado comunitario en Cruz Roja Argentina',
    'Disertante en charlas de salud mental en instituciones educativas',
    'Prácticas profesionales en contextos clínicos y escolares',
    'Participación en equipos de orientación escolar',
  ],
  servicios: [
    {
      titulo: 'Terapia individual',
      detalle: 'Un espacio de escucha personalizado, presencial en Río Cuarto u online desde donde estés.',
    },
    {
      titulo: 'Orientación psicoanalítica',
      detalle: 'Abordaje clínico con orientación psicoanalítica, respetando los tiempos de cada persona.',
    },
    {
      titulo: 'Atención a jóvenes y adultos',
      detalle: 'Acompañamiento en las distintas etapas de la vida y sus desafíos.',
    },
  ],
  modalidadPresencial: 'Sesiones en consultorio en la ciudad de Río Cuarto, Córdoba.',
  modalidadOnline: 'Sesiones por videollamada, con la misma calidez que un encuentro presencial.',
  contactoNota: 'Escribime para coordinar una consulta o sacar turno. Respondo a la brevedad.',
  telefono: '358 541 2811',
  whatsapp: '5493585412811',
  email: 'ineslmedina3@gmail.com',
  ubicacion: 'Río Cuarto, Córdoba',
  direccion: '',
  horario: '',
};

export async function getContent() {
  try {
    let raw;
    if (useR2) {
      const { Body } = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: KEY }));
      raw = await Body.transformToString();
    } else {
      raw = await readFile(DATA_FILE, 'utf8');
    }
    return { ...DEFAULT_CONTENT, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CONTENT };
  }
}

export async function saveContent(content) {
  if (useR2) {
    await s3.send(
      new PutObjectCommand({
        Bucket: BUCKET,
        Key: KEY,
        Body: JSON.stringify(content),
        ContentType: 'application/json',
      })
    );
    return;
  }
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(content, null, 2), 'utf8');
}
