import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SERVICIO_CALLADO_MS, debeRearmarServicio } from '@tumbite/compartido';

const fuente = (ruta: string) => readFileSync(join(__dirname, ruta), 'utf8');

/**
 * C-SERVICIO-SE-REARMA (13 dic 2026, emergencia de Venezuela: «solo me dice tienes 10 minutos
 * desconectado y estoy conectado») — todos los países · Driver Android.
 * Tras un cierre del proceso, la tarea de ubicación queda registrada sin servicio en primer plano y
 * «¿ya está arrancado?» dice que sí. Rojo comprobado: con el `return true` de antes (sin rearmar)
 * fallan la segunda y la cuarta prueba.
 */
describe('C-SERVICIO-SE-REARMA: Driver vuelve a levantar el servicio de ubicación', () => {
  const base = {
    plataforma: 'android',
    appDelante: true,
    tareaRegistrada: true,
    armadaEnEsteProceso: true,
    ultimaLecturaTarea: 1_000_000,
    ahora: 1_000_000 + 20_000,
  };
  it('con el servicio armado aquí y dando lecturas, no se toca', () => {
    expect(debeRearmarServicio(base)).toBe(false);
  });
  it('tras un cierre del proceso (tarea registrada, nunca armada aquí) se rearma', () => {
    expect(debeRearmarServicio({ ...base, armadaEnEsteProceso: false })).toBe(true);
  });
  it('si la tarea se calló más de dos minutos, se rearma', () => {
    expect(
      debeRearmarServicio({ ...base, ahora: base.ultimaLecturaTarea + SERVICIO_CALLADO_MS + 1 }),
    ).toBe(true);
  });
  it('si la notificación fija del servicio no está, el servicio está muerto: se rearma', () => {
    expect(debeRearmarServicio({ ...base, servicioVisible: false })).toBe(true);
    expect(debeRearmarServicio({ ...base, servicioVisible: true })).toBe(false);
    // Sin poder saberlo (sin permiso de notificaciones), manda el resto de la regla.
    expect(debeRearmarServicio({ ...base, servicioVisible: null })).toBe(false);
  });
  it('nunca con la app detrás (Android no deja arrancarlo), ni en iPhone, ni sin tarea', () => {
    const roto = { ...base, armadaEnEsteProceso: false };
    expect(debeRearmarServicio({ ...roto, appDelante: false })).toBe(false);
    expect(debeRearmarServicio({ ...roto, plataforma: 'ios' })).toBe(false);
    expect(debeRearmarServicio({ ...roto, tareaRegistrada: false })).toBe(false);
  });
  it('el servicio de ubicación usa la regla: apaga y vuelve a armar, nunca «ya está» a ciegas', () => {
    const src = fuente('ubicacionFondo.ts');
    expect(src).toMatch(/debeRearmarServicio\(\{/);
    expect(src).toMatch(/servicioVisible: await servicioVisible\(textos\.titulo\)/);
    expect(src).toMatch(/getPresentedNotificationsAsync\(\)/);
    expect(src).not.toMatch(
      /if \(await Location\.hasStartedLocationUpdatesAsync\(TAREA_UBICACION\)\) return true;/,
    );
    const rearmar = src.indexOf('await Location.stopLocationUpdatesAsync(TAREA_UBICACION);\n    }');
    const arrancar = src.indexOf('await Location.startLocationUpdatesAsync(TAREA_UBICACION');
    expect(rearmar).toBeGreaterThan(-1);
    expect(arrancar).toBeGreaterThan(rearmar);
    expect(src).toMatch(/ultimaLecturaTarea = Date\.now\(\);\s*const modo/);
  });
  it('al volver a la app el inicio pide rearmar (sin eso la regla nunca corre)', () => {
    const inicio = fuente('Inicio.tsx');
    expect(inicio).toMatch(
      /AppState\.addEventListener\('change', \(e\) => \{\s*if \(e !== 'active' \|\| !vivo\) \{\s*clearInterval\(revisionBateria\);\s*revisionBateria = undefined;\s*return;\s*\}\s*if \(vigilarBateria\(\)\) return;\s*void iniciarUbicacionFondo\(/,
    );
    // La recuperación protegida usa el mismo arranque único. No se lanza otro al volver.
    expect(inicio).toContain('return mirarBateria();');
    expect(fuente('ubicacionFondo.ts')).toMatch(
      /servicioEnPrimerPlano\(\) !== true\)\s*await iniciarUbicacionFondo\(\s*\{ titulo: textos.titulo, cuerpo: textos.cuerpo \},\s*\{ vigente, token \}/,
    );
  });
});
