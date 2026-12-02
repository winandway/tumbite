// Capturas de la pestaña «Mensajes» de la ficha (C-HISTORIAL-COMUNICACIONES, 2 dic 2026) para la
// AYUDA INTERNA del panel — todos los países. Es el panel REAL (servidor de desarrollo de esta
// computadora) con datos de ejemplo servidos por el propio guion: no toca ninguna base ni el sitio de
// pruebas. En español los ejemplos son de El Vigía; en inglés, de Novi, Michigan (C-CAPTURAS-POR-IDIOMA).
//   mensajes-cuenta-todo-<es|en>    → la pestaña abierta con todos los canales
//   mensajes-cuenta-filtro-<es|en>  → el filtro «Correo» con un texto completo abierto
//   → ~/Divoox-privado/ayuda-interna/{originales,capturas} (nunca al repositorio: es del superadmin)
// Uso: node scripts/recorrido/capturas-mensajes-cuenta.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas y los idiomas fijos «es» y «en» */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
for (const d of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS]) mkdirSync(d, { recursive: true });
const PUERTO = 5198;
const CLIENTE = '44444444-2222-3333-4444-555555555555';

const hace = (min) => {
  const d = new Date(Date.UTC(2026, 11, 2, 18, 0, 0) - min * 60_000);
  return d.toISOString().slice(0, 19).replace('T', ' ');
};

const DATOS = {
  es: {
    nombre: 'María Pérez',
    ciudad: 'El Vigía',
    lista: [
      [
        'push',
        'enviado',
        'sistema',
        'Tu pedido va en camino',
        'Pizzería Los Andes ya lo entregó al repartidor. Llega en unos 15 minutos.',
        'enviado',
        8,
        null,
      ],
      [
        'chat',
        'enviado',
        'otro',
        '',
        'Hola, María. Ya voy saliendo del restaurante.',
        'enviado',
        10,
        'EJEMPLO-PED-01',
      ],
      [
        'chat',
        'recibido',
        'persona',
        '',
        'Perfecto, te espero en la puerta del edificio.',
        'recibido',
        9,
        'EJEMPLO-PED-01',
      ],
      [
        'whatsapp',
        'enviado',
        'sistema',
        'pedido_en_camino',
        'Divoox: tu pedido de Pizzería Los Andes va en camino. Síguelo en https://divoox.com/track/…',
        'read',
        12,
        null,
      ],
      [
        'correo',
        'enviado',
        'sistema',
        'Tu recibo de Divoox',
        'Hola, María.\n\nGracias por tu pedido en Pizzería Los Andes.\n\n1 Pizza margarita grande\n1 Refresco de 1,5 litros\n\nTotal pagado con pago móvil.\n\nPuedes ver el detalle y la foto de la entrega en tu app.',
        'enviado',
        40,
        null,
      ],
      [
        'soporte',
        'enviado',
        'camila',
        '',
        'Listo, María. Ya le avisé al restaurante que la pizza va sin cebolla.',
        'enviado',
        55,
        null,
      ],
      [
        'soporte',
        'recibido',
        'persona',
        '',
        '¿Pueden decirle al restaurante que la pizza va sin cebolla?',
        'recibido',
        56,
        null,
      ],
      [
        'ticket',
        'enviado',
        'soporte',
        'Cobro repetido',
        'Revisamos tu cuenta: el segundo cobro se anuló y no se te descontó.',
        'respondido',
        60 * 26,
        'EJEMPLO-TK-01',
      ],
      [
        'ticket',
        'recibido',
        'persona',
        'Cobro repetido',
        'Me aparece el pedido cobrado dos veces.',
        'respondido',
        60 * 27,
        'EJEMPLO-TK-01',
      ],
      [
        'sms',
        'enviado',
        'sistema',
        'codigo_telefono',
        'Tu código de Divoox es ••••••',
        'delivered',
        60 * 48,
        null,
      ],
    ],
  },
  en: {
    nombre: 'Emily Carter',
    ciudad: 'Novi, MI',
    lista: [
      [
        'push',
        'enviado',
        'sistema',
        'Your order is on the way',
        'Grand River Pizza handed it to your driver. It arrives in about 15 minutes.',
        'enviado',
        8,
        null,
      ],
      [
        'chat',
        'enviado',
        'otro',
        '',
        'Hi Emily, I just left the restaurant.',
        'enviado',
        10,
        'EJEMPLO-PED-01',
      ],
      [
        'chat',
        'recibido',
        'persona',
        '',
        'Great, I’ll meet you at the front door.',
        'recibido',
        9,
        'EJEMPLO-PED-01',
      ],
      [
        'whatsapp',
        'enviado',
        'sistema',
        'pedido_en_camino',
        'Divoox: your order from Grand River Pizza is on the way. Track it at https://divoox.com/track/…',
        'read',
        12,
        null,
      ],
      [
        'correo',
        'enviado',
        'sistema',
        'Your Divoox receipt',
        'Hi Emily,\n\nThanks for your order from Grand River Pizza.\n\n1 Large margherita pizza\n1 Soda, 2 liters\n\nPaid with your Visa card.\n\nYou can see the details and the delivery photo in your app.',
        'enviado',
        40,
        null,
      ],
      [
        'soporte',
        'enviado',
        'camila',
        '',
        'Done, Emily. I told the restaurant the pizza goes without onions.',
        'enviado',
        55,
        null,
      ],
      [
        'soporte',
        'recibido',
        'persona',
        '',
        'Can you tell the restaurant no onions on the pizza?',
        'recibido',
        56,
        null,
      ],
      [
        'ticket',
        'enviado',
        'soporte',
        'Double charge',
        'We checked your account: the second charge was voided and you were not billed.',
        'respondido',
        60 * 26,
        'EJEMPLO-TK-01',
      ],
      [
        'ticket',
        'recibido',
        'persona',
        'Double charge',
        'I see the order charged twice.',
        'respondido',
        60 * 27,
        'EJEMPLO-TK-01',
      ],
      [
        'sms',
        'enviado',
        'sistema',
        'codigo_telefono',
        'Your Divoox code is ••••••',
        'delivered',
        60 * 48,
        null,
      ],
    ],
  },
};

