import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

/**
 * C-CADA-BARRA-SU-ORDEN (27 dic 2026, Gerencia: «que ningún conductor se desconecte sin querer») —
 * todos los países · Divoox Driver.
 *
 * Las barras y «Volver a conectarme» llamaban a una sola función que hacía lo contrario de
 * `estado.conectado`; qué barra se dibuja sale de otra consulta (`panel-servicios`). Con las dos
 * lecturas cruzadas, «Desliza para conectarte» DESCONECTABA y «Desliza para desconectarte» conectaba.
 *
 * Aquí se EJECUTA lo que hay en Inicio.tsx: se saca la función `mandarConexion` y lo que cuelga de
 * cada barra, y se corre contra un servidor de mentira. No se buscan textos.
 */
const fuente = readFileSync(join(__dirname, '..', 'Inicio.tsx'), 'utf8');
const arbol = ts.createSourceFile(
  'Inicio.tsx',
  fuente,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);

function buscar(cumple: (n: ts.Node) => boolean): ts.Node[] {
  const halladas: ts.Node[] = [];
  const ir = (n: ts.Node) => {
    if (cumple(n)) halladas.push(n);
    n.forEachChild(ir);
  };
  ir(arbol);
  return halladas;
}
const funcion = buscar((n) => ts.isFunctionDeclaration(n) && n.name?.text === 'mandarConexion');
/** Lo que Inicio cuelga de `<Pieza prop={…}>`. */
function manejador(pieza: string, prop: string): string {
  const [a, ...mas] = buscar(
    (n) =>
      ts.isJsxAttribute(n) &&
      n.name.getText() === prop &&
      (n.parent.parent as ts.JsxOpeningLikeElement).tagName.getText() === pieza,
  );
  expect(a, `Inicio.tsx ya no pasa «${prop}» a ${pieza}`).toBeDefined();
  expect(mas).toHaveLength(0);
  const valor = (a as ts.JsxAttribute).initializer as ts.JsxExpression;
  return valor.expression!.getText();
}

