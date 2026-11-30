import { describe, expect, it } from 'vitest';
import {
  AVISO,
  PLANTILLAS_AVISOS,
  creacionAvisoEnMeta,
  envioAvisoEnMeta,
  plantillaAviso,
  textoAviso,
  variablesDe,
} from './whatsappPlantillasAvisos';

/**
 * C-WHATSAPP-PEDIDOS (30 nov 2026) — todos los países. Las plantillas de los avisos cumplen las
 * reglas de Meta para UTILIDAD antes de mandarse a revisión (una rechazada cuesta días): ninguna
 * variable al principio ni al final, ni dos seguidas; un ejemplo por variable; nada que Meta lea como
 * verificación («código», «contraseña»); las dos lenguas con el mismo nombre y las mismas variables.
 */
describe('C-WHATSAPP-PEDIDOS · las plantillas cumplen las reglas de Meta', () => {
  it('cada aviso existe en español y en inglés, con las mismas variables y la misma foto', () => {
    for (const nombre of Object.values(AVISO)) {
      const es = plantillaAviso(nombre, 'es');
      const en = plantillaAviso(nombre, 'en');
      expect(variablesDe(es.cuerpo), nombre).toBe(variablesDe(en.cuerpo));
      expect(Boolean(es.imagen), nombre).toBe(Boolean(en.imagen));
      expect(es.categoria).toBe('UTILITY');
    }
    expect(PLANTILLAS_AVISOS).toHaveLength(Object.values(AVISO).length * 2);
  });

  it('variables bien puestas y con su ejemplo', () => {
    for (const p of PLANTILLAS_AVISOS) {
      const n = variablesDe(p.cuerpo);
      const quien = `${p.nombre}:${p.idioma}`;
      expect(p.ejemplos, quien).toHaveLength(n);
      for (let i = 1; i <= n; i++) expect(p.cuerpo, quien).toContain(`{{${i}}}`);
      expect(p.cuerpo.trim(), quien).not.toMatch(/^\{\{/);
      expect(p.cuerpo.trim(), quien).not.toMatch(/\}\}[.!?]?$/);
      expect(p.cuerpo, quien).not.toMatch(/\}\}\s*\{\{/);
      expect(p.cuerpo.length, quien).toBeLessThanOrEqual(1024);
      expect(p.nombre, quien).toMatch(/^[a-z0-9_]{1,512}$/);
    }
  });

  it('nada que Meta lea como verificación ni como promoción', () => {
    for (const p of PLANTILLAS_AVISOS)
      expect(p.cuerpo.toLowerCase(), `${p.nombre}:${p.idioma}`).not.toMatch(
        /c[oó]digo|contrase|\bcode\b|password|\bgratis\b|\bfree\b|descuento|discount|oferta|\boffer\b/,
      );
  });

  it('la creación lleva la foto de muestra arriba solo donde va foto; el envío, la foto real', () => {
    const conFoto = plantillaAviso(AVISO.pedidoEnCamino, 'es');
    const c = creacionAvisoEnMeta(conFoto, 'muestra-1');
    expect(c.components[0]).toMatchObject({ type: 'HEADER', format: 'IMAGE' });
    const sinFoto = creacionAvisoEnMeta(plantillaAviso(AVISO.pedidoAceptado, 'es'));
    expect(sinFoto.components.map((x) => x.type)).toEqual(['BODY']);
    const e = envioAvisoEnMeta(
      conFoto,
      '+58 412-000-0001',
      ['Ana', 'Pizzería Ejemplo', 'Carlos'],
      'https://divoox.com/foto.jpg',
    );
    expect(e.to).toBe('584120000001');
    expect(e.template.components[0]).toMatchObject({ type: 'header' });
    expect(e.template.components[1]?.parameters).toHaveLength(3);
    expect(textoAviso(conFoto, ['Ana', 'Pizzería Ejemplo', 'Carlos'])).toContain(
      'Tu pedido de Pizzería Ejemplo ya va en camino con Carlos.',
    );
  });
});
