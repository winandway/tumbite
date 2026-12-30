import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PREFIJO_SERVICIO_NEGADO,
  anterioresDelLote,
  avisoDelServicio,
  pausaTrasNegativa,
  respuestaDelServicio,
  textoNegativa,
  tocaContarNegativa,
  tocaIntentarServicio,
  ubicacionAdmisible,
} from './servicioUbicacion';

/** C-SERVICIO-NO-TUMBA (28 dic 2026; todos los países · Driver Android). */
const raiz = join(__dirname, '../../..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
const requerir = createRequire(__filename);
type Cambio = { ancla: string; nuevo: string };
const parche = requerir(join(raiz, 'scripts/parches/expoServicioNoTumba.cjs')) as {
  MARCA_SERVICIO: string;
  PREFS_ESTADO: string;
  RUTA_SERVICIO: string;
  RUTA_CONSUMIDOR: string;
  RUTA_TRABAJOS: string;
  RUTA_TAREAS: string;
  ARCHIVOS_SERVICIO: [string, string, Cambio[]][];
  aplicarParcheServicio: (raiz: string) => string[];
  exigirDesdeElCodigo: (p: unknown) => void;
};
const instalado = (ruta: string) => {
  const [libreria] = parche.ARCHIVOS_SERVICIO.find(([, r]) => r === ruta)!;
  return leer(join('node_modules', libreria, ruta));
};
/** El trozo entre dos textos (los dos tienen que estar). */
const trozo = (texto: string, desde: string, hasta: string) => {
  const i = texto.indexOf(desde);
  expect(i, desde).toBeGreaterThan(-1);
  const f = texto.indexOf(hasta, i + desde.length);
  expect(f, hasta).toBeGreaterThan(i);
  return texto.slice(i, f);
};

describe('C-SERVICIO-NO-TUMBA: el parche', () => {
  it('está puesto en las dos librerías y sale solo al instalar y al compilar', () => {
    for (const [libreria, ruta, cambios] of parche.ARCHIVOS_SERVICIO)
      for (const c of cambios)
        expect(leer(join('node_modules', libreria, ruta))).toContain(c.nuevo);
    expect(leer('scripts/parches/aplicar.cjs')).toContain('aplicarParcheServicio');
    const plugin = leer('plugins/rastreo-fondo-android.js');
    expect(plugin.indexOf('aplicarParcheServicio(raiz)')).toBeGreaterThan(
      plugin.indexOf('aplicarParche(raiz)'),
    );
  });

  it('sobre la librería de antes entra una sola vez, y si Expo cambia lo dice', () => {
    const dir = mkdtempSync(join(tmpdir(), 'servicio-'));
    for (const [libreria, ruta, cambios] of parche.ARCHIVOS_SERVICIO) {
      let texto = leer(join('node_modules', libreria, ruta));
      for (const c of [...cambios].reverse()) texto = texto.replace(c.nuevo, () => c.ancla);
      expect(texto).not.toContain(parche.MARCA_SERVICIO);
      const f = join(dir, 'node_modules', libreria, ruta);
      mkdirSync(dirname(f), { recursive: true });
      writeFileSync(f, texto);
    }
    expect(parche.aplicarParcheServicio(dir)).toHaveLength(2);
    expect(parche.aplicarParcheServicio(dir)).toHaveLength(0);
    writeFileSync(join(dir, 'node_modules/expo-task-manager', parche.RUTA_TAREAS), 'otra versión');
    expect(() => parche.aplicarParcheServicio(dir)).toThrow();
  });

  it('Driver compila las dos librerías desde su código: si no, el parche no entra', () => {
    const paquete = JSON.parse(leer('apps/repartidor/package.json')) as unknown;
    expect(() => parche.exigirDesdeElCodigo(paquete)).not.toThrow();
    expect(() =>
      parche.exigirDesdeElCodigo({
        expo: { autolinking: { android: { buildFromSource: ['expo-location'] } } },
      }),
    ).toThrow(/expo-task-manager/);
  });
});

describe('Cierre 1: Android niega el servicio en primer plano', () => {
  const servicio = instalado(parche.RUTA_SERVICIO);
  const consumidor = instalado(parche.RUTA_CONSUMIDOR);

  it('startForeground nunca deja salir la negativa, y el servicio se para él mismo', () => {
    const f = trozo(servicio, '  fun startForeground(serviceOptions: Bundle) {', '\n  }\n');
    expect(f).toMatch(/try \{\s*divooxPonerEnPrimerPlano\(serviceOptions\)/);
    expect(f).toContain('catch (e: RuntimeException)');
    expect(f).not.toContain('throw');
    expect(f.slice(f.indexOf('catch (e: RuntimeException)'))).toContain('stopSelf()');
  });

  it('si Android lo ignora sin negarlo, el servicio sigue detrás, como en el arreglo oficial', () => {
    const f = trozo(servicio, '  fun startForeground(serviceOptions: Bundle) {', '\n  }\n');
    const ignorado = trozo(f, 'if (divooxSinPrimerPlano())', '} else {');
    expect(ignorado).toContain('divooxAnotar(false, divooxMotivoDetras(),');
    expect(trozo(servicio, 'private fun divooxMotivoDetras()', '\n  }\n')).toContain('"ignorado"');
    expect(ignorado).not.toMatch(/stop\w*\(/);
    expect(servicio).toContain('fun divooxSigue() = mDivooxVivo || mDivooxIgnorado');
    expect(consumidor).toContain('mService?.divooxSigue() == false');
  });

  it('la negativa al repetir no apaga un servicio que ya vive', () => {
    const f = trozo(servicio, '  fun startForeground(serviceOptions: Bundle) {', '\n  }\n');
    expect(f).toMatch(
      /if \(mDivooxVivo && !divooxSinPrimerPlano\(\)\) \{\s*divooxAnotar\(true, null, texto\)/,
    );
  });

  it('ignorado antes y negado con excepción al repetirlo desde atrás: el servicio NO se para', () => {
    const f = trozo(servicio, '  fun startForeground(serviceOptions: Bundle) {', '\n  }\n');
    const negado = f.slice(f.indexOf('catch (e: RuntimeException)'));
    const rama = trozo(negado, '} else if (mDivooxIgnorado) {', '} else {');
    expect(rama).toContain('divooxAnotar(false, divooxMotivoDetras(), texto)');
    expect(rama).not.toMatch(/stop\w*\(/);
    // La rama que para queda la última: solo para quien nunca llegó a correr detrás.
    expect(negado.indexOf('} else if (mDivooxIgnorado) {')).toBeLessThan(
      negado.indexOf('stopSelf()'),
    );
    // La marca no se borra con «cada arranque se juzga de nuevo»: la lleva la misma nota del servicio.
    const anotar = trozo(servicio, 'private fun divooxAnotar(', '\n  }\n');
    expect(anotar).toContain('mDivooxIgnorado = motivo == "ignorado"');
    expect(trozo(servicio, 'cada arranque se juzga de nuevo', 'val extras')).not.toContain(
      'mDivooxIgnorado',
    );
  });

  it('la conexión se suelta entera si no quedó vivo, y no se piden dos a la vez', () => {
    const conectar = trozo(
      consumidor,
      'override fun onServiceConnected',
      'override fun onServiceDisc',
    );
    expect(conectar).toContain('!s.divooxSigue()) divooxSoltarServicio()');
    expect(consumidor).toMatch(
      /if \(mService == null && mDivooxConexion != null\) \{\s*return\s*\}/,
    );
    expect(trozo(consumidor, 'private fun divooxSoltarServicio()', '\n  }\n')).toContain(
      'unbindService(conexion)',
    );
  });

  it('el módulo de Driver lee la misma nota que deja el servicio, y solo vale en su proceso', () => {
    const modulo = leer(
      'packages/oferta-bloqueo/android/src/main/java/expo/modules/ofertabloqueo/OfertaBloqueoModule.kt',
    );
    const f = trozo(modulo, 'Function("servicioUbicacion")', 'Function("pedirDesbloqueo")');
    expect(f).toContain(`"${parche.PREFS_ESTADO}"`);
    expect(servicio).toContain(`"${parche.PREFS_ESTADO}"`);
    expect(f).toContain('deEsteProceso && prefs.getBoolean("vivo", false)');
  });
});

describe('Cierre 2: la lista de trabajos no cabe en un envío', () => {
  const trabajos = instalado(parche.RUTA_TRABAJOS);
  it('leer la lista no cierra la app, y la lectura se guarda igual', () => {
    const f = trozo(trabajos, 'List<JobInfo> pendingJobs;', 'if (pendingJobs == null)');
    expect(f).toMatch(/try \{\s*pendingJobs = jobScheduler\.getAllPendingJobs\(\);/);
    expect(f).toContain('catch (RuntimeException e)');
    expect(f).toContain('createJobInfo(context, task, divooxIdSinLista(), data)');
  });
  it('se juntan antes del tope de Android, y nunca se cancela el viejo antes de guardar el nuevo', () => {
    const f = trozo(trabajos, 'private void updateOrScheduleJob', "At Android's job limit?");
    expect(f).toContain('divooxEsperando >= DIVOOX_JUNTAR_DESDE');
    expect(f).toContain('"location".equals(task.getConsumer().taskType())');
    expect(trozo(trabajos, 'private boolean divooxJuntarEn(', '\n  }\n')).not.toContain('.cancel(');
  });
});

describe('Cierre 3: la lectura que llega cuando termina la anterior', () => {
  const tareas = instalado(parche.RUTA_TAREAS);
  it('la lista de eventos se mira y se cambia de una sola vez', () => {
    const f = trozo(
      tareas,
      'public void executeTask(TaskInterface task',
      'if (taskManager != null)',
    );
    expect(f).toMatch(
      /synchronized \(sEvents\) \{[\s\S]*sEvents\.get\([\s\S]*sEvents\.put\([\s\S]*appEvents\.add\(eventId\);\s*\}/,
    );
    // Cada uso de la lista va dentro de su candado (o es la declaración).
    const lineas = tareas.split('\n');
    lineas.forEach((l, i) => {
      if (!/sEvents\.(get|put|remove|containsKey)/.test(l)) return;
      expect(lineas.slice(Math.max(0, i - 7), i).join('\n'), l).toContain('synchronized (sEvents)');
    });
  });
  it('sin cargador, la lectura queda en la fila', () => {
    expect(tareas).toMatch(/if \(divooxCargador == null\) \{[^}]*return;\s*\}/);
    expect(tareas).not.toContain('getAppLoader().loadApp');
  });
});

describe('Sin bucle: el reintento va con pausa', () => {
  const base = { negativas: 1, ultimaEn: 1_000_000, permisoCambio: false };
  it('no insiste cada segundo; espera medio minuto, uno, dos y cinco', () => {
    expect(tocaIntentarServicio({ ...base, ahora: 1_001_000 })).toBe(false);
    expect(tocaIntentarServicio({ ...base, ahora: 1_030_000 })).toBe(true);
    expect([1, 2, 3, 4, 50].map(pausaTrasNegativa)).toEqual([30e3, 60e3, 120e3, 300e3, 300e3]);
  });
  it('si el conductor cambió el permiso, se intenta ya', () => {
    expect(tocaIntentarServicio({ ...base, ahora: 1_001_000, permisoCambio: true })).toBe(true);
  });
  it('solo cuenta lo que contestó a este intento', () => {
    const viejo = { vivo: true, motivo: null, detalle: null, en: 10 };
    expect(respuestaDelServicio(viejo, 20)).toBeNull();
    expect(respuestaDelServicio({ ...viejo, en: 20 }, 20)).toBe('vivo');
    expect(respuestaDelServicio({ ...viejo, en: 21, vivo: false, motivo: 'detras' }, 20)).toBe(
      'negado',
    );
    // Murió sin que nadie lo negara: todavía no hay respuesta.
    expect(respuestaDelServicio({ ...viejo, en: 21, vivo: false }, 20)).toBeNull();
  });
  it('el conductor ve el permiso enseguida; lo demás, a la segunda; ir detrás no se muestra', () => {
    expect(avisoDelServicio('mientras_se_usa', 1)).toBe('permiso');
    expect(avisoDelServicio('restringido', 1)).toBeNull();
    expect(avisoDelServicio('restringido', 2)).toBe('ajustes');
    expect(avisoDelServicio('detras', 9)).toBeNull();
    expect(avisoDelServicio(null, 0)).toBeNull();
  });
});

describe('Las lecturas que llegan juntas en un trabajo', () => {
  const l = (timestamp: number) => ({ timestamp });
  it('salen los de antes de la última, en orden', () => {
    expect(anterioresDelLote([l(1), l(2), l(3)], null)).toEqual([l(1), l(2)]);
    expect(anterioresDelLote([l(5)], null)).toEqual([]);
  });
  it('una con un dato imposible se aparta: tumbaría el lote con la última incluida', () => {
    const p = { lat: 8.3, lng: -62.7, precision: 12 };
    expect(ubicacionAdmisible(p)).toBe(true);
    expect(ubicacionAdmisible({ ...p, precision: null })).toBe(true);
    expect(ubicacionAdmisible({ ...p, precision: 100_000 })).toBe(true);
    for (const malo of [
      { precision: 100_001 },
      { precision: -1 },
      { precision: NaN },
      { lat: 91 },
      { lat: NaN },
      { lng: -181 },
      { lng: Infinity },
    ])
      expect(ubicacionAdmisible({ ...p, ...malo }), JSON.stringify(malo)).toBe(false);
  });
  it('no repite los ya mandados: sumarían recorrido de más', () => {
    expect(anterioresDelLote([l(1), l(2), l(3), l(4)], 2)).toEqual([l(3)]);
  });
});

describe('La constancia de la negativa', () => {
  const v = '0.1.201';
  it('nunca dos el mismo día, ni aunque cambie la versión', () => {
    expect(tocaContarNegativa(null, v, '2026-12-28')).toBe(true);
    const hoy = { version: v, dia: '2026-12-28', llego: true };
    expect(tocaContarNegativa(hoy, v, '2026-12-28')).toBe(false);
    expect(tocaContarNegativa({ ...hoy, llego: false }, v, '2026-12-28')).toBe(false);
    expect(tocaContarNegativa(hoy, '0.1.202', '2026-12-28')).toBe(false);
  });
  it('una por versión; si no llegó, al día siguiente', () => {
    const ayer = { version: v, dia: '2026-12-27', llego: true };
    expect(tocaContarNegativa(ayer, v, '2026-12-28')).toBe(false);
    expect(tocaContarNegativa({ ...ayer, llego: false }, v, '2026-12-28')).toBe(true);
    expect(tocaContarNegativa(ayer, '0.1.202', '2026-12-28')).toBe(true);
  });
  it('lleva el prefijo y lo que dijo Android, sin números de proceso, y cabe', () => {
    const t = textoNegativa({
      motivo: 'restringido',
      android: '36',
      modelo: 'samsung X',
      detalle:
        'SecurityException: Starting FGS with type location callerApp=ProcessRecord{abc 123:app/u0a9} targetSDK=36 uid=10234',
    });
    expect(t.startsWith(`${PREFIJO_SERVICIO_NEGADO} restringido · Android 36 · samsung X`)).toBe(
      true,
    );
    expect(t).toContain('targetSDK=36');
    expect(t).not.toMatch(/u0a9|10234/);
    expect(
      textoNegativa({ motivo: 'x', android: '1', modelo: 'y', detalle: 'z'.repeat(900) }),
    ).toHaveLength(400);
  });
});
