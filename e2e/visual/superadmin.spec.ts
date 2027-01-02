import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { enteraEnPantalla } from './enteraEnPantalla';
import { join } from 'node:path';
import { DATOS_SUPER } from './datosSuper';
import { CLIENTES_NUEVOS_EJEMPLO } from '../../apps/panel/src/panel/clientesNuevosEjemplo';
import { operacionEjemplo, zonasEjemplo } from '../../apps/panel/src/panel/operacionCiudadEjemplo';
import { redQuieta } from './redQuieta';

/** C-PRUEBA-TIMBRE: la lectura de «Probar timbre de la zona», siempre igual (nadie probado todavía). */
const PRUEBA_TIMBRE_EJEMPLO = {
  zona: { id: 'US-EJEMPLO', nombre: 'Ciudad de Ejemplo', pais: 'US' },
  servicio: 'moto',
  ultimoEnvio: null,
  trabajando: false,
  resumen: {
    total: 2,
    verificados: 0,
    abiertas: 0,
    sinRespuesta: 0,
    sinAviso: 0,
    avisoFallo: 0,
    ocupados: 0,
    sinProbar: 2,
    enCola: 0,
    faltan: 2,
  },
  conductores: [
    {
      conductorId: 'ejemplo-1',
      nombre: 'Conductor de Ejemplo',
      vehiculo: 'moto',
      conectado: true,
      haceMin: 1,
      versionApp: '27.1.0',
      canalOfertas: true,
      estado: 'sin_probar',
      enviadaEn: null,
      vistaEn: null,
      confirmadaEn: null,
      respuesta: null,
      segundos: null,
      recibo: null,
      reciboError: '',
      repeticion: 0,
      abierta: false,
      verificadoHoy: false,
    },
    {
      conductorId: 'ejemplo-2',
      nombre: 'Otra Conductora de Ejemplo',
      vehiculo: 'moto',
      conectado: true,
      haceMin: 1,
      versionApp: '27.1.0',
      canalOfertas: true,
      estado: 'sin_probar',
      enviadaEn: null,
      vistaEn: null,
      confirmadaEn: null,
      respuesta: null,
      segundos: null,
      recibo: null,
      reciboError: '',
      repeticion: 0,
      abierta: false,
      verificadoHoy: false,
    },
  ],
};

/** Lo variable que va tapado no mueve el alto de la pantalla (solo durante la captura). */
const ESTABLE = join(__dirname, 'estable.css');
/** Para piezas más altas que la pantalla: la barra pegada no se cuela en la foto (6 dic 2026). */
const SIN_PEGADO = join(__dirname, 'sin-pegado.css');

/**
 * C-CANDADO-VISUAL-PRIVADO (30 nov 2026, orden de Richard por Gerencia: «cada rato rompen los
 * diseños»). Las pantallas del superadmin que más se usan, a 375 y en escritorio, en español y en
 * inglés: Verificaciones, la ficha de verificación, Repartidores y Gerentes de Zona. Sus referencias
 * van CIFRADAS (el repositorio es público; C-DOCS-SIN-INTERNO): se descifran en e2e/visual/.privadas
 * con CANDADO_VISUAL_CLAVE antes de correr. Los datos los arma superDatos.setup.ts una sola vez.
 */
const HORA_FIJA = new Date('2026-12-01T15:00:00-05:00');
const MESES = 'ene|feb|mar|abr|may|jun|jul|ago|sept?|oct|nov|dic|jan|apr|aug|dec';
const FECHA_REAL = new RegExp(
  `\\b\\d{1,2} (de )?(${MESES})\\.?( (de )?\\d{4})?\\b|\\b(${MESES})\\.? \\d{1,2}(, \\d{4})?\\b`,
  'i',
);
const idioma = () => test.info().project.metadata.idioma as 'es' | 'en';

type Datos = {
  token: string;
  ruta: string;
  verificar: string;
  repartidor: string;
  conversacion: string;
};
const datos = () => JSON.parse(readFileSync(DATOS_SUPER, 'utf8')) as Datos;

async function entrar(page: Page, d: Datos) {
  await page.clock.setFixedTime(HORA_FIJA);
  await page
    .context()
    .addCookies([{ name: 'tumbite_sesion', value: d.token, domain: 'localhost', path: '/' }]);
  await page.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma());
}

