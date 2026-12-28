import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { PanelServicios, ServicioPanel } from './logica';

/**
 * C-CADA-BARRA-SU-ORDEN (27 dic 2026) — todos los países · Divoox Driver. Qué barra dibuja el panel de
 * servicios y qué orden manda cada una, dibujándolo de verdad con piezas de mentira.
 */
vi.mock('react-native', () => ({ Pressable: 'Pressable', View: 'View' }));
vi.mock('./IconoServicio', () => ({ IconoServicio: 'IconoServicio' }));
vi.mock('@tumbite/movil', () => ({
  COLOR: {},
  FUENTE: {},
  LETRA: {},
  RADIO: {},
  ConRelojBucle: 'ConRelojBucle',
  Deslizador: 'Deslizador',
  EstadoConexionDriver: 'EstadoConexionDriver',
  Icono: 'Icono',
  TarjetaServicio: 'TarjetaServicio',
  Text: 'Text',
  useSondeo: () => undefined,
}));
const { PanelServiciosInicio } = await import('./PanelServicios');

type Barra = {
  testID: string;
  tono: string;
  texto: string;
  accionLector: string;
  confirmar?: { pregunta: string };
  alConfirmar: () => unknown;
};
function barras(nodo: ReactNode): Barra[] {
  if (Array.isArray(nodo)) return nodo.flatMap(barras);
  if (!isValidElement(nodo)) return [];
  const { type, props } = nodo as ReactElement<Barra & { children?: ReactNode }>;
  return type === 'Deslizador' ? [props] : barras(props.children);
}
const comida = (estado: ServicioPanel['estado']): ServicioPanel => ({
  servicioId: 'comida',
  nombre: 'Comida',
  vehiculo: 'moto',
  estado,
  motivo: '',
  requisitosFaltantes: [],
});
function dibujar(conectado: boolean, compacto: boolean, abriendo: string | null = null) {
  const ordenes: string[] = [];
  const panel: PanelServicios = {
    conectadoGeneral: conectado,
    conectados: conectado ? 1 : 0,
    lleva: null,
    bloqueFlex: null,
    servicios: [comida(conectado ? 'conectado' : 'desconectado')],
  };
  const nada = () => undefined;
  const hecho = PanelServiciosInicio({
    panel,
    compacto,
    abriendo,
    idioma: 'es',
    resumen: null,
    rutaFlex: null,
    textoBloqueFlex: null,
    pausado: false,
    textoPausado: '',
    cambiando: null,
    alConectarServicio: async () => true,
    alDesconectarServicio: async () => true,
    alConectarTodo: () => ordenes.push('conectar'),
    alDesconectarTodo: () => ordenes.push('desconectar'),
    alVerServicio: nada,
    alAbrirFlex: nada,
    alDesconectado: nada,
  });
  return { barras: barras(hecho), ordenes, hecho: JSON.stringify(hecho) };
}

describe('C-CADA-BARRA-SU-ORDEN: el panel dibuja una sola barra y cada una manda lo que dice', () => {
  for (const [caso, conectado, compacto, id, orden] of [
    ['desconectado', false, false, 'conectarme', 'conectar'],
    ['conectado, hoja abierta', true, false, 'desconectarme', 'desconectar'],
    ['conectado, hoja recogida', true, true, 'desconectarme', 'desconectar'],
    // Lecturas cruzadas: la hoja se recoge por `estado`, aunque el panel diga que no hay ninguno.
    ['hoja recogida con el panel atrasado', false, true, 'desconectarme', 'desconectar'],
  ] as const)
    it(caso, () => {
      const d = dibujar(conectado, compacto);
      expect(d.barras.map((b) => b.testID)).toEqual([id]);
      d.barras[0]!.alConfirmar();
      expect(d.ordenes).toEqual([orden]);
      // C-DESCONECTARSE-SECUNDARIO: solo conectarse va de color; desconectarse, con borde y a la vista.
      expect(d.barras[0]!.tono).toBe(orden === 'conectar' ? 'exito' : 'borde');
      // Con lector de pantalla, la misma acción pregunta antes.
      expect(d.barras[0]!.confirmar?.pregunta).toBeTruthy();
    });

  // C-ABRIENDO-SIN-DESCONECTAR: ni la barra ni las tarjetas, que también se deslizan para desconectar.
  for (const compacto of [true, false])
    it(`abriendo su viaje, nada con qué desconectarse (${compacto ? 'recogida' : 'abierta'})`, () => {
      const d = dibujar(true, compacto, 'Abriendo tu viaje…');
      expect(d.barras).toEqual([]);
      expect(d.hecho).toContain('Abriendo tu viaje…');
      expect(d.hecho).not.toContain('Comida');
    });
});