type Peticion = { conectado: boolean };
/** El inicio de Driver con lo que cree el teléfono (`estado`) y lo que de verdad dice el servidor. */
function telefono(o: { estadoDice: boolean; servidor: boolean; red?: () => Promise<void> }) {
  const servidor = { conectado: o.servidor };
  const pedidas: Peticion[] = [];
  const setError = vi.fn();
  const setMotivoConexion = vi.fn();
  const setDesconectado = vi.fn();
  const nada = () => undefined;
  const entorno = {
    cambiando: false,
    ordenEnCurso: { current: false },
    estado: { conectado: o.estadoDice },
    setCambiando: nada,
    setAviso: nada,
    setError,
    setMotivoConexion,
    setDesconectado,
    TODO: 'todo',
    api: {
      pedir: async (_m: string, _ruta: string, cuerpo: Peticion) => {
        pedidas.push(cuerpo);
        await o.red?.();
        servidor.conectado = cuerpo.conectado;
        return { conectado: cuerpo.conectado, cobertura: 'dentro' };
      },
    },
    permisoUbicacion: async () => true,
    faltaDelTelefono: async () => null,
    ubicacionAlConectar: async () => ({ lat: 1, lng: 1, edadMs: 0 }),
    textoDeFalta: String,
    cargar: async () => undefined,
    cargarFaltas: nada,
    recargarPapeles: nada,
    informarEstadoTelefono: nada,
    revisarActualizacion: nada,
    esperaSuCiudad: () => false,
    bateria: { revisar: nada },
    hojaSinAvisos: { intentar: nada },
    t: { sinUbicacion: 'sin ubicación', ubicacionTarda: 'tarda' },
    tg: { pausa: { fueraZona: 'fuera' } },
    ErrorApi: class extends Error {},
  };
  const codigo = `${funcion[0]!.getText()}
    ({ conectar: ${manejador('PanelServiciosInicio', 'alConectarTodo')}, desconectar: ${manejador('PanelServiciosInicio', 'alDesconectarTodo')}, volver: ${manejador('AvisoDesconectado', 'alVolver')} })`;
  const js = ts.transpileModule(codigo, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const barras = runInContext(js, createContext(entorno)) as Record<
    'conectar' | 'desconectar' | 'volver',
    () => unknown
  >;
  return { barras, pedidas, servidor, setError, setMotivoConexion, setDesconectado };
}
const asentar = () => new Promise((r) => setTimeout(r, 0));

describe('C-CADA-BARRA-SU-ORDEN: la barra hace lo que dice, crea lo que crea el teléfono', () => {
  // Las cuatro mezclas de lo que cree el teléfono y lo que hay en el servidor.
  for (const estadoDice of [true, false])
    for (const servidor of [true, false]) {
      const caso = `teléfono ${estadoDice ? 'conectado' : 'desconectado'}, servidor ${servidor ? 'conectado' : 'desconectado'}`;
      it(`${caso}: «Desliza para conectarte» conecta`, async () => {
        const d = telefono({ estadoDice, servidor });
        await d.barras.conectar();
        expect(d.pedidas.map((p) => p.conectado)).toEqual([true]);
        expect(d.servidor.conectado).toBe(true);
      });
      it(`${caso}: «Desliza para desconectarte» desconecta`, async () => {
        const d = telefono({ estadoDice, servidor });
        await d.barras.desconectar();
        expect(d.pedidas.map((p) => p.conectado)).toEqual([false]);
        expect(d.servidor.conectado).toBe(false);
      });
      it(`${caso}: «Volver a conectarme» conecta`, async () => {
        const d = telefono({ estadoDice, servidor });
        d.barras.volver();
        await asentar();
        expect(d.servidor.conectado).toBe(true);
      });
    }

  it('repetir la misma orden deja lo mismo; dos a la vez mandan una sola petición', async () => {
    const d = telefono({ estadoDice: true, servidor: true });
    await d.barras.conectar();
    await d.barras.conectar();
    expect(d.servidor.conectado).toBe(true);
    expect(d.pedidas.every((p) => p.conectado)).toBe(true);

    const e = telefono({ estadoDice: false, servidor: false });
    await Promise.all([e.barras.conectar(), e.barras.conectar()]);
    expect(e.pedidas).toHaveLength(1);
    // Y al terminar queda libre para la orden siguiente.
    await e.barras.desconectar();
    expect(e.servidor.conectado).toBe(false);
  });

  // C-DESCONECTARSE-SECUNDARIO: quien se desconectó sin querer lo ve; si no se pudo, no se dice.
  it('al desconectarse sale el aviso; al conectarse se quita; si la red falla, no se afirma', async () => {
    const d = telefono({ estadoDice: true, servidor: true });
    await d.barras.desconectar();
    expect(d.setDesconectado).toHaveBeenLastCalledWith({ id: 'todo', nombre: '', texto: '' });
    await d.barras.conectar();
    expect(d.setDesconectado).toHaveBeenLastCalledWith(null);
    const sinRed = telefono({
      estadoDice: true,
      servidor: true,
      red: async () => {
        throw new Error('sin red');
      },
    });
    await sinRed.barras.desconectar();
    expect(sinRed.setDesconectado).toHaveBeenLastCalledWith(null);
    expect(sinRed.setError).toHaveBeenLastCalledWith('tarda');
  });

  it('si falla, el motivo va con la orden que se dio y la barra queda libre', async () => {
    let caida = true;
    const red = async () => {
      if (caida) throw new Error('sin red');
    };
    const d = telefono({ estadoDice: true, servidor: false, red });
    await d.barras.conectar();
    // Conectarse: pegado a la barra de conectarse, aunque el teléfono creyera estar conectado.
    expect(d.setMotivoConexion).toHaveBeenLastCalledWith(
      expect.objectContaining({ texto: 'tarda' }),
    );
    caida = false;
    await d.barras.conectar();
    expect(d.servidor.conectado).toBe(true);
  });
});
