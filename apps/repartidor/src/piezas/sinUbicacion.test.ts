import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LATIDO_UBICACION_MS, MARGEN_PRIMER_PLANO_MS } from '@tumbite/compartido';
import {
  ESPERA_ACUSE_EXPO_MS,
  ESPERA_ACUSE_NATIVO_MS,
  ESPERA_REARMADO_MS,
  esperarAcuseUbicacion,
  SIN_PRIMER_PLANO_AVISO_MS,
  estadoServicio,
  sinPrimerPlanoDesde,
  tituloReconectando,
  causaEnElTelefono,
  pasoVigente,
  tituloSinUbicacion,
  GRACIA_AL_VOLVER_MS,
  LLAVE_ULTIMO_EXITO,
  SIN_UBICACION_MS,
  TEXTOS_SIN_UBICACION,
  abreAjustes,
  arreglarUbicacion,
  sinUbicacion,
  textoSinUbicacion,
} from './sinUbicacionLogica';

/**
 * C-CONECTADO-DE-VERDAD (28 dic 2026) — todos los países · Driver. Con la hoja recogida, Driver decía
 * «Conectado» aunque el servidor no recibiera su ubicación, y sin nada que tocar.
 */
const leer = (r: string) => readFileSync(join(import.meta.dirname, '..', r), 'utf8');
const AHORA = Date.UTC(2026, 11, 28, 15);
const caso = (o: Partial<Parameters<typeof sinUbicacion>[0]>) =>
  sinUbicacion({
    ahora: AHORA,
    ultimoExitoEn: AHORA - 1000,
    esperandoDesde: AHORA - 3_600_000,
    delanteDesde: AHORA - 3_600_000,
    ...o,
  });

describe('C-CONECTADO-DE-VERDAD · cuándo se dice', () => {
  it('un hueco normal (el latido de dos minutos y lo que tarda el GPS) no dice nada', () => {
    expect(caso({ ultimoExitoEn: AHORA - LATIDO_UBICACION_MS })).toBe(false);
    expect(caso({ ultimoExitoEn: AHORA - LATIDO_UBICACION_MS - 45_000 })).toBe(false);
  });
  it('a los tres minutos sin un envío aceptado, sí', () => {
    expect(caso({ ultimoExitoEn: AHORA - SIN_UBICACION_MS })).toBe(true);
  });
  it('recién conectado y sin ningún envío todavía, espera; si nunca llega ninguno, lo dice', () => {
    expect(caso({ ultimoExitoEn: null, esperandoDesde: AHORA - 60_000 })).toBe(false);
    expect(caso({ ultimoExitoEn: null, esperandoDesde: AHORA - SIN_UBICACION_MS })).toBe(true);
  });
  it('un envío de antes de esta espera no la da por perdida: cuenta desde la más reciente', () => {
    // Acaba de terminar un viaje (o de conectarse) y su último envío es de hace rato.
    const viejo = { ultimoExitoEn: AHORA - 600_000 };
    expect(caso({ ...viejo, esperandoDesde: AHORA - 40_000 })).toBe(false);
    expect(caso({ ...viejo, esperandoDesde: AHORA - SIN_UBICACION_MS })).toBe(true);
  });
  it('al volver a la app se le da un rato para mandar sola, sin parpadear', () => {
    const viejo = { ultimoExitoEn: AHORA - 1_800_000 };
    expect(caso({ ...viejo, delanteDesde: AHORA - 5_000 })).toBe(false);
    expect(caso({ ...viejo, delanteDesde: AHORA - GRACIA_AL_VOLVER_MS })).toBe(true);
    // Si ya se lo estaba diciendo, salir y volver no lo borra.
    expect(caso({ ...viejo, delanteDesde: AHORA - 5_000, yaAvisado: true })).toBe(true);
    expect(caso({ ultimoExitoEn: AHORA, yaAvisado: true })).toBe(false);
  });
  it('GPS apagado, sin permiso o aproximada se ven en el teléfono: se dicen enseguida', () => {
    const bien = { gps: true, permiso: true, precisa: true };
    expect(causaEnElTelefono(bien)).toBeNull();
    expect(causaEnElTelefono({ ...bien, gps: false })).toBe('gps');
    expect(causaEnElTelefono({ ...bien, permiso: false, precisa: false })).toBe('permiso');
    expect(causaEnElTelefono({ ...bien, precisa: false })).toBe('precisa');
    // Lo que no se pudo leer no asusta a nadie.
    expect(causaEnElTelefono({ gps: null, permiso: null, precisa: null })).toBeNull();
  });
  it('una hora del futuro (cambió el reloj del teléfono) no cuenta como envío', () => {
    expect(caso({ ultimoExitoEn: AHORA + 3_600_000 })).toBe(true);
  });
});

