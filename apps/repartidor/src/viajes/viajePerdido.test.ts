import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026, orden de Richard) — todos los países. Cuando un viaje aceptado
 * deja de ser suyo (el pasajero canceló o pidió otro conductor), Driver pone la pantalla roja a
 * pantalla completa, por encima de todo, y nunca deja que siga como si fuera suyo. Sin señal guarda
 * los puntos y, al volver, primero pregunta si el viaje sigue siendo suyo. Comprobado en ROJO con el
 * `Inicio.tsx` y el `ubicacionFondo.ts` anteriores (franja dentro de la hoja, un solo punto en cola).
 */
const leer = (f: string) => readFileSync(join(__dirname, f), 'utf8');

describe('C-UN-VIAJE-UN-CONDUCTOR · Driver: «Esta carrera ya no es tuya, no vayas»', () => {
  it('la pantalla roja va a pantalla completa, antes que cualquier otra pantalla del inicio', () => {
    const inicio = leer('../Inicio.tsx');
    const roja = inicio.indexOf('if (perdidoVista.mostrar && viajePerdido)');
    expect(roja).toBeGreaterThan(0);
    // Antes del aviso de IA, del viaje en curso y del inicio: nada la tapa.
    expect(roja).toBeLessThan(inicio.indexOf('hayQueMostrarAvisoIa(papeles.v) &&'));
    expect(roja).toBeLessThan(inicio.indexOf('<ViajeActivo'));
    expect(inicio).not.toContain('<AvisoViajePerdido');
    const pantalla = leer('AvisoViajePerdido.tsx');
    // C-AVISO-CANCELADA-CLARO (7 dic 2026, Richard: «la pantalla roja asusta»): blanca, con el logo,
    // el aviso en un círculo rojo suave y a pantalla completa (nunca un Modal que se pueda tapar).
    expect(pantalla).toContain('style={{ flex: 1, backgroundColor: DK.blanco }}');
    expect(pantalla).toContain('source={IMG.logo}');
    expect(pantalla).toContain('backgroundColor: ROJO_SUAVE');
    expect(pantalla).not.toMatch(/backgroundColor: ROJO[,\s}]/);
    expect(pantalla).not.toMatch(/\bModal\b/);
  });

  it('llega por los tres caminos: el viaje actual, el aviso de la cola al volver la señal y el rechazo de un paso', () => {
    const inicio = leer('../Inicio.tsx');
    expect(inicio).toContain(
      'setViajePerdido((antes) => v.perdido ?? (v.operacion ? null : antes))',
    );
    expect(inicio).toContain('alPerderViaje((p) =>');
    expect(inicio).toMatch(/if \(esViajeNoEsTuyo\(x\)\) \{\s*setViajePerdido\(/);
    expect(inicio).toContain('fijarViajeRastreado(viajeActivo?.id ?? null)');
  });

  it('sin señal guarda todos los puntos en el teléfono y al volver PRIMERO pregunta si el viaje sigue siendo suyo', () => {
    const fondo = leer('../ubicacionFondo.ts');
    const pregunta = fondo.indexOf('/datos/conductor/operaciones/actual');
    const lote = fondo.indexOf('/datos/repartidor/ubicaciones');
    expect(pregunta).toBeGreaterThan(0);
    expect(lote).toBeGreaterThan(pregunta);
    expect(fondo).toContain("const LLAVE_COLA = 'divoox.cola-gps'");
    expect(fondo).toContain('colaPuntos()');
    // La pantalla abierta usa la misma cola.
    expect(leer('../Inicio.tsx')).toContain('enviarUbicacionConCola(cuerpo, modoGps, true)');
  });

  it('dice la verdad en los dos idiomas y guarda lo visto en el teléfono', () => {
    const pantalla = leer('AvisoViajePerdido.tsx');
    expect(pantalla).toContain("'Esta carrera ya no es tuya, no vayas'");
    expect(pantalla).toContain("'This ride is no longer yours. Don’t go.'");
    expect(pantalla).toContain('No vayas a la recogida.');
    expect(pantalla).toContain('almacenTelefono.guardar(LLAVE');
  });

  it('C-CANCELACION-TIEMPO-Y-DISTANCIA: si se le pagó la cancelación, la pantalla dice cuánto y no dice «no vayas»', () => {
    const pantalla = leer('AvisoViajePerdido.tsx');
    expect(pantalla).toContain('canceló: te pagamos ${monto}');
    expect(pantalla).toContain('canceled: you get ${monto}');
    expect(pantalla).toContain("cuerpoPagado: 'Quedas libre para recibir otras ofertas.'");
    expect(pantalla).toContain("perdido.motivo === 'cliente_cancelo' && perdido.pago");
    expect(pantalla).toContain('testID="viaje-perdido-pago"');
    expect(pantalla).toContain('No es efectivo y no se retira.');
  });

  it('C-AVISO-CANCELADA-CLARO: dice qué carrera era (recogida, hora, distancia y minutos)', () => {
    const pantalla = leer('AvisoViajePerdido.tsx');
    for (const fila of ['t.filaRecogida', 't.filaHora', 't.filaKm', 't.filaMinutos'])
      expect(pantalla).toContain(fila);
    expect(pantalla).toContain("filaHora: 'Cancelada a las'");
    expect(pantalla).toContain("filaHora: 'Canceled at'");
  });

  it('C-DISTANCIA-POR-PAIS: la distancia sale en millas en EE. UU. y en km en el resto, con la pieza única', () => {
    const pantalla = leer('AvisoViajePerdido.tsx');
    expect(pantalla).toContain('textoDistancia(perdido.km, idioma, perdido.pais)');
    expect(pantalla).not.toMatch(/\$\{\w+\} km (de la|from the)/);
  });
});
