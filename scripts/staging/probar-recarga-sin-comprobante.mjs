#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion de la Mac del equipo: rutas fijas del propio guion, sin entrada de terceros */
/* global document, scrollY, window -- lo que corre dentro de la página */
// La recarga sin comprobante, de punta a punta y en tamaño de celular (C-RECARGA-SIN-COMPROBANTE,
// 31 dic 2026) — países con pago móvil, hoy Venezuela. Es la prueba que pide el tesorero ANTES de que
// alguien encienda el botón en producción. Con el Gerente de demostración (armar-gerente-demo.mjs) y sus
// conductores ficticios, en el SITIO DE PRUEBAS:
//   apagado, el botón no existe → el equipo lo enciende ahí con 6 US$ por recarga y 20 al día → el Gerente
//   entra a su panel a 375 px, busca al conductor, escribe bolívares y referencia, sube la captura y
//   confirma con su PIN → el saldo del conductor, la deuda del Gerente y la recarga cuadran → el mismo
//   toque otra vez no hace otra → la misma referencia no pasa, ni al mismo ni a otro conductor → más del
//   tope no pasa → una venta igual en efectivo se pregunta una vez, y con «es otro pago» sí entra → se
//   deshace todo y los saldos vuelven a donde estaban; el pago deshecho queda en «Pagos reportados», ahí se
//   confirma otra vez, se deshace y se rechaza, para no dejar ninguna tarjeta abierta.
// Al terminar (siempre): se anulan las ventas de esta vuelta, el interruptor vuelve a quedar APAGADO y se
// comprueba que el botón ya no está. No prueba «fondo insuficiente» ni el tope de 24 horas: los cubre
// recargaSinComprobante.test.ts.
// Nunca toca producción: el servidor es uno solo y está escrito aquí.
// Uso: PIN_GERENTE=… node scripts/staging/probar-recarga-sin-comprobante.mjs [--ensayo] [--guia]
//   --ensayo: no cambia nada; entra, mira que el botón no esté y sale.
//   --guia: además rehace las capturas de la guía pública del Gerente (docs/capturas-almacen).
// Las lecturas de saldos usan ~/.config/tumbite/leer-staging-solo-lectura.mjs (un SELECT, solo pruebas).
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { pedirConReintento } from './pedirConReintento.mjs';

const URL_PRUEBAS = 'https://staging.tumbite.com';
const ENSAYO = process.argv.includes('--ensayo');
const PIN = process.env.PIN_GERENTE ?? '';
if (!/^\d{4}$/.test(PIN)) {
  console.error('Falta PIN_GERENTE (el del Gerente de demostración).');
  process.exit(2);
}
const GUIA = process.argv.includes('--guia');
const RAIZ = join(import.meta.dirname, '..', '..');
const GERENTE = { id: 'zz-dgz-ag', celular: '0412-0000201', zona: 'VE-ZZ-DEMO-GERENTE' };
const REGLAS = { activa: true, maximo: 600, maximoDia: 2_000 };
const FOTOS = join(homedir(), 'Documents', 'Entregas', 'Divoox', 'recarga-sin-comprobante');
const COMPROBANTE = readFileSync(
  join(import.meta.dirname, '..', '..', 'e2e', 'recorrido', 'fotos', 'comprobante-pago-es.jpg'),
);
const { leerStaging } = await import(
  pathToFileURL(join(homedir(), '.config', 'tumbite', 'leer-staging-solo-lectura.mjs')).href
);

const exigir = (cond, texto) => {
  if (!cond) throw new Error(texto);
};
const igual = (visto, esperado, que) =>
  exigir(
    visto === esperado,
    `${que}: esperaba ${JSON.stringify(esperado)} y llegó ${JSON.stringify(visto)}`,
  );
