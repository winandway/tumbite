import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  Modal: 'Modal',
  Platform: { OS: 'android' },
  StatusBar: '',
  View: '',
}));
vi.mock('react-native-safe-area-context', async () => ({
  SafeAreaInsetsContext: (await import('react')).createContext(null),
}));
vi.mock('./PantallaConFallo', () => ({
  PantallaConFallo: '',
  appDivooxActual: () => 'repartidor',
}));
vi.mock('./SobreLosBotones', async () => ({
  MargenRealAbajo: (await import('react')).createContext(null),
}));

import { ventanaVisible } from './Hoja';

/** C-OFERTA-SOBRE-BLOQUEO: con la tapa puesta, ninguna ventana nueva sale encima. */
describe('ventanas en espera', () => {
  it('sin tapa, la ventana hace lo que le piden; con tapa, solo sigue la que ya estaba', () => {
    for (const abierta of [true, false])
      for (const pedida of [true, false])
        expect(ventanaVisible({ pedida, abierta, enEspera: false })).toBe(pedida);
    expect(ventanaVisible({ pedida: true, abierta: false, enEspera: true })).toBe(false);
    expect(ventanaVisible({ pedida: true, abierta: true, enEspera: true })).toBe(true);
    expect(ventanaVisible({ pedida: false, abierta: true, enEspera: true })).toBe(false);
  });

  it('toda ventana de las apps pasa por esa regla', () => {
    const hoja = readFileSync(join(__dirname, 'Hoja.tsx'), 'utf8');
    expect(hoja).toMatch(/useContext\(VentanasEnEspera\)/);
    expect(hoja).toMatch(/<ModalNativo \{\.\.\.props\} visible=\{visible\}/);
  });
});
