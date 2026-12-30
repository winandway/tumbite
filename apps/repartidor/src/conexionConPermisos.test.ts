import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { corteDeUbicacion } from '@tumbite/compartido';
import { accionDeMotivo } from './papeles/logica';
import { TEXTOS_BATERIA, faltaParaConectar } from './piezas/bateriaLogica';
import { avisoDeFalta } from './piezas/queTeFaltaLogica';

/**
 * C-CONEXION-CON-PERMISOS, C-ESTADO-DEL-TELEFONO y C-CARTEL-CON-LA-CAUSA (25 dic 2026, segunda
 * auditoría de la ubicación) — todos los países · Driver Android.
 *
 * Guayana: conductores «conectados» sin ubicación porque el teléfono cerraba Driver. Sin «Permitir todo
 * el tiempo» Android no deja revivir el servicio; con el ahorro de batería el fabricante lo cierra.
 * Ahora no se conecta sin los dos, cada corte queda anotado en el servidor, y el cartel de la ubicación
 * revisa la causa real antes de culpar al GPS.
 */
const aqui = (...p: string[]) => readFileSync(join(__dirname, ...p), 'utf8');
const inicio = aqui('Inicio.tsx');
const rastreo = aqui('ubicacionFondo.ts');
const hoja = aqui('piezas', 'PedirBateria.tsx');
const permisos = aqui('permisosDeTrabajo.ts');

describe('C-CONEXION-CON-PERMISOS', () => {
  it('en Android no se conecta sin «todo el tiempo» ni con el ahorro de batería', () => {
    const base = { plataforma: 'android', exigir: true, ubicFondo: true, bateriaLista: true };
    expect(faltaParaConectar(base)).toBeNull();
    expect(faltaParaConectar({ ...base, ubicFondo: false })).toBe('ubicacion_fondo');
    expect(faltaParaConectar({ ...base, bateriaLista: false })).toBe('bateria');
    // Un servidor viejo no manda el interruptor: vale encendido.
    expect(faltaParaConectar({ ...base, exigir: undefined, ubicFondo: false })).toBe(
      'ubicacion_fondo',
    );
  });

  it('el servidor puede apagar la puerta sin versión nueva, y en iPhone y web no existe', () => {
    const sin = { plataforma: 'android', exigir: false, ubicFondo: false, bateriaLista: false };
    expect(faltaParaConectar(sin)).toBeNull();
    expect(faltaParaConectar({ ...sin, exigir: true, plataforma: 'ios' })).toBeNull();
    expect(faltaParaConectar({ ...sin, exigir: true, plataforma: 'web' })).toBeNull();
    expect(inicio).toContain('estado?.exigirPermisos === false');
  });

  it('los dos caminos de conectarse pasan por la puerta ANTES de pedir la ubicación y conectar', () => {
    const veces = inicio.split('const falta = await faltaDelTelefono();').length - 1;
    // «Conectarse», conectar un servicio, el botón del cartel de la ubicación y el botón del motivo.
    expect(veces).toBe(4);
    for (const ruta of [
      "'/datos/repartidor/conectar',\n        { conectado: true",
      '/conexion`,',
    ]) {
      const conecta = inicio.indexOf(ruta);
      const puerta = inicio.lastIndexOf('await faltaDelTelefono()', conecta);
      expect(conecta).toBeGreaterThan(0);
      expect(puerta).toBeGreaterThan(0);
      expect(inicio.slice(puerta, conecta)).toContain('ubicacionAlConectar()');
    }
  });

  it('el motivo trae su botón, y la hoja de batería es condición para conectarse y nunca encierra', () => {
    expect(accionDeMotivo('ubicacion_fondo')).toBe('permiso');
    expect(accionDeMotivo('bateria')).toBe('bateria');
    // C-CONECTAR-DESLIZANDO: el botón resuelve el permiso; conectar sigue siendo deslizar.
    expect(inicio).toContain('alTocar={() => void resolverFaltaDelTelefono()}');
    expect(inicio).toMatch(/setMotivoConexion\(null\);\s+setAviso\(t\.permisosListos\);/);
    expect(inicio).toContain("testID={accionMotivo === 'permiso' ? 'motivo-dar-permiso'");
    // El cuadro directo de exención de batería es un permiso que Google Play restringe: no se declara
    // ni se usa; se abre la pantalla de batería de Driver, que siempre se puede.
    expect(hoja).not.toContain('REQUEST_IGNORE_BATTERY_OPTIMIZATIONS');
    expect(aqui('..', 'app.json')).not.toContain('REQUEST_IGNORE_BATTERY_OPTIMIZATIONS');
    expect(hoja).toContain('obligatorio ? t.cuerpoObligatorio');
    // Insistió y el teléfono sigue diciendo «con ahorro» (Xiaomi): pasa, y queda anotado.
    expect(hoja).toMatch(/paso === 'callar'[\s\S]{0,400}responder\(true\)/);
    for (const t of [TEXTOS_BATERIA.es, TEXTOS_BATERIA.en]) {
      expect(t.cuerpoObligatorio.length).toBeGreaterThan(60);
      expect(t.despues.length).toBeGreaterThan(3);
    }
    // El permiso de fondo nunca se pide sin la divulgación propia (Google Play).
    expect(permisos).toMatch(
      /pedirDivulgacion\(accion\)\)\) return false;[\s\S]{0,200}requestBackgroundPermissionsAsync/,
    );
    // Si Android no contesta, no se encierra a nadie.
    expect(permisos).toContain('ubicFondo: fondo ? fondo.granted : true');
  });
});