/** Quieta: sin peticiones, letras cargadas e imágenes terminadas. */
async function quieta(page: Page) {
  await redQuieta(page);
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Las fotos «lazy» de abajo no cargan hasta bajar: se piden ya, con un tope por si una no existe.
    const imgs = [...document.images];
    for (const i of imgs) i.loading = 'eager';
    await Promise.race([
      Promise.all(
        imgs.map((i) =>
          i.complete
            ? null
            : new Promise((r) => {
                i.addEventListener('load', r, { once: true });
                i.addEventListener('error', r, { once: true });
              }),
        ),
      ),
      new Promise((r) => setTimeout(r, 10_000)),
    ]);
    await Promise.all(imgs.map((i) => i.decode().catch(() => undefined)));
  });
}

/** Lo que cambia solo de una corrida a otra (horas relativas, mapas de terceros) se tapa. */
const tapar = (page: Page, o: { esperaVisible?: boolean } = {}) => [
  page.locator('.leaflet-container'),
  page.locator('.gm-style'),
  page.locator('time'),
  page.locator('[data-dinamico]'),
  // «Espera hace 30 h»: cuenta desde la hora real del servidor.
  page.getByTestId('ficha-estado'),
  // «Ciudades por abrir» usa testids «espera-…» en TODA la pantalla: ahí solo se tapa lo de la KYC.
  page.locator(o.esperaVisible ? '.kyc-espera' : '.kyc-espera, [data-testid^="espera-"]'),
  // Fechas que pone el servidor con la hora real («Desde 30 nov», «hace 2 h») y lo que nace al azar
  // en cada corrida (el código del equipo, su enlace y su QR).
  page.getByText(FECHA_REAL),
  page.getByText(/\b(hace|ago)\b/i),
  page.locator('.gz-qr img'),
  page.locator('code'),
  page.locator('p', { hasText: /^(Código|Code):/ }).locator('strong'),
];

async function abrir(page: Page, seccion: string) {
  const d = datos();
  await entrar(page, d);
  await page.goto(`/panel/${d.ruta}/${seccion}`);
  await page.getByTestId('armazon').waitFor({ timeout: 60_000 });
  return d;
}

