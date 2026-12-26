// C-CASOS-SOPORTE (25 dic 2026, Richard) — todos los países. La prueba en navegador y las capturas de
// los casos de soporte de las gerencias: «Mis casos» (el panel del Gerente de Zona) y «Casos» (el
// superadmin), en escritorio y a 375 px, en español y en inglés.
//
// Corre SIEMPRE contra el servidor LOCAL del recorrido (nunca una base de la nube). Los casos se abren,
// se mueven y se cierran por las rutas de verdad; las pantallas son las reales. Para que ninguna captura
// muestre un lugar ni una persona de verdad (C-DOCS-SIN-DATOS-REALES), en la base LOCAL la ciudad pasa a
// llamarse «Ciudad de ejemplo» / «Sample City» y el código de la persona «EJE-1» / «SAM-1».
// El servidor local no tiene proveedor de correo: los avisos quedan «fallido». En la base local se
// marcan «enviado», que es como se ven en producción.
//
// Uso:
//   SIN_COMPILAR=1 SOLO_SERVIDOR=1 node scripts/recorrido/preparar.mjs
//   npx wrangler dev -c .recorrido/wrangler.jsonc --persist-to .recorrido/estado --port 8790 --local
//   (en apps/panel) PUERTO_PANEL=5187 DATOS_URL=http://localhost:8790 npx vite --port 5187
//   API=http://localhost:8790 PANEL=http://localhost:5187 node scripts/docs/capturas-casos-soporte.mjs
//   Con SOLO=marca saca nada más las de la marca «Escrito en la app» (no toca las públicas).
// Salida:
//   - Guía pública del Gerente: apps/panel/public/docs/gerente-casos-<paso>-<es|en>.webp
//     (originales en docs/capturas/gerente-casos/).
//   - «Casos» del superadmin: carpeta privada de la ayuda interna (nunca el repositorio):
//     casos-soporte-<paso>-<es|en>.webp. Después: node scripts/docs/subir-ayuda-interna.mjs
/* global document -- los evaluate() corren dentro del navegador */
/* eslint-disable security/detect-object-injection -- guion local: las llaves son los idiomas fijos «es» y «en» */
import fs from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from './ayudaPrivada.mjs';
import { ciudadNeutra } from '../recorrido/neutro.mjs';

const RAIZ = process.cwd();
const API = process.env.API ?? 'http://localhost:8790';
const PANEL = process.env.PANEL ?? 'http://localhost:5187';
if (!/^http:\/\/localhost:\d+$/.test(API) || !/^http:\/\/localhost:\d+$/.test(PANEL))
  throw new Error('Este guion solo corre contra el servidor y el panel locales.');
const PUBLICAS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
const ORIGINALES_PUBLICAS = join(RAIZ, 'docs', 'capturas', 'gerente-casos');
const REVISAR = join(RAIZ, '.recorrido', 'capturas-casos');
for (const d of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS, ORIGINALES_PUBLICAS, REVISAR])
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas de este guion
  fs.mkdirSync(d, { recursive: true });
const datos = JSON.parse(fs.readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const errores = [];
const afirmar = (ok, que) => {
  if (!ok) throw new Error(`NO se cumplió: ${que}`);
  console.log('  bien:', que);
};

async function llamar(metodo, ruta, cuerpo, token, cookie, cabeceras = {}) {
  const r = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'x-idioma': 'es',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(cookie ? { cookie } : {}),
      ...cabeceras,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  return {
    estado: r.status,
    datos: await r.json().catch(() => ({})),
    cookie: (r.headers.get('set-cookie') ?? '').split(';')[0],
  };
}
function exigir(r, que) {
  if (r.estado >= 300) throw new Error(`${que}: ${r.estado} ${JSON.stringify(r.datos)}`);
  return r.datos;
}
/** La puerta de diagnóstico del servidor LOCAL del recorrido (no existe en producción). */
const sql = async (q) =>
  exigir(
    await llamar('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, undefined, {
      'x-reloj-secreto': datos.relojSecreto,
    }),
    `sql ${q.slice(0, 50)}`,
  );