const mensajes = (idioma, canal) =>
  DATOS[idioma].lista
    .map(([c, direccion, autor, asunto, texto, estado, min, referencia], i) => ({
      id: `${c}:${i}`,
      canal: c,
      direccion,
      autor,
      asunto,
      texto,
      estado,
      fecha: hace(min),
      referencia,
    }))
    .filter((m) => !canal || m.canal === canal)
    // Como el servidor: del más nuevo al más viejo.
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));

const vite = spawn('npx', ['vite', '--port', String(PUERTO), '--strictPort'], {
  cwd: join(RAIZ, 'apps', 'panel'),
  env: { ...process.env, DATOS_URL: 'http://127.0.0.1:9' },
  stdio: 'ignore',
});
try {
  for (let i = 0; i < 60; i++) {
    const ok = await fetch(`http://localhost:${PUERTO}/`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  const navegador = await chromium.launch();
  for (const idioma of ['es', 'en']) {
    const d = DATOS[idioma];
    const pagina = await navegador.newPage({
      viewport: { width: 1366, height: 900 },
      deviceScaleFactor: 2,
    });
    await pagina.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    pagina.on('pageerror', (x) => console.log('ERROR', String(x).slice(0, 300)));
    await pagina.route('**/datos/**', async (ruta) => {
      const url = new URL(ruta.request().url());
      const p = url.pathname;
      if (!p.startsWith('/datos/')) return ruta.continue();
      const json = (x, status = 200) =>
        ruta.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) });
      if (p.endsWith('/cuentas/yo'))
        return json({
          usuario: {
            id: 'equipo1',
            nombre: idioma === 'en' ? 'Support Team' : 'Equipo de Soporte',
            correo: 'soporte@ejemplo.com',
            rol: 'admin',
            idioma,
          },
        });
      if (p.endsWith('/admin/ruta')) return json({ ruta: 'equipo' });
      // Sin emergencias abiertas: la franja roja de pánico no sale en la foto.
      if (p.endsWith('/admin/panico/sin-atender')) return json({ cantidad: 0, ultimo: null });
      if (p.endsWith('/admin/equipo/yo'))
        return json({
          id: 'equipo1',
          permisos: [],
          fuentes: {},
          alcance: { total: true },
          topes: {},
          dueno: true,
          origen: 'dueno',
          segundoFactor: { activo: true, vigente: true },
        });
      if (p.endsWith(`/admin/clientes/${CLIENTE}/mensajes`))
        return json({ mensajes: mensajes(idioma, url.searchParams.get('canal')) });
      if (p.endsWith(`/admin/clientes/${CLIENTE}`))
        return json({
          cliente: {
            id: CLIENTE,
            nombre: d.nombre,
            correo: 'm•••@ejemplo.com',
            telefono: '•••• 0100',
            telefonoVerificado: true,
            correoConfirmado: true,
            fechaNacimiento: null,
            alta: hace(60 * 24 * 20),
            ciudad: d.ciudad,
            pedidos: 6,
            gastado: 9800,
            compras: [],
            quejas: [],
            activo: true,
          },
        });
      return json({});
    });
    const foto = async (nombre, elemento) => {
      const png = join(ORIGINALES_PRIVADAS, `mensajes-cuenta-${nombre}-${idioma}.png`);
      await elemento.screenshot({ path: png });
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '80',
        png,
        '-o',
        join(CAPTURAS_PRIVADAS, `mensajes-cuenta-${nombre}-${idioma}.webp`),
      ]);
      console.log(`capturas-mensajes-cuenta: ${nombre}-${idioma}`);
    };
    const prefijo = idioma === 'es' ? '/es' : '';
    await pagina.goto(`http://localhost:${PUERTO}${prefijo}/panel/equipo/customers/${CLIENTE}`);
    const tarjeta = pagina.getByTestId('mensajes-cuenta');
    await tarjeta.waitFor({ timeout: 30_000 }).catch(async (x) => {
      console.log((await pagina.locator('body').innerText()).slice(0, 1500));
      throw x;
    });
    await pagina.addStyleTag({
      content: 'header, [class*="cabecera"] { position: static !important; }',
    });
    await tarjeta.locator('summary').click();
    await pagina.getByTestId('mensaje-cuenta').first().waitFor();
    await tarjeta.scrollIntoViewIfNeeded();
    await new Promise((r) => setTimeout(r, 500));
    await foto('todo', tarjeta);
    await tarjeta.getByRole('button', { name: idioma === 'en' ? 'Email' : 'Correo' }).click();
    await pagina.getByTestId('mensaje-cuenta').first().waitFor();
    await new Promise((r) => setTimeout(r, 300));
    const completo = tarjeta.getByRole('button', {
      name: idioma === 'en' ? 'Show full text' : 'Ver el texto completo',
    });
    if (await completo.count()) await completo.first().click();
    await new Promise((r) => setTimeout(r, 300));
    await foto('filtro', tarjeta);
    await pagina.close();
  }
  await navegador.close();
} finally {
  vite.kill();
}