test.describe('C-CANDADO-VISUAL-PRIVADO · superadmin', () => {
  test('Verificaciones', async ({ page }) => {
    await abrir(page, 'verifications');
    await expect(page.getByText('Valeria Ríos').first()).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('super-verificaciones.png', {
      fullPage: true,
      mask: tapar(page),
      stylePath: ESTABLE,
    });
  });

  test('ficha de verificación', async ({ page }) => {
    const d = datos();
    await abrir(page, `verifications/${d.verificar}`);
    await expect(page.getByText('Valeria Ríos').first()).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('super-ficha-verificacion.png', {
      fullPage: true,
      mask: tapar(page),
      stylePath: ESTABLE,
    });
  });

  test('Repartidores', async ({ page }) => {
    await abrir(page, 'drivers');
    await expect(page.getByText('Lucía Torres').first()).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('super-repartidores.png', {
      fullPage: true,
      mask: tapar(page),
      stylePath: ESTABLE,
    });
  });

  // C-CELULAR-VERIFICADO y C-CAMILA-DATO-SUELTO (1 dic 2026, Gerencia: «que esa pantalla quede con
  // candado»): la conversación de Soporte, con el celular y el correo de la cuenta y sus marcas, y la
  // respuesta de Camila al número suelto.
  test('Soporte · conversación', async ({ page }) => {
    const d = datos();
    await abrir(page, `camila?view=conversacion&person=${d.conversacion}`);
    await expect(page.getByTestId('camila-cuenta')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Ya ubiqué tu cuenta|I found your account/).first()).toBeAttached({
      timeout: 30_000,
    });
    await quieta(page);
    // La fila del caso lleva la fecha y la hora reales: según la hora, el texto medía unos píxeles más y
    // «Cerrar el caso» saltaba de renglón (53 px más de alto). Para la foto, la hora es siempre la misma.
    await page.locator('.camila-caso > span').evaluateAll(
      (filas, fija) => {
        for (const fila of filas)
          for (const n of fila.childNodes)
            if (n.nodeType === 3 && /\d{1,2}:\d{2}/.test(n.textContent ?? '')) n.textContent = fija;
      },
      idioma() === 'en' ? 'Jan 1, 1:00 AM' : '1 ene, 1:00 a. m.',
    );
    // La conversación se lee desde el final: la respuesta de Camila al número suelto queda a la vista.
    await page.locator('.camila-mensajes').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect(page).toHaveScreenshot('super-soporte-conversacion.png', {
      fullPage: true,
      mask: tapar(page),
      stylePath: ESTABLE,
    });
  });

  // C-TICKET-CUENTA, C-TICKET-ESPERA y C-MEJORAR-REDACCION (2 dic 2026, Richard por Gerencia):
  // un ticket de la lista de espera con la cuenta que coincide, la nota de que se registró después,
  // su etiqueta y el botón «Mejorar redacción» junto a la respuesta.
  test('Soporte · ticket', async ({ page }) => {
    await abrir(page, 'tickets/ticket-visual-espera');
    await expect(page.getByTestId('ticket-cuenta')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('ticket-cuenta-despues')).toBeVisible();
    await expect(page.getByTestId('mejorar-redaccion')).toBeVisible();
    await quieta(page);
    await expect(page).toHaveScreenshot('super-soporte-ticket.png', {
      fullPage: true,
      mask: tapar(page),
      stylePath: ESTABLE,
    });
  });

  // C-ESPERA-LUGAR-REAL, C-ESPERA-TIPO-CLARO y C-ESPERA-APERTURA (2 dic 2026): «Ciudades por abrir»
  // con clientes, conductores y negocios por ciudad, y la zona recién abierta con su aviso por confirmar.
  test('Ciudades por abrir', async ({ page }) => {
    await abrir(page, 'city-waitlist');
    await expect(page.getByTestId('espera-tabla')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('aperturas')).toBeVisible();
    await quieta(page);
    await expect(page).toHaveScreenshot('super-ciudades-por-abrir.png', {
      fullPage: true,
      mask: tapar(page, { esperaVisible: true }),
      stylePath: ESTABLE,
    });
  });

  test('Gerentes de Zona', async ({ page }) => {
    await abrir(page, 'zone-managers');
    await expect(page.getByText('Mateo Herrera').first()).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('super-gerentes-zona.png', {
      fullPage: true,
      mask: tapar(page),
      stylePath: ESTABLE,
    });
  });

  // C-CAMPANA-PANEL (1 dic 2026): sus números cambian con cada cuenta nueva de la corrida; para que la
  // captura compare el DISEÑO, la lectura de la campaña responde siempre lo mismo (datos de ejemplo).
  test('Campaña', async ({ page }) => {
    await page.route('**/datos/admin/campana*', (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(CAMPANA_EJEMPLO) }),
    );
    await abrir(page, 'campaign');
    await expect(page.getByTestId('campana').getByText('Ciudad de Ejemplo (US)')).toBeVisible({
      timeout: 30_000,
    });
    await quieta(page);
    await expect(page).toHaveScreenshot('super-campana.png', {
      fullPage: true,
      mask: tapar(page),
      stylePath: ESTABLE,
    });
  });

  // C-OPERACION-CIUDAD (6 dic 2026, apertura de Guayana): la flota de una ciudad ahora, quién no
  // recibe avisos y los pedidos de hoy. Datos fijos de EJEMPLO para comparar el DISEÑO (el mapa de
  // Google va tapado).
  test('Operación de ciudad', async ({ page }) => {
    await page.route('**/datos/admin/operacion-ciudad*', (r) =>
      r.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(
          r.request().url().includes('zona=') ? operacionEjemplo(idioma()) : zonasEjemplo(idioma()),
        ),
      }),
    );
    // C-PRUEBA-TIMBRE (17 dic 2026): la tarjeta «Probar timbre de la zona» también responde datos FIJOS
    // de ejemplo (sin horas ni conductores reales) para que la captura compare solo el DISEÑO.
    await page.route('**/datos/admin/prueba-timbre*', (r) =>
      r.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(PRUEBA_TIMBRE_EJEMPLO),
      }),
    );
    await abrir(page, 'city-operations');
    await expect(page.getByTestId('sin-avisos')).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('super-operacion-ciudad.png', {
      fullPage: true,
      mask: tapar(page),
      stylePath: ESTABLE,
    });
  });

  // C-CLIENTES-PANEL (1 dic 2026): los clientes nuevos de un vistazo, arriba de «Clientes». Sus números
  // cambian con cada corrida: la lectura responde siempre los mismos datos de EJEMPLO, y la lista de
  // búsqueda de abajo también (dos clientes fijos), para que la captura compare el DISEÑO.
  test('Clientes', async ({ page }) => {
    await page.route('**/datos/admin/clientes-nuevos*', (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(CLIENTES_NUEVOS_EJEMPLO) }),
    );
    await page.route(/\/datos\/admin\/clientes\?/, (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(CLIENTES_BUSQUEDA) }),
    );
    await abrir(page, 'customers');
    await expect(page.getByTestId('cliente-nuevo').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Cliente Buscado Uno').first()).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('super-clientes.png', {
      fullPage: true,
      mask: tapar(page),
      stylePath: ESTABLE,
    });
  });

  // C-FICHA-CIUDAD-REAL y C-BONO-FALTA-CELULAR (3 dic 2026, Gerencia): la ficha del cliente dice su
  // ciudad real sin servicio (nunca una raya), su saldo en cero con el bono pendiente por el celular y
  // el botón de Soporte para reenviarle el código. Datos fijos de EJEMPLO para comparar el DISEÑO.
  test('Ficha del cliente', async ({ page }) => {
    const ID = 'cli-ejemplo-ficha';
    await page.route(new RegExp(`/datos/admin/clientes/${ID}$`), (r) =>
      r.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          cliente: {
            id: ID,
            nombre: 'Cliente de Ejemplo',
            correo: 'c•••@ejemplo.com',
            telefono: '+58 ••• ••• 0000',
            telefonoVerificado: false,
            correoConfirmado: false,
            fechaNacimiento: null,
            alta: '2026-12-01 10:00:00',
            ciudad: 'Pueblo de Ejemplo',
            sinServicio: true,
            pedidos: 0,
            gastado: 0,
            compras: [],
            quejas: [],
            bono: { estado: 'pendiente', motivo: 'falta_celular', monto: 500, moneda: 'USD' },
          },
        }),
      }),
    );
    await page.route(new RegExp(`/datos/admin/saldo-clientes/${ID}$`), (r) =>
      r.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ saldo: 0, regalo: 0, prepago: 0, moneda: 'USD' }),
      }),
    );
    await abrir(page, `customers/${ID}`);
    const cabecera = page.getByTestId('cabecera-cliente');
    await expect(cabecera.getByTestId('reenviar-codigo')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('ficha-cliente-ciudad')).toHaveText(
      idioma() === 'en' ? 'Pueblo de Ejemplo · no service yet' : 'Pueblo de Ejemplo · sin servicio',
    );
    await quieta(page);
    await expect(cabecera).toHaveScreenshot('super-ficha-cliente-cabecera.png', {
      stylePath: ESTABLE,
    });
    await expect(
      page.getByTestId('ficha-cliente-ciudad').locator('xpath=ancestor::dl'),
    ).toHaveScreenshot('super-ficha-cliente-datos.png', {
      mask: [page.locator('time'), page.getByText(FECHA_REAL)],
      stylePath: ESTABLE,
    });
  });

  // C-COMERCIOS-REVISOR (2 dic 2026, Richard por Gerencia): «Comercios» debajo de «Clientes», con lo
  // que el revisor automático le pidió a cada uno y los que necesitan a una persona arriba. Datos fijos
  // de EJEMPLO para comparar el DISEÑO.
  // C-PENDIENTE-UNA-FUENTE (12 dic 2026, Richard): abre en la pestaña «Por aprobar (2)», con cuánto
  // espera cada uno; el aprobado sale solo en «Todos».
  test('Comercios', async ({ page }) => {
    await page.route(/\/datos\/admin\/restaurantes\?/, (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(COMERCIOS_EJEMPLO) }),
    );
    await abrir(page, 'restaurants');
    await expect(page.getByTestId('comercio-para-persona').first()).toBeVisible({
      timeout: 30_000,
    });
    await quieta(page);
    await expect(page).toHaveScreenshot('super-comercios.png', {
      fullPage: true,
      mask: tapar(page),
      stylePath: ESTABLE,
    });
  });

  // C-FICHA-CLIENTE-SALDO y C-HISTORIAL-DINERO (2 dic 2026): la ficha del cliente con su saldo, su
  // regalo, sus chulitos y su historial de dinero. Datos fijos de EJEMPLO (la ficha, el saldo y el
  // historial) para comparar el DISEÑO; la actividad es la de una cuenta que no existe (vacía).
  test('Ficha de cliente', async ({ page }) => {
    await page.route('**/datos/admin/clientes/cliente-ejemplo', (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(FICHA_CLIENTE) }),
    );
    await page.route('**/datos/admin/saldo-clientes/cliente-ejemplo', (r) =>
      r.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ saldo: 700, regalo: 500, prepago: 200, moneda: 'USD' }),
      }),
    );
    await page.route('**/datos/admin/historial-dinero*', (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(HISTORIAL_EJEMPLO) }),
    );
    // C-ESPERA-PUNTOS (14 dic 2026): la tarjeta de puntos de espera con su libro de EJEMPLO.
    await page.route('**/datos/admin/clientes/cliente-ejemplo/puntos-espera', (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(PUNTOS_ESPERA_EJEMPLO) }),
    );
    await abrir(page, 'customers/cliente-ejemplo');
    await expect(page.getByTestId('cabecera-saldo-cliente')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('historial-fila').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('puntos-espera-movimientos')).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('super-ficha-cliente.png', {
      fullPage: true,
      mask: tapar(page),
      stylePath: ESTABLE,
    });
  });

  // C-HISTORIAL-COMUNICACIONES (2 dic 2026, Richard por Gerencia): la pestaña «Mensajes» de la ficha,
  // abierta, con todos los canales. Datos fijos de EJEMPLO para comparar el DISEÑO.
  test('Ficha de cliente · Mensajes', async ({ page }) => {
    await page.route('**/datos/admin/clientes/cliente-ejemplo', (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(FICHA_CLIENTE) }),
    );
    await page.route('**/datos/admin/clientes/cliente-ejemplo/mensajes*', (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(MENSAJES_EJEMPLO) }),
    );
    await abrir(page, 'customers/cliente-ejemplo');
    const pestana = page.getByTestId('mensajes-cuenta');
    await pestana.locator('summary').click();
    await expect(page.getByTestId('mensaje-cuenta').first()).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await enteraEnPantalla(page, pestana);
    await quieta(page);
    await expect(pestana).toHaveScreenshot('super-ficha-mensajes.png', {
      mask: tapar(page),
      stylePath: [ESTABLE, SIN_PEGADO],
    });
  });

  // C-GASTOS-ENVIOS (2 dic 2026, Richard por Gerencia): la sección «Gastos», con los cuatro periodos, el
  // detalle, lo gratis y el cuadre. Datos fijos de EJEMPLO para comparar el DISEÑO.
  test('Gastos', async ({ page }) => {
    await page.route('**/datos/admin/gastos', (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(GASTOS_EJEMPLO) }),
    );
    await abrir(page, 'costs');
    await expect(page.getByTestId('gastos-detalle')).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('super-gastos.png', {
      fullPage: true,
      mask: tapar(page),
      stylePath: ESTABLE,
    });
  });
});