const comillas = (t) => t.replace(/'/g, "''");

// ───────────────────────── Las cuentas: el equipo y el Gerente de la prueba ─────────────────────────
async function entrarDueno() {
  const reg = await llamar('POST', '/datos/cuentas/registro', {
    nombre: 'Divoox Soporte',
    correo: datos.correoEquipo,
    clave: datos.clave,
    rol: 'cliente',
    idioma: 'es',
  });
  const entrar = () =>
    llamar('POST', '/datos/cuentas/entrar', { correo: datos.correoEquipo, clave: datos.clave });
  const t0 = reg.estado === 201 ? reg.datos.token : exigir(await entrar(), 'entrar').token;
  await llamar('POST', '/datos/cuentas/hacer-admin', { semilla: datos.semilla }, t0);
  return exigir(await entrar(), 'entrar dueño').token;
}
const dueno = await entrarDueno();
const rutaSecreta = exigir(await llamar('GET', '/datos/admin/ruta', undefined, dueno), 'ruta').ruta;
const BASE = `${PANEL}/panel/${rutaSecreta}`;
const admin = (metodo, ruta, cuerpo) =>
  llamar(metodo, `/datos/admin/casos-soporte${ruta}`, cuerpo, dueno);

// Celular de la serie 555 (de mentira) y PIN de la cuenta de prueba local.
const CELULAR = '+1 305 555 0167';
const CORREO_GERENTE = 'gerente.casos@recorrido.test';
const ZONA = 'US-FL-MIAMI';
const PIN_DE_PRUEBA = '4826';

/** El Fleet Partner de prueba: su cuenta, su flota en la misma ciudad y la sesión de su panel. */
const CORREO_FLOTA = 'flota.casos@recorrido.test';
async function flotaDePrueba() {
  const reg = await llamar('POST', '/datos/cuentas/registro', {
    nombre: 'Flota Ejemplo',
    correo: CORREO_FLOTA,
    clave: datos.clave,
    rol: 'repartidor',
    idioma: 'es',
    telefono: '+1 305 555 0168',
  });
  const entrar = () =>
    llamar('POST', '/datos/cuentas/entrar', { correo: CORREO_FLOTA, clave: datos.clave });
  const token = reg.estado === 201 ? reg.datos.token : exigir(await entrar(), 'entrar flota').token;
  // La cuenta ya con su ciudad y su celular confirmados: el panel no le pregunta nada antes.
  await sql(
    `UPDATE usuarios SET zona_id = '${ZONA}', telefono_verificado_en = datetime('now'),
            correo_confirmado_en = datetime('now') WHERE correo = '${CORREO_FLOTA}'`,
  );
  const [ya] = (
    await sql("SELECT id FROM socios_flota WHERE nombre IN ('Flota Ejemplo', 'Sample Fleet')")
  ).results;
  const id =
    ya?.id ??
    exigir(
      await llamar(
        'POST',
        '/datos/admin/socios-flota',
        { nombre: 'Flota Ejemplo', zonaId: ZONA },
        dueno,
      ),
      'crear la flota',
    ).socio.id;
  exigir(
    await llamar('PUT', `/datos/admin/socios-flota/${id}`, { cuenta: CORREO_FLOTA }, dueno),
    'unir la cuenta a la flota',
  );
  return { id, token };
}
async function gerenteDePrueba() {
  const reg = await llamar('POST', '/datos/cuentas/registro', {
    nombre: 'Gerente Ejemplo',
    correo: CORREO_GERENTE,
    clave: datos.clave,
    rol: 'repartidor',
    idioma: 'es',
    telefono: CELULAR,
  });
  const cuenta =
    reg.estado === 201
      ? reg.datos
      : exigir(
          await llamar('POST', '/datos/cuentas/entrar', {
            correo: CORREO_GERENTE,
            clave: datos.clave,
          }),
          'entrar gerente',
        );
  const usuarioId = cuenta.usuario?.id ?? cuenta.id;
  const nombrado = await llamar(
    'POST',
    '/datos/admin/gerentes-zona',
    { usuarioId, zonaId: ZONA },
    dueno,
  );
  // 409: ya era el Gerente de esa ciudad (una pasada anterior de este guion).
  if (nombrado.estado >= 300 && nombrado.estado !== 409) exigir(nombrado, 'nombrar gerente');
  return usuarioId;
}
/** La sesión del panel del Gerente: su celular y el código (en local vuelve en la respuesta). */
async function sesionGerente() {
  const paso = await llamar('POST', '/datos/agent/login/phone', { telefono: CELULAR });
  const codigo = exigir(paso, 'código del gerente').codigoPrueba;
  if (!codigo) throw new Error('El servidor local no devolvió el código de prueba.');
  const v = await llamar(
    'POST',
    '/datos/agent/verify',
    { codigo, ...(paso.datos.pidePin ? { pin: PIN_DE_PRUEBA } : {}) },
    undefined,
    paso.cookie,
  );
  exigir(v, 'verificar gerente');
  const galleta = v.cookie || paso.cookie;
  const yo = exigir(await llamar('GET', '/datos/agent/me', undefined, undefined, galleta), 'yo');
  if (!yo.agente.tienePin)
    exigir(
      await llamar('POST', '/datos/agent/pin', { pin: PIN_DE_PRUEBA }, undefined, galleta),
      'crear el PIN de prueba',
    );
  const [nombre, valor] = galleta.split('=');
  return { nombre, valor, cruda: galleta };
}

// ───────────────────────── Los casos de ejemplo, en cada idioma ─────────────────────────────────────
const T = {
  es: {
    gerente: 'Ana Pérez',
    codigo: 'EJE-1',
    flota: {
      nombre: 'Flota Ejemplo',
      codigo: 'EJE-3',
      resumen: 'Conductor de la flota con un documento por revisar',
      tipo: 'verificacion',
      afectado: 'Pedro Salas',
      entendimos:
        'El conductor Pedro Salas, de tu flota, subió su licencia y sigue sin poder conectarse.',
      hicimos: 'Revisamos su licencia. La foto salió cortada y no se lee la fecha de vencimiento.',
      falta: 'Recibir la foto nueva de la licencia para aprobarla.',
      teToca: 'Pídele que suba otra foto de la licencia, completa y sin reflejos.',
      interna: 'La foto de la licencia tiene la fecha cortada. Aprobar apenas suba la nueva.',
    },
    primerNumero: 211,
    marca: {
      pide: 'Un conductor no ve su recarga en la app',
      abrir: 'Abrir un caso nuevo',
      estado: 'Estado',
      filtro: 'De «Mis casos», sin marca de la app',
      ver: 'Ver y anotar el caso de Ana Pérez',
      marcar:
        'Marcar el caso de Ana Pérez como escrito en la app: no sale por las puertas automáticas',
      listo: 'marcado como escrito en la app. Ya no sale por las puertas automáticas.',
    },
    pregunta: '¿Cómo va lo de Luis Gómez?',
    mensaje: 'Ya revisé con el conductor: el banco le confirmó el pago.',
    espera: {
      resumen: 'Recarga de un conductor con monto distinto al del comprobante',
      tipo: 'recarga',
      afectado: 'Luis Gómez',
      entendimos:
        'El conductor Luis Gómez hizo una recarga y el monto que se le acreditó no es el que dice su comprobante.',
      hicimos: 'Revisamos la recarga. El monto del comprobante no se lee completo en la foto.',
      falta: 'Confirmar el monto real del pago para acreditar la diferencia.',
      teToca:
        'Mándanos una captura del comprobante donde se vea completo el monto y el número de referencia.',
      interna:
        'La recarga quedó con el monto leído de la foto. Comparar con el reporte del banco antes de acreditar la diferencia.',
    },
    proceso: {
      resumen: 'Retiro de una conductora que no avanza',
      tipo: 'retiro',
      afectado: 'María Torres',
      entendimos: 'La conductora María Torres pidió un retiro y sigue sin recibirlo.',
      hicimos: 'Encontramos el retiro. Está detenido porque su documento quedó mal escrito.',
      falta: 'Corregir el documento y volver a enviar el pago.',
      interna: 'El documento guardado tiene un número de menos. Corregir en su ficha y reintentar.',
    },
    resuelto: {
      resumen: 'Conductor que no recibía viajes',
      tipo: 'viaje',
      afectado: 'José Rivas',
      entendimos: 'El conductor José Rivas está conectado y no le llegan viajes.',
      hicimos:
        'Le pedimos activar la ubicación precisa en su celular. Ya está recibiendo viajes otra vez.',
      problema: 'Un conductor conectado no recibe ofertas de viaje.',
      causa: 'Tenía la ubicación del celular en modo aproximado.',
      solucion:
        'Activar la ubicación precisa en los ajustes del celular y volver a conectarse en Driver.',
      tema: 'Conductor conectado sin viajes',
      interna: 'Su última ubicación tenía una precisión de más de dos kilómetros.',
    },
    quieto: {
      resumen: 'Verificación de una conductora que pidió revisar su cuenta',
      tipo: 'verificacion',
      afectado: 'Carla Díaz',
      entendimos: 'La conductora Carla Díaz subió sus documentos y pide que se revise su cuenta.',
      interna: 'Falta mirar la foto del documento, que salió oscura.',
    },
  },
  en: {
    gerente: 'Alex Carter',
    codigo: 'SAM-1',
    flota: {
      nombre: 'Sample Fleet',
      codigo: 'SAM-3',
      resumen: 'Fleet driver with a document under review',
      tipo: 'verificacion',
      afectado: 'Peter Hall',
      entendimos:
        'The driver Peter Hall, from your fleet, uploaded his license and still cannot go online.',
      hicimos:
        'We checked his license. The photo is cropped and the expiration date cannot be read.',
      falta: 'Getting the new license photo so we can approve it.',
      teToca: 'Ask him to upload another photo of the license, complete and without glare.',
      interna:
        'The license photo has the date cut off. Approve as soon as the new one is uploaded.',
    },
    primerNumero: 311,
    marca: {
      pide: 'A driver can’t see their top-up in the app',
      abrir: 'Open a new case',
      estado: 'Status',
      filtro: 'From “My cases,” no app mark',
      ver: 'View and update Alex Carter’s case',
      marcar:
        'Mark Alex Carter’s case as written in the app: it won’t go out through the automated doors',
      listo: 'marked as written in the app. It no longer goes out through the automated doors.',
    },
    pregunta: 'How is Jamie Brooks’s case going?',
    mensaje: 'I checked with the driver: the bank confirmed the payment.',
    espera: {
      resumen: 'Driver top-up with a different amount than the receipt',
      tipo: 'recarga',
      afectado: 'Jamie Brooks',
      entendimos:
        'Driver Jamie Brooks made a top-up and the amount credited is not the one on the receipt.',
      hicimos:
        'We reviewed the top-up. The amount on the receipt is not fully readable in the photo.',
      falta: 'Confirm the real amount of the payment so we can credit the difference.',
      teToca:
        'Send us a screenshot of the receipt that shows the full amount and the reference number.',
      interna:
        'The top-up was saved with the amount read from the photo. Compare with the bank report before crediting the difference.',
    },
    proceso: {
      resumen: 'A driver’s payout that is not moving',
      tipo: 'retiro',
      afectado: 'Taylor Reed',
      entendimos: 'Driver Taylor Reed requested a payout and still has not received it.',
      hicimos: 'We found the payout. It is on hold because the ID on file was typed wrong.',
      falta: 'Fix the ID and send the payment again.',
      interna: 'The saved ID is one digit short. Fix it on the profile and retry.',
    },
    resuelto: {
      resumen: 'Driver who was not getting rides',
      tipo: 'viaje',
      afectado: 'Morgan Hayes',
      entendimos: 'Driver Morgan Hayes is online and gets no rides.',
      hicimos:
        'We asked them to turn on precise location on their phone. Rides are coming in again.',
      problema: 'An online driver gets no ride offers.',
      causa: 'The phone location was set to approximate.',
      solucion: 'Turn on precise location in the phone settings and go online again in Driver.',
      tema: 'Online driver with no rides',
      interna: 'The last location had an accuracy of more than a mile.',
    },
    quieto: {
      resumen: 'Verification of a driver who asked for an account review',
      tipo: 'verificacion',
      afectado: 'Casey Lane',
      entendimos: 'Driver Casey Lane uploaded their documents and asks for an account review.',
      interna: 'The photo of the document came out dark and still has to be checked.',
    },
  },
};

/** Deja la base local con la ciudad neutra, la persona en su idioma y los cuatro casos de ejemplo. */
async function sembrar(idioma, usuarioId, flota) {
  const t = T[idioma];
  const restaurar = await ciudadNeutra(sql, ZONA, idioma);
  for (const tabla of [
    'casos_soporte_adjuntos',
    'casos_soporte_interno',
    'casos_soporte_publico',
    'casos_soporte',
    'casos_soporte_soluciones',
  ])
    await sql(`DELETE FROM ${tabla}`);
  await sql(
    `INSERT INTO contadores (clave, n) VALUES ('caso_soporte', ${t.primerNumero - 1})
     ON CONFLICT(clave) DO UPDATE SET n = ${t.primerNumero - 1}`,
  );
  await sql(`UPDATE usuarios SET nombre = '${comillas(t.gerente)}' WHERE id = '${usuarioId}'`);
  // Listar las personas le da su código a quien todavía no lo tiene.
  exigir(await admin('GET', '/personas'), 'personas');
  await sql(
    `UPDATE soporte_personas SET codigo = '${t.codigo}', idioma = '${idioma}'
      WHERE cargo = 'gerente_zona' AND zona_id = '${ZONA}'`,
  );
  if (flota) {
    await sql(
      `UPDATE socios_flota SET nombre = '${comillas(t.flota.nombre)}' WHERE id = '${flota.id}'`,
    );
    await sql(
      `UPDATE soporte_personas SET codigo = '${t.flota.codigo}', idioma = '${idioma}'
        WHERE cargo = 'fleet_partner' AND ref_id = '${flota.id}'`,
    );
  }
  const abrir = async (c, persona = t.codigo) => {
    const r = exigir(
      await admin('POST', '', {
        persona,
        resumen: c.resumen,
        tipo: c.tipo,
        afectado: { tipo: 'conductor', nombre: c.afectado },
        entendimos: c.entendimos,
        interna: c.interna,
      }),
      `abrir «${c.resumen}»`,
    );
    return `C-${r.caso.numero}`;
  };
  const quieto = await abrir(t.quieto);
  const resuelto = await abrir(t.resuelto);
  exigir(
    await admin('POST', `/${resuelto}/cerrar`, {
      hicimos: t.resuelto.hicimos,
      problema: t.resuelto.problema,
      causa: t.resuelto.causa,
      solucion: t.resuelto.solucion,
      tema: t.resuelto.tema,
    }),
    'cerrar',
  );
  const proceso = await abrir(t.proceso);
  exigir(
    await admin('POST', `/${proceso}/paso`, {
      estado: 'en_proceso',
      hicimos: t.proceso.hicimos,
      falta: t.proceso.falta,
    }),
    'paso en proceso',
  );
  const espera = await abrir(t.espera);
  exigir(
    await admin('POST', `/${espera}/paso`, {
      estado: 'esperando_gerente',
      hicimos: t.espera.hicimos,
      falta: t.espera.falta,
      teToca: t.espera.teToca,
    }),
    'paso esperando',
  );
  let deFlota = null;
  if (flota) {
    deFlota = await abrir(t.flota, t.flota.codigo);
    exigir(
      await admin('POST', `/${deFlota}/paso`, {
        estado: 'esperando_gerente',
        hicimos: t.flota.hicimos,
        falta: t.flota.falta,
        teToca: t.flota.teToca,
      }),
      'paso de la flota',
    );
  }
  // El caso que nadie ha movido en más de un día: sale marcado en rojo (C-CASOS-SOPORTE-ALARMA).
  const n = Number(quieto.slice(2));
  await sql(
    `UPDATE casos_soporte SET movido_en = datetime('now', '-30 hours'), creado_en = datetime('now', '-31 hours') WHERE numero = ${n}`,
  );
  await sql(
    `UPDATE casos_soporte_publico SET creado_en = datetime('now', '-31 hours')
      WHERE caso_id = (SELECT id FROM casos_soporte WHERE numero = ${n})`,
  );
  // Sin proveedor de correo en local, los avisos quedan «fallido»: en producción salen.
  await sql(
    "UPDATE casos_soporte_publico SET correo = 'enviado' WHERE correo IN ('fallido', 'aplazado')",
  );
  return { restaurar, casos: { quieto, resuelto, proceso, espera, deFlota } };
}

// ───────────────────────── El navegador ─────────────────────────────────────────────────────────────
const navegador = await chromium.launch();
async function pagina(idioma, ancho, cookies = []) {
  const ctx = await navegador.newContext({
    viewport: { width: ancho, height: ancho < 500 ? 812 : 900 },
    deviceScaleFactor: 2,
    locale: idioma === 'es' ? 'es-US' : 'en-US',
  });
  await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  if (cookies.length)
    await ctx.addCookies(
      cookies.map((k) => ({ ...k, domain: 'localhost', path: '/', httpOnly: true })),
    );
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`${idioma}/${ancho}: ${e.message}`));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|401|403|404|502|503/.test(m.text()))
      errores.push(`${idioma}/${ancho} consola: ${m.text()}`);
  });
  return { ctx, p };
}
const sinDesborde = async (p, que) => {
  const d = await p.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  afirmar(d <= 1, `${que}: nada se sale de la pantalla a lo ancho`);
};
/** Deja la pieza arriba de la pantalla, para que la foto empiece en ella. */
const arriba = (p, marca) =>
  p.getByTestId(marca).evaluate((e) => e.scrollIntoView({ block: 'start' }));
