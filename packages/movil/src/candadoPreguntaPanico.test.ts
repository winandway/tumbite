import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PANICO_ESCALA_MS, TEXTOS_PREGUNTA_PANICO } from '@tumbite/compartido';

/**
 * C-PANICO-PREGUNTA (16 dic 2026, Richard por Gerencia) — todos los países. El botón de pánico de
 * las dos apps abre la ventana «Recibimos tu alerta. ¿Estás bien?» cuando el servidor da el número del
 * caso, contesta por su ruta propia, y a los 2 minutos sin respuesta avisa solo. La llamada no espera a
 * nadie desde el 27 dic 2026: C-EMERGENCIA-LLAMA-PRIMERO (`emergencia.test.ts`).
 */
const leer = (ruta: string) => readFileSync(resolve(__dirname, '../../..', ruta), 'utf8');

const APPS = [
  {
    nombre: 'Divoox (pasajero)',
    archivo: 'apps/cliente/src/viajes/EmergenciaViaje.tsx',
    abre: 'if (r.panicoId) setPanico({ id: r.panicoId, numero: r.numero })',
    ruta: '/datos/viajes/${viajeId}/emergencia/${panico.id}/respuesta',
  },
  {
    nombre: 'Driver (conductor)',
    archivo: 'apps/repartidor/src/viajes/ViajeActivo.tsx',
    abre: 'alCaso={setPanico}',
    ruta: '/datos/conductor/operaciones/${viaje.id}/emergencia/${panico.id}/respuesta',
  },
];

describe('C-PANICO-PREGUNTA: la pregunta «¿Estás bien?» en las apps', () => {
  for (const app of APPS)
    it(`${app.nombre}: abre la ventana cuando llega el número del caso y contesta por su ruta`, () => {
      const s = leer(app.archivo);
      expect(s).toContain('<PreguntaPanico');
      expect(s).toContain(app.ruta);
      expect(s).toContain(app.abre);
    });

  it('la ventana avisa sola a los 2 minutos sin respuesta y trae los dos botones en los dos idiomas', () => {
    const s = leer('packages/movil/src/PreguntaPanico.tsx');
    expect(PANICO_ESCALA_MS).toBe(120_000);
    expect(s).toMatch(/setTimeout\([\s\S]*?'sin_respuesta'[\s\S]*?PANICO_ESCALA_MS\)/);
    expect(s).toContain("await responder('bien')");
    expect(s).toContain("responderActual.current('ayuda')");
    expect(TEXTOS_PREGUNTA_PANICO.es.titulo).toBe('Recibimos tu alerta. ¿Estás bien?');
    expect(TEXTOS_PREGUNTA_PANICO.es.bien).toBe('Fue sin querer, estoy bien');
    expect(TEXTOS_PREGUNTA_PANICO.es.ayuda).toBe('Necesito ayuda');
    expect(TEXTOS_PREGUNTA_PANICO.en.titulo).toBe('We got your alert. Are you OK?');
    // C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (Gerencia, 26 dic 2026): primero la llamada, y nada que no sepamos.
    expect(TEXTOS_PREGUNTA_PANICO.es.cuerpo).toBe('Tu aviso quedó registrado. Cuéntanos qué pasó.');
    expect(TEXTOS_PREGUNTA_PANICO.en.cuerpo).toBe(
      'Your alert was recorded. Tell us what happened.',
    );
    expect(TEXTOS_PREGUNTA_PANICO.es.sinAviso).toBe(
      'No pudimos avisar a nuestro equipo. Si estás en peligro, llama al número de emergencias.',
    );
    expect(TEXTOS_PREGUNTA_PANICO.en.sinAviso).toBe(
      'We couldn’t alert our team. If you’re in danger, call your emergency number.',
    );
    expect(TEXTOS_PREGUNTA_PANICO.es.enCamino).toBe(
      'Si estás en peligro, llama primero al número de emergencias. Avisamos a nuestro equipo para dar seguimiento.',
    );
    expect(TEXTOS_PREGUNTA_PANICO.en.enCamino).toBe(
      'If you’re in danger, call your emergency number first. We’ve alerted our team to follow up.',
    );
    // «Avisamos» sale solo cuando el servidor contestó que sí; si falla, dice el error.
    // Desde C-EMERGENCIA-LLAMA-PRIMERO eso pasa en lo que corre al confirmar (`preguntaPanicoLlama.test.ts`).
    expect(s).toMatch(/contesto\.current = true;\s*setPaso\('ayuda'\);/);
    expect(s.match(/setPaso\('ayuda'\)/g)).toHaveLength(1);
  });
});
