import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * C-LO-NUEVO-EN-TU-APP (30 dic 2026, Richard) — todos los países. Driver enchufa la ventana, «Esperar al
 * wifi» y «Contar cómo me va». Lo que hace cada pieza se prueba montada en packages/movil.
 */
const leer = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const inicio = leer('./Inicio.tsx');

describe('C-LO-NUEVO-EN-TU-APP · Driver', () => {
  it('una sola vez, en el Inicio, y espera a todo lo que ocupa la pantalla', () => {
    expect(inicio.match(/<LoNuevoEnTuApp\b/g)).toHaveLength(1);
    const uso = inicio.slice(inicio.indexOf('useLoNuevo({'));
    const props = uso.slice(0, uso.indexOf('});'));
    for (const x of [
      "vista === 'inicio'",
      'estado !== null',
      'viajeActivo',
      'viajePerdido',
      'estado.activo',
      'estado.ocupadoEn',
      '!hayOfertaAVista',
      '!enBloque',
      '!cierreAbierto',
      '!hojaSinAvisos.abierta',
      '!bateria.ver',
      '!pantallaCompleta.ver',
      "timbre.fase === 'cerrada'",
      "hojaLugar === 'cerrada'",
      '!divulgando',
      '!hayQueMostrarAvisoIa(papeles.v)',
      '!ubicacionLider.preguntar',
      '!hojaDestino',
      '!escaneando',
      '!hojaCargas.visible',
    ])
      expect(props, x).toContain(x);
    expect(inicio).toContain('useState(divulgacionAbierta())');
    expect(inicio).toContain('alCambiarDivulgacion(setDivulgando)');
  });
  it('«Contar cómo me va» abre el chat que ya existe, con la versión y el modelo a la vista', () => {
    const uso = inicio.slice(inicio.indexOf('<LoNuevoEnTuApp'));
    const props = uso.slice(0, uso.indexOf('/>'));
    for (const x of [
      'VERSION_APP.version',
      'Device.modelName',
      'setAyudaEnChat(true)',
      "setVista('ayuda')",
    ])
      expect(props).toContain(x);
    expect(inicio).toContain('acompana={datosParaSoporte}');
    expect(inicio).toContain(
      'if (!enElChat && datosParaSoporte !== null) setDatosParaSoporte(null)',
    );
    const chat = leer('./soporte/ChatSoporteApp.tsx');
    expect(chat).toContain('conDatosDelTelefono(texto, datosTelefono, LARGO_MENSAJE)');
    expect(chat).toContain('testID="chat-datos-telefono"');
    // Una sola vez: después del primer mensaje enviado bien, no se repite.
    expect(chat).toMatch(/await b\.limpiar\(\);\s*setDatosTelefono\(null\);/);
  });
  it('sabe la red con lo que ya trae la app: sin otra dependencia nativa', () => {
    expect(inicio).toContain('red={redDelTelefono}');
    expect(leer('./motorNativo.ts')).toContain('RastreoNativo.telefono()?.red ?? null');
    expect(leer('../package.json')).not.toMatch(/expo-network|netinfo/);
  });
  it('Divoox y Merchant todavía no la encienden', () => {
    for (const p of ['../../cliente/src/app/_layout.tsx', '../../restaurante/src/app/_layout.tsx'])
      expect(leer(p)).not.toContain('LoNuevo');
  });
});