const quieta = async (p) => {
  await p.evaluate(() => document.activeElement?.blur());
  await p.waitForTimeout(400);
};

async function guardar(buffer, nombre, idioma, publica, ancho = 1100) {
  const base = publica ? `gerente-casos-${nombre}-${idioma}` : `casos-soporte-${nombre}-${idioma}`;
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
  fs.writeFileSync(
    join(publica ? ORIGINALES_PUBLICAS : ORIGINALES_PRIVADAS, `${base}.png`),
    buffer,
  );
  const webp = publica
    ? await sharp(buffer)
        .resize({ width: ancho, withoutEnlargement: true })
        .webp({ quality: 60, effort: 6 })
        .toBuffer()
    : await sharp(buffer).webp({ quality: 82 }).toBuffer();
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion de capturas
  fs.writeFileSync(join(publica ? PUBLICAS : CAPTURAS_PRIVADAS, `${base}.webp`), webp);
  console.log(publica ? 'captura pública:' : 'captura privada:', `${base}.webp`);
}

// ───────────────────────── «Mis casos»: el panel del Gerente ────────────────────────────────────────
async function delGerente(idioma, casos, galleta) {
  const en = idioma === 'en';
  const t = T[idioma];
  const direccion = `${PANEL}${en ? '/manager' : '/es/gerente'}?vista=casos`;
  const sesion = [{ name: galleta.nombre, value: galleta.valor }];
  const numero = (c) => Number(c.slice(2));

  const { ctx, p } = await pagina(idioma, 1280, sesion);
  await p.goto(direccion, { waitUntil: 'networkidle' });
  await p.getByTestId(`mi-caso-${numero(casos.espera)}`).waitFor();
  afirmar(
    (await p.getByTestId('mis-casos-codigo').innerText()).includes(t.codigo),
    `${idioma}: «Mis casos» muestra el código de soporte ${t.codigo}`,
  );
  afirmar(
    (await p.getByTestId('mis-casos').innerText()).includes(casos.espera),
    `${idioma}: el Gerente ve su caso con su número (${casos.espera})`,
  );
  afirmar(
    !(await p.getByTestId('mis-casos').innerText()).includes(t.espera.interna.slice(0, 30)),
    `${idioma}: la nota interna no aparece en la lista del Gerente`,
  );
  await arriba(p, 'mis-casos');
  await quieta(p);
  await guardar(await p.screenshot(), 'lista', idioma, true);

  // El caso que espera al Gerente: las cuatro partes y «Te toca a ti».
  await p.getByTestId(`mi-caso-${numero(casos.espera)}`).click();
  await p.getByTestId('mi-caso-te-toca').waitFor();
  const cuerpo = await p.getByTestId('mi-caso').innerText();
  afirmar(cuerpo.includes(t.espera.teToca), `${idioma}: el caso dice qué le toca al Gerente`);
  afirmar(
    !cuerpo.includes(t.espera.interna.slice(0, 30)),
    `${idioma}: la nota interna no aparece en el caso del Gerente`,
  );
  await arriba(p, 'mi-caso');
  await quieta(p);
  await guardar(await p.screenshot(), 'caso', idioma, true);

  // Preguntarle a Camila por el conductor: contesta el punto real del caso.
  await p.getByRole('button', { name: en ? 'Back to my cases' : 'Volver a mis casos' }).click();
  const casilla = p.getByTestId('mis-casos-preguntar').locator('textarea');
  await casilla.fill(t.pregunta);
  await p
    .getByTestId('mis-casos-preguntar')
    .getByRole('button', { name: en ? 'Ask' : 'Preguntar', exact: true })
    .click();
  await p.getByTestId('camila-respuesta').waitFor({ timeout: 20_000 });
  const respuesta = await p.getByTestId('camila-respuesta').innerText();
  afirmar(
    respuesta.includes(casos.espera),
    `${idioma}: Camila contesta con el caso ${casos.espera} y su punto real`,
  );
  afirmar(
    !/asistente virtual|inteligencia artificial|virtual assistant|\bbot\b|\bAI\b/i.test(respuesta),
    `${idioma}: Camila no se presenta como máquina (C-CAMILA-SIN-AVISO)`,
  );
  await arriba(p, 'mis-casos');
  await quieta(p);
  await guardar(await p.screenshot(), 'camila', idioma, true);
  await ctx.close();

  // En el celular: lo mismo, uno debajo del otro, y nada se sale a lo ancho.
  const cel = await pagina(idioma, 375, sesion);
  await cel.p.goto(direccion, { waitUntil: 'networkidle' });
  await cel.p.getByTestId(`mi-caso-${numero(casos.espera)}`).waitFor();
  await arriba(cel.p, 'mis-casos');
  await quieta(cel.p);
  await sinDesborde(cel.p, `«Mis casos» a 375 px (${idioma})`);
  await guardar(await cel.p.screenshot(), 'celular', idioma, true, 480);
  await cel.p.getByTestId(`mi-caso-${numero(casos.espera)}`).click();
  await cel.p.getByTestId('mi-caso-te-toca').waitFor();
  await sinDesborde(cel.p, `un caso a 375 px (${idioma})`);
  await cel.p.screenshot({ path: join(REVISAR, `gerente-caso-375-${idioma}.png`), fullPage: true });
  await cel.ctx.close();
}

