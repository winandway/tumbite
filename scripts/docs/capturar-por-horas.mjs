/* global document */
// C-POR-HORAS (14 dic 2026): las capturas de Docs de «Pide un carro por horas» y «Viajes por horas»,
// sacadas de las pantallas REALES de la app Divoox y de Divoox Driver en la web, en un celular de 375
// a 2x. Corre contra el recorrido local (node scripts/recorrido/preparar.mjs + wrangler dev) o una
// vista previa; nunca producción. Las respuestas del servicio por horas se fijan aquí con datos
// neutros (C-DOCS-SIN-DATOS-REALES: «Calle Ejemplo», «Sample Street»), con la forma exacta que
// devuelve el servidor (la de porHorasCircuito.test.ts) y los precios de la tarifa aprobada.
// Guarda las originales en <carpeta> y en docs/capturas/recorrido/por-horas-<nombre>-<es|en>.png, y
// las WebP en docs/capturas-almacen/recorrido-por-horas-<nombre>-<es|en>.webp (se suben al almacén
// con scripts/docs/subir-capturas-almacen.mjs antes de publicar).
// Uso: node scripts/docs/capturar-por-horas.mjs <url> <carpeta-de-salida>
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-por-horas.mjs <url> <carpeta>');
  process.exit(2);
}
if (/(^|\.)divoox\.com|tumbite\.com/.test(new URL(base).host) && !/staging/.test(base))
  throw new Error('Solo contra un sitio de pruebas o una vista previa, nunca producción.');

/* eslint-disable security/detect-non-literal-fs-filename */
const raiz = join(import.meta.dirname, '..', '..');
const originales = join(raiz, 'docs', 'capturas', 'recorrido');
// C-CAPTURAS-ALMACEN: las WebP van al almacén (fuera del paquete del sitio, C-PAQUETE-DIETA).
const publicas = join(raiz, 'docs', 'capturas-almacen');
mkdirSync(salida, { recursive: true });
mkdirSync(originales, { recursive: true });

// La hora de las capturas: de día (9:28 de la mañana en la ciudad de cada idioma).
const AHORA = new Date('2026-12-09T14:28:00Z');
const HUSO = { es: 'America/Caracas', en: 'America/Detroit' };
const PUNTO = { lat: 25.7743, lng: -80.1937 };
const PARADA_PUNTO = { lat: 25.79, lng: -80.13 };
const lugar = (en, es, en_) => (en ? en_ : es);
const PRECIOS = {
  dia: { conductor: 1200, cliente: 1380 },
  noche: { conductor: 1400, cliente: 1610 },
};
// La moto: una sola tarifa (Richard, 14 dic 2026: 10,35 por hora hasta decidir la de noche).
const PRECIOS_MOTO = {
  dia: { conductor: 900, cliente: 1035 },
  noche: { conductor: 900, cliente: 1035 },
};
const preciosDe = (servicio) => (servicio === 'moto' ? PRECIOS_MOTO : PRECIOS);
const ID = 'viaje-ejemplo-por-horas';

const opciones = (servicio) => ({
  porHoras: {
    disponible: true,
    servicio,
    moneda: 'USD',
    precios: preciosDe(servicio),
    franjaAhora: 'dia',
    nocheDesdeH: 22,
    nocheHastaH: 6,
    horasMax: 8,
    cortesiaMin: 5,
    avisoMin: 15,
    zonaHoraria: 'UTC',
  },
});

const porHorasCot = (horas, servicio) => ({
  horas,
  detalle: Array.from({ length: horas }, (_, i) => ({
    numero: i + 1,
    empieza: new Date(AHORA.getTime() + i * 3600_000).toISOString(),
    franja: 'dia',
    ...preciosDe(servicio).dia,
  })),
  precios: preciosDe(servicio),
  franjaAhora: 'dia',
  conductor: horas * preciosDe(servicio).dia.conductor,
  cliente: horas * preciosDe(servicio).dia.cliente,
  nocheDesdeH: 22,
  nocheHastaH: 6,
  horasMax: 8,
  cortesiaMin: 5,
  avisoMin: 15,
  esperaMin: 10,
});

