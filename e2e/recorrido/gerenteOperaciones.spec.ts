import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { APIRequestContext, Browser, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { sqlLocal } from './sqlLocal';

/**
 * C-GERENTE-OPERACIONES (8 dic 2026, orden de Richard): el Gerente de Operaciones en las pantallas
 * de verdad, a 375 px, en español y en inglés. El Gerente de Zona lo agrega desde su pestaña
 * «Operaciones» (C-OPERACIONES-PERFIL: solo nombre, WhatsApp y ciudad, con su PIN); la persona
 * llena lo demás en «Mi perfil» (foto, documentos, correo, horario y, en Venezuela, RIF y pago
 * móvil) y su Gerente ve qué le falta. La persona entra a SU panel con su
 * celular, el código por WhatsApp y su propio PIN; ve «Gerente de Operaciones · Equipo de …», su
 * parte de la semana y su efectivo, y NUNCA las ganancias, la deuda ni la entrega del Gerente.
 * Ninguna pestaña desborda el celular ni parte una palabra.
 * C-DOCS-SIN-DATOS-REALES: las capturas van a Docs; nombres y ciudad de ejemplo. En inglés, teléfono
 * y dólares de Estados Unidos; en español, teléfono y moneda de Venezuela.
 * Con CAPTURAS=1 guarda las originales en docs/capturas/gerente-operaciones/.
 */
const RAIZ = join(__dirname, '..', '..');
const STAGING = Boolean(process.env.RECORRIDO_URL);
const DATOS = STAGING
  ? null
  : (JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8')) as {
      url: string;
      clave: string;
    });
test.skip(STAGING, 'solo en esta computadora');
const CAPTURAS = process.env.CAPTURAS === '1';
const CARPETA = join(RAIZ, 'docs', 'capturas', 'gerente-operaciones');
if (CAPTURAS) mkdirSync(CARPETA, { recursive: true });
const sql = sqlLocal;

const CASOS = {
  es: {
    zona: { id: 'VE-EJEMPLO-OP', nombre: 'Ciudad Ejemplo', pais: 'VE', tz: 'America/Caracas' },
    gerente: 'María Ejemplo',
    operador: 'Carlos Ejemplo',
    prefijo: '+58414555',
    prefijoOp: '0412555',
    pestana: 'Operaciones',
    marca: 'Gerente de Operaciones',
    equipoDe: 'Equipo de María E.',
    prohibido:
      /ganancias esta semana|deuda|debes a Divoox|entrega del lunes|entrega semanal|comisi[oó]n/i,
    pestanasOp: ['Inicio', 'Mi caja', 'Historial', 'Mi perfil', 'Ayuda'],
    perfilInicio: '0 de 7',
    perfilDespues: '5 de 7',
    chipDespues: 'Perfil 5 de 7',
    correo: 'persona@ejemplo.com',
    horario: 'Lunes a sábado, 8:00 a 18:00',
    leFalta: 'Dirección donde atiende',
    nuncaEntro: 'Todavía no ha entrado',
    conectado: 'Conectado ahora',
    vendioSaldo: 'Vendió saldo',
    celularNuevo: 'Celular nuevo',
    cancelar: 'Cancelar',
    sigueDentro: 'sigue dentro',
    volver: 'Volver',
  },
  en: {
    zona: { id: 'US-SAMPLE-OP', nombre: 'Sample City', pais: 'US', tz: 'America/Detroit' },
    gerente: 'Mary Sample',
    operador: 'Mike Sample',
    prefijo: '+1248555',
    prefijoOp: '(248) 556-',
    pestana: 'Operations',
    marca: 'Operations Manager',
    equipoDe: 'Mary S.’s team',
    prohibido: /earnings this week|debt|owe Divoox|settlement|commission/i,
    pestanasOp: ['Home', 'My register', 'History', 'My profile', 'Help'],
    perfilInicio: '0 of 5',
    perfilDespues: '4 of 5',
    chipDespues: 'Profile 4 of 5',
    correo: 'person@example.com',
    horario: 'Monday to Saturday, 8 AM to 6 PM',
    leFalta: 'Address where they work',
    nuncaEntro: 'Hasn’t signed in yet',
    conectado: 'Online now',
    vendioSaldo: 'Sold balance',
    celularNuevo: 'New mobile number',
    cancelar: 'Cancel',
    sigueDentro: 'still signed in',
    volver: 'Back',
  },
} as const;

