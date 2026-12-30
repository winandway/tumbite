import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  CAPACIDADES_AVISOS,
  CAPACIDAD_OFERTA_PANTALLA_COMPLETA,
  leerOfertaPantalla,
} from '@tumbite/compartido';
import { comoMostrarEnPrimerPlano } from '@tumbite/movil/src/avisosPrimerPlanoRegla';
import {
  TOPE_SIN_OFERTA_MS,
  avisoSobraConAppAbierta,
  cargaDiceQueOfertasHay,
  crearGuardiaBloqueo,
  debePedirPantallaCompleta,
  pasoAlCerrarOferta,
} from './ofertaBloqueoLogica';

/**
 * C-OFERTA-SOBRE-BLOQUEO (21 dic 2026, Richard en Novi): con el celular bloqueado la oferta solo
 * sonaba; tuvo que poner el PIN y abrir Driver, y le quedaban cuatro segundos.
 */
const leer = (r: string) => readFileSync(join(__dirname, r), 'utf8');

describe('C-OFERTA-SOBRE-BLOQUEO', () => {
  it('el servidor acepta la capacidad que declara Driver', () => {
    expect(CAPACIDADES_AVISOS).toContain(CAPACIDAD_OFERTA_PANTALLA_COMPLETA);
  });

  it('lee la oferta del aviso de datos, venga como objeto o como texto (tarea de fondo)', () => {
    const datos = {
      tipo: 'oferta_pantalla',
      tipoOferta: 'oferta_operacion',
      operacionId: 'op-1',
      titulo: 'Viaje nuevo: $10.82',
      cuerpo: 'A 2.6 km de ti.',
      segundos: '35',
    };
    for (const payload of [{ data: datos }, { data: { dataString: JSON.stringify(datos) } }]) {
      const o = leerOfertaPantalla(payload);
      expect(o).toMatchObject({ id: 'op-1', titulo: 'Viaje nuevo: $10.82', segundos: 35 });
      expect(o?.datos.tipo).toBe('oferta_operacion');
    }
    expect(leerOfertaPantalla({ data: { tipo: 'despertar' } })).toBeNull();
    expect(leerOfertaPantalla({ data: { ...datos, operacionId: undefined } })).toBeNull();
  });

  it('con la app abierta el aviso de datos trae la oferta sin banner ni sonido doble', () => {
    const r = comoMostrarEnPrimerPlano({ tipo: 'oferta_pantalla' }, true);
    expect(r.esOferta).toBe(true);
    expect(r.comportamiento.shouldShowBanner).toBe(false);
    expect(r.comportamiento.shouldPlaySound).toBe(false);
  });

  it('al cerrarse la oferta: aceptó → desbloquear; no → vuelve el bloqueo', () => {
    const base = { sobreBloqueo: true, hayOferta: false, conViaje: false, vista: true };
    expect(pasoAlCerrarOferta({ ...base, conViaje: true })).toBe('desbloquear');
    expect(pasoAlCerrarOferta(base)).toBe('soltar');
    expect(pasoAlCerrarOferta({ ...base, hayOferta: true })).toBe('nada');
    expect(pasoAlCerrarOferta({ ...base, sobreBloqueo: false, conViaje: true })).toBe('nada');
  });

  it('al abrir se va de la bandeja «ya no es tuya»; la oferta sigue sonando y lo demás se queda', () => {
    expect(avisoSobraConAppAbierta({ tipo: 'viaje', paso: 'reofrecido' })).toBe(true);
    expect(avisoSobraConAppAbierta({ tipo: 'oferta_operacion' })).toBe(false);
    expect(avisoSobraConAppAbierta({ tipo: 'saldo' })).toBe(false);
    expect(avisoSobraConAppAbierta(null)).toBe(false);
  });

  it('la hoja del permiso: solo Android con el módulo, conectado y sin permiso; cada 7 días', () => {
    const base = {
      plataforma: 'android',
      conModulo: true,
      puede: false,
      conectado: true,
      ahoraNoEn: null,
      ahora: 10 * 86400000,
    };
    expect(debePedirPantallaCompleta(base)).toBe(true);
    expect(debePedirPantallaCompleta({ ...base, puede: true })).toBe(false);
    expect(debePedirPantallaCompleta({ ...base, plataforma: 'ios' })).toBe(false);
    expect(debePedirPantallaCompleta({ ...base, conectado: false })).toBe(false);
    expect(debePedirPantallaCompleta({ ...base, ahoraNoEn: String(5 * 86400000) })).toBe(false);
    expect(debePedirPantallaCompleta({ ...base, ahoraNoEn: String(2 * 86400000) })).toBe(true);
  });

  it('cableado: la tarea de fondo pinta la oferta, la alarma quita el aviso nativo, sin ventana encima', () => {
    expect(leer('ubicacionFondo.ts')).toMatch(
      /^\s+else \{\s*const era = await ofertaDesdeFondo\(data\);\s*if \(era \|\| mandaElNativo\(\)\) await revivirTrasAviso\(\);/m,
    );
    expect(leer('sonidoOferta.ts')).toMatch(/OfertaBloqueo\?\.quitar\(null\)/);
    expect(leer('Inicio.tsx')).toMatch(/crearGuardiaBloqueo\(/);
    // Al abrir no se quita el aviso que está sonando; solo si el servidor dijo que ya no hay ofertas.
    expect(leer('ofertaBloqueo.ts')).not.toMatch(/quitar\(/);
    // Aceptar encima del bloqueo pide el PIN en el mismo toque (antes Driver se iba detrás del bloqueo).
    // C-ACEPTAR-NO-SE-PEGA: viaje y comida aceptan por la misma función; ahí se pide, antes de mandar nada.
    const inicio = leer('Inicio.tsx');
    const aceptar = inicio.slice(inicio.indexOf('async function aceptarOferta('));
    const pide = aceptar.indexOf('if (sobreBloqueo()) pedirDesbloqueo();');
    expect(pide).toBeGreaterThan(-1);
    expect(pide).toBeLessThan(aceptar.indexOf('await aceptarTrabajo('));
    expect(inicio.match(/alAceptar=\{\(tope\) => aceptarOferta\(/g)).toHaveLength(2);
    const kotlin = readFileSync(
      join(
        __dirname,
        '../../../packages/oferta-bloqueo/android/src/main/java/expo/modules/ofertabloqueo/OfertaBloqueoModule.kt',
      ),
      'utf8',
    );
    expect(kotlin).toMatch(/setFullScreenIntent\(pendiente, true\)/);
    expect(kotlin).toMatch(/setTimeoutAfter/);
    // Android 16 junta y silencia los avisos sueltos: la oferta va en su grupo y limpia las viejas.
    expect(kotlin).toMatch(/\.setGroup\(/);
    expect(kotlin).toMatch(/channelId == canal/);
    expect(kotlin).not.toMatch(/SYSTEM_ALERT_WINDOW/);
    const manifiesto = readFileSync(
      join(__dirname, '../../../packages/oferta-bloqueo/android/src/main/AndroidManifest.xml'),
      'utf8',
    );
    expect(manifiesto).toContain('USE_FULL_SCREEN_INTENT');
    expect(manifiesto).not.toContain('SYSTEM_ALERT_WINDOW');
  });
});

/**
 * 27 dic 2026 (emulador, tres de tres): con Driver quitada de recientes y el celular bloqueado, la oferta
 * salía muda. Driver arranca SIN la oferta y la trae unos 3 segundos después; en ese hueco soltaba el
 * bloqueo y quitaba el aviso que sonaba.
 */
describe('C-OFERTA-SOBRE-BLOQUEO: Driver arranca sin la oferta y la trae después', () => {
  function encimaDelBloqueo() {
    let t = 0;
    let encima = true;
    const tareas = new Map<number, { fn: () => void; cuando: number }>();
    let sig = 0;
    const soltar = vi.fn(() => {
      encima = false;
    });
    const pedirDesbloqueo = vi.fn();
    const guardia = crearGuardiaBloqueo(
      { sobreBloqueo: () => encima, soltar, pedirDesbloqueo },
      {
        programar: (fn, ms) => {
          tareas.set(++sig, { fn, cuando: t + ms });
          return sig;
        },
        cancelar: (id) => tareas.delete(id as number),
      },
    );
    const avanzar = (ms: number) => {
      t += ms;
      for (const [id, x] of [...tareas])
        if (x.cuando <= t) {
          tareas.delete(id);
          x.fn();
        }
    };
    const abrirOtraVez = () => {
      encima = true;
    };
    return {
      guardia,
      soltar,
      pedirDesbloqueo,
      avanzar,
      abrirOtraVez,
      pendientes: () => tareas.size,
    };
  }
  const NADA = { hayOferta: false, conViaje: false };
  const OFERTA = { hayOferta: true, conViaje: false };

  it('no suelta el bloqueo hasta que la oferta se vio y se cerró', () => {
    const p = encimaDelBloqueo();
    p.guardia.revisar(NADA);
    p.avanzar(3_000);
    p.guardia.revisar(OFERTA);
    p.avanzar(30_000);
    expect(p.soltar).not.toHaveBeenCalled();
    p.guardia.revisar(NADA);
    expect(p.soltar).toHaveBeenCalledTimes(1);
  });

  it('si la oferta nunca carga, vuelve el bloqueo a los pocos segundos', () => {
    const p = encimaDelBloqueo();
    p.guardia.revisar(NADA);
    p.avanzar(TOPE_SIN_OFERTA_MS - 1);
    expect(p.soltar).not.toHaveBeenCalled();
    p.avanzar(1);
    expect(p.soltar).toHaveBeenCalledTimes(1);
    expect(p.pendientes()).toBe(0);
  });

  it('el servidor dijo bien que no hay ninguna: vuelve el bloqueo en ese momento, sin el tope', () => {
    const p = encimaDelBloqueo();
    p.guardia.revisar(NADA);
    p.avanzar(1_000);
    p.guardia.sinOferta();
    expect(p.soltar).toHaveBeenCalledTimes(1);
    expect(p.pendientes()).toBe(0);
    // Con la oferta a la vista no hace nada.
    p.abrirOtraVez();
    p.guardia.revisar(OFERTA);
    p.guardia.sinOferta();
    expect(p.soltar).toHaveBeenCalledTimes(1);
  });

  it('una lectura fallida, con la app detrás o de antes de volver no cuenta como «no hay ofertas»', () => {
    const bien = { aLaVista: true, mismaVuelta: true, ofertasLeidas: true };
    expect(cargaDiceQueOfertasHay(bien)).toBe(true);
    for (const falta of ['aLaVista', 'mismaVuelta', 'ofertasLeidas'])
      expect(cargaDiceQueOfertasHay({ ...bien, [falta]: false }), falta).toBe(false);
    // Inicio cuenta la carga solo por esa regla: con otra condición, el fallo de red callaría el aviso.
    const inicio = leer('Inicio.tsx');
    expect(inicio.match(/setOfertasSabidas\(/g)).toHaveLength(1);
    expect(inicio).toMatch(
      /if \(\s*cargaDiceQueOfertasHay\(\{\s*aLaVista,\s*mismaVuelta: vuelta === vecesAlFrente\.current,\s*ofertasLeidas: r\.ofertasLeidas,\s*\}\)\s*\)\s*setOfertasSabidas\(/,
    );
    expect(inicio).toMatch(
      /if \(!ofertasSabidas \|\| hayOfertaAVista\) return;\s*callarAvisosDeOfertaVieja\(\);\s*guardiaBloqueo\.sinOferta\(\);/,
    );
  });

  it('aceptó: pide desbloquear; y la oferta siguiente vuelve a esperar', () => {
    const p = encimaDelBloqueo();
    p.guardia.revisar(NADA);
    p.guardia.revisar(OFERTA);
    p.guardia.revisar({ hayOferta: false, conViaje: true });
    expect(p.pedirDesbloqueo).toHaveBeenCalledTimes(1);
    expect(p.soltar).not.toHaveBeenCalled();
    p.guardia.revisar(NADA);
    expect(p.soltar).not.toHaveBeenCalled();
  });

  it('ya montada y otro aviso la abre: también tiene su tope; con un viaje no insiste con el PIN', () => {
    const p = encimaDelBloqueo();
    p.guardia.revisar(OFERTA);
    p.guardia.revisar(NADA);
    p.abrirOtraVez();
    p.guardia.alVolver();
    p.avanzar(TOPE_SIN_OFERTA_MS);
    expect(p.soltar).toHaveBeenCalledTimes(2);
    p.abrirOtraVez();
    p.guardia.revisar({ hayOferta: false, conViaje: true });
    p.guardia.alVolver();
    p.guardia.alVolver();
    expect(p.pedirDesbloqueo).toHaveBeenCalledTimes(1);
  });

  it('si se va la pantalla mientras espera, no se queda encima del bloqueo', () => {
    const p = encimaDelBloqueo();
    p.guardia.revisar(NADA);
    p.guardia.fin();
    expect(p.soltar).toHaveBeenCalledTimes(1);
    expect(p.pendientes()).toBe(0);
  });
});