function cotizacion(en, cuerpo, servicio) {
  const horas = cuerpo?.porHoras?.horas ?? 2;
  const ph = porHorasCot(horas, servicio);
  const total = ph.cliente;
  const tarifaServicio = ph.cliente - ph.conductor;
  return {
    cotizacion: {
      id: 'cotizacion-ejemplo-por-horas',
      porHoras: ph,
      recogida: { guardada: false, conFotos: false, direccionId: null },
      servicio,
      categoria: 'estandar',
      paradas: cuerpo?.paradas ?? [],
      paradasMaximas: 5,
      multiplicadorPb: 10000,
      zona: { id: 'XX-EJEMPLO', nombre: lugar(en, 'Ciudad Ejemplo', 'Sample City') },
      moneda: 'USD',
      distanciaM: 0,
      duracionS: horas * 3600,
      fuenteDistancia: 'estimada',
      desglose: {
        base: 0,
        distancia: 0,
        tiempo: ph.conductor,
        ajusteMinimo: 0,
        dinamico: 0,
        cargoFijo: 0,
        redondeo: 0,
        total,
        precioViaje: ph.conductor,
        tarifaServicio,
        quienPaga: 'cliente',
        porHoras: ph,
      },
      total,
      tarifaServicio,
      quienPaga: 'cliente',
      venceEn: '2026-12-09 14:33:00',
      dePrueba: false,
      metodosPago: en ? ['efectivo'] : ['efectivo', 'pago_movil'],
      precioZona: false,
      idaVuelta: false,
      ofertaIdaVuelta: null,
      puntosEspera: null,
      recargoNoche: null,
      precioCambio: false,
      conductoresCerca: { hay: true, otro: null },
      referencia: null,
      opciones: [],
      opcionesCarga: [],
      regalo: null,
      primeraCarreraEspera: false,
      tasaLocal: null,
      enMano: { monto: total, moneda: 'USD', local: null, sinTasa: false },
      saldoDivoox: {
        disponible: 0,
        moneda: 'USD',
        regalo: 0,
        prepago: 0,
        vencePronto: null,
        bienvenidaPorConfirmar: null,
      },
      disponibles: { efectivo: true, pago_movil: !en },
    },
  };
}

// El reloj de un servicio de 2 horas que empezó hace 23 minutos (le queda 1 h 37 min).
const INICIO = new Date(AHORA.getTime() - 23 * 60_000);
const vivo = (servicio = 'carro') => ({
  horas: 2,
  horasAgregadas: 0,
  horasTotales: 2,
  horasMax: 8,
  moneda: 'USD',
  reloj: {
    inicio: INICIO.toISOString(),
    fin: new Date(INICIO.getTime() + 2 * 3600_000).toISOString(),
    restanteS: 97 * 60,
    pasadoS: 0,
    porTerminar: false,
    enCortesia: false,
    cobrandoExtra: false,
  },
  agregarHora: { ...preciosDe(servicio).dia, franja: 'dia' },
  extra: { minutos: 0, conductor: 0, cliente: 0 },
  cortesiaMin: 5,
  avisoMin: 15,
  // Lo cobró en mano al subir: desde ahí solo cobra lo que se agregue.
  cobradoAlSubir: 2 * preciosDe(servicio).dia.cliente,
});