/** Entra al panel del Gerente con un celular: el código de prueba y, si hace falta, crea su PIN. */
async function entrarConCelular(
  browser: Browser,
  idioma: 'es' | 'en',
  celular: string,
  pin: string,
) {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: CAPTURAS ? 2 : 1,
  });
  const p = await ctx.newPage();
  await p.goto(idioma === 'es' ? '/es/gerente' : '/manager');
  const entrar = p.getByTestId('agente-entrar');
  await expect(entrar).toBeVisible({ timeout: 30_000 });
  await entrar.locator('input[type="tel"]').fill(celular);
  const [respuesta] = await Promise.all([
    p.waitForResponse((r) => r.url().endsWith('/datos/agent/login/phone')),
    p.getByTestId('agente-entrar-enviar').click(),
  ]);
  const datos = (await respuesta.json()) as { codigoPrueba: string };
  expect(datos.codigoPrueba, JSON.stringify(datos)).toBeTruthy();
  const segundo = p.getByTestId('agente-codigo');
  await segundo.locator('input').first().fill(datos.codigoPrueba);
  await segundo.locator('button[type="submit"]').click();
  await expect(p.getByTestId('agente-crear-pin')).toBeVisible({ timeout: 30_000 });
  await p.getByTestId('agente-pin-nuevo').fill(pin);
  await p.getByTestId('agente-pin-repite').fill(pin);
  await p.getByTestId('agente-pin-guardar').click();
  await expect(p.locator('.agente-pestanas')).toBeVisible({ timeout: 30_000 });
  return p;
}

/** Nada se sale del celular y ninguna pestaña parte su palabra en dos renglones. */
async function sinDesborde(p: Page, donde: string) {
  const sobra = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(sobra, `${donde} se desborda a 375 px`).toBeLessThanOrEqual(0);
  const partidas = await p.evaluate(() =>
    [...document.querySelectorAll('.agente-pestanas button')]
      .filter((b) => {
        const alto = parseFloat(getComputedStyle(b).lineHeight) || 16;
        const texto = [...b.childNodes].find(
          (n) => n.nodeType === Node.TEXT_NODE || n.nodeName === 'SPAN',
        );
        const r = document.createRange();
        if (texto) r.selectNodeContents(texto);
        return texto
          ? r.getClientRects().length > 1 || r.getBoundingClientRect().height > alto * 1.6
          : false;
      })
      .map((b) => b.textContent),
  );
  expect(partidas, `${donde}: pestañas partidas`).toEqual([]);
}