const PUNTOS_ESPERA_EJEMPLO = {
  saldo: 6,
  valorCentavos: 60,
  ganados: 9,
  usados: 3,
  movimientos: [
    {
      id: 'pe-ejemplo-2',
      operacionId: 'viaje-ejemplo-2',
      tipo: 'usados',
      puntos: -3,
      segundos: null,
      montoCentavos: 30,
      motivo: 'servicio',
      creadoEn: '2026-12-01 15:20:00',
    },
    {
      id: 'pe-ejemplo-1',
      operacionId: 'viaje-ejemplo-1',
      tipo: 'ganados',
      puntos: 9,
      segundos: 660,
      montoCentavos: 90,
      motivo: 'espera',
      creadoEn: '2026-11-30 10:05:00',
    },
  ],
};

const COMERCIO_BASE = {
  descripcionEs: '',
  descripcionEn: '',
  lat: null,
  lng: null,
  imagen: null,
  plan: 'inicial',
  abierto: false,
  tiempoPrepMin: 20,
  regalosPb: 300,
  esPrueba: false,
};
const COMERCIOS_EJEMPLO = {
  restaurantes: [
    {
      ...COMERCIO_BASE,
      id: 'comercio-ejemplo-1',
      nombre: 'Comercio Ejemplo Uno',
      categoria: 'Mercado',
      telefono: '5550100',
      direccion: 'Calle Ejemplo 1',
      estado: 'pendiente',
      duenoCorreo: 'uno@ejemplo.com',
      duenoNombre: 'Dueña Ejemplo',
      duenoId: 'dueno-ejemplo-1',
      // C-PENDIENTE-UNA-FUENTE: «Espera desde hace…» sale con la hora real (se tapa: data-dinamico).
      creadoEn: '2026-12-01 10:00:00',
      revision: {
        resultado: 'persona',
        faltan: [],
        dudas: ['telefono_repetido'],
        avisadoEn: null,
        canal: '',
        paraPersona: true,
      },
    },
    {
      ...COMERCIO_BASE,
      id: 'comercio-ejemplo-2',
      nombre: 'Comercio Ejemplo Dos',
      categoria: 'Pizzería',
      telefono: '5550101',
      direccion: 'Calle Ejemplo 2',
      estado: 'pendiente',
      duenoCorreo: 'dos@ejemplo.com',
      duenoNombre: 'Dueño Ejemplo',
      duenoId: 'dueno-ejemplo-2',
      // C-PENDIENTE-UNA-FUENTE: «Espera desde hace…» sale con la hora real (se tapa: data-dinamico).
      creadoEn: '2026-12-02 10:00:00',
      revision: {
        resultado: 'falta',
        faltan: ['foto', 'horario'],
        dudas: [],
        avisadoEn: '2026-12-01 10:00:00',
        canal: 'whatsapp+correo',
        paraPersona: false,
      },
    },
    {
      ...COMERCIO_BASE,
      id: 'comercio-ejemplo-3',
      nombre: 'Comercio Ejemplo Tres',
      categoria: 'Farmacia',
      telefono: '5550102',
      direccion: 'Calle Ejemplo 3',
      estado: 'aprobado',
      abierto: true,
      duenoCorreo: 'tres@ejemplo.com',
      duenoNombre: 'Dueña Ejemplo Tres',
      duenoId: 'dueno-ejemplo-3',
      revision: null,
    },
  ],
};

