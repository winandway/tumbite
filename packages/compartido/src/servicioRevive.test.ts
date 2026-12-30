import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CAUSAS_CORTE,
  avisoDelServicio,
  causaDelCorte,
  estadoConectado,
  MARGEN_PRIMER_PLANO_MS,
  revisarUbicacion,
} from './servicioUbicacion';

/** C-SERVICIO-REVIVE (28 dic 2026; todos los países · Driver Android). */
const raiz = join(__dirname, '../../..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
const requerir = createRequire(__filename);
type Cambio = { ancla: string; nuevo: string };
const parche = requerir(join(raiz, 'scripts/parches/expoServicioRevive.cjs')) as {
  MARCA_REVIVE: string;
  RUTA_SERVICIO: string;
  RUTA_CONSUMIDOR: string;
  ARCHIVOS_REVIVE: [string, string, Cambio[]][];
  aplicarParcheRevive: (raiz: string) => string[];
};
const instalado = (ruta: string) => leer(join('node_modules/expo-location', ruta));
const trozo = (texto: string, desde: string, hasta: string) => {
  const i = texto.indexOf(desde);
  expect(i, desde).toBeGreaterThan(-1);
  const f = texto.indexOf(hasta, i + desde.length);
  expect(f, hasta).toBeGreaterThan(i);
  return texto.slice(i, f);
};
const servicio = instalado(parche.RUTA_SERVICIO);
const consumidor = instalado(parche.RUTA_CONSUMIDOR);
const plugin = requerir(join(raiz, 'plugins/rastreo-fondo-android.js')) as {
  fuentesKotlin: (p: string) => Record<string, string>;
};

describe('C-SERVICIO-REVIVE: el parche', () => {
  it('está puesto, sale solo al instalar y al compilar, y entra una sola vez', () => {
    const dir = mkdtempSync(join(tmpdir(), 'revive-'));
    for (const [libreria, ruta, cambios] of parche.ARCHIVOS_REVIVE) {
      let texto = leer(join('node_modules', libreria, ruta));
      for (const c of [...cambios].reverse()) {
        expect(texto).toContain(c.nuevo);
        texto = texto.replace(c.nuevo, () => c.ancla);
      }
      expect(texto).not.toContain(parche.MARCA_REVIVE);
      const f = join(dir, 'node_modules', libreria, ruta);
      mkdirSync(dirname(f), { recursive: true });
      writeFileSync(f, texto);
    }
    expect(parche.aplicarParcheRevive(dir)).toHaveLength(1);
    expect(parche.aplicarParcheRevive(dir)).toHaveLength(0);
    writeFileSync(join(dir, 'node_modules/expo-location', parche.RUTA_SERVICIO), 'otra versión');
    expect(() => parche.aplicarParcheRevive(dir)).toThrow();
    const orden = leer('scripts/parches/aplicar.cjs');
    expect(orden.indexOf('aplicarParcheRevive],')).toBeGreaterThan(
      orden.indexOf('aplicarParcheServicio],'),
    );
    const p = leer('plugins/rastreo-fondo-android.js');
    expect(p.indexOf('aplicarParcheRevive(raiz)')).toBeGreaterThan(
      p.indexOf('aplicarParcheServicio(raiz)'),
    );
  });

  it('mira el servicio de verdad: lo que dice Android, en este proceso y en primer plano', () => {
    const f = trozo(servicio, 'fun divooxEnPrimerPlano(', '\n    }\n');
    expect(f).toContain('getRunningServices(');
    expect(f).toContain('it.foreground');
    expect(f).toContain('android.os.Process.myPid()');
  });

  it('levantar: uno vivo se contesta ANTES de nada, una llamada a la vez, y nunca detiene', () => {
    const f = trozo(consumidor, 'fun divooxLevantar(context: Context', '\n    }\n');
    expect(f).toContain('synchronized(sDivooxTurno)');
    expect(f).toContain('vivo -> "vivo"');
    expect(f.indexOf('vivo -> "vivo"')).toBeLessThan(f.indexOf('divooxEnCamino()'));
    expect(f.indexOf('divooxEnCamino()')).toBeLessThan(f.indexOf('divooxLevantarEste('));
    const este = trozo(consumidor, 'private fun divooxLevantarEste(', '\n  }\n');
    const arrancar = trozo(consumidor, 'private fun divooxArrancar()', '\n  }\n');
    for (const g of [f, este, arrancar])
      expect(g).not.toMatch(/\bstop\w*\(|divooxSoltar|divooxApagar|removeLocationUpdates/);
    // Sin tarea registrada (desconectado) o sin «todo el tiempo», no se pide nada.
    expect(este.indexOf('"sin_tarea"')).toBeLessThan(este.indexOf('divooxArrancar()'));
    expect(este.indexOf('"sin_permiso"')).toBeLessThan(este.indexOf('divooxArrancar()'));
  });

  it('el pulso pregunta primero; solo arranca a mano si no hay tarea a quien pedírselo', () => {
    const k = plugin.fuentesKotlin('com.windoce.tumbite.driver')['RastreoRevivir.kt'] ?? '';
    const f = trozo(k, 'fun revivir(', '\n  }\n');
    const salir = f.indexOf('if (respuesta != null && respuesta != "sin_tarea") return');
    expect(salir).toBeGreaterThan(f.indexOf('levantar(app, motivo)'));
    expect(f.indexOf('startForegroundService(intent)')).toBeGreaterThan(salir);
    expect(f.indexOf('if (!enLinea(app)) return')).toBeLessThan(f.indexOf('levantar(app'));
  });
});

/** Medido en la 0.1.200 (Android 16, emulador): Android le quitó el primer plano y nada lo devolvía. */
describe('El primer plano de verdad, nunca una marca nuestra', () => {
  const k = plugin.fuentesKotlin('com.windoce.tumbite.driver');
  it('cada arranque vuelve a pedirlo: la marca se borra antes, sin condición', () => {
    const f = trozo(servicio, 'private fun divooxAlArrancar(', '\n  }\n');
    expect(f).toMatch(/\n {4}mEnPrimerPlano = false\n/);
    expect(f.indexOf('mEnPrimerPlano = false')).toBeLessThan(f.indexOf('return false'));
    const alArrancar = trozo(servicio, 'override fun onStartCommand(', '\n  }\n');
    expect(alArrancar.indexOf('divooxAlArrancar(intent)')).toBeLessThan(
      alArrancar.indexOf('divooxVolverAPrimerPlano()'),
    );
  });
  it('si vive lo dice Android; el que se quedó sin primer plano sigue detrás y no se para', () => {
    expect(trozo(servicio, 'private fun divooxSinPrimerPlano()', '\n\n')).toContain(
      'divooxEnPrimerPlano(this)?.not()',
    );
    const f = trozo(servicio, 'fun startForeground(serviceOptions: Bundle) {', '\n  }\n');
    const quitado = trozo(f, 'if (mDivooxVivo && divooxSinPrimerPlano())', 'try {');
    for (const m of ['mDivooxVivo = false', 'mDivooxIgnorado = true', 'mDivooxQuitado = true'])
      expect(quitado).toContain(m);
    expect(quitado).not.toMatch(/stop\w*\(/);
    const motivo = trozo(servicio, 'private fun divooxMotivoDetras()', '\n  }\n');
    expect(motivo.indexOf('"bateria_restringida"')).toBeLessThan(motivo.indexOf('"quitado"'));
    // Los tres motivos de «sigue detrás» lo conservan; si falta uno, el siguiente «no» lo pararía.
    const anotar = trozo(servicio, 'private fun divooxAnotar(', '\n  }\n');
    for (const m of ['ignorado', 'quitado', 'bateria_restringida'])
      expect(anotar).toContain(`motivo == "${m}"`);
  });
  it('pedirlo no es tenerlo: conectado y sin primer plano, levantar contesta «negado»', () => {
    const f = trozo(consumidor, 'private fun divooxLevantarEste(', '\n  }\n');
    const mirar = f.indexOf(
      'LocationTaskService.divooxEnPrimerPlano(ctx) == false) return "negado"',
    );
    expect(mirar).toBeGreaterThan(f.indexOf('divooxArrancar()'));
    expect(mirar).toBeLessThan(f.indexOf('return "pedido"'));
  });
  it('el pulso solo dice «éxito» si después lo está, y si no deja la causa', () => {
    const w = k['PulsoRastreoWorker.kt'] ?? '';
    expect(w).toMatch(
      /if \(RastreoRevivir\.quedoEnPrimerPlano\(applicationContext, desde\)\) Result\.success\(\) else Result\.failure\(\)/,
    );
    expect(w.match(/Result\.success\(\)/g)).toHaveLength(1);
    const q = trozo(k['RastreoRevivir.kt'] ?? '', 'fun quedoEnPrimerPlano(', '\n  }\n');
    expect(q.indexOf('"divooxEnPrimerPlano"')).toBeLessThan(q.indexOf('"divooxComprobar"'));
    expect(q).toContain('causa == null || !pedido');
    const c = trozo(servicio, 'fun divooxComprobar(', '\n    }\n');
    for (const causa of [
      '"bateria_restringida"',
      '"quitado"',
      '"detras"',
      'dicho != null -> dicho',
    ])
      expect(c).toContain(causa);
    expect(c).toContain('putBoolean("vivo", false)');
    expect(c).not.toMatch(/stop\w*\(/);
  });
  it('sin «Permitir todo el tiempo» dice eso, no «detras», no espera y no cuenta como fallo', () => {
    const c = trozo(servicio, 'fun divooxComprobar(', '\n    }\n');
    expect(c).toContain('ACCESS_BACKGROUND_LOCATION');
    const causa = c.indexOf('sinTodoElTiempo -> "mientras_se_usa"');
    expect(causa).toBeGreaterThan(-1);
    expect(causa).toBeLessThan(c.indexOf('-> "bateria_restringida"'));
    const q = trozo(k['RastreoRevivir.kt'] ?? '', 'fun quedoEnPrimerPlano(', '\n  }\n');
    expect(q).toContain('val pedido = permisoFondo(app)');
    expect(q).toContain('while (pedido && ');
  });
  it('el encendido también lo comprueba, sin esperar en el hilo de la pantalla', () => {
    const r = k['ArranqueRastreoReceiver.kt'] ?? '';
    expect(r.indexOf('goAsync()')).toBeGreaterThan(-1);
    expect(r.indexOf('Thread {')).toBeLessThan(r.indexOf('quedoEnPrimerPlano('));
    expect(r).toMatch(/finally \{\s*pendiente\.finish\(\)/);
  });
  it('el módulo de Driver dice si la batería está restringida', () => {
    const m = leer(
      'packages/oferta-bloqueo/android/src/main/java/expo/modules/ofertabloqueo/OfertaBloqueoModule.kt',
    );
    const f = trozo(m, 'Function("bateriaRestringida")', '\n    }\n');
    expect(f).toContain('isBackgroundRestricted');
    expect(f).toContain('Build.VERSION_CODES.P');
  });
});

describe('Desconectarse lo apaga siempre, lo haya levantado quien lo haya levantado', () => {
  it('sin conexión con la tarea (el del pulso) también se para, y el pulso no lo revive', () => {
    const f = trozo(consumidor, 'override fun didUnregister() {', '\n  }\n');
    expect(f).toMatch(
      /if \(mService == null && sinOtraTarea\) context\?\.let \{ LocationTaskService\.divooxApagar\(it\) \}/,
    );
    const apagar = trozo(servicio, 'fun divooxApagar(', '\n    }\n');
    expect(apagar.indexOf('.clear()')).toBeLessThan(apagar.indexOf('sDivooxInstancia?.let'));
    expect(apagar).toContain('it.stop()');
  });
  it('si el arranque venía en camino, se apaga al llegar, después de pasar por primer plano', () => {
    expect(servicio).toMatch(
      /override fun onStartCommand\([^\n]*\n[^\n]*\n\s*if \(divooxAlArrancar\(intent\)\) return START_NOT_STICKY/,
    );
    const f = trozo(servicio, 'private fun divooxAlArrancar(', '\n  }\n');
    expect(f.indexOf('startForeground(opciones)')).toBeGreaterThan(-1);
    expect(f.indexOf('stop()')).toBeGreaterThan(f.indexOf('startForeground(opciones)'));
    expect(trozo(servicio, 'fun divooxApagar(', '\n    }\n')).toContain(
      'if (divooxEnCamino()) return',
    );
  });
});

describe('La revisión de la ubicación', () => {
  const bien = {
    gps: true,
    permiso: true,
    precisa: true,
    fondo: true,
    bateriaRestringida: false,
    servicioVivo: true,
  };
  it('dice lo primero que hay que arreglar; lo que no se pudo leer se da por bueno', () => {
    expect(revisarUbicacion(bien)).toBeNull();
    expect(
      revisarUbicacion({
        gps: null,
        permiso: null,
        precisa: null,
        fondo: null,
        bateriaRestringida: null,
        servicioVivo: null,
      }),
    ).toBeNull();
    expect(revisarUbicacion({ ...bien, gps: false, fondo: false })).toBe('gps_apagado');
    expect(revisarUbicacion({ ...bien, precisa: false })).toBe('aproximada');
    expect(revisarUbicacion({ ...bien, fondo: false })).toBe('mientras_se_usa');
    expect(revisarUbicacion({ ...bien, servicioVivo: false })).toBe('servicio_muerto');
    expect(revisarUbicacion({ ...bien, bateriaRestringida: true, servicioVivo: false })).toBe(
      'bateria_restringida',
    );
  });
  it('el conductor ve el GPS apagado aunque el servicio viva; un servicio muerto solo, no alarma', () => {
    expect(avisoDelServicio(null, 0, 'gps_apagado')).toBe('gps');
    expect(avisoDelServicio(null, 0, 'aproximada')).toBe('precisa');
    expect(avisoDelServicio(null, 0, 'mientras_se_usa')).toBeNull();
    expect(avisoDelServicio(null, 0, 'servicio_muerto')).toBeNull();
    // Restringida se dice enseguida, por la revisión o porque lo dijo el servicio; «quitado», a la segunda.
    expect(avisoDelServicio(null, 0, 'bateria_restringida')).toBe('bateria');
    expect(avisoDelServicio('bateria_restringida', 1)).toBe('bateria');
    expect(avisoDelServicio('quitado', 1)).toBeNull();
    expect(avisoDelServicio('quitado', 2)).toBe('ajustes');
  });
});

describe('«Conectado» no puede mentir', () => {
  const p = { conectado: true, primerPlano: false, sinPrimerPlanoDesde: 1_000, ahora: 1_000 };
  it('sin primer plano, pasado el margen de volver a armarlo, no se dice «conectado»', () => {
    const luego = { ...p, ahora: 1_000 + MARGEN_PRIMER_PLANO_MS };
    expect(estadoConectado(luego)).toBe('sin_primer_plano');
    expect(estadoConectado({ ...luego, ahora: luego.ahora - 1 })).toBe('conectado');
    expect(estadoConectado({ ...luego, primerPlano: true })).toBe('conectado');
    // Un reloj del teléfono que saltó atrás no lo esconde.
    expect(estadoConectado({ ...p, ahora: 0 })).toBe('sin_primer_plano');
  });
  it('si no se sabe (iPhone, web, versión anterior) no acusa, y desconectado es desconectado', () => {
    const luego = { ...p, ahora: 900_000 };
    expect(estadoConectado({ ...luego, primerPlano: null })).toBe('conectado');
    expect(estadoConectado({ ...luego, conectado: false })).toBe('desconectado');
  });
  it('las dos lecturas de Driver salen de Android, no solo de la nota del servicio', () => {
    const m = leer(
      'packages/oferta-bloqueo/android/src/main/java/expo/modules/ofertabloqueo/OfertaBloqueoModule.kt',
    );
    expect(m).toContain('Function("servicioEnPrimerPlano") { enPrimerPlano() }');
    expect(trozo(m, 'Function("servicioUbicacion")', '\n    }\n')).toContain(
      'prefs.getBoolean("vivo", false) && enPrimerPlano() != false',
    );
    expect(trozo(m, 'private fun enPrimerPlano()', '\n  }\n')).toContain('"divooxEnPrimerPlano"');
  });
});

describe('La causa del corte', () => {
  const vivo = { vivo: true, motivo: null, detalle: null, en: 0 };
  const base = {
    desde: 1_000,
    falla: null,
    servicio: vivo,
    appDelante: false,
    rearmadoEn: null,
    negadoEn: null,
    sinRedEn: null,
  };
  it('quién lo levantó, solo si fue en este corte y quedó vivo', () => {
    for (const por of ['aviso', 'pulso', 'encendido'])
      expect(
        causaDelCorte({ ...base, servicio: { ...vivo, levantadoPor: por, levantadoEn: 2_000 } }),
      ).toBe(por);
    const viejo = { ...vivo, levantadoPor: 'pulso', levantadoEn: 500 };
    expect(causaDelCorte({ ...base, servicio: viejo })).toBeNull();
    expect(
      causaDelCorte({ ...base, servicio: { ...viejo, levantadoEn: 2_000, vivo: false } }),
    ).toBeNull();
  });
  it('el conductor, sin internet, el GPS o una negativa', () => {
    expect(causaDelCorte({ ...base, rearmadoEn: 2_000 })).toBe('conductor');
    expect(causaDelCorte({ ...base, appDelante: true, servicio: { ...vivo, vivo: false } })).toBe(
      'conductor',
    );
    expect(causaDelCorte({ ...base, sinRedEn: 2_000 })).toBe('internet');
    expect(causaDelCorte({ ...base, negadoEn: 2_000, sinRedEn: 2_000 })).toBe('negado');
    expect(causaDelCorte({ ...base, falla: { cual: 'gps_apagado', en: 2_000 } })).toBe('gps');
    expect(causaDelCorte({ ...base, falla: { cual: 'bateria_restringida', en: 2_000 } })).toBe(
      'bateria',
    );
    expect(causaDelCorte(base)).toBeNull();
    expect(CAUSAS_CORTE).toHaveLength(10);
  });
});