/** La prueba de punta a punta: el Gerente contesta en su caso y el caso se mueve de verdad. */
async function gerenteContesta(idioma, casos, galleta) {
  const t = T[idioma];
  const numero = Number(casos.proceso.slice(2));
  const { ctx, p } = await pagina(idioma, 1280, [{ name: galleta.nombre, value: galleta.valor }]);
  await p.goto(`${PANEL}${idioma === 'en' ? '/manager' : '/es/gerente'}?vista=casos`, {
    waitUntil: 'networkidle',
  });
  await p.getByTestId(`mi-caso-${numero}`).click();
  await p.getByTestId('mi-caso').locator('textarea').fill(t.mensaje);
  await p
    .getByTestId('mi-caso')
    .getByRole('button', { name: idioma === 'en' ? 'Send' : 'Enviar', exact: true })
    .click();
  await p.getByTestId('mi-caso').getByText(t.mensaje).first().waitFor({ timeout: 20_000 });
  const visto = exigir(await admin('GET', `/${casos.proceso}`), 'ver el caso');
  afirmar(
    visto.publico.some((n) => n.autor === 'gerente' && n.texto.includes(t.mensaje)),
    `${idioma}: lo que escribió el Gerente quedó anotado en ${casos.proceso}`,
  );
  await p.screenshot({ path: join(REVISAR, `gerente-contesta-${idioma}.png`), fullPage: true });
  await ctx.close();
}

