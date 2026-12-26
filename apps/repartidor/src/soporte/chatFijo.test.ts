import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const leer = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');

/**
 * C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026) — todos los países: la línea y «Enviar» se ven sin deslizar. Lo mide
 * de verdad el recorrido `e2e/recorrido/camila.spec.ts`; aquí, que ninguna pieza de la cadena vuelva a deslizar.
 */
describe('el chat de Driver deja fijos la línea y «Enviar»', () => {
  const chat = leer('soporte', 'ChatSoporteApp.tsx');

  it('la pantalla que lo contiene no desliza con el chat abierto, y el iPhone queda igual', () => {
    expect(leer('soporte', 'chatFijo.ts')).toContain("CHAT_FIJO = Platform.OS !== 'ios'");
    const inicio = leer('Inicio.tsx');
    const ayuda = inicio.slice(inicio.indexOf('<AyudaDriver'));
    expect(ayuda.slice(0, ayuda.indexOf('// Divoox Flex'))).toContain('ayudaEnChat && CHAT_FIJO,');
    expect(leer('soporte', 'AyudaDriver.tsx')).toContain(
      '<AnchoDriver estilo={CHAT_FIJO ? OCUPA_LO_QUE_QUEDA : undefined}>',
    );
    expect(chat).toContain('CHAT_FIJO && OCUPA_LO_QUE_QUEDA]}');
    expect(chat).toContain(
      '...(CHAT_FIJO ? { ...OCUPA_LO_QUE_QUEDA, minHeight: 56 } : { maxHeight: 460 })',
    );
  });

  it('la línea y la fila de «Enviar» van fuera de todo lo que desliza', () => {
    const pie = chat.slice(chat.indexOf('{conLinea ? <LineaIaApp'));
    const pantalla = chat.slice(chat.indexOf('testID="chat-soporte-app"'));
    const antes = pantalla.slice(0, pantalla.indexOf('{conLinea ? <LineaIaApp'));
    expect(antes.match(/<ScrollView/g)).toHaveLength(3);
    expect(antes.match(/<\/ScrollView>/g)).toHaveLength(3);
    expect(pie.slice(0, pie.indexOf('</FilaConBoton>'))).not.toContain('ScrollView');
  });
});
