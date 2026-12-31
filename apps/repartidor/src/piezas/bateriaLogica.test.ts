import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AHORA_NO_BATERIA_MS,
  INICIO_AUTOMATICO,
  TEXTOS_BATERIA,
  RESTRICCION,
  alRevisarRestriccion,
  debePedirBateria,
  despuesDeYaLoHice,
  inicioAutomatico,
  marcaDelTelefono,
  pasosBateria,
  textoBotonInicio,
} from './bateriaLogica';

/**
 * C-BATERIA-AL-CONECTAR (6 dic 2026, Gerencia; Guayana): con el ahorro de batería encendido,
 * Android corta la ubicación de Driver con la pantalla apagada y el conductor queda «conectado
 * fantasma». Al conectarse (no en el alta) se le pide dejar Driver sin restricción, como Uber y
 * DoorDash. C-BATERIA-POR-MARCA (15 dic 2026): «Ahora no» solo calla una hora (antes, un día) y los
 * pasos son los de la marca del teléfono. Rojo comprobado: con la regla de un día y sin marcas, fallan.
 */
const AHORA = Date.parse('2026-12-07T12:00:00Z');

describe('C-BATERIA-EN-VIAJE: aviso voluntario', () => {
  it('solo Android restringido da aviso y «Después» dura hasta una recuperación real', () => {
    const libre = { restringida: false, pospuesta: false };
    expect(alRevisarRestriccion(libre, false)).toEqual(libre);
    expect(alRevisarRestriccion(libre, null)).toEqual(libre);
    const aviso = alRevisarRestriccion(libre, true);
    expect(aviso).toEqual({ restringida: true, pospuesta: false });
    const pospuesta = { ...aviso, pospuesta: true };
    expect(alRevisarRestriccion(pospuesta, true)).toEqual(pospuesta);
    const sinDato = alRevisarRestriccion(pospuesta, null);
    expect(sinDato.restringida).toBe(false);
    expect(alRevisarRestriccion(sinDato, true)).toEqual(pospuesta);
    expect(alRevisarRestriccion(alRevisarRestriccion(pospuesta, false), true)).toEqual(aviso);
  });
  it('la advertencia es bilingüe, queda en la zona desplazable y solo abre la ficha a petición', () => {
    expect(RESTRICCION.es.cuerpo).toContain('detenido');
    expect(RESTRICCION.en.cuerpo).toContain('parked');
    const hoja = readFileSync(join(__dirname, 'PedirBateria.tsx'), 'utf8');
    const inicio = readFileSync(join(__dirname, '..', 'Inicio.tsx'), 'utf8');
    const viaje = readFileSync(join(__dirname, '..', 'viajes', 'ViajeActivo.tsx'), 'utf8');
    const franja = hoja.slice(hoja.indexOf('export function AvisoRestriccion('));
    expect(franja).toContain('Linking.openSettings()');
    expect(franja).toContain('onPress={alPosponer}');
    expect(franja).not.toMatch(/<Modal|position: 'absolute'|pedirExencion|requestPermissions/);
    expect(inicio).toContain('avisoBateria={avisoBateria}');
    expect(inicio).toContain('observarRestriccionBateria(');
    expect(inicio).toContain('clearInterval(revisionBateria)');
    expect(viaje).toMatch(/resumen=\{[\s\S]*!hojaAbierta \? avisoBateria : null/);
    expect(viaje).toContain('{hojaAbierta ? avisoBateria : null}');
  });
});

describe('C-BATERIA-AL-CONECTAR', () => {
  it('en Android con ahorro de batería, se pide al conectarse', () => {
    expect(
      debePedirBateria({ plataforma: 'android', optimizada: true, ahoraNoEn: null, ahora: AHORA }),
    ).toBe(true);
  });
  it('sin ahorro de batería, en iPhone o en la web, no', () => {
    expect(
      debePedirBateria({ plataforma: 'android', optimizada: false, ahoraNoEn: null, ahora: AHORA }),
    ).toBe(false);
    expect(
      debePedirBateria({ plataforma: 'ios', optimizada: true, ahoraNoEn: null, ahora: AHORA }),
    ).toBe(false);
    expect(
      debePedirBateria({ plataforma: 'web', optimizada: true, ahoraNoEn: null, ahora: AHORA }),
    ).toBe(false);
  });
  it('«Ahora no» calla el pedido solo una hora: si sigue bajo el ahorro, se vuelve a pedir', () => {
    const hace = (min: number) => String(AHORA - min * 60_000);
    expect(AHORA_NO_BATERIA_MS).toBe(3_600_000);
    expect(
      debePedirBateria({
        plataforma: 'android',
        optimizada: true,
        ahoraNoEn: hace(30),
        ahora: AHORA,
      }),
    ).toBe(false);
    expect(
      debePedirBateria({
        plataforma: 'android',
        optimizada: true,
        ahoraNoEn: hace(61),
        ahora: AHORA,
      }),
    ).toBe(true);
  });
  it('Honor: prueba primero su propia pantalla (com.hihonor) y después las de Huawei de siempre', () => {
    expect(inicioAutomatico(marcaDelTelefono('HONOR', 'HONOR')).map((p) => p.clase)).toEqual([
      'com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity',
      'com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity',
      'com.huawei.systemmanager.optimize.process.ProtectActivity',
    ]);
    for (const p of inicioAutomatico('huawei'))
      expect(p.clase.startsWith(`${p.paquete}.`)).toBe(true);
  });

  it('reconoce la marca del teléfono (Redmi y POCO son Xiaomi; Honor, Huawei)', () => {
    expect(marcaDelTelefono('Xiaomi', 'Redmi')).toBe('xiaomi');
    expect(marcaDelTelefono('Xiaomi', 'POCO')).toBe('xiaomi');
    expect(marcaDelTelefono('samsung', 'samsung')).toBe('samsung');
    expect(marcaDelTelefono('TECNO MOBILE LIMITED', 'TECNO')).toBe('tecno');
    expect(marcaDelTelefono('INFINIX MOBILITY LIMITED', 'Infinix')).toBe('infinix');
    expect(marcaDelTelefono('HUAWEI', 'HONOR')).toBe('huawei');
    expect(marcaDelTelefono('motorola', 'motorola')).toBe('motorola');
    expect(marcaDelTelefono('Google', 'google')).toBe('otra');
    expect(marcaDelTelefono(null, null)).toBe('otra');
  });
  it('cada marca trae sus pasos en los dos idiomas, y el botón de inicio automático donde existe', () => {
    for (const marca of [
      'xiaomi',
      'samsung',
      'tecno',
      'infinix',
      'huawei',
      'motorola',
      'otra',
    ] as const) {
      expect(TEXTOS_BATERIA.es.pasos[marca].length).toBeGreaterThan(0);
      expect(TEXTOS_BATERIA.en.pasos[marca]).toHaveLength(TEXTOS_BATERIA.es.pasos[marca].length);
    }
    for (const marca of ['xiaomi', 'tecno', 'infinix', 'huawei'] as const) {
      expect(INICIO_AUTOMATICO[marca].length).toBeGreaterThan(0);
      expect(textoBotonInicio(marca, 'es')).toBe('Inicio automático');
    }
    expect(textoBotonInicio('samsung', 'en')).toBe('Samsung battery');
    expect(textoBotonInicio('motorola', 'es')).toBeNull();
  });
  it('al volver de los ajustes se comprueba sola y, si falta, la hoja vuelve con «Todavía falta»', () => {
    const hoja = readFileSync(join(__dirname, 'PedirBateria.tsx'), 'utf8');
    expect(hoja).toMatch(/if \(e !== 'active' \|\| !fueAAjustes\.current\) return;/);
    expect(hoja).toMatch(/setFalta\(opt\);\s*setVer\(opt\);/);
    expect(hoja).toMatch(/APPLICATION_DETAILS_SETTINGS/);
    expect(hoja).toMatch(/marcaDelTelefono\(Device\.manufacturer, Device\.brand\)/);
  });
  it('se revisa al conectarse (general y por servicio), nunca en el alta', () => {
    const inicio = readFileSync(join(__dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(inicio.match(/void bateria\.revisar\(\);/g)?.length).toBe(2);
    expect(inicio).toMatch(/<PedirBateria\s+visible=\{bateria\.ver && !hojaSinAvisos\.abierta\}/);
    const alta = readFileSync(join(__dirname, '..', 'grandes', 'Alta.tsx'), 'utf8');
    expect(alta).not.toMatch(/PedirBateria|bateria\.revisar/);
  });

  it('C-BOTONES-SOBRE-LA-BARRA: «Ya lo hice» nunca encierra; la segunda vez con «Todavía falta», sale', () => {
    // Ya no está bajo el ahorro: se cierra (listo).
    expect(despuesDeYaLoHice({ optimizada: false, faltaAVista: false })).toBe('cerrar');
    expect(despuesDeYaLoHice({ optimizada: false, faltaAVista: true })).toBe('cerrar');
    // Primera vez y sigue igual: «Todavía falta», como antes.
    expect(despuesDeYaLoHice({ optimizada: true, faltaAVista: false })).toBe('falta');
    // Lo vuelve a tocar con el aviso a la vista y sigue igual (Xiaomi): se cierra y se calla una hora.
    expect(despuesDeYaLoHice({ optimizada: true, faltaAVista: true })).toBe('callar');
  });
  it('la hoja de batería deja los botones fijos abajo y los textos en un desplazable', () => {
    const hoja = readFileSync(join(__dirname, 'PedirBateria.tsx'), 'utf8');
    expect(hoja).toMatch(/<ScrollView[\s\S]*pedir-bateria-abrir/);
    expect(hoja).toMatch(/maxHeight: '88%'/);
    for (const id of ['pedir-bateria-listo', 'pedir-bateria-ahora-no']) {
      const boton = hoja.slice(hoja.indexOf(`testID="${id}"`)).slice(0, 800);
      expect(boton).toContain('minHeight: 48');
      expect(boton).toContain('borderWidth: 1');
      expect(boton).toContain('fontSize: 16');
    }
  });
  // 24 dic 2026, Xiaomi 11 Lite real: sin «Mostrar en pantalla de bloqueo» la oferta solo encendía la
  // pantalla y no se veía (MIUILOG- Show when locked PermissionDenied). En rojo antes: no se pedía.
  it('en Xiaomi guía el permiso de mostrar la oferta sobre el bloqueo, en los dos idiomas', () => {
    expect(pasosBateria('es', 'xiaomi').join(' ')).toContain('Mostrar en pantalla de bloqueo');
    expect(pasosBateria('en', 'xiaomi').join(' ')).toContain('Show on Lock screen');
  });
});