// ───────────────────────── «Casos»: el superadmin ───────────────────────────────────────────────────
async function delSuperadmin(idioma, casos) {
  const en = idioma === 'en';
  const t = T[idioma];
  const sesion = [{ name: 'tumbite_sesion', value: dueno }];
  const { ctx, p } = await pagina(idioma, 1280, sesion);
  await p.goto(`${BASE}/cases`, { waitUntil: 'networkidle' });
  await p.getByTestId('caso-alarma').first().waitFor();
  const lista = await p.getByTestId('casos').innerText();
  afirmar(
    lista.includes(casos.espera) && lista.includes(t.gerente),
    `${idioma}: «Casos» muestra el caso ${casos.espera} con quien lo pidió (${t.gerente})`,
  );
  afirmar(
    lista.includes(en ? 'Sample City' : 'Ciudad de ejemplo'),
    `${idioma}: cada tarjeta dice su ciudad`,
  );
  // El primer toque en el panel solo activa la alarma de avisos (y mueve la página): se da en el título.
  await p.getByRole('heading', { level: 1 }).click();
  await quieta(p);
  await guardar(await p.screenshot(), 'lista', idioma, false);

  await p.goto(`${BASE}/cases/${casos.espera}`, { waitUntil: 'networkidle' });
  await p.getByTestId('caso-publico').waitFor();
  afirmar(
    (await p.getByTestId('caso-interno').innerText()).includes(t.espera.interna.slice(0, 30)),
    `${idioma}: la nota interna se ve en el superadmin, en su panel aparte`,
  );
  afirmar(
    !(await p.getByTestId('caso-publico').innerText()).includes(t.espera.interna.slice(0, 30)),
    `${idioma}: la nota interna no está en «Lo que ve quien lo pidió»`,
  );
  await p.getByRole('heading', { level: 1 }).click();
  await p.getByTestId('caso-publico').scrollIntoViewIfNeeded();
  await quieta(p);
  await guardar(await p.screenshot(), 'detalle', idioma, false);

  await arriba(p, 'caso-anotar');
  await quieta(p);
  await guardar(await p.screenshot(), 'paso', idioma, false);

  await p
    .getByRole('button', {
      name: en ? `Close ${t.gerente}’s case` : `Cerrar el caso de ${t.gerente}`,
    })
    .click();
  await p.getByTestId('caso-cerrar').waitFor();
  await arriba(p, 'caso-cerrar');
  await quieta(p);
  await guardar(await p.screenshot(), 'cerrar', idioma, false);

  await p.goto(`${BASE}/cases`, { waitUntil: 'networkidle' });
  await p.getByTestId('caso-alarma').first().waitFor();
  await p.getByRole('heading', { level: 1 }).click();
  await p.getByRole('tab', { name: en ? 'What we learned' : 'Lo aprendido' }).click();
  await p.getByTestId('casos-aprendido').getByText(t.resuelto.solucion).first().waitFor();
  afirmar(true, `${idioma}: «Lo aprendido» guarda cómo se resolvió el caso cerrado`);
  await quieta(p);
  await guardar(await p.screenshot(), 'aprendido', idioma, false);
  await ctx.close();

  const cel = await pagina(idioma, 375, sesion);
  await cel.p.goto(`${BASE}/cases`, { waitUntil: 'networkidle' });
  await cel.p.getByTestId('caso-alarma').first().waitFor();
  await sinDesborde(cel.p, `«Casos» a 375 px (${idioma})`);
  await cel.p.screenshot({ path: join(REVISAR, `super-casos-375-${idioma}.png`), fullPage: true });
  await cel.p.goto(`${BASE}/cases/${casos.espera}`, { waitUntil: 'networkidle' });
  await cel.p.getByTestId('caso-publico').waitFor();
  await sinDesborde(cel.p, `el detalle de un caso a 375 px (${idioma})`);
  await cel.p.screenshot({ path: join(REVISAR, `super-caso-375-${idioma}.png`), fullPage: true });
  await cel.ctx.close();
}

