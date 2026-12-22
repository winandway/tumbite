import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { faltasDelPaquete } from './guardia-nube.mjs';

/**
 * C-MERCHANT-SIN-LIVEKIT (22 dic 2026, auditor de tiendas): desde el 16 dic el paquete compartido del
 * celular declara LiveKit, y Merchant lo enlazaba sin usarlo. Su AAB traía un servicio de proyección
 * de pantalla y permisos de audio, Bluetooth y primer plano que no necesita: NO APTO en Google Play
 * (solo los permisos necesarios, cada servicio en primer plano declarado) y en Apple (2.5.19).
 */
const requerir = createRequire(import.meta.url);
const NATIVOS_LIVEKIT = ['@livekit/react-native', '@livekit/react-native-webrtc'];

describe('C-MERCHANT-SIN-LIVEKIT: Merchant no enlaza ni sube las piezas de llamada', () => {
  it('la configuración de Merchant apaga cada pieza nativa de LiveKit en Android y en iPhone', () => {
    const config = requerir('../../apps/restaurante/react-native.config.js');
    const dependencias = new Map(Object.entries(config.dependencies ?? {}));
    for (const nombre of NATIVOS_LIVEKIT) {
      expect(dependencias.get(nombre)?.platforms, nombre).toEqual({
        android: null,
        ios: null,
      });
    }
  });

  it('Merchant no declara LiveKit como dependencia propia', () => {
    const paquete = JSON.parse(readFileSync('apps/restaurante/package.json', 'utf8'));
    const todas = Object.keys({ ...paquete.dependencies, ...paquete.devDependencies });
    expect(todas.filter((d) => d.includes('livekit'))).toEqual([]);
  });

  it('un paquete de Merchant con el servicio de proyección de LiveKit no sube', () => {
    const manifiesto = Buffer.from(
      '<service android:name="io.livekit.reactnative.webrtc.MediaProjectionService" android:foregroundServiceType="mediaProjection"/>',
      'utf8',
    );
    expect(faltasDelPaquete('restaurante', manifiesto)).toContain('livekit');
  });

  it('Merchant limpio sube, y Divoox y Driver siguen llevando sus llamadas', () => {
    const limpio = Buffer.from('<manifest package="com.windoce.tumbite.restaurants"/>', 'utf8');
    expect(faltasDelPaquete('restaurante', limpio)).toEqual([]);
    const conLlamadas = Buffer.from(
      '<manifest>AIzaSyEJEMPLO io.livekit.reactnative.webrtc.MediaProjectionService</manifest>',
      'utf8',
    );
    expect(faltasDelPaquete('repartidor', conLlamadas)).toEqual([]);
  });
});