function viajePasajero(en, servicio = 'carro') {
  const origen = { direccion: lugar(en, 'Calle Ejemplo 100', '100 Sample Street'), ...PUNTO };
  const moto = servicio === 'moto';
  return {
    viaje: {
      id: ID,
      servicio,
      categoria: 'estandar',
      ayudantes: 0,
      recogidaGuardada: false,
      multiplicadorPb: 10000,
      precioZona: false,
      estado: 'en_curso',
      pin: null,
      pinRequerido: true,
      espera: null,
      metodoPago: 'efectivo',
      paraOtro: null,
      origen,
      destino: origen,
      total: 2 * preciosDe(servicio).dia.cliente,
      tarifaServicio: 2 * (preciosDe(servicio).dia.cliente - preciosDe(servicio).dia.conductor),
      moneda: 'USD',
      regalo: null,
      saldoDivoox: 0,
      saldoDevuelto: null,
      pagadoAlSubir: 2 * preciosDe(servicio).dia.cliente,
      conductor: {
        nombre: lugar(en, 'Carlos', 'Alex'),
        ubicacion: PARADA_PUNTO,
        vehiculo: {
          tipo: servicio,
          marca: moto ? 'Ejemplo' : 'Toyota',
          modelo: moto ? '150' : 'Corolla',
          color: moto ? lugar(en, 'Roja', 'Red') : lugar(en, 'Gris', 'Gray'),
          placa: 'EJM0001',
          plazas: moto ? 1 : 4,
        },
        llegadaMin: 1,
        foto: false,
        senal: { debil: false, minutos: 0 },
        ubicacionEn: null,
      },
      puedePedirOtro: false,
      pagoMovil: null,
      cancelacion: null,
      paradas: [
        {
          orden: 1,
          direccion: lugar(en, 'Avenida Ejemplo 200', '200 Example Avenue'),
          ...PARADA_PUNTO,
          estado: 'pendiente',
        },
      ],
      paradasMaximas: 5,
      referencia: null,
      enMano: { monto: 0, moneda: 'USD', local: null, sinTasa: false },
      partes: null,
      dividido: false,
      llegadaEnVivo: null,
      mensajesSinLeer: 0,
      ultimoMensaje: null,
      sinConductoresCerca: false,
      recogida: { movible: false, centro: PUNTO, radioM: 500 },
      llamadaOculta: true,
      recogidaReal: null,
      esperaPuntos: null,
      porHoras: vivo(servicio),
    },
    paquete: null,
    alerta: null,
  };
}

function oferta(en) {
  return {
    ofertas: [
      {
        operacionId: ID,
        servicioId: 'carro',
        gananciaCentavos: 2400,
        tarifaServicio: 360,
        comisionDivoox: 360,
        moneda: 'USD',
        expiraEn: '2026-12-09 14:28:30',
        segundosRestantes: 30,
        origen: lugar(en, 'Calle Ejemplo 100', '100 Sample Street'),
        destino: lugar(en, 'Calle Ejemplo 100', '100 Sample Street'),
        origenPunto: PUNTO,
        destinoPunto: PUNTO,
        recogidaM: 900,
        viajeM: 0,
        viajeS: 7200,
        metodoPago: 'efectivo',
        pasajeros: 1,
        regaloDivoox: 0,
        saldoDivoox: 0,
        enMano: { monto: 2760, moneda: 'USD', local: null, sinTasa: false },
        partes: { pagoMovil: 0, efectivo: 2760 },
        categoria: 'estandar',
        ayudantes: 0,
        frio: null,
        multiplicadorPb: 10000,
        precioZona: false,
        idaVuelta: false,
        paradas: [],
        porHoras: { horas: 2 },
        programadoPara: null,
        deConfianza: false,
        clienteNombre: null,
        viajeFijo: false,
        menor: null,
        paraOtro: null,
      },
    ],
  };
}

