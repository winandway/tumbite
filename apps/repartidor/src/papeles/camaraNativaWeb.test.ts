import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GOOGLE_PLAY } from '@tumbite/compartido';
import { capturaDePaso, sistemaDelNavegador } from './camaraNativaWeb';

/**
 * C-CAMARA-WEB-NATIVA (29 nov 2026, orden de Richard) — todos los países. En Driver abierta en el
 * navegador del celular, «Permitir la cámara» se colgaba o sacaba a la persona sin explicar nada.
 * Ahora cada foto de verificación abre la cámara del teléfono («Tomar foto», `capture`), sube como
 * tomada con la cámara y, si algo falla en Android, se invita con cariño a usar la app de Google
 * Play. En iPhone se sigue ahí mismo, sin nombrar a Apple ni a ninguna revisión.
 */
const leer = (n: string) => readFileSync(join(__dirname, n), 'utf8');
const asistente = leer('AsistentePapeles.tsx');
const nativa = leer('camaraNativaWeb.ts');

describe('C-CAMARA-WEB-NATIVA: en el navegador del celular, la cámara del teléfono', () => {
  it('la cara abre la cámara de adelante y los papeles la de atrás', () => {
    expect(capturaDePaso('cara')).toBe('user');
    expect(capturaDePaso('doc_frente')).toBe('environment');
    expect(capturaDePaso('licencia_frente')).toBe('environment');
  });

  it('el campo pide solo imágenes y con la cámara (nunca la galería a secas)', () => {
    expect(nativa).toContain("campo.accept = 'image/*'");
    expect(nativa).toContain("campo.setAttribute('capture', capturaDePaso(paso))");
    expect(nativa).not.toMatch(/multiple|Subir desde archivos|Upload from files/);
  });

  it('reconoce Android, iPhone (también el iPad que se presenta como Mac) y la computadora', () => {
    expect(sistemaDelNavegador('Mozilla/5.0 (Linux; Android 14; SM-A145M)')).toBe('android');
    expect(sistemaDelNavegador('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)')).toBe(
      'ios',
    );
    expect(sistemaDelNavegador('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('ios');
    expect(sistemaDelNavegador('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe('otro');
    expect(sistemaDelNavegador('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('otro');
  });

  it('«Tomar foto» en el celular abre la cámara del teléfono DENTRO del toque, sin la cámara en vivo', () => {
    const abrir = asistente.slice(asistente.indexOf('const abrirCamara = () => {'));
    const cuerpo = abrir.slice(0, abrir.indexOf('\n  };'));
    expect(cuerpo).toContain('usaCamaraNativaWeb()');
    expect(cuerpo).toContain('tomarConCamaraNativa(paso)');
    // La cámara con marco solo para la app nativa y la computadora.
    expect(cuerpo.indexOf('tomarConCamaraNativa')).toBeLessThan(cuerpo.indexOf('setCamara(true)'));
    expect(cuerpo).not.toMatch(/await /);
  });

  it('la foto del teléfono sigue el mismo camino: vista previa y subida con origen=camara', () => {
    const abrir = asistente.slice(asistente.indexOf('const abrirCamara = () => {'));
    const cuerpo = abrir.slice(0, abrir.indexOf('\n  };'));
    expect(cuerpo).toContain('setNueva({ uri: foto.uri })');
    expect(asistente).toContain('/datos/conductor/verificacion/foto/${paso}?origen=camara');
  });

  it('si algo falla en Android, mensaje amable y el botón de Google Play; nunca pantalla colgada', () => {
    expect(asistente).toContain('Para verificar más rápido, usa la app Divoox Driver.');
    expect(asistente).toContain('For a faster verification, use the Divoox Driver app.');
    expect(asistente).toContain('GOOGLE_PLAY.driver');
    expect(GOOGLE_PLAY.driver).toContain('com.windoce.tumbite.driver');
    expect(asistente).toContain('testID="papeles-usar-app"');
    expect(asistente).toMatch(/sistemaWeb\(\) === 'android'/);
    // El fallo de la cámara del teléfono y el de la subida encienden la invitación.
    expect(asistente.match(/ofrecerApp\(\)/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });

  it('nunca se nombra a Apple, al App Store ni a una revisión en lo que ve el conductor', () => {
    const textos = asistente.slice(
      asistente.indexOf('const T = {'),
      asistente.indexOf('type Pantalla'),
    );
    expect(textos).not.toMatch(/'[^'\n]*(Apple|App Store|iOS|Safari)[^'\n]*'/i);
    expect(nativa).not.toMatch(/'[^']*Apple[^']*'/);
  });
});
