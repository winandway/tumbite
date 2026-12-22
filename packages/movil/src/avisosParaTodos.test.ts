import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DESCANSO_AVISO_H,
  FRENO_REGISTRO_MIN,
  SIN_REGISTRO,
  accionActivar,
  avisarAlConectar,
  avisoActivarVisible,
  debeContarPermiso,
  debePreguntarSolo,
  debeRegistrar,
  DESCANSO_HOJA_AL_CONECTAR_H,
  firmaPermiso,
  hojaAlConectar,
  leerPermiso,
  registroDeCuenta,
} from './avisosPermisoLogica';

/**
 * C-AVISOS-PARA-TODOS (6 dic 2026, orden de Richard vía Gerencia: «una app sin avisos es inservible»)
 * — todos los países. Medido ese día en producción: 47 de 98 conductores de Venezuela, 78 de 207
 * clientes y 7 de 12 comercios sin token de avisos. Causas: el registro corría solo al abrir y callaba
 * sus errores; el canal de Android se creaba DESPUÉS de pedir el permiso; con el permiso negado no
 * había aviso ni camino a los ajustes; clientes y Merchant pedían en frío; Driver se conectaba sin
 * avisos sin decir nada. Vista en ROJO antes del arreglo (no existía `avisosPermisoLogica` y el
 * código viejo fallaba cada candado de abajo).
 */