const FICHA_CLIENTE = {
  cliente: {
    id: 'cliente-ejemplo',
    nombre: 'Ana Ejemplo',
    esPrueba: false,
    esGerente: false,
    correo: 'a***@ejemplo.com',
    telefono: '+1 555 01**',
    fechaNacimiento: null,
    idioma: 'es',
    alta: '2026-11-20 10:00:00',
    correoConfirmado: false,
    telefonoVerificado: true,
    correoEstado: 'sin_confirmar',
    historialCorreo: [],
    activo: true,
    ciudad: 'Ciudad de Ejemplo',
    notaRepartidores: { promedio: null, cuantas: 0, ultimas: [] },
    pedidos: 1,
    gastado: 1000,
    gastadoPorMoneda: [{ moneda: 'USD', monto: 1000 }],
    compras: [],
    quejas: [],
    bono: {
      estado: 'entregado',
      monto: 500,
      moneda: 'USD',
      fecha: '2026-11-20 10:05:00',
      manual: false,
    },
  },
};

const HISTORIAL_EJEMPLO = {
  desde: '2026-11-02',
  hasta: '2026-12-01',
  recortado: false,
  faltan: {
    comisionGerente:
      'La parte del Gerente de Zona aparece cuando se liquida la semana (cada lunes); en la semana en curso, y en viajes de conductores sin Gerente, va vacía.',
  },
  filas: [
    {
      fecha: '2026-11-21 18:40:00',
      tipo: 'viaje',
      id: 'op-ejemplo',
      servicio: 'moto · estandar',
      origen: 'Calle Uno 100',
      destino: 'Avenida Dos 200',
      cliente: 'Ana Ejemplo',
      conductor: 'Luis Ejemplo',
      moneda: 'USD',
      total: 1000,
      metodo: 'efectivo',
      saldoRegalo: 300,
      saldoPrepago: 0,
      pagoMovil: null,
      comisionDivoox: 150,
      comisionGerente: null,
      conductorRecibe: 850,
    },
    {
      fecha: '2026-11-20 10:05:00',
      tipo: 'regalo',
      id: 'mov-ejemplo',
      servicio: 'Regalo de bienvenida',
      origen: null,
      destino: null,
      cliente: 'Ana Ejemplo',
      conductor: null,
      moneda: 'USD',
      total: 500,
      metodo: 'saldo_divoox',
      saldoRegalo: 0,
      saldoPrepago: 0,
      pagoMovil: null,
      comisionDivoox: null,
      comisionGerente: null,
      conductorRecibe: null,
    },
  ],
};

