import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CAUSAS_CORTE_NATIVO,
  CONSTANTES_RASTREO_NATIVO,
  corteNativo,
  esperaFuente,
  cadaCuanto,
  guardadoSupuesto,
  proximoQuieto,
  puedeArrancar,
  latidoSirve,
  desconectoElServidor,
  paraAlElegir,
  publicaAviso,
  tocaRescate,
  tocaReponerFuente,
  tocaContacto,
  tocaAvisarRed,
  CONTACTO_CADA_MS,
  CONTACTO_EDAD_MAX_MS,
  RESCATE_GPS_TOPE_MS,
  TOPE_LECTURA_FRESCA_MS,
  CANDADO_TOPE_MS,
  PISO_GUARDADO_LIBRE_MS,
  PISO_GUARDADO_ACTIVO_MS,
  esperaReintento,
  puntoAdmisibleNativo,
  recorteDeCola,
  RESPUESTAS_ENVIO,
  respuestaDelEnvio,
  edadVerdaderaNativa,
  tocaMandarNativo,
  tocaPedirFresca,
  type TopesDeCola,
  type HechosDelHueco,
} from './rastreoNativo';
import { corteDeUbicacion, tocaMandarSegunModo, type ModoRastreo } from './rastreoConductor';
import { ubicacionAdmisible } from './servicioUbicacion';
import { esSesionTerminada } from './api';

/**
 * C-RASTREO-NATIVO (28 dic 2026; todos los países · Driver Android). Prueba 1 del plano: UNA lista de
 * casos (`packages/rastreo-nativo/casos/reglas.json`) para las reglas del rastreo. Aquí corre contra
 * TypeScript, que es la fuente. La misma lista corre contra Kotlin con `CasosReglas.kt`: la nube no
 * compila Android, así que esa mitad corre en la Mac (`scripts/rastreo-nativo/casos-kotlin.sh`) y en la
 * prueba de Gradle del módulo. Lo que la nube SÍ vigila del lado de Kotlin está al final de este archivo.
 */