const raiz = join(import.meta.dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
const MIN = 60_000;

describe('C-AVISOS-PARA-TODOS: cómo se lee el permiso', () => {
  it('concedido, provisional del iPhone, negado y sin preguntar', () => {
    expect(leerPermiso({ granted: true, status: 'granted', canAskAgain: true })).toEqual({
      estado: 'concedido',
      puedePreguntar: false,
    });
    expect(leerPermiso({ granted: false, status: 'undetermined', ios: { status: 3 } }).estado).toBe(
      'concedido',
    );
    expect(leerPermiso({ granted: false, status: 'denied', canAskAgain: false })).toEqual({
      estado: 'negado',
      puedePreguntar: false,
    });
    expect(leerPermiso({ granted: false, status: 'denied', canAskAgain: true })).toEqual({
      estado: 'negado',
      puedePreguntar: true,
    });
    expect(leerPermiso({ granted: false, status: 'undetermined', canAskAgain: true })).toEqual({
      estado: 'sin_preguntar',
      puedePreguntar: true,
    });
  });

  it('la ventana sale sola solo si nunca se preguntó y la app ya explicó', () => {
    const nunca = leerPermiso({ status: 'undetermined', canAskAgain: true });
    const negado = leerPermiso({ status: 'denied', canAskAgain: true });
    expect(debePreguntarSolo(nunca, true)).toBe(true);
    expect(debePreguntarSolo(nunca, false)).toBe(false);
    expect(debePreguntarSolo(negado, true)).toBe(false);
  });

  it('el botón muestra la ventana si aún se puede, si no lleva a los ajustes', () => {
    expect(accionActivar(leerPermiso({ status: 'denied', canAskAgain: true }))).toBe('preguntar');
    expect(accionActivar(leerPermiso({ status: 'denied', canAskAgain: false }))).toBe('ajustes');
    expect(accionActivar(leerPermiso({ granted: true }))).toBeNull();
    expect(accionActivar(null)).toBeNull();
  });
});

describe('C-AVISOS-PARA-TODOS: el token se registra al abrir y al volver, con freno', () => {
  const t0 = 1_800_000_000_000;
  it('sin registro previo o con el último fallido, se registra ya', () => {
    expect(debeRegistrar(SIN_REGISTRO, 'a', t0)).toBe(true);
    expect(debeRegistrar({ exitoEn: t0, firma: 'a', fallo: true }, 'a', t0 + MIN)).toBe(true);
  });
  it('con lo mismo, no antes del freno; con algo distinto, ya', () => {
    const ok = { exitoEn: t0, firma: 'a', fallo: false };
    expect(debeRegistrar(ok, 'a', t0 + (FRENO_REGISTRO_MIN - 1) * MIN)).toBe(false);
    expect(debeRegistrar(ok, 'a', t0 + FRENO_REGISTRO_MIN * MIN)).toBe(true);
    expect(debeRegistrar(ok, 'b', t0 + MIN)).toBe(true);
  });
  it('al salir se olvida lo registrado: la misma cuenta que vuelve a entrar se registra ya', () => {
    // Revisor (6 dic 2026): salir() da de baja el token; sin olvidar, el freno lo dejaba sin avisos.
    let r = registroDeCuenta({ ...SIN_REGISTRO, usuarioId: null }, 'u1');
    r = { ...r, exitoEn: t0, firma: 'a', fallo: false };
    expect(registroDeCuenta(r, 'u1')).toBe(r); // misma sesión: el freno sigue
    expect(debeRegistrar(registroDeCuenta(r, 'u1'), 'a', t0 + MIN)).toBe(false);
    r = registroDeCuenta(r, null); // cerró sesión
    r = registroDeCuenta(r, 'u1'); // volvió a entrar la misma cuenta
    expect(debeRegistrar(r, 'a', t0 + MIN)).toBe(true);
    // Otra cuenta, también de cero.
    const otra = registroDeCuenta({ exitoEn: t0, firma: 'a', fallo: false, usuarioId: 'u1' }, 'u2');
    expect(debeRegistrar(otra, 'a', t0 + MIN)).toBe(true);
  });
  it('el estado del permiso se le dice al servidor solo cuando cambia', () => {
    const negado = leerPermiso({ status: 'denied', canAskAgain: false });
    expect(debeContarPermiso(null, negado)).toBe(true);
    expect(debeContarPermiso(firmaPermiso(negado), negado)).toBe(false);
    expect(debeContarPermiso(firmaPermiso(negado), leerPermiso({ granted: true }))).toBe(true);
  });
});

describe('C-AVISOS-PARA-TODOS: la tarjeta «Activa los avisos» y la hoja al conectarse', () => {
  const t0 = 1_800_000_000_000;
  const negado = leerPermiso({ status: 'denied', canAskAgain: false });
  it('sale sin permiso, se va con «Ahora no» y vuelve a las 24 horas', () => {
    expect(avisoActivarVisible(negado, null, t0)).toBe(true);
    expect(avisoActivarVisible(negado, t0, t0 + 60 * MIN)).toBe(false);
    expect(avisoActivarVisible(negado, t0, t0 + DESCANSO_AVISO_H * 60 * MIN)).toBe(true);
    expect(avisoActivarVisible(leerPermiso({ granted: true }), null, t0)).toBe(false);
    expect(avisoActivarVisible(null, null, t0)).toBe(false);
  });
  it('la hoja al conectarse descansa unas horas y nunca sale con una oferta abierta', () => {
    expect(hojaAlConectar(negado, null, t0, false)).toBe(true);
    expect(hojaAlConectar(negado, null, t0, true)).toBe(false);
    expect(hojaAlConectar(negado, t0, t0 + 60 * MIN, false)).toBe(false);
    expect(hojaAlConectar(negado, t0, t0 + DESCANSO_HOJA_AL_CONECTAR_H * 60 * MIN, false)).toBe(
      true,
    );
    expect(hojaAlConectar(leerPermiso({ granted: true }), null, t0, false)).toBe(false);
  });
  it('Driver avisa al conectarse solo con el permiso leído y sin conceder', () => {
    expect(avisarAlConectar(negado)).toBe(true);
    expect(avisarAlConectar(leerPermiso({ granted: true }))).toBe(false);
    expect(avisarAlConectar(null)).toBe(false);
  });
});

describe('C-AVISOS-PARA-TODOS: candados en el código', () => {
  const avisos = leer('packages/movil/src/avisos.ts');
  it('los canales de Android se crean ANTES de leer o pedir el permiso', () => {
    const canal = avisos.indexOf('setNotificationChannelAsync(\n            CANAL_AVISOS');
    expect(canal).toBeGreaterThan(0);
    expect(canal).toBeLessThan(avisos.indexOf('Notifications.getPermissionsAsync()'));
    expect(canal).toBeLessThan(avisos.indexOf('Notifications.requestPermissionsAsync()'));
  });
  it('se revisa cada vez que la app vuelve a primer plano, sin abrir la ventana desde ahí', () => {
    expect(avisos).toMatch(/AppState\.addEventListener\('change'/);
    expect(avisos).toMatch(/if \(e === 'active'\) void revisar\('volver'\)/);
    expect(avisos).toMatch(/modo === 'abrir' && debePreguntarSolo/);
    expect(avisos).toContain('sub.remove()');
  });
  it('un registro que falla queda marcado para reintentar (nunca se calla para siempre)', () => {
    expect(avisos).toContain('debeRegistrar(registro.current');
    expect(avisos).toMatch(/fallo: true/);
  });
  it('el estado se guarda en el servidor y el botón lleva a los ajustes', () => {
    expect(avisos).toContain("'/datos/cuentas/avisos-permiso'");
    expect(avisos).toContain('Linking.openSettings()');
    expect(avisos).not.toContain('Linking.openURL');
  });
  it('la sesión expone el permiso y clientes y Merchant explican antes de preguntar', () => {
    expect(leer('packages/movil/src/sesion.tsx')).toMatch(/const avisos = useAvisosCelular\(/);
    for (const app of ['cliente', 'restaurante']) {
      const l = leer(`apps/${app}/src/app/_layout.tsx`);
      expect(l, app).toContain('explicarPermisos="avisos"');
      expect(l, app).toContain(`<PermisosAvisosExplicados app="${app}" />`);
    }
  });
  it('la tarjeta está en la pantalla principal de las tres apps', () => {
    expect(leer('apps/cliente/src/Inicio.tsx')).toContain('<AvisoActivarAvisos app="cliente"');
    expect(leer('apps/restaurante/src/Inicio.tsx')).toContain(
      '<AvisoActivarAvisos app="restaurante"',
    );
    expect(leer('apps/repartidor/src/Inicio.tsx')).toContain(
      '<AvisoActivarAvisos app="repartidor"',
    );
  });
  it('Driver intenta la hoja al conectarse (todo o un servicio), con su descanso', () => {
    const inicio = leer('apps/repartidor/src/Inicio.tsx');
    expect(inicio.match(/hojaSinAvisos\.intentar\(\)/g)).toHaveLength(2);
    expect(inicio).toContain('useHojaSinAvisos(Boolean(ofertaViaje || ofertaComida))');
    expect(inicio).toContain('<HojaAvisosApagados visible={hojaSinAvisos.abierta}');
    const piezas = leer('packages/movil/src/AvisosActivar.tsx');
    expect(piezas).toContain('hojaAlConectar(avisos.permiso');
    // Ningún .catch silencioso en las piezas: cada fallo deja su rastro.
    expect(piezas).not.toMatch(/\.catch\(\s*\(\)\s*=>/);
  });
  it('el hook olvida lo registrado al cambiar de cuenta o salir', () => {
    expect(avisos).toContain(
      'registro.current = registroDeCuenta(registro.current, usuario?.id ?? null);',
    );
  });
  it('las piezas usan el Modal de la casa y nunca dicen «asistente virtual»', () => {
    const piezas = leer('packages/movil/src/AvisosActivar.tsx');
    expect(piezas).toMatch(/import \{ Modal(, margenAbajoEnHoja)? \} from '\.\/Hoja'/);
    expect(piezas + leer('packages/movil/src/avisosPermisoLogica.ts')).not.toMatch(
      /asistente virtual|virtual assistant/i,
    );
  });
});