const CLIENTES_BUSQUEDA = {
  clientes: [
    {
      id: 'busq-1',
      nombre: 'Cliente Buscado Uno',
      correo: 'uno@ejemplo.com',
      telefono: '+1 555 0100',
      telefonoVerificado: true,
      correoConfirmado: true,
      alta: '2026-11-20 10:00:00',
    },
    {
      id: 'busq-2',
      nombre: 'Cliente Buscado Dos',
      correo: 'dos@ejemplo.com',
      telefono: '',
      telefonoVerificado: false,
      correoConfirmado: false,
      alta: '2026-11-19 09:00:00',
    },
  ],
};

const CAMPANA_EJEMPLO = {
  desde: '2026-11-18',
  hasta: '2026-12-01',
  conductores: { registros: 48, meta: 30, codigo: 12, directo: 6, aprobados: 21, primerViaje: 9 },
  clientes: { registros: 35, meta: 20, codigo: 0, directo: 15, primerViaje: 11 },
  porDia: Array.from({ length: 14 }, (_, i) => {
    const dia = `2026-${i < 13 ? '11' : '12'}-${String(i < 13 ? 18 + i : 1).padStart(2, '0')}`;
    const n = (i * 7) % 9;
    return { dia, conductores: n + 1, clientes: n, meta: n, codigo: 1, directo: n };
  }).reverse(),
  porCiudad: [
    {
      zonaId: 'US-XX-EJEMPLO',
      ciudad: 'Ciudad de Ejemplo',
      pais: 'US',
      conductores: 30,
      aprobados: 14,
      primerViaje: 6,
      clientes: 25,
      clientesPrimerViaje: 8,
      meta: 33,
      codigo: 10,
      directo: 12,
      sinGerente: 4,
    },
    {
      zonaId: 'VE-XX-EJEMPLO',
      ciudad: 'Otra Ciudad de Ejemplo',
      pais: 'VE',
      conductores: 18,
      aprobados: 7,
      primerViaje: 3,
      clientes: 10,
      clientesPrimerViaje: 3,
      meta: 17,
      codigo: 2,
      directo: 9,
      sinGerente: 0,
    },
  ],
  bienvenida: {
    clientes: { personas: 12, monto: 6000 },
    conductores: { personas: 5, monto: 2500 },
  },
  sinGerente: 4,
};

