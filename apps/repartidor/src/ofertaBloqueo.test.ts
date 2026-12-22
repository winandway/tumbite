import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CAPACIDADES_AVISOS,
  CAPACIDAD_OFERTA_PANTALLA_COMPLETA,
  leerOfertaPantalla,
} from '@tumbite/compartido';
import { comoMostrarEnPrimerPlano } from '@tumbite/movil/src/avisosPrimerPlanoRegla';
import {
  avisoSobraConAppAbierta,
  debePedirPantallaCompleta,
  pasoAlCerrarOferta,
} from './ofertaBloqueoLogica';

/**
 * C-OFERTA-SOBRE-BLOQUEO (21 dic 2026, Richard en Novi): con el celular bloqueado la oferta solo
 * sonaba; tuvo que poner el PIN y abrir Driver, y le quedaban cuatro segundos.
 */
const leer = (r: string) => readFileSync(join(__dirname, r), 'utf8');

describe('C-OFERTA-SOBRE-BLOQUEO', () => {
  it('el servidor acepta la capacidad que declara Driver', () => {
    expect(CAPACIDADES_AVISOS).toContain(CAPACIDAD_OFERTA_PANTALLA_COMPLETA);
  });

  it('lee la oferta del aviso de datos, venga como objeto o como texto (tarea de fondo)', () => {
    const datos = {
      tipo: 'oferta_pantalla',
      tipoOferta: 'oferta_operacion',
      operacionId: 'op-1',
      titulo: 'Viaje nuevo: $10.82',
      cuerpo: 'A 2.6 km de ti.',
      segundos: '35',
    };
    for (const payload of [{ data: datos }, { data: { dataString: JSON.stringify(datos) } }]) {
      const o = leerOfertaPantalla(payload);
      expect(o).toMatchObject({ id: 'op-1', titulo: 'Viaje nuevo: $10.82', segundos: 35 });
      expect(o?.datos.tipo).toBe('oferta_operacion');
    }
    expect(leerOfertaPantalla({ data: { tipo: 'despertar' } })).toBeNull();
    expect(leerOfertaPantalla({ data: { ...datos, operacionId: undefined } })).toBeNull();
  });

  it('con la app abierta el aviso de datos trae la oferta sin banner ni sonido doble', () => {
    const r = comoMostrarEnPrimerPlano({ tipo: 'oferta_pantalla' }, true);
    expect(r.esOferta).toBe(true);
    expect(r.comportamiento.shouldShowBanner).toBe(false);
    expect(r.comportamiento.shouldPlaySound).toBe(false);
  });

  it('al cerrarse la oferta: aceptó → desbloquear; no → vuelve el bloqueo', () => {
    expect(pasoAlCerrarOferta({ sobreBloqueo: true, hayOferta: false, conViaje: true })).toBe(
      'desbloquear',
    );
    expect(pasoAlCerrarOferta({ sobreBloqueo: true, hayOferta: false, conViaje: false })).toBe(
      'soltar',
    );
    expect(pasoAlCerrarOferta({ sobreBloqueo: true, hayOferta: true, conViaje: false })).toBe(
      'nada',
    );
    expect(pasoAlCerrarOferta({ sobreBloqueo: false, hayOferta: false, conViaje: true })).toBe(
      'nada',
    );
  });

  it('«ya no es tuya» y la oferta se van de la bandeja al abrir; lo demás se queda', () => {
    expect(avisoSobraConAppAbierta({ tipo: 'viaje', paso: 'reofrecido' })).toBe(true);
    expect(avisoSobraConAppAbierta({ tipo: 'oferta_operacion' })).toBe(true);
    expect(avisoSobraConAppAbierta({ tipo: 'saldo' })).toBe(false);
    expect(avisoSobraConAppAbierta(null)).toBe(false);
  });

  it('la hoja del permiso: solo Android con el módulo, conectado y sin permiso; cada 7 días', () => {
    const base = {
      plataforma: 'android',
      conModulo: true,
      puede: false,
      conectado: true,
      ahoraNoEn: null,
      ahora: 10 * 86400000,
    };
    expect(debePedirPantallaCompleta(base)).toBe(true);
    expect(debePedirPantallaCompleta({ ...base, puede: true })).toBe(false);
    expect(debePedirPantallaCompleta({ ...base, plataforma: 'ios' })).toBe(false);
    expect(debePedirPantallaCompleta({ ...base, conectado: false })).toBe(false);
    expect(debePedirPantallaCompleta({ ...base, ahoraNoEn: String(5 * 86400000) })).toBe(false);
    expect(debePedirPantallaCompleta({ ...base, ahoraNoEn: String(2 * 86400000) })).toBe(true);
  });

  it('cableado: la tarea de fondo pinta la oferta, la alarma quita el aviso nativo, sin ventana encima', () => {
    expect(leer('ubicacionFondo.ts')).toMatch(/^\s+else await ofertaDesdeFondo\(data\)/m);
    expect(leer('sonidoOferta.ts')).toMatch(/OfertaBloqueo\?\.quitar\(null\)/);
    expect(leer('Inicio.tsx')).toMatch(/pasoAlCerrarOferta\(/);
    // Aceptar encima del bloqueo pide el PIN en el mismo toque (antes Driver se iba detrás del bloqueo).
    expect(leer('Inicio.tsx').match(/if \(sobreBloqueo\(\)\) pedirDesbloqueo\(\);/g)?.length).toBe(
      2,
    );
    const kotlin = readFileSync(
      join(
        __dirname,
        '../../../packages/oferta-bloqueo/android/src/main/java/expo/modules/ofertabloqueo/OfertaBloqueoModule.kt',
      ),
      'utf8',
    );
    expect(kotlin).toMatch(/setFullScreenIntent\(pendiente, true\)/);
    expect(kotlin).toMatch(/setTimeoutAfter/);
    // Android 16 junta y silencia los avisos sueltos: la oferta va en su grupo y limpia las viejas.
    expect(kotlin).toMatch(/\.setGroup\(/);
    expect(kotlin).toMatch(/channelId == canal/);
    expect(kotlin).not.toMatch(/SYSTEM_ALERT_WINDOW/);
    const manifiesto = readFileSync(
      join(__dirname, '../../../packages/oferta-bloqueo/android/src/main/AndroidManifest.xml'),
      'utf8',
    );
    expect(manifiesto).toContain('USE_FULL_SCREEN_INTENT');
    expect(manifiesto).not.toContain('SYSTEM_ALERT_WINDOW');
  });
});
