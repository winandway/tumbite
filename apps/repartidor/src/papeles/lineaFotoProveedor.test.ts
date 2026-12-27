import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  loSabido,
  oirLoSabido,
  recordarLoSabido,
  saleLineaFoto,
  textosLineaFoto,
} from './avisoFotoProveedor';

/**
 * C-LINEA-FOTO-PROVEEDOR (26 dic 2026) — todos los países, Driver para Android: junto al botón que envía cada foto
 * de verificación que lee un proveedor externo, una línea lo dice. Las pantallas se leen del código.
 */
const RAIZ = join(__dirname, '..');
const leer = (...r: string[]) => readFileSync(join(RAIZ, ...r), 'utf8');
const MOTO = { tipo: 'moto', carroceria: 'auto' };
afterEach(() => recordarLoSabido(null));

describe('C-LINEA-FOTO-PROVEEDOR: el texto y a quién le sale', () => {
  it('el texto exacto, sin país, proveedor ni tecnología', () => {
    expect(textosLineaFoto('es')).toEqual({
      linea:
        'Al enviar esta foto, un proveedor externo la revisa automáticamente y puede usarla para mejorar su servicio, según sus condiciones.',
      privacidad: 'Privacidad',
    });
    expect(textosLineaFoto('en')).toEqual({
      linea:
        'When you send this photo, an outside provider reviews it automatically and may use it to improve its service, under its own terms.',
      privacidad: 'Privacy',
    });
  });

  it('sale a todos en Android: aceptó, no ha contestado o todavía no se sabe', () => {
    for (const s of [{ permisoIa: true }, { permisoIa: null }, {}, null])
      expect(saleLineaFoto('android', 'cara', undefined, s)).toBe(true);
  });

  it('no sale en el iPhone ni a quien eligió que sus fotos las revise una persona', () => {
    expect(saleLineaFoto('ios', 'cara', undefined, { permisoIa: true })).toBe(false);
    expect(saleLineaFoto('ios', 'foto_placa', MOTO, null)).toBe(false);
    expect(saleLineaFoto('android', 'cara', undefined, { permisoIa: false })).toBe(false);
    expect(saleLineaFoto('android', 'foto_placa', MOTO, { permisoIa: false })).toBe(false);
  });

  it('no sale en una foto que nadie lee sola', () => {
    for (const f of ['giro_1', 'antecedentes_penales', 'certificado_medico', 'inspeccion'])
      expect(saleLineaFoto('android', f, MOTO, null), f).toBe(false);
    // El reverso del documento, donde el país no lo pide.
    const pasos = [{ paso: 'doc_frente' as const }];
    expect(saleLineaFoto('android', 'doc_reverso', undefined, { pasos })).toBe(false);
    expect(
      saleLineaFoto('android', 'doc_reverso', undefined, {
        pasos: [...pasos, { paso: 'doc_reverso' as const }],
      }),
    ).toBe(true);
  });

  it('cambiarlo en el perfil llega a las pantallas abiertas', () => {
    let avisos = 0;
    const dejar = oirLoSabido(() => avisos++);
    recordarLoSabido({ permisoIa: false });
    expect(loSabido()?.permisoIa).toBe(false);
    dejar();
    recordarLoSabido(null);
    expect(avisos).toBe(1);
    expect(leer('papeles', 'TusPapeles.tsx')).toContain('recordarLoSabido(v)');
    expect(leer('soporte', 'AjusteIaChat.tsx')).toContain('recordarLoSabido({');
  });
});

describe('C-LINEA-FOTO-PROVEEDOR: en todas las pantallas que envían esas fotos', () => {
  /** Las rutas del servidor que reciben fotos de verificación que se leen. */
  const RUTAS =
    /\/datos\/conductor\/verificacion\/foto\/|\/datos\/kyc\/foto(?:\/|-perfil\/cambio')|\/datos\/conductor\/papeles\?tipo=|\/documentos\?tipo=/;
  const archivos = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
      f.isDirectory()
        ? archivos(join(dir, f.name))
        : /\.tsx?$/.test(f.name) && !f.name.includes('.test.')
          ? [join(dir, f.name)]
          : [],
    );

  it('una pantalla nueva que envíe una de esas fotos tiene que traer la línea', () => {
    const suben = archivos(RAIZ)
      .filter((a) => RUTAS.test(readFileSync(a, 'utf8')))
      .map((a) => relative(RAIZ, a))
      .sort();
    expect(suben).toEqual([
      'CambiarFotoPerfil.tsx',
      'Verificacion.tsx',
      'papeles/AsistentePapeles.tsx',
      'servicios/PerfilAcordeon.tsx',
      'vehiculo/AgregarVehiculo.tsx',
      // C-PEDIDO-SE-SUBE: lo que el equipo pidió otra vez.
      'vehiculo/PedidoDeNuevo.tsx',
      'viajes/AltaPasajeros.tsx',
    ]);
    for (const a of suben) {
      const codigo = leer(a);
      // Con la línea puesta ahí mismo, o en CADA fila de papel que sube (la pieza `FilaPapel` la pone).
      const filas = codigo.split('<FilaPapel').slice(1);
      if (!filas.length) expect(codigo, a).toContain('<LineaFotoProveedor');
      for (const f of filas) expect(f.slice(0, f.indexOf('/>')), a).toMatch(/\bfoto=\{/);
    }
    expect(leer('servicios', 'FilaPapel.tsx')).toContain('<LineaFotoProveedor');
  });

  it('va pegada al botón que envía, en el asistente, en la verificación de antes y en el cambio de foto', () => {
    expect(leer('papeles', 'AsistentePapeles.tsx')).toMatch(
      /testID="papeles-usar"\s*\/>\s*<LineaFotoProveedor foto=\{paso\} \/>/,
    );
    const vieja = leer('Verificacion.tsx');
    expect(vieja.match(/<LineaFotoProveedor/g)).toHaveLength(2);
    // En el cambio de foto, el último botón antes de la cámara es el de la hoja del ejemplo.
    expect(leer('papeles', 'AsiTeVeranTusPasajeros.tsx')).toMatch(
      /testID="foto-pasajeros-entendido"\s*\/>\s*\{envia \? /,
    );
    expect(leer('CambiarFotoPerfil.tsx')).toMatch(/<AsiTeVeranTusPasajeros\s+envia\b/);
  });

  it('entera, en su propio renglón y sin nada que contestar; con letra grande el pie se desliza', () => {
    const pieza = leer('papeles', 'LineaFotoProveedor.tsx');
    expect(pieza).not.toMatch(
      /numberOfLines|ellipsizeMode|allowFontScaling|maxFontSizeMultiplier|position:|checkbox|<Boton|Pressable/,
    );
    expect(pieza).toContain('abrirPagina(enlacePrivacidad(idioma))');
    expect(leer('papeles', 'AsistentePapeles.tsx')).toContain(
      "desliza={conLinea && momento === 'vista_previa'}",
    );
  });
});
