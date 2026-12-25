#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: el archivo del secreto vive en una carpeta fija de la Mac; los sitios y celdas son listas fijas */
// C-BASE-POR-PAIS fase 3 (15 dic 2026) — Venezuela. Conduce la mudanza de UN estado a su base, paso a
// paso, por la ruta interna del sitio (/datos/interno/mudanza, con MUDANZA_SECRETO). Nada de esto
// toca datos sin pasar antes por el respaldo y por la verificación fila por fila.
//
// Uso (desde la raíz del repo):
//   node scripts/celdas/mudar-estado.mjs <pruebas|produccion> <VE-CAR|VE-ARA|VE-BOL|VE-MER> ensayo
//       Respaldo de las dos bases, plan, copia en caliente y verificación. No enciende nada.
//   node scripts/celdas/mudar-estado.mjs <sitio> <celda> encender
//       Copia y verifica otra vez, anota el directorio, enciende el estado en CELDAS_ENCENDIDAS,
//       republica, espera a verlo en /datos/salud, copia lo de última hora, cierra las sesiones de
//       las cuentas mudadas y las quita de la central (lo que otra fila nombra queda como reflejo).
//   node scripts/celdas/mudar-estado.mjs <sitio> <celda> terminar
//       Si «encender» paró después de publicar, hace la copia final, mueve las sesiones, verifica y quita.
//   node scripts/celdas/mudar-estado.mjs <sitio> <celda> vuelta
//       La vuelta atrás: copia todo el estado de regreso a la central, verifica, borra su directorio
//       y apaga el estado en la variable.
//   node scripts/celdas/mudar-estado.mjs <sitio> <celda> estado
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { nombreVistaPrevia, urlVistaPrevia } from '../vista-previa/reglas.mjs';

const SITIOS = {
  pruebas: {
    nombre: 'tumbite-pruebas',
    host: 'https://staging.tumbite.com',
    llavero: 'yadominios-llave-ia-tumbite-pruebas',
  },
  produccion: {
    nombre: 'tumbite',
    host: 'https://divoox.com',
    llavero: 'yadominios-llave-ia-tumbite',
  },
};
// C-TERRITORIOS-VE: los 25 territorios (los mismos de apps/servidor/src/territorios.ts).
const CELDAS = [
  'VE-DCA',
  'VE-ANZ',
  'VE-APU',
  'VE-ARA',
  'VE-BAR',
  'VE-BOL',
  'VE-CAR',
  'VE-COJ',
  'VE-FAL',
  'VE-GUA',
  'VE-LAR',
  'VE-MER',
  'VE-MIR',
  'VE-MON',
  'VE-NES',
  'VE-POR',
  'VE-SUC',
  'VE-TAC',
  'VE-TRU',
  'VE-YAR',
  'VE-ZUL',
  'VE-DFE',
  'VE-LGU',
  'VE-DEL',
  'VE-AMA',
];
const API = 'https://yapanel.yadominios.com/api/sitio/v1';

const [quien, celda, orden] = process.argv.slice(2);
// V4 (17 dic 2026): el ensayo completo corre en la vista previa de una rama («vista:<rama>»), con sus
// propias bases por estado (VISTA_PREVIA_CELDAS) y nunca con datos reales. «preparar» la abre con
// todas las celdas conectadas y apagadas.
const RAMA_VISTA = quien?.startsWith('vista:') ? quien.slice('vista:'.length) : null;
const sitio = RAMA_VISTA
  ? (() => {
      const nombre = nombreVistaPrevia(RAMA_VISTA);
      return { nombre, host: urlVistaPrevia(nombre), vista: true };
    })()
  : SITIOS[quien];
if (
  !sitio ||
  !CELDAS.includes(celda) ||
  ![
    'ensayo',
    'encender',
    'terminar',
    'vuelta',
    'liberar',
    'estado',
    ...(RAMA_VISTA ? ['preparar'] : []),
  ].includes(orden)
) {
  console.error(
    'Uso: node scripts/celdas/mudar-estado.mjs <pruebas|produccion> <VE-MER|VE-CAR|…> <ensayo|encender|vuelta|estado>',
  );
  process.exit(2);
}

const llavero = (s) => {
  for (const op of ['-s', '-a'])
    try {
      return execFileSync('security', ['find-generic-password', op, s, '-w'], {
        encoding: 'utf8',
      }).trim();
    } catch {
      /* se prueba la otra forma */
    }
  return '';
};
const LLAVE = sitio.vista ? '' : llavero(sitio.llavero);
if (!sitio.vista && !LLAVE)
  throw new Error(`Falta la llave del sitio ${sitio.nombre} en el llavero.`);