function operacionConductor(en) {
  const dir = lugar(en, 'Calle Ejemplo 100', '100 Sample Street');
  return {
    operacion: {
      id: ID,
      servicio_id: 'carro',
      version: 3,
      estado: 'en_curso',
      origen_direccion: dir,
      destino_direccion: dir,
      origen_lat: PUNTO.lat,
      origen_lng: PUNTO.lng,
      destino_lat: PUNTO.lat,
      destino_lng: PUNTO.lng,
      pasajeros: 1,
      metodo_pago: 'efectivo',
      intentos_pin: 0,
      pin_requerido: 1,
      llego_en: '2026-12-09 14:00:00',
      categoria: 'estandar',
      ayudantes: 0,
      multiplicador_pb: 10000,
      espera_parada_gratis_s: 120,
      segundos_esperando: 0,
      total: 2760,
      moneda: 'USD',
      espera_gratis_s: 300,
      tarifa_servicio: 360,
      pais: en ? 'US' : 'VE',
      pasajero: lugar(en, 'Ana', 'Emma'),
      paquete_descripcion: null,
      paquete_destinatario: null,
      paquete_foto: 0,
      paquete_foto_entrega: 0,
      paquete_tamano: null,
      frio_rango: null,
      frio_mercancia: null,
      menor_nombre: null,
      viaje_fijo: 0,
      ref_tasa: null,
      ref_fecha: null,
      precio_zona: 0,
      regalo_monto: null,
      saldo_divoox_viaje: 0,
      pago_movil_parte: null,
      invitada: 0,
      efectivo_cobrado: true,
      pago_movil_estado: null,
      codigo_huella: null,
      entrega_huella: null,
      regalo_divoox: 0,
      saldo_divoox: 0,
      invitada_fundador: 0,
      cobrar_en_mano: 0,
      comision_divoox: 360,
      referencia: null,
      en_mano: { monto: 0, moneda: 'USD', local: null, sinTasa: false },
      partes: null,
      efectivo_confirmado: null,
      total_local: null,
      paraOtro: null,
      pide_nombre: null,
      paradas: [],
      destino_cambiado: null,
      recogida_cambiada: null,
      llamada_oculta: false,
      intentos_pin_quedan: 5,
      mensajesSinLeer: 0,
      ultimoMensaje: null,
      por_horas: vivo(),
    },
  };
}