describe('C-CONECTADO-DE-VERDAD · el botón', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const correr = (o: Partial<Parameters<typeof arreglarUbicacion>[0]> = {}) =>
    arreglarUbicacion({
      permiso: async () => true,
      gps: async () => true,
      precisa: async () => true,
      rearmar: async () => undefined,
      mandar: async () => 'mandada',
      llego: async () => true,
      sinRed: () => false,
      ...o,
    });

  const tocarConReloj = (acuse: number | null, nativo = true) => {
    vi.useFakeTimers();
    vi.setSystemTime(AHORA);
    const estado = { nativo, montado: true };
    const mandar = vi.fn(async () => 'mandada' as const);
    const rearmar = vi.fn(async () => undefined);
    const nativoActivo = () => estado.nativo;
    const ultimoEnvio = vi.fn(async () =>
      acuse !== null && Date.now() >= AHORA + acuse ? AHORA + acuse : AHORA - 1,
    );
    const alTerminar = vi.fn();
    const resultado = correr({
      mandar,
      rearmar,
      nativoActivo,
      primerPlano: () => true,
      llego: (inicial, desde) =>
        esperarAcuseUbicacion({
          desde,
          nativo: inicial,
          ultimoEnvio,
          nativoActivo,
          montado: () => estado.montado,
        }),
    });
    void resultado.then(alTerminar);
    return { resultado, alTerminar, mandar, rearmar, estado, ultimoEnvio };
  };

  it.each([2_200, 16_000, ESPERA_ACUSE_NATIVO_MS])(
    'Arreglar espera el acuse nativo a los %i ms y termina al recibirlo sin enviar por Expo',
    async (ms) => {
      const intento = tocarConReloj(ms);
      await vi.advanceTimersByTimeAsync(ms - 1);
      expect(intento.alTerminar).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(await intento.resultado).toBeNull();
      expect(intento.rearmar).toHaveBeenCalledTimes(1);
      expect(intento.mandar).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it('un acuse anterior nunca basta y sin uno nuevo la espera nativa tiene fin', async () => {
    const intento = tocarConReloj(null);
    expect(ESPERA_ACUSE_NATIVO_MS).toBeGreaterThanOrEqual(16_000);
    await vi.advanceTimersByTimeAsync(ESPERA_ACUSE_NATIVO_MS - 1);
    expect(intento.alTerminar).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(await intento.resultado).toBe('reiniciar');
    expect(intento.mandar).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['motor', 'desmontaje'] as const)(
    'si cambia el %s durante la espera se interrumpe y un acuse ajeno no basta',
    async (cambio) => {
      const intento = tocarConReloj(2_200);
      await vi.advanceTimersByTimeAsync(2_100);
      expect(intento.alTerminar).not.toHaveBeenCalled();
      if (cambio === 'motor') intento.estado.nativo = false;
      else intento.estado.montado = false;
      const consultas = intento.ultimoEnvio.mock.calls.length;
      await vi.advanceTimersByTimeAsync(100);
      expect(await intento.resultado).toBe('reiniciar');
      expect(intento.ultimoEnvio).toHaveBeenCalledTimes(consultas);
      expect(intento.mandar).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it('Expo conserva la espera corta tras un solo envío desde la pantalla', async () => {
    const intento = tocarConReloj(null, false);
    expect(ESPERA_ACUSE_EXPO_MS).toBe(2_000);
    await vi.advanceTimersByTimeAsync(ESPERA_ACUSE_EXPO_MS);
    expect(await intento.resultado).toBe('reiniciar');
    expect(intento.mandar).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('no confunde con una confirmación la hora futura ni la lectura del motor de relevo', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(AHORA);
    let nativo = true;
    const ultimoEnvio = vi.fn(async () => AHORA + 1).mockImplementationOnce(async () => AHORA + 1);
    ultimoEnvio.mockImplementation(async () => {
      nativo = false;
      return AHORA;
    });
    const resultado = esperarAcuseUbicacion({
      desde: AHORA,
      nativo: true,
      nativoActivo: () => nativo,
      montado: () => true,
      ultimoEnvio,
    });
    await vi.advanceTimersByTimeAsync(200);
    expect(await resultado).toBe(false);
    expect(ultimoEnvio).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('solo queda arreglado si el servidor la aceptó', async () => {
    expect(await correr()).toBeNull();
    expect(await correr({ llego: async () => false })).toBe('reiniciar');
  });
  it('si no pudo, dice un solo paso: el de la causa', async () => {
    const mandar = vi.fn(async () => 'mandada' as const);
    expect(await correr({ permiso: async () => false, gps: async () => false, mandar })).toBe(
      'permiso',
    );
    expect(await correr({ gps: async () => false, mandar })).toBe('gps');
    expect(await correr({ precisa: async () => false, mandar })).toBe('precisa');
    expect(mandar).not.toHaveBeenCalled();
    expect(await correr({ mandar: async () => 'sin_lectura' })).toBe('cielo');
    expect(await correr({ mandar: async () => 'sin_red' })).toBe('internet');
    expect(await correr({ llego: async () => false, sinRed: () => true })).toBe('internet');
  });
  it('que el servicio no arranque no frena el envío de ahora', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await correr({ rearmar: () => Promise.reject(new Error('no')) })).toBeNull();
    expect(await correr({ rearmar: () => new Promise(() => undefined) })).toBeNull();
  });
  it('con la causa a la vista dice cuál es y el botón sigue siendo «Arreglar»', () => {
    for (const c of ['gps', 'permiso', 'precisa'] as const) {
      const es = textoSinUbicacion('es', null, c);
      expect(es.boton).toBe('Arreglar');
      expect(es.texto).not.toBe(textoSinUbicacion('es', null).texto);
      expect(textoSinUbicacion('en', null, c).boton).toBe('Fix it');
    }
    expect(tituloSinUbicacion('es', 'gps').titulo).toBe('Sin ubicación');
    // Con la aproximada sí le pueden llegar: no se le dice que no.
    expect(tituloSinUbicacion('es', 'precisa').detalle).toBe('Te pueden faltar viajes.');
  });
  it('el paso de antes no se queda mintiendo cuando la causa cambia', () => {
    expect(pasoVigente('gps', 'gps')).toBe('gps');
    expect(pasoVigente('gps', null)).toBeNull();
    expect(pasoVigente('gps', 'permiso')).toBeNull();
    expect(pasoVigente('cielo', 'gps')).toBeNull();
    expect(pasoVigente('cielo', null)).toBe('cielo');
  });
  it('un texto y un botón por paso, en los dos idiomas', () => {
    const pasos = Object.keys(TEXTOS_SIN_UBICACION.es.pasos) as Parameters<
      typeof textoSinUbicacion
    >[1][];
    expect(Object.keys(TEXTOS_SIN_UBICACION.en.pasos)).toEqual(pasos);
    for (const i of ['es', 'en'])
      for (const p of [null, ...pasos]) {
        const { texto, boton } = textoSinUbicacion(i, p);
        expect(texto.length, `${i} ${p}`).toBeLessThan(100);
        expect(boton).toBeTruthy();
      }
    expect(pasos.filter((p) => abreAjustes(p))).toEqual(['precisa', 'permiso', 'gps']);
  });
});

describe('C-CONECTADO-DE-VERDAD · en el inicio', () => {
  const inicio = leer('Inicio.tsx');
  it('usa la misma hora que anota el envío aceptado', () => {
    expect(leer('ubicacionFondo.ts')).toContain(
      `const LLAVE_ULTIMO_EXITO = '${LLAVE_ULTIMO_EXITO}';`,
    );
  });
  it('C-AVISO-MOTOR-ACTIVO · el aviso y Arreglar leen el servicio y los acuses del motor en uso', () => {
    const aviso = leer('piezas/AvisoSinUbicacion.tsx');
    expect(aviso).toMatch(
      /import \{[^}]*servicioEnPrimerPlano,[^}]*ultimoEnvioAceptado,?\s*\} from '\.\.\/ubicacionFondo';/,
    );
    expect(aviso).toContain('const ultimoExitoEn = await ultimoEnvioAceptado();');
    expect(aviso).toMatch(/llego: \(nativo, desde\) =>\s+esperarAcuseUbicacion\(\{/);
    expect(aviso).toContain('ultimoEnvio: ultimoEnvioAceptado,');
    expect(aviso).toContain('montado: () => vivo.current');
    expect(aviso).toContain('nativoActivo: servicioNativoActivo');
  });
  it('la franja va en la hoja recogida y en la abierta, una sola, y el título deja de decir «Conectado»', () => {
    const recogida = inicio.slice(inicio.indexOf('arriba={\n        hojaRecogida ? ('));
    expect(recogida.slice(0, recogida.indexOf(') : ('))).toContain('{franjaSinUbicacion}');
    expect(inicio).toContain('{franjaSinUbicacion ?? avisoServicio}');
    expect(inicio.match(/\{franjaSinUbicacion/g)).toHaveLength(2);
    expect(inicio).toMatch(
      /: ubicacionPerdida\.sin\s+\? tituloSinUbicacion\(idioma, ubicacionPerdida\.causa, ubicacionPerdida\.soloServicio\)/,
    );
  });
  it('se mira al empezar a esperar, al volver y al cerrar la cortina de Android; la causa basta', () => {
    const aviso = leer('piezas/AvisoSinUbicacion.tsx');
    // Con la app detrás no se mira: ni gasta batería ni enciende la franja sola.
    expect(aviso).toMatch(
      /const siDelante = \(\) => \{\s+if \(AppState\.currentState === 'active'\) void mirar\(\);\s+\};/,
    );
    expect(aviso).toMatch(/siDelante\(\);\s+const reloj = setInterval\(siDelante, CADA_MS\);/);
    expect(aviso).toMatch(/desde\.current\.delante = Date\.now\(\);\s+void mirar\(\);/);
    expect(aviso).toContain("AppState.addEventListener('focus', siDelante)");
    expect(aviso).toContain('sin: esperando && (sin || causa !== null ||');
    expect(aviso).toContain("if (Platform.OS === 'web') return null;");
  });
});

/**
 * C-SERVICIO-REVIVE en la pantalla (28 dic 2026) — todos los países · Driver Android. Android le quita el
 * primer plano al servicio y, con la pantalla apagada, la ubicación deja de salir: la franja de estado
 * seguía diciendo «Conectado».
 */
describe('C-CONECTADO-DE-VERDAD · el servicio sin primer plano', () => {
  const mirar = (primerPlano: boolean | null, desde: number | null, ahora = AHORA) => {
    const falta = sinPrimerPlanoDesde({ primerPlano, desde, ahora });
    return { falta, estado: estadoServicio({ primerPlano, desde: falta, ahora }) };
  };
  it('guarda desde cuándo falta y lo borra cuando Android dice que volvió o que no se sabe', () => {
    expect(mirar(false, null).falta).toBe(AHORA);
    expect(mirar(false, AHORA - 5_000).falta).toBe(AHORA - 5_000);
    expect(mirar(true, AHORA - 5_000).falta).toBeNull();
    expect(mirar(null, AHORA - 5_000).falta).toBeNull();
    // Le retrocedieron el reloj: la cuenta vuelve a empezar, no se queda pegada.
    expect(mirar(false, AHORA + 60_000).falta).toBe(AHORA);
  });
  it('mientras se rearma (diez segundos) no cambia nada', () => {
    expect(mirar(false, null).estado).toBe('bien');
    expect(mirar(false, AHORA - MARGEN_PRIMER_PLANO_MS + 1).estado).toBe('bien');
    expect(MARGEN_PRIMER_PLANO_MS).toBe(10_000);
  });
  it('pasado el margen dice «Reconectando», y solo si no se repone sale la franja', () => {
    expect(mirar(false, AHORA - MARGEN_PRIMER_PLANO_MS).estado).toBe('reconectando');
    expect(mirar(false, AHORA - SIN_PRIMER_PLANO_AVISO_MS + 1).estado).toBe('reconectando');
    expect(mirar(false, AHORA - SIN_PRIMER_PLANO_AVISO_MS).estado).toBe('sin');
    // Se repuso: vuelve a «Conectado» de una vez.
    expect(mirar(true, AHORA - SIN_PRIMER_PLANO_AVISO_MS).estado).toBe('bien');
    // iPhone, web o una compilación anterior no saben: no se acusa a nadie.
    expect(mirar(null, AHORA - SIN_PRIMER_PLANO_AVISO_MS).estado).toBe('bien');
    expect(SIN_PRIMER_PLANO_AVISO_MS).toBeGreaterThan(MARGEN_PRIMER_PLANO_MS);
  });
  it('el estado corto va en los dos idiomas y no lleva botón ni detalle', () => {
    expect(tituloReconectando('es')).toEqual({ titulo: 'Reconectando tu ubicación…', detalle: '' });
    expect(tituloReconectando('en')).toEqual({
      titulo: 'Reconnecting your location…',
      detalle: '',
    });
  });
  it('la franja del servicio no dice que no le llegan viajes: la de ahora sí llega', () => {
    for (const i of ['es', 'en']) {
      const solo = textoSinUbicacion(i, null, null, true);
      expect(solo.texto).not.toBe(textoSinUbicacion(i, null).texto);
      expect(solo.texto.length).toBeLessThan(100);
      expect(solo.boton).toBe(textoSinUbicacion(i, null).boton);
      // Con una causa del teléfono a la vista manda esa.
      expect(textoSinUbicacion(i, null, 'gps', true)).toEqual(textoSinUbicacion(i, null, 'gps'));
    }
    expect(tituloSinUbicacion('es', null, true).detalle).toBe('Te pueden faltar viajes.');
    expect(tituloSinUbicacion('es', 'gps', true).detalle).toBe('No te están llegando viajes.');
  });
  it('el botón no da por arreglado un envío que llegó si el servicio sigue sin primer plano', async () => {
    vi.useFakeTimers();
    try {
      const correr = (
        primerPlano: () => boolean | null,
        rearmar: () => Promise<unknown> = async () => undefined,
      ) =>
        arreglarUbicacion({
          permiso: async () => true,
          gps: async () => true,
          precisa: async () => true,
          rearmar,
          mandar: async () => 'mandada',
          llego: async () => true,
          sinRed: () => false,
          primerPlano,
        });
      expect(await correr(() => true)).toBeNull();
      expect(await correr(() => null)).toBeNull();
      // Rearmar lo repuso: arreglado.
      let repuesto = false;
      const repone = async () => {
        repuesto = true;
      };
      expect(await correr(() => repuesto, repone)).toBeNull();
      // No se repuso: el paso que ya existe, sin quedarse esperando un servicio que no contesta.
      const colgado = correr(
        () => false,
        () => new Promise(() => undefined),
      );
      await vi.advanceTimersByTimeAsync(ESPERA_REARMADO_MS);
      expect(await colgado).toBe('reiniciar');
    } finally {
      vi.useRealTimers();
    }
  });
  it('la pantalla lo lee de Android, lo rearma una vez sola y no pone pantalla ni botón nuevos', () => {
    const aviso = leer('piezas/AvisoSinUbicacion.tsx');
    expect(aviso).toContain('const lectura = servicioEnPrimerPlano();');
    expect(aviso).toMatch(
      /if \(estado === 'bien' \|\| primerPlano\.current\.rearmado\) return;\s+primerPlano\.current\.rearmado = true;\s+void reintentarServicioYa\(\)/,
    );
    // Lo del servicio solo se dice cuando no hay nada más grave a la vista.
    expect(aviso).toContain(
      "const soloServicio = esperando && !sin && causa === null ? servicio : 'bien';",
    );
    expect(aviso).toContain("sin: esperando && (sin || causa !== null || soloServicio === 'sin')");
    expect(aviso).toContain('primerPlano: servicioEnPrimerPlano,');
    const inicio = leer('Inicio.tsx');
    expect(inicio).toMatch(
      /: ubicacionPerdida\.reconectando\s+\? [\s\S]{0,160}?tituloReconectando\(idioma\)/,
    );
    // Sigue habiendo una sola franja, en sus dos sitios.
    expect(inicio.match(/<AvisoSinUbicacion/g)).toHaveLength(1);
  });
});