// La vista previa no tiene panel de YaDominios: sus «variables» viven en un archivo de la Mac y
// «republicar» es volver a abrirla con la lista de celdas encendidas.
const archivoVista = join(homedir(), '.config', 'tumbite', `vista-celdas-${sitio.nombre}.json`);
const soloLectura = orden === 'estado';
function leerVista() {
  if (soloLectura && !existsSync(archivoVista))
    throw new Error('Estado no disponible: falta la configuración de la vista previa.');
  if (!existsSync(archivoVista)) {
    mkdirSync(join(homedir(), '.config', 'tumbite'), { recursive: true, mode: 0o700 });
    writeFileSync(
      archivoVista,
      JSON.stringify({ CELDAS_ENCENDIDAS: '', RELOJ: randomBytes(24).toString('hex') }),
      { mode: 0o600 },
    );
  }
  return JSON.parse(readFileSync(archivoVista, 'utf8'));
}
async function apiVista(herramienta, cuerpo) {
  const v = leerVista();
  if (herramienta === 'estado_del_sitio') return { nombre: sitio.nombre };
  if (herramienta === 'listar_variables')
    return [
      { clave: 'CELDAS_ENCENDIDAS', valor: v.CELDAS_ENCENDIDAS },
      { clave: 'MUDANZA_SECRETO', valor: '(en la vista previa)' },
    ];
  if (herramienta === 'guardar_variable') {
    if (cuerpo.clave !== 'CELDAS_ENCENDIDAS') return {};
    writeFileSync(archivoVista, JSON.stringify({ ...v, CELDAS_ENCENDIDAS: cuerpo.valor }), {
      mode: 0o600,
    });
    return {};
  }
  if (herramienta === 'republicar') {
    if (!process.env.VISTA_PREVIA_CELDAS)
      throw new Error('Falta VISTA_PREVIA_CELDAS (p. ej. VE-CAR,VE-MER).');
    execFileSync('node', ['scripts/vista-previa/vista-previa.mjs', 'abrir', RAMA_VISTA], {
      stdio: 'inherit',
      env: {
        ...process.env,
        VISTA_PREVIA_ENCENDIDAS: v.CELDAS_ENCENDIDAS,
        RELOJ_SECRETO_VISTA: v.RELOJ,
        MUDANZA_SECRETO_VISTA: SECRETO,
      },
    });
    return {};
  }
  throw new Error(`La vista previa no tiene «${herramienta}».`);
}