// ───────────────────────── «Escrito en la app»: el filtro y la marca a mano ───────────────────────────
/** El Gerente abre un caso en «Mis casos» y el equipo lo busca por el filtro y lo marca. */
async function laMarcaDeLaApp(idioma, galleta) {
  const m = T[idioma].marca;
  const g = await pagina(idioma, 1280, [{ name: galleta.nombre, value: galleta.valor }]);
  await g.p.goto(`${PANEL}${idioma === 'en' ? '/manager' : '/es/gerente'}?vista=casos`, {
    waitUntil: 'networkidle',
  });
  const caja = g.p.getByTestId('mis-casos-preguntar');
  await caja.locator('textarea').fill(m.pide);
  await caja.getByRole('button', { name: m.abrir }).click();
  await g.p.getByTestId('camila-respuesta').waitFor({ timeout: 20_000 });
  const [caso] = /C-\d+/.exec(await g.p.getByTestId('camila-respuesta').innerText()) ?? [];
  afirmar(caso, `${idioma}: el Gerente abrió su caso en «Mis casos» (${caso})`);
  await g.ctx.close();

  for (const ancho of [375, 1280]) {
    const { ctx, p } = await pagina(idioma, ancho, [{ name: 'tumbite_sesion', value: dueno }]);
    p.on('dialog', (d) => void d.accept());
    /** La foto llega hasta el final de la pieza: lo de abajo no es de este paso. */
    const foto = async (nombre, pieza) => {
      await quieta(p);
      await sinDesborde(p, `${nombre} a ${ancho} px (${idioma})`);
      const c = await pieza.boundingBox();
      const clip = { x: 0, y: 0, width: ancho, height: Math.ceil(c.y + c.height + 16) };
      if (ancho === 1280) await guardar(await p.screenshot({ clip }), nombre, idioma, false);
      else await p.screenshot({ path: join(REVISAR, `${nombre}-375-${idioma}.png`) });
    };
    const recuadro = p.locator('.casos-panel').first();
    await p.goto(`${BASE}/cases`, { waitUntil: 'networkidle' });
    await p.getByRole('heading', { level: 1 }).click();
    await p.getByLabel(m.estado, { exact: true }).selectOption({ label: m.filtro });
    await p.getByRole('button', { name: m.ver }).first().waitFor();
    await foto('filtro-app', p.getByTestId(`caso-${caso}`));
    await p.getByRole('button', { name: m.ver }).first().click();
    await p.getByRole('button', { name: m.marcar }).waitFor();
    await foto('marcar-app', recuadro);
    await p.getByRole('button', { name: m.marcar }).click();
    await p.getByRole('status').filter({ hasText: m.listo }).waitFor();
    await p.getByTestId('caso-de-la-app').waitFor();
    const aire = await p.getByTestId('caso-marca-app').evaluate((e) => {
      const [texto, boton] = [e.querySelector('p'), e.querySelector('button')];
      return boton.getBoundingClientRect().top - texto.getBoundingClientRect().bottom;
    });
    afirmar(aire >= 8, `${idioma}/${ancho}: el botón queda separado del texto (${aire} px)`);
    await foto('marcado-app', recuadro);
    // Sin la marca otra vez, para la pasada del otro ancho.
    await p.getByTestId('caso-marca-app').getByRole('button').click();
    await p.getByTestId('caso-de-la-app').waitFor({ state: 'detached' });
    await ctx.close();
  }
}

