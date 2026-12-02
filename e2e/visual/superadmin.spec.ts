import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { join } from 'node:path';
import { DATOS_SUPER } from './datosSuper';
import { CLIENTES_NUEVOS_EJEMPLO } from '../../apps/panel/src/panel/clientesNuevosEjemplo';

/** Lo variable que va tapado no mueve el alto de la pantalla (solo durante la captura). */
const ESTABLE = join(__dirname, 'estable.css');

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
  await page.waitForLoadState('networkidle').catch(() => undefined);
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
const tapar = (page: Page) => [
  page.locator('.leaflet-container'),
  page.locator('.gm-style'),
  page.locator('time'),
  page.locator('[data-dinamico]'),
  // «Espera hace 30 h»: cuenta desde la hora real del servidor.
  page.getByTestId('ficha-estado'),
  page.locator('.kyc-espera, [data-testid^="espera-"]'),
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

  // C-COMERCIOS-REVISOR (2 dic 2026, Richard por Gerencia): «Comercios» debajo de «Clientes», con lo
  // que el revisor automático le pidió a cada uno y los que necesitan a una persona arriba. Datos fijos
  // de EJEMPLO para comparar el DISEÑO.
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
    await abrir(page, 'customers/cliente-ejemplo');
    await expect(page.getByTestId('cabecera-saldo-cliente')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('historial-fila').first()).toBeVisible({ timeout: 30_000 });
    await quieta(page);
    await expect(page).toHaveScreenshot('super-ficha-cliente.png', {
      fullPage: true,
      mask: tapar(page),
      stylePath: ESTABLE,
    });
  });
});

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