const paso = (texto) => console.log(`✓ ${texto}`);
/** Los ids que viajan en una consulta: solo letras, números y guiones. */
const limpio = (id) => {
  exigir(/^[\w-]{3,64}$/.test(id), 'id raro');
  return id;
};
const saldoDe = async (conductor) =>
  Number(
    (
      await leerStaging(
        `SELECT COALESCE(SUM(monto), 0) AS n FROM libro WHERE cuenta_id = '${limpio(conductor)}' AND bolsillo = 'prepago'`,
      )
    )[0].n,
  );
const libroDelGerente = async (cuenta) =>
  Number(
    (
      await leerStaging(
        `SELECT COALESCE(SUM(monto), 0) AS n FROM agente_libro WHERE agente_id = '${GERENTE.id}' AND cuenta = '${cuenta}'`,
      )
    )[0].n,
  );
const deudaDelGerente = () => libroDelGerente('deuda');

async function api(metodo, ruta, cuerpo, token) {
  const r = await pedirConReintento(`${URL_PRUEBAS}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  exigir(r.ok, `${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}

const equipo = (
  await api('POST', '/datos/cuentas/entrar', {
    correo: 'demo.soporte@ejemplo.com',
    clave: process.env.CLAVE_DEMO ?? 'Demo2026!',
  })
).token;
const interruptor = (reglas) =>
  api('PUT', '/datos/admin/paises/VE', { recargaSinComprobante: reglas }, equipo);

if (!ENSAYO) mkdirSync(FOTOS, { recursive: true });
const navegador = await chromium.launch();
const ctx = await navegador.newContext({
  viewport: { width: 375, height: 812 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'es-VE',
  baseURL: URL_PRUEBAS,
  extraHTTPHeaders: { 'x-idioma': 'es' }, // como la pantalla: los avisos, en español
});
await ctx.addInitScript(() => localStorage.setItem('tumbite.idioma', 'es'));
const p = await ctx.newPage();
const errores = [];
p.on('pageerror', (e) => errores.push(String(e)));

/** Las rutas del Gerente, con la misma sesión de la pantalla. */
async function gerente(metodo, ruta, data, extra = {}) {
  const r = await ctx.request.fetch(`/datos/agent/${ruta}`, { method: metodo, data, ...extra });
  return { estado: r.status(), d: await r.json().catch(() => ({})) };
}
const ok = (r, que) => {
  exigir(r.estado >= 200 && r.estado < 300, `${que}: ${r.estado} ${r.d.error ?? ''}`);
  return r.d;
};
const foto = async (nombre) => {
  if (!ENSAYO) await p.screenshot({ path: join(FOTOS, `${nombre}.png`), fullPage: true });
  const sobra = await p.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  exigir(sobra <= 1, `${nombre}: la pantalla se sale ${sobra} px a lo ancho`);
};
/** Una captura de la guía: la pantalla real del celular, con la pieza arriba (datos ficticios). */
async function fotoGuia(nombre, pieza, soloLaPieza = false) {
  if (!GUIA) return;
  await pieza.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 16));
  // Las fotos cargan al asomarse y empujan la pantalla: se espera a las de la pieza.
  for (const img of soloLaPieza ? await pieza.locator('img').all() : [])
    await img.evaluate((e) => e.decode());
  await p.waitForTimeout(400);
  const png = await (soloLaPieza ? pieza : p).screenshot();
  await sharp(png)
    .resize({ width: 480 })
    .webp({ quality: 55, effort: 6 })
    .toFile(join(RAIZ, 'docs', 'capturas-almacen', `recarga-sc-${nombre}-es.webp`));
}
/** El comprobante de ejemplo que dice lo mismo que la pantalla (la guía pide compararlos). */
const comprobanteIgual = (bs, referencia) => {
  const linea = (y, titulo, valor) =>
    `<text x="30" y="${y}" font-size="22" fill="#666b73">${titulo}</text><text x="30" y="${y + 36}" font-size="28" fill="#101010">${valor}</text>`;
  return sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="760" font-family="Helvetica, Arial, sans-serif"><rect width="540" height="760" fill="#fff"/><rect width="540" height="110" fill="#101010"/><text x="30" y="66" font-size="30" fill="#fff">Pago recibido (ejemplo)</text>${linea(190, 'Operación', 'Pago móvil')}${linea(295, 'Monto', bs)}${linea(400, 'Referencia', referencia)}</svg>`,
    ),
  )
    .jpeg()
    .toBuffer();
};
async function abrirRecargas() {
  await p.goto('/es/gerente');
  await p.locator('.agente-pestanas').waitFor({ timeout: 30_000 });
  await Promise.all([
    p.waitForResponse((r) => r.url().endsWith('/datos/agent/recharges')),
    p.locator('.agente-pestanas button', { hasText: 'Recargas' }).first().click(),
  ]);
}
/** Las tarjetas que escribió este Gerente con el botón y siguen por atender. */
const abiertas = () =>
  leerStaging(
    `SELECT id, conductor_id FROM recargas_pago_movil WHERE agente_id = '${GERENTE.id}' AND origen = 'gerente' AND estado = 'pendiente'`,
  );
async function cerrarTarjetas() {
  for (const x of await abiertas())
    ok(
      await gerente('POST', `recharges/${limpio(x.id)}/reject`, { motivo: 'Prueba completa' }),
      `rechazar ${x.id}`,
    );
  igual((await abiertas()).length, 0, 'tarjetas del botón por atender');
}
/** Una captura distinta cada vez: el servidor no acepta la misma dos veces. */
const captura = () => Buffer.concat([COMPROBANTE, randomBytes(16)]);
// Empieza por ceros: se ve que es de ejemplo.
const referenciaNueva = () => `000${randomInt(1_000_000_000, 9_999_999_999)}`;

let encendido = false;
/** La ciudad de demostración tal como estaba, si esta vuelta la puso en prepago. */
let ciudadAntes = null;
const ponerCiudad = (c, pagaEn) =>
  api(
    'PUT',
    `/datos/admin/agentes-ciudad/${GERENTE.zona}`,
    {
      activo: Boolean(c.activo),
      pagaEn,
      minimo: Number(c.minimo),
      topeConductorDia: Number(c.tope_conductor_dia),
      comisionBp: c.comision_bp,
      dobleFirmaDesde: c.doble_firma_desde,
      comisionSaldo: c.comision_saldo,
    },
    equipo,
  );
/** «Mi caja» y «Mi billetera» como las ve el Gerente: lo vendido hoy, lo cobrado y si cuadra. */
async function cajaYBilletera(que) {
  const { caja, billetera } = ok(await gerente('GET', 'cash'), 'caja');
  exigir(billetera.cuadre.cuadra, `${que}: la billetera no cuadra con el libro`);
  igual(caja.deuda, await deudaDelGerente(), `${que}: la deuda de «Mi caja»`);
  return {
    cobrado: billetera.cobrado.usd + billetera.cobrado.usdDeBs,
    ventas: billetera.cobrado.ventas,
  };
}
let fallo = null;
const ventas = [];

/** El mismo camino de la pantalla, por la ruta: para los frenos que se repiten. */
async function acreditar({ telefono, bs, tasa, referencia, idem = randomUUID(), esOtroPago }) {
  const { conductor } = ok(await gerente('POST', 'drivers/find', { telefono }), 'buscar');
  const subida = ok(
    await gerente('POST', `recharges/missing/photo?conductor=${conductor.id}`, captura(), {
      headers: { 'content-type': 'image/jpeg' },
    }),
    'subir la captura',
  );
  const cuerpo = {
    idem,
    conductorId: conductor.id,
    bs,
    tasaVista: tasa,
    referencia,
    captura: subida.captura,
    pin: PIN,
    ...(esOtroPago ? { esOtroPago: true } : {}),
  };
  const r = await gerente('POST', 'recharges/missing', cuerpo);
  if (r.d.recibo?.ventaId && !ventas.includes(r.d.recibo.ventaId)) ventas.push(r.d.recibo.ventaId);
  return { ...r, cuerpo };
}
const seNiega = (r, campo, que) => {
  igual(r.estado, 409, `${que} (${r.d.error ?? 'sin mensaje'})`);
  igual(r.d.campo, campo, `${que}, campo`);
  paso(`${que}: «${r.d.error}»`);
};

try {
  // ── 1. Entrar como en el celular. ──
  await p.goto('/es/gerente');
  await p.locator('input[type="tel"]').first().fill(GERENTE.celular);
  await p.getByTestId('agente-entrar-enviar').click();
  const aviso = p.getByTestId('agente-codigo-prueba');
  await aviso.waitFor({ timeout: 30_000 });
  const codigo = /\d{6}/.exec(await aviso.innerText())?.[0] ?? '';
  await p.locator('#agente-codigo-entrada').fill(codigo);
  await p.getByTestId('agente-pin-entrada').fill(PIN);
  await p.locator('form button[type="submit"]').click();
  await p.locator('.agente-pestanas').waitFor({ timeout: 30_000 });
  paso('el Gerente entra con su celular, el código y su PIN');

  // ── 2. Apagado, el botón no existe. ──
  await abrirRecargas();
  await p.waitForLoadState('networkidle');
  igual(await p.getByTestId('sin-comprobante-abrir').count(), 0, 'apagado, el botón');
  paso('apagado: el botón no aparece');
  if (ENSAYO) {
    const v = ok(await gerente('GET', 'recharges'), 'bandeja');
    console.log(
      'sinComprobante' in v
        ? 'El servidor de pruebas YA tiene la función: se puede correr completa.'
        : 'El servidor de pruebas TODAVÍA no tiene la función.',
    );
  } else {
    await cerrarTarjetas(); // lo que dejara una vuelta cortada
    const dos = (
      await leerStaging(
        `SELECT u.id, u.telefono FROM repartidores r JOIN usuarios u ON u.id = r.usuario_id WHERE r.zona_id = '${GERENTE.zona}' AND u.activo = 1 AND u.telefono LIKE '+58414000021%' AND u.id <> 'zz-dgz-c7' ORDER BY u.telefono LIMIT 2`,
      )
    ).map((x) => ({ id: x.id, telefono: x.telefono }));
    igual(dos.length, 2, 'conductores de demostración');
    const [uno, otro] = dos;
    const antes = {
      uno: await saldoDe(uno.id),
      otro: await saldoDe(otro.id),
      deuda: await deudaDelGerente(),
      fondo: await libroDelGerente('fondo'),
      caja: await cajaYBilletera('antes'),
    };

    // ── 3. El equipo lo enciende, solo en el sitio de pruebas. ──
    encendido = true;
    await interruptor(REGLAS);
    await abrirRecargas();
    await p.getByTestId('sin-comprobante-abrir').waitFor({ timeout: 20_000 });
    paso('encendido en pruebas: el botón aparece');
    const opcion = ok(await gerente('GET', 'recharges'), 'bandeja').sinComprobante;
    exigir(opcion?.tasa?.tasa > 0, 'no hay tasa del día en pruebas: ponla en el superadmin');
    igual(opcion.maximo, REGLAS.maximo, 'el tope por recarga');
    const tasa = opcion.tasa.tasa;
    const enBs = (centavos) => Math.round(centavos * tasa);

    // ── 4. La recarga, en la pantalla del celular. ──
    const monto = Math.max(300, opcion.minimo);
    const referencia = referenciaNueva();
    await fotoGuia('boton', p.getByTestId('agente-recargas'));
    await p.getByTestId('sin-comprobante-abrir').click();
    const tarjeta = p.getByTestId('sin-comprobante');
    await foto('1-buscar-conductor');
    await tarjeta.locator('input[type="tel"]').fill(uno.telefono.replace('+58', '0'));
    await tarjeta.locator('button[type="submit"]').click();
    await p.getByTestId('sin-comprobante-conductor').waitFor({ timeout: 20_000 });
    await p
      .getByTestId('sin-comprobante-bs')
      .fill((enBs(monto) / 100).toFixed(2).replace('.', ','));
    await p.getByTestId('sin-comprobante-referencia').fill(referencia);
    await p.getByTestId('sin-comprobante-captura').setInputFiles({
      name: 'captura.jpg',
      mimeType: 'image/jpeg',
      buffer: await comprobanteIgual(
        `Bs ${(enBs(monto) / 100).toLocaleString('es-VE', { minimumFractionDigits: 2 })}`,
        referencia,
      ),
    });
    await p.waitForFunction(
      () => !document.querySelector('[data-testid="sin-comprobante-revisar"]')?.disabled,
      undefined,
      { timeout: 30_000 },
    );
    await foto('2-datos-del-pago');
    await fotoGuia('pago', tarjeta);
    await p.getByTestId('sin-comprobante-revisar').click();
    await p.locator('#sin-comprobante-pin').fill(PIN);
    await foto('3-confirmar-con-pin');
    await fotoGuia('confirmar', tarjeta);
    const [respuesta] = await Promise.all([
      p.waitForResponse((r) => r.url().endsWith('/datos/agent/recharges/missing')),
      p.getByTestId('sin-comprobante-acreditar').click(),
    ]);
    const hecho = await respuesta.json();
    igual(respuesta.status(), 201, `acreditar (${hecho.error ?? ''})`);
    ventas.push(hecho.recibo.ventaId);
    await p.waitForLoadState('networkidle');
    await foto('4-acreditada');
    await fotoGuia('acreditada', p.getByTestId('agente-recargas'));
    const enviado = respuesta.request().postDataJSON();
    const acreditado = hecho.recibo.monto;
    exigir(
      Math.abs(acreditado - monto) <= 1,
      `se acreditaron ${acreditado} y se esperaban ${monto}`,
    );
    igual(await saldoDe(uno.id), antes.uno + acreditado, 'el saldo del conductor');
    igual(await deudaDelGerente(), antes.deuda + acreditado, 'la deuda del Gerente');
    const conVenta = await cajaYBilletera('acreditada');
    igual(conVenta.cobrado, antes.caja.cobrado + acreditado, 'lo cobrado en la billetera');
    igual(conVenta.ventas, antes.caja.ventas + 1, 'las ventas de la billetera');
    paso('«Mi caja» y la billetera del Gerente muestran esa venta y cuadran');
    paso(`acreditada desde la pantalla: ${acreditado} centavos, y las dos cuentas cuadran`);

    // ── 5. Los frenos. ──
    const repetido = await gerente('POST', 'recharges/missing', enviado);
    igual(repetido.estado, 201, `el mismo toque otra vez (${repetido.d.error ?? ''})`);
    igual(repetido.d.recibo.ventaId, hecho.recibo.ventaId, 'el mismo toque, la misma venta');
    igual(await saldoDe(uno.id), antes.uno + acreditado, 'el saldo tras repetir el toque');
    paso('el mismo toque otra vez no acredita de nuevo');
    const base = { telefono: otro.telefono, bs: enBs(monto), tasa };
    seNiega(
      await acreditar({ ...base, telefono: uno.telefono, referencia }),
      'referencia',
      'la misma referencia al mismo conductor',
    );
    seNiega(
      await acreditar({ ...base, referencia: `00${referencia}` }),
      'referencia',
      'la misma referencia, con ceros delante, a otro conductor',
    );
    seNiega(
      await acreditar({ ...base, bs: enBs(REGLAS.maximo + 50), referencia: referenciaNueva() }),
      'bs',
      'más del tope por recarga',
    );
    igual(await saldoDe(otro.id), antes.otro, 'el saldo del otro conductor, sin tocar');

    // ── 6. Una venta igual en efectivo: pregunta una vez, y confirmada entra. ──
    const efectivo = ok(
      await gerente('POST', 'sales', {
        conductorId: otro.id,
        monto,
        idem: randomUUID(),
        medio: 'efectivo',
        cobradoEn: 'USD',
        pin: PIN,
      }),
      'venta en efectivo',
    ).recibo;
    ventas.push(efectivo.ventaId);
    const pago = { ...base, referencia: referenciaNueva() };
    seNiega(await acreditar(pago), 'efectivo', 'mismo monto que una venta en efectivo');
    const confirmado = await acreditar({ ...pago, esOtroPago: true });
    igual(confirmado.estado, 201, `«es otro pago» (${confirmado.d.error ?? ''})`);
    igual(
      await saldoDe(otro.id),
      antes.otro + monto + confirmado.d.recibo.monto,
      'el saldo del otro conductor',
    );
    paso('«es otro pago» confirmado con el PIN sí entra');

    // ── 7. Deshacer todo: los saldos vuelven a donde estaban. ──
    for (const id of [...ventas]) {
      ok(
        await gerente('POST', `sales/${id}/undo`, { pin: PIN, motivo: 'prueba completa' }),
        `deshacer ${id}`,
      );
      ventas.splice(ventas.indexOf(id), 1);
    }
    igual(await saldoDe(uno.id), antes.uno, 'el saldo del primero tras deshacer');
    igual(await saldoDe(otro.id), antes.otro, 'el saldo del segundo tras deshacer');
    igual(await deudaDelGerente(), antes.deuda, 'la deuda del Gerente tras deshacer');
    paso('deshecho: los dos conductores y el Gerente quedaron como estaban');

    // ── 8. Deshecho, el pago espera en «Pagos reportados»: se confirma, se deshace y se rechaza. ──
    const porAtender = await abiertas();
    igual(porAtender.length, 2, 'los pagos deshechos, otra vez por atender');
    if (GUIA) {
      await abrirRecargas();
      const ficha = p.locator('article', { hasText: referencia }).first();
      await ficha.getByTestId('recarga-no').waitFor({ timeout: 20_000 });
      await fotoGuia('deshecha', ficha, true);
    }
    const suya = porAtender.find((x) => x.conductor_id === uno.id);
    const otraVez = ok(
      await gerente('POST', `recharges/${limpio(suya.id)}/approve`, {
        pin: PIN,
        recibido: enviado.bs,
      }),
      'confirmar la tarjeta deshecha',
    ).recibo;
    ventas.push(otraVez.ventaId);
    igual(await saldoDe(uno.id), antes.uno + otraVez.monto, 'el saldo tras confirmar la tarjeta');
    ok(
      await gerente('POST', `sales/${otraVez.ventaId}/undo`, {
        pin: PIN,
        motivo: 'prueba completa',
      }),
      'deshacer la confirmada',
    );
    ventas.pop();
    await cerrarTarjetas();
    igual(await saldoDe(uno.id), antes.uno, 'el saldo del primero al cerrar');
    igual(await saldoDe(otro.id), antes.otro, 'el saldo del segundo al cerrar');
    igual(await deudaDelGerente(), antes.deuda, 'la deuda del Gerente al cerrar');
    const alCerrar = await cajaYBilletera('al cerrar');
    igual(alCerrar.cobrado, antes.caja.cobrado, 'lo cobrado en la billetera al cerrar');
    igual(alCerrar.ventas, antes.caja.ventas, 'las ventas de la billetera al cerrar');
    paso('la tarjeta deshecha se confirma, se deshace y se rechaza; caja y billetera, como antes');

    // ── 9. Donde el saldo es prepago (Ciudad Guayana): sale del fondo y la deuda no sube. ──
    exigir(
      antes.fondo >= REGLAS.maximo,
      'el Gerente de demostración no tiene fondo para el prepago',
    );
    ciudadAntes = (
      await leerStaging(`SELECT * FROM agentes_ciudad WHERE zona_id = '${GERENTE.zona}'`)
    )[0];
    await ponerCiudad(ciudadAntes, 'VES');
    // De paso, el caso del redondeo: 5 dólares en bolívares subidos al centenar, que con tope 5 no cabía.
    const redondo = Math.ceil(enBs(500) / 10_000 + 0.01) * 10_000;
    const prepago = await acreditar({ ...base, bs: redondo, referencia: referenciaNueva() });
    igual(prepago.estado, 201, `acreditar en prepago (${prepago.d.error ?? ''})`);
    const delFondo = prepago.d.recibo.monto;
    exigir(delFondo > 500 && delFondo <= REGLAS.maximo, `el redondeo dio ${delFondo} centavos`);
    paso(`un pago de 5 dólares redondeado (${delFondo} centavos) entra con el tope de 6`);
    igual(await libroDelGerente('fondo'), antes.fondo - delFondo, 'el fondo del Gerente');
    igual(await deudaDelGerente(), antes.deuda, 'en prepago, la deuda no sube');
    igual(await saldoDe(otro.id), antes.otro + delFondo, 'el saldo del conductor en prepago');
    await cajaYBilletera('prepago');
    ok(
      await gerente('POST', `sales/${prepago.d.recibo.ventaId}/undo`, {
        pin: PIN,
        motivo: 'prueba completa',
      }),
      'deshacer en prepago',
    );
    ventas.pop();
    await cerrarTarjetas();
    igual(await libroDelGerente('fondo'), antes.fondo, 'el fondo tras deshacer');
    igual(await deudaDelGerente(), antes.deuda, 'la deuda tras deshacer en prepago');
    igual(await saldoDe(otro.id), antes.otro, 'el saldo del conductor tras deshacer en prepago');
    paso('en prepago sale del fondo, la deuda no sube, y al deshacer el fondo vuelve');
    igual(errores.length, 0, `errores de la pantalla: ${errores.join(' | ')}`);
  }
} catch (e) {
  fallo = e;
  if (!ENSAYO)
    await p.screenshot({ path: join(FOTOS, 'fallo.png'), fullPage: true }).catch(() => undefined);
}

// ── Siempre: nada de esta vuelta queda acreditado y el interruptor queda apagado. ──
const sinCerrar = [];
for (const id of ventas) {
  const r = await gerente('POST', `sales/${id}/undo`, { pin: PIN, motivo: 'cierre de la prueba' });
  if (r.estado >= 300) sinCerrar.push(`venta ${id} sin deshacer: ${r.estado} ${r.d.error ?? ''}`);
}
if (encendido)
  await cerrarTarjetas().catch((e) => sinCerrar.push(`tarjetas de la prueba: ${e.message}`));
if (ciudadAntes)
  try {
    await ponerCiudad(ciudadAntes, ciudadAntes.paga_en);
    const [ya] = await leerStaging(
      `SELECT paga_en FROM agentes_ciudad WHERE zona_id = '${GERENTE.zona}'`,
    );
    igual(ya.paga_en, ciudadAntes.paga_en, 'la moneda de la ciudad de demostración');
    paso('la ciudad de demostración quedó como estaba');
  } catch (e) {
    sinCerrar.push(`la ciudad de demostración: ${e.message}`);
  }
if (encendido)
  try {
    await interruptor({ ...REGLAS, activa: false });
    await abrirRecargas();
    await p.waitForLoadState('networkidle');
    igual(await p.getByTestId('sin-comprobante-abrir').count(), 0, 'apagado otra vez, el botón');
    paso('apagado otra vez en el sitio de pruebas');
  } catch (e) {
    sinCerrar.push(`el interruptor de pruebas: ${e.message}`);
  }
await navegador.close();
for (const x of sinCerrar) console.error(`✗ quedó abierto: ${x}`);
if (fallo) console.error(`✗ ${fallo.message}`);
if (fallo || sinCerrar.length) process.exit(1);
console.log(ENSAYO ? 'Ensayo en verde.' : `Prueba completa en verde. Capturas: ${FOTOS}`);