// ───────────────────────── «Mis casos» del Fleet Partner: al final de su pantalla «Fleet Partner» ─────
/** La cuenta de prueba no ha dicho dónde vive: la pregunta del panel se deja para después. */
async function sinPreguntaDeCiudad(p, idioma) {
  const ahoraNo = p.getByRole('button', {
    name: idioma === 'en' ? 'Not now' : 'Ahora no',
    exact: true,
  });
  if (await ahoraNo.isVisible().catch(() => false)) await ahoraNo.click();
}
async function delFleetPartner(idioma, casos, flota) {
  const t = T[idioma];
  const sesion = [{ name: 'tumbite_sesion', value: flota.token }];
  // C-CAPTURAS-POR-IDIOMA: la cuenta se llama como en su idioma (arriba a la derecha sale su nombre).
  await sql(`UPDATE usuarios SET nombre = '${t.flota.nombre}' WHERE correo = '${CORREO_FLOTA}'`);
  const { ctx, p } = await pagina(idioma, 1280, sesion);
  await p.goto(`${PANEL}/panel/fleet`, { waitUntil: 'networkidle' });
  await sinPreguntaDeCiudad(p, idioma);
  await p.getByTestId(`mi-caso-${Number(casos.deFlota.slice(2))}`).waitFor();
  const texto = await p.getByTestId('mis-casos').innerText();
  afirmar(
    (await p.getByTestId('mis-casos-codigo').innerText()).includes(t.flota.codigo),
    `${idioma}: el Fleet Partner ve su código de soporte ${t.flota.codigo}`,
  );
  afirmar(
    texto.includes(casos.deFlota) && !texto.includes(casos.espera),
    `${idioma}: el Fleet Partner ve su caso (${casos.deFlota}) y no los del Gerente`,
  );
  afirmar(
    !texto.includes(t.flota.interna.slice(0, 30)),
    `${idioma}: la nota interna no aparece en «Mis casos» del Fleet Partner`,
  );
  await arriba(p, 'mis-casos');
  await quieta(p);
  // La pantalla es corta y «Mis casos» no llega arriba: la foto empieza en su título (lo de encima es
  // el código de la flota con la dirección del servidor local, que no va en una captura pública).
  const caja = await p.getByTestId('mis-casos').boundingBox();
  const desde = Math.max(0, Math.floor((caja?.y ?? 0) - 24));
  await guardar(
    await p.screenshot({ clip: { x: 0, y: desde, width: 1280, height: 900 - desde } }),
    'flota',
    idioma,
    true,
  );
  // El aviso de «Confirmar mi correo»: sale cuando el correo de la cuenta está sin confirmar.
  await sql(`UPDATE usuarios SET correo_confirmado_en = NULL WHERE correo = '${CORREO_FLOTA}'`);
  try {
    await p.reload({ waitUntil: 'networkidle' });
    await sinPreguntaDeCiudad(p, idioma);
    await p.getByTestId('mis-casos-confirmar-correo').waitFor();
    // «Mis casos» queda justo debajo de la barra de arriba, que es fija: así no tapa la tarjeta del
    // código de soporte ni se cuela lo de encima (la dirección del servidor local).
    const barra = await p.evaluate(() => {
      const fija = [...document.querySelectorAll('header, [class*="barra"], [class*="topbar"]')]
        .map((e) => ({
          r: e.getBoundingClientRect(),
          pos: document.defaultView.getComputedStyle(e).position,
        }))
        .filter((x) => (x.pos === 'sticky' || x.pos === 'fixed') && x.r.top <= 0 && x.r.width > 600)
        .sort((a, b) => b.r.bottom - a.r.bottom)[0];
      return fija ? Math.ceil(fija.r.bottom) : 0;
    });
    afirmar(barra > 0, `${idioma}: se midió la barra de arriba (${barra} px)`);
    await p.getByTestId('mis-casos').evaluate((e, alto) => {
      e.style.scrollMarginTop = `${alto + 12}px`;
      e.scrollIntoView({ block: 'start' });
    }, barra);
    await quieta(p);
    const caja = await p.getByTestId('mis-casos').boundingBox();
    afirmar(
      (caja?.y ?? 0) >= barra,
      `${idioma}: la barra de arriba no tapa «Mis casos» en la captura del aviso`,
    );
    await guardar(await p.screenshot(), 'confirmar', idioma, true);
  } finally {
    await sql(
      `UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE correo = '${CORREO_FLOTA}'`,
    );
  }
  await ctx.close();
  const cel = await pagina(idioma, 375, sesion);
  await cel.p.goto(`${PANEL}/panel/fleet`, { waitUntil: 'networkidle' });
  await sinPreguntaDeCiudad(cel.p, idioma);
  await cel.p.getByTestId('mis-casos').waitFor();
  await sinDesborde(cel.p, `«Mis casos» del Fleet Partner a 375 px (${idioma})`);
  await cel.ctx.close();
}

