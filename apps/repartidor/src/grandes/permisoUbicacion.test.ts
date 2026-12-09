import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXTOS_PERMISO_UBICACION } from './permisoUbicacionTextos';

const leer = (f: string) => readFileSync(join(__dirname, f), 'utf8');

describe('C-GERENTE-VE-CON-PERMISO en Driver', () => {
  it('el aviso dice quién la ve, cuándo y para qué, en los dos idiomas', () => {
    const es = TEXTOS_PERMISO_UBICACION.es.texto('Mariana');
    for (const x of ['Mariana', 'ubicación', 'conectado y sin viaje', 'carreras', 'Desconectado'])
      expect(es).toContain(x);
    const en = TEXTOS_PERMISO_UBICACION.en.texto('Mariana');
    for (const x of ['Mariana', 'location', 'online and not on a trip', 'ride requests', 'offline'])
      expect(en).toContain(x);
  });

  it('dice lo que el Gerente ya ve y que decir que no nunca bloquea el trabajo', () => {
    const { es, en } = TEXTOS_PERMISO_UBICACION;
    for (const x of ['nombre', 'teléfono', 'vehículo', 'placa']) expect(es.yaVe).toContain(x);
    for (const x of ['name', 'phone', 'vehicle', 'plate']) expect(en.yaVe).toContain(x);
    expect(es.sinBloqueo).toContain('sigues trabajando igual');
    expect(en.sinBloqueo).toContain('keep working');
  });

  it('la pregunta sale en el inicio (fuera de menús) y el interruptor está en «Mi equipo»', () => {
    const inicio = leer('../Inicio.tsx');
    expect(inicio).toContain('<PreguntaUbicacionLider');
    expect(inicio).toContain('<InterruptorUbicacionLider');
    const piezas = leer('./PermisoUbicacion.tsx');
    for (const id of ['permiso-ubicacion-permitir', 'permiso-ubicacion-ahora-no'])
      expect(piezas).toContain(id);
  });
});