const MENSAJES_EJEMPLO = {
  mensajes: [
    {
      id: 'push:1',
      canal: 'push',
      direccion: 'enviado',
      autor: 'sistema',
      asunto: 'Pedido en camino',
      texto: 'El comercio de ejemplo ya lo entregó. Llega en unos 15 minutos.',
      estado: 'enviado',
      fecha: '2026-12-01 14:50:00',
      referencia: null,
    },
    {
      id: 'chat:1',
      canal: 'chat',
      direccion: 'recibido',
      autor: 'persona',
      asunto: '',
      texto: 'Te espero en la puerta.',
      estado: 'recibido',
      fecha: '2026-12-01 14:45:00',
      referencia: 'EJEMPLO-PED-01',
    },
    {
      id: 'correo:1',
      canal: 'correo',
      direccion: 'enviado',
      autor: 'sistema',
      asunto: 'Recibo de ejemplo',
      texto: 'Gracias por tu pedido de ejemplo.',
      estado: 'enviado',
      fecha: '2026-12-01 14:30:00',
      referencia: null,
    },
    {
      id: 'sms:1',
      canal: 'sms',
      direccion: 'enviado',
      autor: 'sistema',
      asunto: 'codigo_telefono',
      texto: 'Tu código de Divoox es ••••••',
      estado: 'delivered',
      fecha: '2026-11-30 10:00:00',
      referencia: null,
    },
  ],
};