describe('C-ESTADO-DEL-TELEFONO', () => {
  const T0 = 1_800_000_000_000;
  it('un hueco de más de tres minutos entre dos envíos recibidos es un corte, con quién lo revivió', () => {
    const base = { ultimoExitoEn: T0, primerEnvioDelProceso: false, appDelante: false };
    expect(corteDeUbicacion({ ...base, ahora: T0 + 120_000 })).toBeNull();
    expect(corteDeUbicacion({ ...base, ahora: T0 + 420_000 })).toEqual({ s: 420, origen: 'tarea' });
    expect(corteDeUbicacion({ ...base, ahora: T0 + 420_000, appDelante: true })?.origen).toBe(
      'pantalla',
    );
    expect(
      corteDeUbicacion({ ...base, ahora: T0 + 420_000, primerEnvioDelProceso: true })?.origen,
    ).toBe('arranque');
  });

  it('sin envío anterior o de otra jornada no hay corte', () => {
    const base = { primerEnvioDelProceso: true, appDelante: true };
    expect(corteDeUbicacion({ ...base, ultimoExitoEn: null, ahora: T0 })).toBeNull();
    expect(corteDeUbicacion({ ...base, ultimoExitoEn: T0, ahora: T0 + 90_000_000 })).toBeNull();
  });

  it('el envío recibido mide el corte; desconectado, la cuenta empieza de cero', () => {
    // El relevo comprueba su propia huella entre ambas instrucciones. Exigir el
    // acuse dentro de guardado, independientemente de cuánto ocupe el relevo.
    const desde = rastreo.indexOf('if (esLecturaVieja(datos))');
    const envio = rastreo.slice(desde, rastreo.indexOf('fallosEnvio = 0;', desde)).trim();
    expect(envio).toMatch(/else \{\s*viejasSeguidas = 0;\s*if \(guardado\) \{\s*ultimoEnvio =/);
    expect(envio).toMatch(/void anotarEnvioRecibido\(\);\s*\}\s*\}$/);
    expect(envio.match(/anotarEnvioRecibido\(\)/g)).toHaveLength(1);
    expect(rastreo).toMatch(
      /modo === 'apagado'\) void AsyncStorage\.removeItem\(LLAVE_ULTIMO_EXITO\)/,
    );
    expect(rastreo).toContain(
      'void informarEstadoTelefono({ ...corte, ...(causa ? { causa } : {}) });',
    );
    // Al conectarse viaja el estado (solo si cambió); nunca en cada lectura.
    expect(permisos).toContain('if (!corte && firma === ultimoInformado) return;');
    expect(inicio.split('void informarEstadoTelefono();').length - 1).toBe(3);
  });
});

describe('C-CARTEL-CON-LA-CAUSA', () => {
  it('el cartel de la ubicación dice qué se va a revisar, en español y en inglés', () => {
    const es = avisoDeFalta({ clave: 'ubicacion_vieja' } as never, 'es');
    const en = avisoDeFalta({ clave: 'ubicacion_vieja' } as never, 'en');
    expect(es).not.toBeNull();
    expect(JSON.stringify(es)).toContain('Permitir todo el tiempo');
    expect(JSON.stringify(es)).toContain('ahorro de batería');
    expect(JSON.stringify(en)).toContain('Allow all the time');
  });

  it('su botón revisa primero lo que de verdad corta la ubicación', () => {
    expect(inicio).toMatch(
      /case 'ubicacion': \{[\s\S]{0,260}const falta = await faltaDelTelefono\(\);\s+if \(falta\) return textoDeFalta\(falta\);/,
    );
  });
});

describe('C-ENVIO-CABE-EN-EL-TRABAJO', () => {
  it('el envío y la pregunta previa caben juntos en los 15 segundos que da Android con la app detrás', () => {
    const numero = (m: RegExpExecArray | null) => Number(m?.[1]?.replace(/_/g, ''));
    const envio = numero(/const TOPE_ENVIO_MS = ([\d_]+);/.exec(rastreo));
    const pregunta = numero(/const TOPE_PREGUNTA_MS = ([\d_]+);/.exec(rastreo));
    expect(envio).toBeGreaterThanOrEqual(5_000);
    expect(pregunta).toBeGreaterThanOrEqual(2_000);
    expect(envio + pregunta).toBeLessThan(15_000);
    expect(rastreo).toMatch(
      /operaciones\/actual`,\s+\{ headers: cabeceras \},\s+\(a\) => [^\n]+\s+TOPE_PREGUNTA_MS,/,
    );
  });

  it('con cola pendiente, la lectura se guarda en el teléfono antes de salir a la red', () => {
    expect(rastreo).toMatch(
      /if \(pendientes[^\n]*\) \{\s+if \(cuerpo\) cola\.agregar\(cuerpo\);[\s\S]{0,260}guardarCola\(\);[\s\S]{0,200}if \(viajeId && viajeId === viajeRastreado\)/,
    );
  });
});
