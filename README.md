# Psicóloga Inés Lopez Medina — psicologaineslopezmedina.com.ar

Sitio web de la Lic. Inés Lopez Medina (Río Cuarto, Córdoba) con panel de
administración PWA para editar todos los textos y datos de contacto.

- `index.html` — landing pública (español, responsive, estética de sus tarjetas/flyers)
- `turnos.html` — página pública de reserva de turnos (`/turnos`): calendario → horario → datos
- `admin/` — panel PWA (login con JWT) con tres pestañas:
  - **Contenido**: edita todos los textos, servicios, contacto y ubicación
  - **Agenda**: calendario de turnos, agendado manual, cancelación y link para compartir
  - **Disponibilidad**: franjas semanales (con modalidad online/presencial por franja), duración del turno, ventana de reservas y días libres
- `api/` — endpoints (`/api/auth/login`, `/api/content`, `/api/agenda/*`)
- `server.mjs` — servidor Node único: estáticos + API
- Datos en archivos locales: `data/content.json` (textos) y `data/agenda.json`
  (disponibilidad + turnos). La lógica de turnos está adaptada del sistema de
  booking de Wellvio (slots por franjas, chequeo de superposición, hora local AR).

## Desarrollo local

```bash
npm install
cp .env.example .env.local   # completar JWT_SECRET y ADMIN_PASSWORD_HASH
npm run dev                  # http://localhost:8044  (admin: /admin)
```

## Deploy en VPS

Requisitos: Node 18+.

```bash
git clone https://github.com/nacholmedina/psicologa-ines-lopez-medina.git
cd psicologa-ines-lopez-medina
npm install --omit=dev
cp .env.example .env         # completar JWT_SECRET y ADMIN_PASSWORD_HASH
PORT=8044 npm start
```

### systemd (`/etc/systemd/system/ines-web.service`)

```ini
[Unit]
Description=Sitio Psicologa Ines Lopez Medina
After=network.target

[Service]
WorkingDirectory=/opt/psicologa-ines-lopez-medina
ExecStart=/usr/bin/node server.mjs
Restart=always
Environment=PORT=8044
Environment=HOST=127.0.0.1
User=www-data

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now ines-web
```

### nginx (reverse proxy)

```nginx
server {
    server_name psicologaineslopezmedina.com.ar www.psicologaineslopezmedina.com.ar;
    location / {
        proxy_pass http://127.0.0.1:8044;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

HTTPS con certbot (necesario para que la PWA sea instalable):

```bash
sudo certbot --nginx -d psicologaineslopezmedina.com.ar -d www.psicologaineslopezmedina.com.ar
```

### Backup

Todo lo editable vive en `data/` (`content.json` con los textos y
`agenda.json` con disponibilidad y turnos) — basta con respaldar esa
carpeta (y `.env`).