const linea = (
  canal: string,
  categoria: string,
  donde: string,
  cantidad: number,
  tarifaUsd: number,
) => ({ canal, categoria, donde, cantidad, sinConfirmar: 0, tarifaUsd, usd: cantidad * tarifaUsd });
const META_EJEMPLO = {
  ok: true,
  usd: 0.41,
  cobrados: 50,
  gratis: 12,
  lineas: [
    { categoria: 'autenticacion', tipo: 'cobrado', pais: 'VE', cantidad: 20, usd: 0.226 },
    { categoria: 'utilidad', tipo: 'cobrado', pais: 'US', cantidad: 30, usd: 0.102 },
    { categoria: 'servicio', tipo: 'gratis_servicio', pais: 'VE', cantidad: 12, usd: 0 },
  ],
};
const RESUMEN_EJEMPLO = {
  segunMeta: META_EJEMPLO,
  desde: '2026-12-01 00:00:00',
  hasta: '2026-12-01 20:00:00',
  totalUsd: 1.2,
  fijosUsd: 0.75,
  porCanal: { whatsapp: 0.33, sms: 0.12, correo: 0, push: 0, ia: 0 },
  lineas: [
    linea('whatsapp', 'autenticacion', 'Rest of Latin America', 20, 0.0113),
    linea('sms', 'sms', 'twilio · US', 10, 0.012),
    linea('whatsapp', 'utilidad', 'North America', 30, 0.0034),
    linea('whatsapp', 'servicio_gratis', 'Rest of Latin America', 12, 0),
    linea('push', 'push', '', 40, 0),
  ],
};
// C-GASTOS-CONECTADOS (1 ene 2027): lo que se debe a cada proveedor. Cifras inventadas.
const PROVEEDOR_EJEMPLO = {
  tipo: 'proveedor',
  estado: 'ok',
  fuente: 'oficial',
  hoyUsd: null,
  pagoRechazado: false,
  tarjeta: '0000',
  leidoEn: '2026-11-28T15:00:00.000Z',
};
const CONTROL_EJEMPLO = {
  mes: '2026-12',
  totalUsd: 67,
  estimadoUsd: 15,
  sinDato: ['google_cloud', 'fal'],
  unaVez: [{ nombre: 'Registro de ejemplo', usd: 25 }],
  filas: [
    {
      ...PROVEEDOR_EJEMPLO,
      id: 'whatsapp',
      mesUsd: 32,
      topeUsd: 40,
      ultimoPago: { estado: 'pagado', fecha: '2026-12-01', usd: 28 },
    },
    {
      ...PROVEEDOR_EJEMPLO,
      id: 'google_cloud',
      estado: 'falta_permiso',
      fuente: 'estimacion',
      mesUsd: 15,
      mapas: [
        { tipo: 'rutas', cantidad: 8200, gratis: 10000, usd: 0 },
        { tipo: 'llegada', cantidad: 6500, gratis: 5000, usd: 15 },
      ],
    },
    {
      ...PROVEEDOR_EJEMPLO,
      id: 'fijo-ejemplo',
      nombre: 'Gasto fijo de ejemplo',
      tipo: 'fijo',
      estado: 'anotado',
      fuente: 'anotado',
      leidoEn: undefined,
      mesUsd: 20,
      pagoRechazado: true,
      proximo: { fecha: '2026-12-20', usd: 20 },
    },
    { ...PROVEEDOR_EJEMPLO, id: 'fal', estado: 'falta_permiso', mesUsd: null, tarjeta: undefined },
  ],
  atencion: [
    { tipo: 'rechazado', id: 'fijo-ejemplo', nombre: 'Gasto fijo de ejemplo', usd: 20 },
    { tipo: 'tope', id: 'whatsapp', nivel: 80, usd: 32, contraUsd: 40 },
  ],
};
// «Límites que nos pusimos»: un anotado a mano, el que solo avisa y uno con contador. Cifras inventadas.
const limiteEjemplo = (id: string, nombre: string, mas: object) => {
  const texto = {
    nombre,
    siLlega: 'Lo que se ve en la app si se alcanza.',
    evita: 'Un gasto de más.',
    donde: 'Lo cambia el equipo que programa.',
  };
  return { id, grupo: 'mapas', periodo: 'dia', desde: '2026-11-20', es: texto, en: texto, ...mas };
};
const LIMITES_EJEMPLO = [
  limiteEjemplo('google-ejemplo', 'Lugares de ejemplo', {
    limite: [{ n: 400, unidad: 'consultas' }],
    antes: 90000,
    comprobado: '2026-11-25',
  }),
  limiteEjemplo('aviso-ejemplo', 'Aviso de ejemplo', {
    limite: [{ n: 20, unidad: 'usd' }],
    periodo: 'mes',
    desde: null,
    soloAvisa: true,
    comprobado: '2026-11-25',
  }),
  limiteEjemplo('propio-ejemplo', 'Rutas de ejemplo', {
    limite: [{ n: 200, unidad: 'consultas' }],
    usado: { n: 45, unidad: 'consultas' },
  }),
];
const GASTOS_EJEMPLO = {
  limites: LIMITES_EJEMPLO,
  control: CONTROL_EJEMPLO,
  tarifas: {
    actualizadas: '2026-12-01',
    whatsapp: {
      vigentesDesde: '2026-10-01',
      fuente: 'https://developers.facebook.com/docs/whatsapp/pricing',
      servicioGratisMes: 1000,
      mercados: { 'North America': [0.025, 0.0034, 0.0034, null, 0.0034] },
    },
    sms: { twilio: { US: 0.012, '*': 0.09 } },
    correoUsd: 0,
    pushUsd: 0,
    fijos: [{ id: 'fijo-ejemplo', nombre: 'Gasto fijo de ejemplo', usd: 20, cada: 'mes' }],
    inicioFactura: '2026-12-01',
    facturas: [],
  },
  periodos: {
    hoy: RESUMEN_EJEMPLO,
    semana: RESUMEN_EJEMPLO,
    mes: RESUMEN_EJEMPLO,
    factura: RESUMEN_EJEMPLO,
  },
  cuadres: [
    {
      id: 'factura-ejemplo',
      proveedor: 'whatsapp',
      desde: '2026-11-01',
      hasta: '2026-11-30',
      usd: 1,
      nota: 'Ejemplo',
      calculadoUsd: 0.98,
      diferenciaUsd: 0.02,
      mensajes: 90,
      sinConfirmar: 0,
      lineas: [],
      segunMeta: { ...META_EJEMPLO, usd: 1 },
    },
  ],
};