async function prepararGerente(request: APIRequestContext, idioma: 'es' | 'en') {
  const C = CASOS[idioma];
  const z = C.zona;
  const id = `${Date.now().toString(36)}op${idioma}`;
  let ip = 0;
  const registrar = async (nombre: string, telefono: string) => {
    const r = await request.post('/datos/cuentas/registro', {
      headers: { 'cf-connecting-ip': `10.98.${Math.floor(Math.random() * 250)}.${++ip}` },
      data: {
        nombre,
        correo: `op.${ip}.${id}@recorrido.test`,
        clave: DATOS!.clave,
        rol: 'cliente',
        telefono,
        idioma,
      },
    });
    expect(r.ok(), await r.text()).toBe(true);
    return (await r.json()) as { token: string; usuario: { id: string } };
  };
  sql(`INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, idioma)
       VALUES ('${z.id}', '${z.nombre}', '${z.pais}', 'USD', '${z.tz}', 11, -71, 15, 1, '${idioma}')`);
  sql(
    `UPDATE gerentes_zona SET fin_en = datetime('now'), motivo_fin = 'recorrido' WHERE zona_id = '${z.id}' AND fin_en IS NULL`,
  );
  sql(
    `UPDATE agentes SET estado = 'suspendido', nombre = 'Agente anterior ' || substr(id, 1, 6) WHERE zona_id = '${z.id}' AND nombre NOT LIKE 'Agente anterior%'`,
  );
  const sufijo = String(Date.now()).slice(-4);
  const admin = await registrar('Soporte Divoox', `${C.prefijo}9${sufijo.slice(1)}`);
  sql(`UPDATE usuarios SET rol = 'admin' WHERE id = '${admin.usuario.id}'`);
  const h = { authorization: `Bearer ${admin.token}` };
  const ciudad = await request.put(`/datos/admin/agentes-ciudad/${z.id}`, {
    headers: h,
    data: { activo: true, pagaEn: 'USD', minimo: 500, topeConductorDia: 20_000 },
  });
  expect(ciudad.ok(), await ciudad.text()).toBe(true);
  const celular = `${C.prefijo}${sufijo}`;
  const gerente = await registrar(C.gerente, celular);
  const nombrado = await request.post('/datos/admin/gerentes-zona', {
    headers: h,
    data: { usuarioId: gerente.usuario.id, zonaId: z.id },
  });
  expect(nombrado.ok(), await nombrado.text()).toBe(true);
  const ag = await request.post('/datos/admin/agentes/desde-cuenta', {
    headers: h,
    data: { usuarioId: gerente.usuario.id, zonaId: z.id, direccion: 'Local 1' },
  });
  expect(ag.ok(), await ag.text()).toBe(true);
  const agenteId = ((await ag.json()) as { agente: { id: string } }).agente.id;
  // C-CAJA-GERENTE: todo envío de Divoox al Gerente lleva la captura del pago (sin ella no se anota).
  const subida = await request.post(`/datos/admin/agentes/${agenteId}/captura`, {
    headers: { ...h, 'content-type': 'image/jpeg' },
    data: readFileSync(join(RAIZ, 'e2e', 'recorrido', 'fotos', 'comprobante-pago-es.jpg')),
  });
  expect(subida.ok(), await subida.text()).toBe(true);
  const { captura } = (await subida.json()) as { captura: string };
  const fondo = await request.post(`/datos/admin/agentes/${agenteId}/libro`, {
    headers: h,
    data: { concepto: 'fondo', monto: 30_000, comprobante: 'TRF-0001', captura },
  });
  expect(fondo.ok(), await fondo.text()).toBe(true);
  return { celular, sufijo, agenteId, adminToken: admin.token };
}

