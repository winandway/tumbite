import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const leer = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');

/**
 * C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026) — todos los países: la casilla y «Enviar» se ven sin deslizar y la
 * línea se lee desde su comienzo. Lo mide de verdad el recorrido `e2e/recorrido/camila.spec.ts`; aquí, que ninguna pieza de la cadena vuelva a deslizar.
 */
describe('el chat de Driver deja fijos la casilla y «Enviar»', () => {
  const chat = leer('soporte', 'ChatSoporteApp.tsx');

  it('la pantalla que lo contiene no desliza con el chat abierto, y el iPhone queda igual', () => {
    expect(leer('soporte', 'chatFijo.ts')).toContain("CHAT_FIJO = Platform.OS !== 'ios'");
    const inicio = leer('Inicio.tsx');
    const ayuda = inicio.slice(inicio.indexOf('<AyudaDriver'));
    expect(ayuda.slice(0, ayuda.indexOf('// Divoox Flex'))).toContain('ayudaEnChat && CHAT_FIJO,');
    expect(leer('soporte', 'AyudaDriver.tsx')).toContain(
      '<AnchoDriver estilo={CHAT_FIJO ? OCUPA_LO_QUE_QUEDA : undefined}>',
    );
    expect(chat).toContain('CHAT_FIJO && OCUPA_LO_QUE_QUEDA,');
    expect(chat).toContain('...(CHAT_FIJO ? OCUPA_LO_QUE_QUEDA : { maxHeight: 460 })');
  });

  it('una sola conversación desliza, con la línea como lo último; la casilla y «Enviar» van fuera y no se encogen', () => {
    const pantalla = chat.slice(chat.indexOf('testID="chat-soporte-app"'));
    const caja = pantalla.slice(0, pantalla.indexOf('</FilaConBoton>'));
    // Fija, la línea crecía con la letra y sacaba «Enviar» de la pantalla (medido el 27 dic 2026).
    expect(caja.match(/<ScrollView/g)).toHaveLength(1);
    expect(caja.indexOf('<LineaIaApp')).toBeLessThan(caja.indexOf('</ScrollView>'));
    const pie = caja.slice(caja.indexOf('</ScrollView>'));
    expect(pie).not.toContain('LineaIaApp');
    expect(pie).toContain('<FilaConBoton style={CHAT_FIJO ? { flexShrink: 0 } : undefined}>');
    expect(pie).toMatch(/CHAT_FIJO\s*\? topeDeLaCasilla\(\{[\s\S]*?\}\)\s*: 120/);
    // En cada mensaje, no solo el primero: al tocar la casilla y al escribir. Y con la captura ya lista.
    expect(pie).toContain('onFocus={CHAT_FIJO ? () => guia.vaAEnviar() : undefined}');
    expect(chat).toContain('if (!conExtra && adjunto?.id) guia.vaAEnviar();');
    expect(pie).toContain('if (CHAT_FIJO && x) guia.escribe(!b.valores.texto);');
  });

  it('con el teclado la ventana no sube: el chat se achica, solo en Android, y al salir vuelve el modo de la app', () => {
    const teclado = leer('soporte', 'tecladoDelChat.ts');
    expect(teclado).toContain("if (Platform.OS !== 'android' || !ventanaQuieta(true)) return;");
    expect(teclado).toMatch(/cierra\.remove\(\);\s*ventanaQuieta\(false\);/);
    expect(chat).toContain('tapa > 0 && { paddingBottom: (justo ? 8 : 16) + tapa }');
    expect(leer('Inicio.tsx')).toContain('altoBarra={altoBarra}');
    const raiz = join(__dirname, '..', '..');
    const nativo = readFileSync(
      join(
        raiz,
        '../../packages/oferta-bloqueo/android/src/main/java/expo/modules/ofertabloqueo/OfertaBloqueoModule.kt',
      ),
      'utf8',
    );
    expect(nativo).toContain('Function("ventanaQuietaConTeclado")');
    // El módulo devuelve la ventana a `pan`: si cambia aquí, cambia allá.
    const app = JSON.parse(readFileSync(join(raiz, 'app.json'), 'utf8'));
    expect(app.expo.android.softwareKeyboardLayoutMode).toBe('pan');
    expect(nativo).toContain('SOFT_INPUT_ADJUST_PAN');
  });
});