const pedir = (ruta, token, cuerpo, metodo = 'POST') =>
  fetch(`${base}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });

// La zona que trae el recorrido local (la de la captura la fijan las respuestas de arriba).
const LUGAR = {
  pais: 'US',
  estado: 'FL',
  municipio: 'Miami-Dade',
  ciudad: 'Miami',
  lugarId: 'gn:4164138',
  lat: 25.7743,
  lng: -80.1937,
};

async function cuenta(rol, idioma, nombre) {
  const r = await pedir('/datos/cuentas/registro', null, {
    nombre,
    correo: `captura.porhoras.${Date.now().toString(36)}${rol}${idioma}@recorrido.test`,
    clave: `Clave-${Math.random().toString(36).slice(2)}9`,
    rol,
    idioma,
  });
  const d = await r.json();
  if (!d.token) throw new Error(`registro: ${JSON.stringify(d).slice(0, 200)}`);
  // Como el candado visual: el conductor ya respondió la pregunta de su Gerente de Zona (sin equipo,
  // 404) y no elige ciudad (la oferta y el viaje los fijan las respuestas de arriba).
  if (rol === 'repartidor')
    await pedir('/datos/repartidor/mi-gerente/ubicacion', d.token, { permitir: true }, 'PUT');
  else await pedir('/datos/cuentas/lugar', d.token, { lugar: LUGAR }, 'PUT');
  return d;
}

const navegador = await chromium.launch();
const tomar = async (d, idioma) => {
  const ctx = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    timezoneId: idioma === 'en' ? HUSO.en : HUSO.es,
    geolocation: { latitude: PUNTO.lat, longitude: PUNTO.lng },
    permissions: ['geolocation'],
  });
  await ctx.addCookies([
    { name: 'tumbite_sesion', value: d.token, domain: new URL(base).hostname, path: '/' },
  ]);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(AHORA);
  // Con el reloj fijo, el fundido de los mosaicos del mapa nunca termina: se ven de una.
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const e = document.createElement('style');
      e.textContent = '.leaflet-tile{opacity:1!important}';
      document.head.appendChild(e);
    });
  });
  await page.addInitScript(
    ([i, t, id]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', t);
      localStorage.setItem(`divoox.permisos.${id}`, '1');
    },
    [idioma, d.token, d.usuario.id],
  );
  return { ctx, page };
};
const quieta = async (page) => {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.waitForTimeout(200);
};
const esperar = async (page, testId, nombre) => {
  await page
    .getByTestId(testId)
    .first()
    .waitFor({ state: 'visible', timeout: 90_000 })
    .catch(async (e) => {
      await page.screenshot({ path: join(salida, `fallo-${nombre}.png`) });
      throw e;
    });
  await quieta(page);
};
// El anuncio interno del día (C-ANUNCIO-INTERNO) se cierra: la captura es del servicio.
const sinAnuncio = async (page, en) => {
  await page.waitForTimeout(1500);
  const a = page.locator('[data-testid^="anuncio-interno-"]').first();
  if (await a.isVisible().catch(() => false)) {
    await a
      .getByText(en ? 'Close' : 'Cerrar', { exact: true })
      .first()
      // El mapa de detrás a veces queda encima un instante: el clic se fuerza sobre el botón.
      .click({ force: true });
    await page.waitForTimeout(600);
  }
};
// Las de la moto van solo a la carpeta de entrega (Docs muestra el carro).
const guardar = async (page, nombre, idioma, locator, paraDocs = true) => {
  const png = join(salida, `por-horas-${nombre}-${idioma}.png`);
  if (locator) await locator.screenshot({ path: png });
  else await page.screenshot({ path: png });
  if (!paraDocs) return;
  const original = join(originales, `por-horas-${nombre}-${idioma}.png`);
  copyFileSync(png, original);
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '82',
    original,
    '-o',
    join(publicas, `recorrido-por-horas-${nombre}-${idioma}.webp`),
  ]);
};

try {
  for (const idioma of ['es', 'en']) {
    const en = idioma === 'en';
    for (const servicio of ['carro', 'moto']) {
      const docs = servicio === 'carro';
      const n = (x) => (docs ? x : `moto-${x}`);
      // 1, 2 y 3. La app Divoox: la opción nueva, elegir las horas y revisar el pedido (pantallas
      // completas, como el diseño aprobado).
      {
        const d = await cuenta('cliente', idioma, en ? 'Emma Clark' : 'Ana Gómez');
        const { ctx, page } = await tomar(d, idioma);
        await page.route('**/datos/viajes/por-horas/opciones*', (r) =>
          r.fulfill({ json: opciones(servicio) }),
        );
        await page.route('**/datos/viajes/cotizar', (r) =>
          r.fulfill({ json: cotizacion(en, r.request().postDataJSON(), servicio) }),
        );
        await page.route('**/datos/viajes/actual', (r) =>
          r.fulfill({ json: { viaje: null, deudaPendiente: null, alerta: null } }),
        );
        await page.route('**/datos/lugares/sugerencias*', (r) =>
          r.fulfill({
            json: {
              sugerencias: [
                { id: 'ejemplo-1', texto: lugar(en, 'Avenida Ejemplo 200', '200 Example Avenue') },
              ],
            },
          }),
        );
        await page.route('**/datos/lugares/punto/*', (r) =>
          r.fulfill({
            json: {
              punto: PARADA_PUNTO,
              direccion: lugar(en, 'Avenida Ejemplo 200', '200 Example Avenue'),
            },
          }),
        );
        await page.route('**/datos/lugares/direccion*', (r) =>
          r.fulfill({ json: { direccion: lugar(en, 'Calle Ejemplo 100', '100 Sample Street') } }),
        );
        await page.goto(`${base}/app/ride?servicio=${servicio}`);
        await sinAnuncio(page, en);
        await esperar(
          page,
          'viaje-cuando-opciones-porHoras',
          `cliente-opcion-${servicio}-${idioma}`,
        );
        await guardar(page, n('inicio'), idioma, null, false);
        await page.getByTestId('viaje-cuando-opciones-porHoras').click();
        await esperar(page, 'por-horas-elegir', `cliente-elegir-${servicio}-${idioma}`);
        await page.getByTestId('por-horas-2').click();
        await quieta(page);
        await guardar(page, n('elegir-sin-parada'), idioma, null, false);
        await page.getByTestId('por-horas-parada-agregar').click();
        await page.getByTestId('por-horas-parada-1').fill(en ? '200 Exa' : 'Avenida');
        await page.getByTestId('sugerencia-direccion-0').click({ timeout: 30_000 });
        await quieta(page);
        await guardar(page, n('elegir'), idioma, null, docs);
        await page.getByTestId('por-horas-revisar').click();
        await esperar(page, 'por-horas-revisar-pantalla', `cliente-revisar-${servicio}-${idioma}`);
        await guardar(page, n('revisar'), idioma, null, docs);
        await ctx.close();
      }
      // 4. La app Divoox: el servicio por horas en curso (pantalla completa del diseño).
      {
        const d = await cuenta('cliente', idioma, en ? 'Emma Clark' : 'Ana Gómez');
        const { ctx, page } = await tomar(d, idioma);
        await page.route('**/datos/viajes/**', (r) => {
          const u = r.request().url();
          if (u.includes('/datos/viajes/actual') || u.endsWith(`/datos/viajes/${ID}`))
            return r.fulfill({ json: viajePasajero(en, servicio) });
          if (u.includes('/conductor/perfil'))
            return r.fulfill({
              json: {
                perfil: {
                  nombre: lugar(en, 'Carlos', 'Alex'),
                  vehiculo: null,
                  placa: 'EJM0001',
                  trayectoria: { viajes: 120, calificacion: 4.9, desde: '2026-01-10 10:00:00' },
                  identidadVerificada: true,
                  vehiculoVerificado: true,
                  foto: false,
                  linea: null,
                  idiomas: [],
                  dato: null,
                },
              },
            });
          return r.continue();
        });
        await page.goto(`${base}/app/ride?servicio=${servicio}`);
        await sinAnuncio(page, en);
        await esperar(page, 'por-horas-servicio', `cliente-reloj-${servicio}-${idioma}`);
        await page.waitForTimeout(1500);
        await guardar(page, n('reloj'), idioma, null, docs);
        await ctx.close();
      }
    }
    // 4 y 5. Divoox Driver: la oferta por horas y el reloj del conductor.
    {
      const d = await cuenta('repartidor', idioma, en ? 'Alex Turner' : 'Carlos Rivera');
      const { ctx, page } = await tomar(d, idioma);
      let enCurso = false;
      await page.route('**/datos/repartidor/estado', async (r) => {
        const real = await r.fetch();
        const json = await real.json();
        return r.fulfill({ json: { ...json, conectado: true, activo: null } });
      });
      await page.route('**/datos/repartidor/ofertas', (r) => r.fulfill({ json: { ofertas: [] } }));
      await page.route('**/datos/conductor/operaciones/ofertas', (r) =>
        r.fulfill({ json: enCurso ? { ofertas: [] } : oferta(en) }),
      );
      await page.route('**/datos/conductor/operaciones/actual', (r) =>
        r.fulfill({ json: enCurso ? operacionConductor(en) : { operacion: null } }),
      );
      await page.goto(`${base}/driver`);
      await sinAnuncio(page, en);
      await esperar(page, 'oferta-viaje-por-horas', `driver-oferta-${idioma}`);
      await guardar(page, 'oferta', idioma);
      enCurso = true;
      await page.reload();
      await sinAnuncio(page, en);
      // La hoja «¿Dónde vives?» de una cuenta sin ciudad se deja para después.
      const ahoraNo = page.getByText(en ? 'Not now' : 'Ahora no', { exact: true }).first();
      if (await ahoraNo.isVisible({ timeout: 5000 }).catch(() => false)) await ahoraNo.click();
      await esperar(page, 'viaje-por-horas-reloj', `driver-reloj-${idioma}`);
      await guardar(page, 'reloj-driver', idioma);
      await ctx.close();
    }
  }
} finally {
  await navegador.close();
}
console.log('por horas: capturas listas para Docs');