for (const idioma of ['es', 'en'] as const) {
  test(`Gerente de Operaciones de punta a punta (${idioma})`, async ({ browser, request }) => {
    test.setTimeout(300_000);
    const C = CASOS[idioma];
    // Cada captura con la pestaña abierta a la vista y la página arriba, como se ve al abrirla.
    const foto = async (
      p: Page,
      nombre: string,
      donde?: ReturnType<Page['getByTestId']>,
      entera = false,
    ) => {
      if (!CAPTURAS) return;
      await p.evaluate(() => {
        // La pestaña abierta, entera a la vista (las de la izquierda, si caben).
        const fila = document.querySelector<HTMLElement>('.agente-pestanas');
        const activa = fila?.querySelector<HTMLElement>('[aria-current="page"]');
        fila?.scrollTo(
          activa ? Math.max(0, activa.offsetLeft + activa.offsetWidth - fila.clientWidth + 8) : 0,
          0,
        );
        window.scrollTo(0, 0);
      });
      const path = join(CARPETA, `gerente-operaciones-${nombre}-${idioma}.png`);
      if (donde) await donde.screenshot({ path });
      else await p.screenshot({ path, fullPage: entera });
    };
    const { celular, sufijo, agenteId, adminToken } = await prepararGerente(request, idioma);

    // ── El Gerente de Zona: pestaña «Operaciones» y agrega a su Gerente de Operaciones. ──
    const PIN_GZ = '7391';
    const pg = await entrarConCelular(browser, idioma, celular, PIN_GZ);
    const pestanaOp = pg.locator('.agente-pestanas').getByRole('button', { name: C.pestana });
    await pestanaOp.click();
    await expect(pg.getByTestId('agente-operaciones')).toBeVisible({ timeout: 30_000 });
    await sinDesborde(pg, 'Operaciones (vacía)');
    await pg.getByTestId('agente-op-agregar').click();
    const form = pg.getByTestId('agente-op-formulario');
    await expect(form).toBeVisible();
    const casillas = form.locator('input');
    const celularOp = `${C.prefijoOp}${sufijo}`;
    // C-OPERACIONES-PERFIL: solo nombre, su WhatsApp y la ciudad (ya elegida: la de su zona), más el tipo de vehículo.
    await expect(casillas).toHaveCount(3);
    await casillas.nth(0).fill(C.operador);
    await casillas.nth(1).fill(celularOp);
    await expect(form.getByTestId('agente-op-ciudad')).toHaveValue(C.zona.id);
    // C-GERENTE-POR-CIUDAD: cada Gerente de Operaciones atiende un tipo de vehículo.
    await form.getByTestId('agente-op-vehiculo').selectOption('moto');
    await form.getByTestId('agente-pin-op-agregar').fill(PIN_GZ);
    await sinDesborde(pg, 'Agregar');
    await foto(pg, 'agregar');
    await pg.getByTestId('agente-op-guardar').click();
    await expect(pg.getByTestId('agente-op-aviso')).toBeVisible({ timeout: 30_000 });
    await expect(pg.getByTestId('agente-op-persona')).toContainText(C.operador.split(' ')[0]!);
    // Un día de trabajo de ejemplo, firmado por la persona: dos ventas de saldo y un pago en efectivo.
    const opId = sql(
      `SELECT id FROM gerentes_operaciones WHERE agente_id = '${agenteId}' AND estado = 'activo' ORDER BY creado_en DESC LIMIT 1`,
    )[0]?.id as string;
    sql(`INSERT INTO operaciones_firmas (id, agente_id, operador_id, tipo, objeto, persona, monto, efectivo) VALUES
         ('venta:ej1-${opId}', '${agenteId}', '${opId}', 'venta', 'ej1-${opId}', 'Ejemplo', 8000, 8000),
         ('venta:ej2-${opId}', '${agenteId}', '${opId}', 'venta', 'ej2-${opId}', 'Ejemplo', 4000, 4000),
         ('pago:ej3-${opId}', '${agenteId}', '${opId}', 'pago', 'ej3-${opId}', 'Ejemplo', 4500, -4500)`);
    await pg.locator('.agente-pestanas').getByRole('button', { name: C.pestanasOp[0] }).click();
    await pestanaOp.click();
    await expect(pg.getByTestId('agente-op-en-mano')).toContainText('75.00', { timeout: 30_000 });
    await sinDesborde(pg, 'Operaciones (con una persona)');
    await expect(pg.getByTestId('agente-op-conexion')).toContainText(C.nuncaEntro);

    // ── El Gerente de Operaciones: su celular, el código y SU PIN. ──
    const telOp = sql(
      `SELECT telefono FROM gerentes_operaciones WHERE agente_id = '${agenteId}' AND estado = 'activo' ORDER BY creado_en DESC LIMIT 1`,
    )[0]?.telefono as string;
    expect(telOp).toBeTruthy();
    const po = await entrarConCelular(browser, idioma, telOp, '4826');
    await expect(po.getByTestId('agente-quien')).toContainText(C.equipoDe);
    await expect(po.locator('.agente-cabecera')).toContainText(C.marca);
    await expect(po.getByTestId('agente-op-tu-parte')).toBeVisible();
    await expect(po.getByTestId('agente-op-en-mano')).toContainText('75.00');
    await expect(po.getByTestId('agente-op-vendido-hoy')).toContainText('120.00');
    // Nunca ve el dinero confidencial del Gerente, ni la pestaña «Operaciones».
    await expect(po.locator('body')).not.toContainText(C.prohibido);
    await expect(
      po.locator('.agente-pestanas').getByRole('button', { name: C.pestana, exact: true }),
    ).toHaveCount(0);
    // La tarjeta «Completa tu perfil» en su inicio.
    await expect(po.getByTestId('agente-perfil-tarjeta')).toContainText(C.perfilInicio);
    await sinDesborde(po, 'Inicio de Operaciones');
    await foto(po, 'inicio', undefined, true);
    await foto(po, 'perfil-tarjeta', po.getByTestId('agente-perfil-tarjeta'));
    for (const nombre of C.pestanasOp) {
      await po.locator('.agente-pestanas').getByRole('button', { name: nombre }).click();
      await po.waitForTimeout(400);
      await expect(po.locator('body')).not.toContainText(C.prohibido);
      await sinDesborde(po, nombre);
    }
    await po.locator('.agente-pestanas').getByRole('button', { name: C.pestanasOp[1] }).click();
    await expect(po.getByTestId('agente-op-caja-en-mano')).toBeVisible({ timeout: 30_000 });
    await foto(po, 'caja', undefined, true);

    // ── «Mi perfil»: él llena lo suyo (foto, documento, correo, horario y su pago móvil). ──
    await po.locator('.agente-pestanas').getByRole('button', { name: C.pestanasOp[3] }).click();
    const perfil = po.getByTestId('agente-perfil');
    await expect(perfil).toBeVisible({ timeout: 30_000 });
    await expect(po.getByTestId('agente-perfil-cuenta')).toHaveText(C.perfilInicio);
    await expect(po.getByTestId('agente-perfil-foto-foto')).toContainText(
      idioma === 'es' ? 'Tomar foto' : 'Take photo',
    );
    await po
      .getByTestId('agente-perfil-subir-foto')
      .setInputFiles(join(RAIZ, 'e2e', 'recorrido', 'fotos', 'perfil-silueta.jpg'));
    await expect(po.getByTestId('agente-perfil-foto-foto').locator('img')).toBeVisible({
      timeout: 30_000,
    });
    await po
      .getByTestId('agente-perfil-subir-cedula')
      .setInputFiles(join(RAIZ, 'e2e', 'recorrido', 'fotos', `documento-ejemplo-${idioma}.jpg`));
    await expect(po.getByTestId('agente-perfil-foto-cedula').locator('img')).toBeVisible({
      timeout: 30_000,
    });
    await perfil.locator('input[type="email"]').fill(C.correo);
    await po.getByTestId('agente-perfil-horario').fill(C.horario);
    if (idioma === 'es') {
      await po.getByTestId('agente-perfil-banco').selectOption('0102');
      await po.getByLabel('Teléfono afiliado').fill(`0414555${sufijo}`);
      await po.getByLabel('Cédula del titular').fill('V-12345678');
      await po.getByLabel('Nombre del titular').fill(C.operador);
    }
    await po.getByTestId('agente-perfil-guardar').click();
    await expect(po.getByTestId('agente-perfil-guardado')).toBeVisible({ timeout: 30_000 });
    await expect(po.getByTestId('agente-perfil-cuenta')).toHaveText(C.perfilDespues);
    await sinDesborde(po, 'Mi perfil');
    await foto(po, 'perfil', undefined, true);

    // ── El Gerente de Zona lo ve por detrás: conectado, su dinero, sus entradas y lo que hizo. ──
    await pg.locator('.agente-pestanas').getByRole('button', { name: C.pestanasOp[0] }).click();
    await pestanaOp.click();
    await expect(pg.getByTestId('agente-op-conexion')).toContainText(C.conectado, {
      timeout: 30_000,
    });
    // Le entregó 25 de los 75 que tiene en mano.
    await pg.getByTestId('agente-op-recibi').click();
    const recibir = pg.getByTestId('agente-op-accion');
    await recibir.locator('input').first().fill('25');
    await recibir.locator('input').last().fill(PIN_GZ);
    await pg.getByTestId('agente-op-confirmar').click();
    await expect(pg.getByTestId('agente-op-en-mano')).toContainText('50.00', { timeout: 30_000 });
    await expect(pg.getByTestId('agente-op-actividad')).toContainText(C.vendioSaldo);
    await sinDesborde(pg, 'Operaciones con actividad');
    // C-OPERACIONES-PERFIL: cuánto llenó de su perfil.
    await expect(pg.getByTestId('agente-op-perfil')).toHaveText(C.chipDespues);
    await foto(pg, 'lista', pg.getByTestId('agente-op-persona'));
    await foto(pg, 'actividad', pg.getByTestId('agente-op-equipo-actividad'));
    // Editar: nombre, celular, su parte y sus topes; y el PIN nuevo si lo olvidó.
    await pg.getByTestId('agente-op-cambiar').click();
    await expect(pg.getByTestId('agente-op-accion')).toContainText(C.celularNuevo);
    await sinDesborde(pg, 'Editar');
    await foto(pg, 'editar', pg.getByTestId('agente-op-persona'));
    await pg.getByTestId('agente-op-accion').getByRole('button', { name: C.cancelar }).click();
    // Al tocar su nombre se abre su ficha.
    await pg.getByTestId('agente-op-abrir').click();
    const fichaOp = pg.getByTestId('agente-op-ficha');
    await expect(fichaOp).toBeVisible({ timeout: 30_000 });
    await expect(pg.getByTestId('agente-op-ficha-debe')).toContainText('50.00');
    await expect(pg.getByTestId('agente-op-ficha-mano')).toContainText('50.00');
    await expect(pg.getByTestId('agente-op-dias').locator('> li').first()).toContainText(
      C.sigueDentro,
    );
    await expect(fichaOp).toContainText(C.vendioSaldo);
    await expect(pg.getByTestId('agente-op-ficha-perfil')).toContainText(C.leFalta);
    await expect(pg.getByTestId('agente-op-ficha-perfil')).toContainText(C.correo);
    await sinDesborde(pg, 'Ficha');
    await foto(pg, 'ficha', undefined, true);
    await foto(pg, 'ficha-perfil', pg.getByTestId('agente-op-ficha-perfil'));
    await fichaOp.getByRole('button', { name: C.volver }).click();

    // ── Quitar: su sesión se cierra al instante. ──
    await pestanaOp.click();
    await pg.getByTestId('agente-op-quitar').click();
    await pg.getByTestId('agente-op-accion').locator('input').last().fill(PIN_GZ);
    await pg.getByTestId('agente-op-confirmar').click();
    await expect(pg.getByTestId('agente-op-persona')).toHaveCount(0, { timeout: 30_000 });
    const yo = await po.request.get('/datos/agent/me');
    expect(yo.status()).toBe(401);

    // ── El equipo ve a los Gerentes de Operaciones de ese Gerente (solo para mirar). ──
    const ficha = await request.get(`/datos/admin/agentes/${agenteId}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const f = (await ficha.json()) as { operaciones: { nombre: string; estado: string }[] };
    expect(f.operaciones.map((o) => [o.nombre, o.estado])).toEqual([[C.operador, 'quitado']]);
  });
}