let restaurar = async () => {};
try {
  const usuarioId = await gerenteDePrueba();
  const galleta = await sesionGerente();
  const flota = await flotaDePrueba();
  for (const idioma of ['es', 'en']) {
    console.log(`Casos de soporte (${idioma})`);
    const s = await sembrar(idioma, usuarioId, flota);
    restaurar = s.restaurar;
    if (process.env.SOLO === 'marca') {
      await laMarcaDeLaApp(idioma, galleta);
      await restaurar();
      restaurar = async () => {};
      continue;
    }
    // Otra ciudad no ve nada: sin sesión, la ruta responde 401.
    afirmar(
      (await llamar('GET', '/datos/agent/cases')).estado === 401,
      `${idioma}: sin sesión, «Mis casos» responde 401`,
    );
    await delGerente(idioma, s.casos, galleta);
    await delFleetPartner(idioma, s.casos, flota);
    await delSuperadmin(idioma, s.casos);
    await laMarcaDeLaApp(idioma, galleta);
    await gerenteContesta(idioma, s.casos, galleta);
    await restaurar();
    restaurar = async () => {};
  }
} finally {
  await restaurar().catch(() => null);
  await navegador.close();
}
if (errores.length) {
  console.error('Errores de consola o de página:\n' + errores.join('\n'));
  process.exit(1);
}
console.log('Todo bien: sin errores de consola.');
