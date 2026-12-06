import type { Conductor, DatosOperacion } from './OperacionCiudad';

/**
 * C-OPERACION-CIUDAD: datos fijos de EJEMPLO para el candado visual y las capturas de la ayuda
 * interna (nombres «Soporte…», ciudad neutra, teléfonos enmascarados, nada real). La pantalla de
 * verdad lee `GET /datos/admin/operacion-ciudad`.
 */
type Fila = [
  string,
  Conductor['estado'],
  'carro' | 'moto' | null,
  boolean,
  boolean,
  Conductor['campana'],
  string,
  number | null,
];

const FILAS: Record<
  'es' | 'en',
  { zona: string; detalleCarro: string; detalleMoto: string; filas: Fila[] }
> = {
  es: {
    zona: 'Zona Norte',
    detalleCarro: 'Toyota Corolla gris',
    detalleMoto: 'Honda CB negra',
    filas: [
      ['Soporte Conductor Uno', 'en_viaje', 'moto', true, true, 'entregado', '', 1],
      ['Soporte Conductor Dos', 'libre', 'carro', true, true, 'entregado', '', 2],
      ['Soporte Conductor Tres', 'libre', 'moto', true, true, 'fallo', 'MessageRateExceeded', 4],
      ['Soporte Conductor Cuatro', 'sin_senal', 'moto', true, false, 'no_enviado', '', 300],
      ['Soporte Conductor Cinco', 'desconectado', 'carro', true, false, 'no_enviado', '', 2880],
      ['Soporte Conductor Seis', 'desconectado', 'moto', false, true, 'entregado', '', 180],
      ['Soporte Conductor Siete', 'desconectado', null, false, false, 'no_enviado', '', null],
    ],
  },
  en: {
    zona: 'North Zone',
    detalleCarro: 'Gray Toyota Corolla',
    detalleMoto: 'Black Honda Grom',
    filas: [
      ['Support Driver One', 'en_viaje', 'moto', true, true, 'entregado', '', 1],
      ['Support Driver Two', 'libre', 'carro', true, true, 'entregado', '', 2],
      ['Support Driver Three', 'libre', 'moto', true, true, 'fallo', 'MessageRateExceeded', 4],
      ['Support Driver Four', 'sin_senal', 'moto', true, false, 'no_enviado', '', 300],
      ['Support Driver Five', 'desconectado', 'carro', true, false, 'no_enviado', '', 2880],
      ['Support Driver Six', 'desconectado', 'moto', false, true, 'entregado', '', 180],
      ['Support Driver Seven', 'desconectado', null, false, false, 'no_enviado', '', null],
    ],
  },
};

export function zonasEjemplo(idioma: 'es' | 'en') {
  return {
    zonas: [
      {
        id: 'ZONA-EJEMPLO',
        nombre: (idioma === 'en' ? FILAS.en : FILAS.es).zona,
        pais: 'XX',
        conductores: 7,
      },
    ],
  };
}

export function operacionEjemplo(idioma: 'es' | 'en'): DatosOperacion {
  const f = idioma === 'en' ? FILAS.en : FILAS.es;
  const conductores: Conductor[] = f.filas.map(
    ([nombre, estado, tipo, puede, avisos, campana, error, hace], i) => ({
      id: `ejemplo-${i + 1}`,
      nombre,
      telefono: `+1 ••• ••• ••${String(10 + i)}`,
      vehiculo: tipo
        ? { tipo, detalle: tipo === 'carro' ? f.detalleCarro : f.detalleMoto, placa: '' }
        : null,
      puedeTrabajar: puede,
      estado,
      haceMin: hace,
      avisos,
      campana,
      campanaError: error,
      ubicacion:
        estado === 'en_viaje' || estado === 'libre'
          ? { lat: 10 + i * 0.01, lng: -70 - i * 0.01 }
          : null,
    }),
  );
  return {
    zona: { id: 'ZONA-EJEMPLO', nombre: f.zona, pais: 'XX' },
    generadoEn: '2026-12-01T20:00:00.000Z',
    conUbicacion: true,
    resumen: {
      conectados: 3,
      carros: 1,
      motos: 2,
      libres: 2,
      enViaje: 1,
      enPausa: 0,
      sinSenal: 1,
      desconectados: 3,
      registrados: 7,
      puedenTrabajar: 5,
      conAvisos: 4,
      sinAvisos: 3,
    },
    hoy: { pedidos: 12, aceptados: 9, completados: 7, sinConductor: 2, cancelados: 1, buscando: 0 },
    ultimaCampana: {
      nombre: idioma === 'en' ? 'Rides leaving now' : 'Viajes saliendo ahora',
      en: '2026-12-01 19:00:00',
      entregados: 3,
      fallidos: 1,
      pendientes: 0,
    },
    // C-OPERACION-MAPA-PEDIDOS: dónde se pidió hoy (coordenadas inventadas, ninguna ciudad real).
    pedidosMapa: [
      { lat: 10.004, lng: -70.006, tipo: 'atendido', cantidad: 4 },
      { lat: 10.018, lng: -70.021, tipo: 'atendido', cantidad: 3 },
      { lat: 10.031, lng: -70.012, tipo: 'sin_conductor', cantidad: 2 },
      { lat: 9.996, lng: -70.027, tipo: 'cancelado', cantidad: 1 },
    ],
    conductores,
  };
}