const raiz = join(__dirname, '../../..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
const MODULO = 'packages/rastreo-nativo';
const KOTLIN = `${MODULO}/android/src/main/java/com/divoox/rastreo`;
const PRUEBAS_KOTLIN = `${MODULO}/android/src/test/java/com/divoox/rastreo`;

type Punto = { lat: number; lng: number };
type Casos = {
  tocaMandar: {
    nombre: string;
    modo: ModoRastreo;
    ultimo: (Punto & { en: number }) | null;
    lectura: Punto;
    ahora: number;
    espera: boolean;
  }[];
  seAdmite: {
    nombre: string;
    lat: number;
    lng: number;
    precision: number | null;
    espera: boolean;
  }[];
  corte: { nombre: string; hechos: HechosDelHueco; espera: { s: number; causa: string } | null }[];
  recorteCola: {
    nombre: string;
    puntos: { leidaEn: number; viajeId: string | null }[];
    ahora: number;
    viajeEnCurso: string | null;
    topes: TopesDeCola;
    espera: number[];
  }[];
  reintento: { nombre: string; fallos: number; modo: ModoRastreo; espera: number }[];
  esperaFuente: { nombre: string; intentos: number; espera: number }[];
  cadaCuanto: { nombre: string; modo: ModoRastreo; confirmado: boolean; espera: number }[];
  puedeArrancar: {
    nombre: string;
    desdeLaApp: boolean;
    enLinea: boolean;
    ubicacion: boolean;
    todoElTiempo: boolean;
    espera: string;
  }[];
  latidoSirve: { nombre: string; edadMs: number; espera: boolean }[];
  tocaRescate: { nombre: string; fallos: number; desdeUltimoMs: number | null; espera: boolean }[];
  tocaReponerFuente: {
    nombre: string;
    desdePedidaMs: number | null;
    desdeBuenaMs: number | null;
    intentos: number;
    modo: ModoRastreo;
    espera: boolean;
  }[];
  tocaContacto: { nombre: string; edadMs: number; desdeUltimoMs: number | null; espera: boolean }[];
  tocaAvisarRed: {
    nombre: string;
    seguidos: number;
    desdeUltimoMs: number | null;
    espera: boolean;
  }[];
  publicaAviso: { nombre: string; puesto: string | null; texto: string; espera: boolean }[];
  paraAlElegir: { nombre: string; antes: boolean; despues: boolean; espera: boolean }[];
  desconectoElServidor: {
    nombre: string;
    modo: ModoRastreo;
    conectado: boolean | null;
    espera: boolean;
  }[];
  guardadoSupuesto: {
    nombre: string;
    modo: ModoRastreo;
    primeraRespuestaEn: number | null;
    enviadoEn: number;
    espera: boolean;
  }[];
  proximoQuieto: {
    nombre: string;
    modo: ModoRastreo;
    guardado: boolean | null;
    faltaS: number | null;
    enviadoEn: number;
    respondidoEn: number;
    primeraRespuestaEn: number | null;
    espera: number;
  }[];
  edad: {
    nombre: string;
    edadAlRecibirMs: number;
    recibidaEn: number;
    ahora: number;
    espera: number;
  }[];
  vida: { nombre: string; ultimaLecturaEn: number | null; ahora: number; espera: boolean }[];
  respuesta: {
    nombre: string;
    estado: number;
    marcaSesion: string | null;
    codigo: string | null;
    espera: string;
  }[];
};
const casos = JSON.parse(leer(`${MODULO}/casos/reglas.json`)) as Casos & Record<string, unknown>;
const GRUPOS = [
  'tocaMandar',
  'seAdmite',
  'corte',
  'recorteCola',
  'reintento',
  'respuesta',
  'vida',
  'edad',
  'esperaFuente',
  'cadaCuanto',
  'guardadoSupuesto',
  'proximoQuieto',
  'puedeArrancar',
  'latidoSirve',
  'desconectoElServidor',
  'paraAlElegir',
  'publicaAviso',
  'tocaRescate',
  'tocaReponerFuente',
  'tocaContacto',
  'tocaAvisarRed',
] as const;

describe('C-RASTREO-NATIVO: la lista de casos, contra TypeScript', () => {
  it('trae todos los grupos, ninguno vacío, y ningún grupo que aquí no se corra', () => {
    const grupos = Object.keys(casos).filter((k) => k !== '_' && k !== 'version');
    expect(grupos.sort()).toEqual([...GRUPOS].sort());
    for (const g of GRUPOS) expect(casos[g].length, g).toBeGreaterThanOrEqual(5);
  });

  it.each(casos.tocaMandar)('¿toca mandar? $nombre', (c) => {
    expect(tocaMandarNativo(c.modo, c.ultimo, c.lectura, c.ahora)).toBe(c.espera);
  });

  it.each(casos.seAdmite)('¿se admite el punto? $nombre', (c) => {
    expect(puntoAdmisibleNativo({ lat: c.lat, lng: c.lng, precision: c.precision })).toBe(c.espera);
  });

  it.each(casos.corte)('¿es corte y de qué causa? $nombre', (c) => {
    expect(corteNativo(c.hechos)).toEqual(c.espera);
  });

  it.each(casos.recorteCola)('recorte de la cola: $nombre', (c) => {
    expect(recorteDeCola(c.puntos, c.ahora, c.viajeEnCurso, c.topes)).toEqual(c.espera);
  });

  it.each(casos.edad)('edad verdadera: $nombre', (c) => {
    expect(edadVerdaderaNativa(c.edadAlRecibirMs, c.recibidaEn, c.ahora)).toBe(c.espera);
  });

  it.each(casos.vida)('reloj de vida: $nombre', (c) => {
    expect(tocaPedirFresca(c.ultimaLecturaEn, c.ahora)).toBe(c.espera);
  });

  it.each(casos.reintento)('espaciado del reintento: $nombre', (c) => {
    expect(esperaReintento(c.fallos, c.modo)).toBe(c.espera);
  });

  it.each(casos.esperaFuente)('volver a pedir las lecturas: $nombre', (c) => {
    expect(esperaFuente(c.intentos)).toBe(c.espera);
  });

  it.each(casos.cadaCuanto)('cada cuánto sale un envío: $nombre', (c) => {
    expect(cadaCuanto(c.modo, c.confirmado)).toBe(c.espera);
  });

  it.each(casos.guardadoSupuesto)('¿ya se puede suponer guardado? $nombre', (c) => {
    expect(guardadoSupuesto(c.modo, c.enviadoEn, c.primeraRespuestaEn)).toBe(c.espera);
  });

  it.each(casos.proximoQuieto)('¿cuándo toca el próximo de alguien quieto? $nombre', (c) => {
    expect(
      proximoQuieto(
        c.modo,
        c.guardado,
        c.faltaS,
        c.enviadoEn,
        c.respondidoEn,
        c.primeraRespuestaEn,
      ),
    ).toBe(c.espera);
  });

  it.each(casos.puedeArrancar)('¿se puede pedir el servicio? $nombre', (c) => {
    expect(puedeArrancar(c.desdeLaApp, c.enLinea, c.ubicacion, c.todoElTiempo)).toBe(c.espera);
  });

  it.each(casos.latidoSirve)('¿sirve mandar el latido? $nombre', (c) => {
    expect(latidoSirve(c.edadMs)).toBe(c.espera);
  });

  it.each(casos.desconectoElServidor)('¿lo desconectó el servidor? $nombre', (c) => {
    expect(desconectoElServidor(c.modo, c.conectado)).toBe(c.espera);
  });

  it.each(casos.paraAlElegir)('al elegir motor, ¿se para el nativo? $nombre', (c) => {
    expect(paraAlElegir(c.antes, c.despues)).toBe(c.espera);
  });

  it.each(casos.publicaAviso)('¿se publica el aviso? $nombre', (c) => {
    expect(publicaAviso(c.puesto, c.texto)).toBe(c.espera);
  });

  it.each(casos.tocaRescate)(
    'C-RESCATE-GPS · ¿toca pedirle una al GPS del sistema? $nombre',
    (c) => {
      expect(tocaRescate(c.fallos, c.desdeUltimoMs)).toBe(c.espera);
    },
  );

  it.each(casos.tocaReponerFuente)('C-RESCATE-GPS · ¿se cambia la suscripción? $nombre', (c) => {
    expect(tocaReponerFuente(c.desdePedidaMs, c.desdeBuenaMs, c.intentos, c.modo)).toBe(c.espera);
  });

  it.each(casos.tocaContacto)('C-RESCATE-GPS · ¿toca el contacto? $nombre', (c) => {
    expect(tocaContacto(c.edadMs, c.desdeUltimoMs)).toBe(c.espera);
  });

  it.each(casos.tocaAvisarRed)(
    'C-RESCATE-GPS · ¿se le dice a Android que revise la red? $nombre',
    (c) => {
      expect(tocaAvisarRed(c.seguidos, c.desdeUltimoMs)).toBe(c.espera);
    },
  );

  it('C-RESCATE-GPS · el contacto cabe en las reglas del servidor, y Google más el GPS, en el candado de energía', () => {
    const vivo = readFileSync(join(raiz, 'apps/servidor/src/telefonoVivo.ts'), 'utf8');
    const n = (k: string) => Number(vivo.split(`const ${k} = `)[1]!.split(';')[0]);
    expect(CONTACTO_CADA_MS).toBeGreaterThan(n('PISO_CONTACTO_S') * 1000);
    // Aunque se pierda uno, el siguiente llega antes de contar como apagado.
    expect(CONTACTO_CADA_MS * 2).toBeLessThan(n('MINUTOS_CONTACTO_VIVO') * 60_000);
    // Una hora: acota dónde se le ofrecen viajes. El servidor admite más por las versiones de antes.
    expect(CONTACTO_EDAD_MAX_MS).toBe(3_600_000);
    expect(CONTACTO_EDAD_MAX_MS).toBeLessThanOrEqual(n('MINUTOS_POSICION_CON_CONTACTO') * 60_000);
    expect(TOPE_LECTURA_FRESCA_MS + RESCATE_GPS_TOPE_MS).toBeLessThan(CANDADO_TOPE_MS);
  });

  it('el piso del motor es el del servidor: si el servidor lo cambia, esto cae', () => {
    const ruta = readFileSync(join(raiz, 'apps/servidor/src/rutas/operacion.ts'), 'utf8');
    expect(ruta).toContain(`export const REFRESCO_LIBRE_S = ${PISO_GUARDADO_LIBRE_MS / 1000};`);
    expect(ruta).toContain(`export const REFRESCO_POSICION_S = ${PISO_GUARDADO_ACTIVO_MS / 1000};`);
  });
});

describe('C-RASTREO-NATIVO: qué hace el envío con la respuesta del servidor', () => {
  it.each(casos.respuesta)('$nombre', (c) => {
    expect(respuestaDelEnvio(c.estado, c.marcaSesion, c.codigo)).toBe(c.espera);
  });

  it('lo que el envío nativo llama «sesión terminada» también lo es para la app', () => {
    for (const c of casos.respuesta.filter((x) => x.espera === 'sesion_terminada')) {
      const cabeceras = { get: (n: string) => (n === 'x-sesion' ? c.marcaSesion : null) };
      expect(
        esSesionTerminada({ status: c.estado, headers: cabeceras }, { codigo: c.codigo }),
      ).toBe(true);
    }
  });

  it('las respuestas posibles son las mismas en Kotlin', () => {
    const reglas = leer(`${KOTLIN}/Reglas.kt`);
    const lista = reglas.slice(reglas.indexOf('val RESPUESTAS = listOf('));
    expect([...lista.slice(0, lista.indexOf(')')).matchAll(/"(\w+)"/g)].map((m) => m[1])).toEqual([
      ...RESPUESTAS_ENVIO,
    ]);
    expect([...new Set(casos.respuesta.map((c) => c.espera))].sort()).toEqual(
      [...RESPUESTAS_ENVIO].sort(),
    );
  });
});

describe('C-RASTREO-NATIVO: el motor nuevo no trae reglas propias donde ya había una', () => {
  it('«¿toca mandar?» y «¿se admite?» son las de hoy, no una copia', () => {
    expect(tocaMandarNativo).toBe(tocaMandarSegunModo);
    expect(puntoAdmisibleNativo).toBe(ubicacionAdmisible);
  });

  it('un corte es lo mismo para los dos motores: los mismos tres minutos y el mismo día', () => {
    for (const c of casos.corte) {
      const viejo = corteDeUbicacion({
        ultimoExitoEn: c.hechos.ultimoEnvioEn,
        ahora: c.hechos.ahora,
        primerEnvioDelProceso: false,
        appDelante: false,
      });
      expect(viejo?.s ?? null, c.nombre).toBe(c.espera?.s ?? null);
    }
  });

  it('cada causa de la lista tiene al menos un caso', () => {
    const vistas = new Set(casos.corte.map((c) => c.espera?.causa).filter(Boolean));
    expect([...vistas].sort()).toEqual([...CAUSAS_CORTE_NATIVO].sort());
  });
});

describe('C-RASTREO-NATIVO: lo que la nube vigila de Kotlin sin compilarlo', () => {
  const reglas = leer(`${KOTLIN}/Reglas.kt`);
  const corredor = leer(`${PRUEBAS_KOTLIN}/CasosReglas.kt`);

  it('los números de Reglas.kt son los de TypeScript, uno por uno y sin que sobre ninguno', () => {
    const enKotlin = Object.fromEntries(
      [...reglas.matchAll(/const val (\w+) = ([\d_]+)L?\b/g)].map((m) => [
        m[1],
        Number(m[2]!.replaceAll('_', '')),
      ]),
    );
    expect(enKotlin).toEqual(CONSTANTES_RASTREO_NATIVO);
  });

  it('las causas del corte son las mismas y van en el mismo orden', () => {
    const lista = reglas.slice(reglas.indexOf('val CAUSAS_CORTE = listOf('));
    const enKotlin = [...lista.slice(0, lista.indexOf(')')).matchAll(/"(\w+)"/g)].map((m) => m[1]);
    expect(enKotlin).toEqual([...CAUSAS_CORTE_NATIVO]);
  });

  it('Reglas.kt no usa nada de Android: se puede correr en cualquier máquina', () => {
    expect(reglas).not.toMatch(/^import (android|androidx|com\.google|expo)\./m);
  });

  it('el corredor de Kotlin corre los mismos grupos y lee la misma lista', () => {
    const grupos = corredor.slice(corredor.indexOf('val GRUPOS = listOf('));
    expect([...grupos.slice(0, grupos.indexOf(')')).matchAll(/"(\w+)"/g)].map((m) => m[1])).toEqual(
      [...GRUPOS],
    );
    for (const g of GRUPOS) expect(corredor).toContain(`doc.getJSONArray("${g}")`);
    expect(corredor).toContain('grupo sin correr');
    // La prueba de Gradle y el guion de la Mac usan ese corredor con la lista del módulo.
    expect(leer(`${PRUEBAS_KOTLIN}/ReglasCasosTest.kt`)).toContain('CasosReglas.correr(');
    expect(leer(`${MODULO}/android/build.gradle`)).toContain('casos/reglas.json');
    expect(leer('scripts/rastreo-nativo/casos-kotlin.sh')).toContain(
      'com.divoox.rastreo.CasosReglas',
    );
  });
});
