import type { DatosClientesNuevos } from './ClientesNuevos';

/**
 * C-CLIENTES-PANEL: datos fijos de EJEMPLO para las pruebas y el candado visual (nombres y ciudades
 * neutras, nada real). La pantalla de verdad lee `GET /datos/admin/clientes-nuevos`.
 */
export const CLIENTES_NUEVOS_EJEMPLO: DatosClientesNuevos = {
  periodos: {
    hoy: '2026-12-01',
    ayer: '2026-11-30',
    semana: '2026-11-30',
    mes: '2026-12-01',
    mesPasado: '2026-11-01',
  },
  total: { hoy: 9, ayer: 3, semana: 12, mes: 9, mesPasado: 5 },
  porCiudad: [
    {
      zonaId: 'ZONA-A',
      ciudad: 'Ciudad de Ejemplo',
      hoy: 8,
      ayer: 3,
      semana: 11,
      mes: 8,
      mesPasado: 4,
    },
    {
      zonaId: null,
      ciudad: 'Pueblo de Ejemplo',
      sinServicio: true,
      hoy: 1,
      ayer: 0,
      semana: 1,
      mes: 1,
      mesPasado: 1,
    },
  ],
  lista: [
    {
      id: 'cli-1',
      nombre: 'Ana Ejemplo',
      alta: '2026-12-01 21:15:00',
      zonaId: 'ZONA-A',
      ciudad: 'Ciudad de Ejemplo',
      origen: 'meta',
      celularVerificado: true,
      activo: true,
      primerPedido: '2026-12-01 22:40:00',
      bono: {
        estado: 'entregado',
        monto: 500,
        moneda: 'USD',
        fecha: '2026-12-01 21:20:00',
        manual: false,
      },
    },
    {
      id: 'cli-2',
      nombre: 'Luis Ejemplo',
      alta: '2026-12-01 20:02:00',
      zonaId: 'ZONA-A',
      ciudad: 'Ciudad de Ejemplo',
      origen: 'directo',
      celularVerificado: false,
      activo: true,
      primerPedido: null,
      bono: { estado: 'pendiente', motivo: 'falta_celular', monto: 500, moneda: 'USD' },
    },
    {
      id: 'cli-3',
      nombre: 'Sara Ejemplo',
      alta: '2026-11-30 10:30:00',
      zonaId: null,
      ciudad: 'Pueblo de Ejemplo',
      sinServicio: true,
      origen: 'codigo',
      celularVerificado: true,
      activo: false,
      primerPedido: null,
      bono: { estado: 'sin_derecho', motivo: 'celular_ya_usado', monto: 500, moneda: 'USD' },
    },
  ],
  sinCelular30d: 1,
};