async function api(herramienta, cuerpo = {}) {
  if (soloLectura && !['estado_del_sitio', 'listar_variables'].includes(herramienta))
    throw new Error('El modo estado solo permite consultas.');
  if (sitio.vista) return apiVista(herramienta, cuerpo);
  const r = await fetch(`${API}/${herramienta}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${LLAVE}`, 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const d = await r.json();
  if (!d.ok) throw new Error(`${herramienta}: ${JSON.stringify(d.error ?? d)}`);
  return d.resultado;
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const hora = () => new Date().toISOString().slice(11, 19);
const decir = (t) => console.log(`[${hora()}] ${t}`);

// La cuenta es parte del proyecto: la llave tiene que ser del sitio que se nombró.
const estado = await api('estado_del_sitio');
if (estado?.nombre !== sitio.nombre)
  throw new Error(`PARADA: la llave es de «${estado?.nombre}», no de «${sitio.nombre}».`);

async function variables() {
  const lista = await api('listar_variables');
  return new Map(lista.map((v) => [v.clave, v.valor]));
}

/** Republica y espera hasta que /datos/salud muestre la lista de estados encendidos que se pidió. */
async function republicarYEsperar(quiere) {
  await api('republicar');
  decir(`republicado; espero a ver encendidos: «${quiere.join(',') || 'ninguno'}»`);
  for (let i = 0; i < 60; i++) {
    await espera(15_000);
    const s = await fetch(`${sitio.host}/datos/salud`)
      .then((r) => r.json())
      .catch(() => null);
    // La salud da la lista de estados encendidos en «celdas» (antes venía dentro de «celdas.celdas»).
    const lista = Array.isArray(s?.celdas) ? s.celdas : (s?.celdas?.celdas ?? []);
    const hay = lista.map((x) => x.celda).sort();
    if (JSON.stringify(hay) === JSON.stringify([...quiere].sort())) {
      decir('el sitio ya corre con esa lista');
      return s;
    }
  }
  throw new Error('El sitio no mostró la lista nueva en quince minutos.');
}

// El secreto de la ruta: se crea una vez, se guarda fuera del repo y nunca se imprime.
const archivo = join(homedir(), '.config', 'tumbite', `mudanza-secreto-${sitio.nombre}`);
if (soloLectura && !existsSync(archivo))
  throw new Error('Estado no disponible: falta el secreto local. No se modificó el sitio.');
if (!existsSync(archivo)) {
  mkdirSync(join(homedir(), '.config', 'tumbite'), { recursive: true, mode: 0o700 });
  writeFileSync(archivo, randomBytes(32).toString('hex'), { mode: 0o600 });
  chmodSync(archivo, 0o600);
}
const SECRETO = readFileSync(archivo, 'utf8').trim();
if (soloLectura && !SECRETO) throw new Error('Estado no disponible: secreto local vacío.');
const vars = await variables();
if (!sitio.vista && !vars.has('MUDANZA_SECRETO')) {
  if (soloLectura)
    throw new Error('Estado no disponible: falta la variable del sitio. No se republicó.');
  await api('guardar_variable', { clave: 'MUDANZA_SECRETO', valor: SECRETO, secreto: true });
  decir('secreto de la mudanza cargado en el sitio');
  await api('republicar');
  await espera(90_000);
}

async function paso(nombre, sentido) {
  if (soloLectura && nombre !== 'estado') throw new Error('Solo se admite el paso estado.');
  for (let vuelta = 0; vuelta < 400; vuelta++) {
    const r = await fetch(`${sitio.host}/datos/interno/mudanza`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-mudanza-secreto': SECRETO },
      body: JSON.stringify({ celda, sentido, paso: nombre }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      // La base ocupada se reintenta; cualquier otra cosa para todo.
      if (r.status === 503 || /overloaded|busy/i.test(JSON.stringify(d))) {
        await espera(5_000);
        continue;
      }
      throw new Error(`paso ${nombre} (${sentido}): ${r.status} ${JSON.stringify(d)}`);
    }
    if (['respaldo', 'estado', 'corte', 'fin-corte'].includes(nombre) || d.avance?.hecho) return d;
  }
  throw new Error(`El paso ${nombre} no terminó.`);
}

function revisar(v, etapa) {
  const malas = Object.entries(v.avance.diferencias ?? {});
  // C-DINERO-SIGUE-A-LA-CUENTA: dinero a nombre de una cuenta que en el destino es solo reflejo.
  // Un servidor viejo no lo informa (undefined): entonces la parada es igual, porque no se puede saber.
  const ajeno = v.avance.dineroAjeno;
  const conAjeno = !ajeno || Object.keys(ajeno).length > 0;
  if (malas.length || v.avance.saldosIguales !== true || conAjeno) {
    console.error(
      JSON.stringify({ diferencias: v.avance.diferencias, dineroAjeno: ajeno }, null, 2),
    );
    throw new Error(
      `PARADA en ${etapa}: ${malas.length} tablas con diferencias; saldos iguales: ${v.avance.saldosIguales}; ` +
        `dinero ajeno: ${ajeno ? JSON.stringify(ajeno) : 'el servidor no lo informa'}. No se sigue.`,
    );
  }
  decir(`${etapa}: todas las filas iguales, los saldos del libro iguales y ningún dinero partido`);
}

const resumen = (p) => {
  const c = p.avance.cuentas;
  decir(
    `plan: ${p.plan.cuentas} cuentas, ${c.viajes ?? 0} viajes, ${c.operaciones ?? 0} operaciones, ${c.pedidos ?? 0} pedidos, ` +
      `${(c.libro ?? 0) + (c.movimientos ?? 0) + (c.saldo_cliente_movimientos ?? 0)} movimientos de dinero, ${Object.keys(c).length} tablas`,
  );
  if (Object.keys(p.plan.sinDueno).length)
    decir(`filas sin dueño (se quedan en la central): ${JSON.stringify(p.plan.sinDueno)}`);
};

if (orden === 'preparar') {
  // La vista previa con las celdas conectadas y apagadas: todo vive en la central, como hoy en producción.
  await api('guardar_variable', { clave: 'CELDAS_ENCENDIDAS', valor: '', secreto: false });
  await republicarYEsperar([]);
  decir(`vista previa lista en ${sitio.host} (reloj en ${archivoVista})`);
} else if (orden === 'estado') {
  console.log(JSON.stringify(await paso('estado', 'ida'), null, 2));
} else if (orden === 'ensayo') {
  const r = await paso('respaldo', 'ida');
  decir(`respaldo de las dos bases en ${r.respaldo}`);
  resumen(await paso('plan', 'ida'));
  await paso('copiar', 'ida');
  revisar(await paso('verificar', 'ida'), 'ensayo');
} else if (orden === 'encender') {
  const r = await paso('respaldo', 'ida');
  decir(`respaldo de las dos bases en ${r.respaldo}`);
  resumen(await paso('plan', 'ida'));
  await paso('copiar', 'ida');
  revisar(await paso('verificar', 'ida'), 'copia en caliente');
  // C-CORTE-SIN-ESCRITORES: desde aquí y hasta quitar, las cuentas del estado leen pero no escriben.
  await paso('corte', 'ida');
  decir(
    `${celda} en corte: sus cuentas no escriben hasta terminar (si esto se corta: «terminar»).`,
  );
  await paso('directorio', 'ida');
  const ahora = (await variables()).get('CELDAS_ENCENDIDAS') ?? '';
  const lista = [
    ...new Set([
      ...ahora
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
      celda,
    ]),
  ];
  await api('guardar_variable', {
    clave: 'CELDAS_ENCENDIDAS',
    valor: lista.join(','),
    secreto: false,
  });
  await republicarYEsperar(lista);
  await terminar();
} else if (orden === 'liberar') {
  // Solo si una mudanza quedó parada y se decidió no seguir: quita el corte para que el estado escriba.
  console.log(JSON.stringify(await paso('fin-corte', 'ida')));
} else if (orden === 'terminar') {
  await terminar();
} else if (orden === 'vuelta') {
  const r = await paso('respaldo', 'vuelta');
  decir(`respaldo de las dos bases en ${r.respaldo}`);
  // C-CORTE-SIN-ESCRITORES: durante la vuelta tampoco escribe nadie del estado.
  await paso('corte', 'vuelta');
  resumen(await paso('plan', 'vuelta'));
  await paso('copiar', 'vuelta');
  revisar(await paso('verificar', 'vuelta'), 'vuelta');
  await paso('directorio', 'vuelta');
  // C-SESION-VIAJA-CON-LA-CUENTA: las sesiones regresan a la central; nadie vuelve a entrar.
  const sv = await paso('sesiones', 'vuelta');
  decir(`sesiones que regresan con su cuenta: ${sv.avance.cuentas?.sesionesQueViajan ?? 0}`);
  const ahora = (await variables()).get('CELDAS_ENCENDIDAS') ?? '';
  const lista = ahora
    .split(',')
    .map((x) => x.trim())
    .filter((x) => x && x !== celda);
  await api('guardar_variable', {
    clave: 'CELDAS_ENCENDIDAS',
    valor: lista.join(','),
    secreto: false,
  });
  await republicarYEsperar(lista);
  await paso('fin-corte', 'vuelta');
  decir(`${celda} apagado: todo volvió a la central.`);
}

/**
 * C-SESION-VIAJA-CON-LA-CUENTA: antes de quitar se espera a que cada instancia vea las sesiones
 * mudadas (su memoria corta vence en 20 s) y se verifica otra vez que la central no cambió. Si cambió,
 * se para sin quitar nada: el estado ya atiende y la central guarda su copia; se repite con «terminar».
 */
async function terminar() {
  await paso('corte', 'ida');
  // Lo que pasó en la central mientras se publicaba también se muda.
  resumen(await paso('plan', 'ida'));
  await paso('copiar', 'ida');
  revisar(await paso('verificar', 'ida'), 'copia final');
  await paso('directorio', 'ida');
  const s = await paso('sesiones', 'ida');
  decir(`sesiones que viajan con su cuenta: ${s.avance.cuentas?.sesionesQueViajan ?? 0}`);
  decir('esperando 40 s a que todas las instancias vean las sesiones mudadas…');
  await new Promise((r) => setTimeout(r, 40_000));
  revisar(await paso('verificar', 'ida'), 'antes de quitar');
  await paso('quitar', 'ida');
  await paso('fin-corte', 'ida');
  decir(`${celda} encendido y mudado. Vigilar /datos/salud y errores_servidor treinta minutos.`);
}
