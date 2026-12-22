import { useCallback, useEffect, useState } from 'react';
import {
  almacenNavegador,
  enIdiomaFlex,
  idiomaBase,
  formatearMonto,
  montoEscrito,
  useBorrador,
} from '@tumbite/compartido';
import { Campo } from '../../../panel/src/panel/CampoClave';
import { pedir } from '../../../panel/src/panel/api';
import { BASE_FLEX, type Contexto, mensajeDe } from './PanelEmpresa';

/**
 * C-FLEX-BLOQUES-ABIERTOS (21 dic 2026) — todos los países. Como en Amazon Flex: la empresa publica
 * una ruta lista como bloque abierto (horario y pago) y los conductores de moto de Divoox que están
 * cerca de su centro lo ven en Driver y lo toman. El interruptor de la empresa vive en «Rutas».
 */

export const TEXTOS_BLOQUES_ABIERTOS = {
  es: {
    ajuste: 'Bloques abiertos para conductores Divoox',
    ajusteAyuda:
      'Publica tus rutas como bloques con horario y pago. Los Motodrivers de Divoox que están cerca de tu centro los ven en su app y el primero que toma uno se lo lleva.',
    titulo: 'Publicar como bloque abierto',
    ayuda:
      'Los Motodrivers de Divoox a menos de 40 km del centro de carga lo ven en su app. El primero que lo toma queda asignado a la ruta.',
    desde: 'Empieza',
    hasta: 'Termina',
    pago: 'Pago del bloque',
    publicar: 'Publicar el bloque para los conductores Divoox',
    publicado: 'Publicado para los conductores Divoox.',
    pagoAl: (p: string) => `Pagas por el bloque: ${p}`,
    tomado: (n: string) => `${n} tomó el bloque.`,
    retirado: 'Retiraste este bloque. Puedes publicarlo de nuevo.',
    retirar: 'Retirar el bloque',
    confirmarRetirar: '¿Retirar el bloque? Los conductores dejan de verlo.',
    apagado:
      'Para publicar bloques abiertos, enciende «Bloques abiertos para conductores Divoox» en «Rutas».',
  },
  en: {
    ajuste: 'Open blocks for Divoox drivers',
    ajusteAyuda:
      'Post your routes as blocks with a time window and pay. Divoox Motodrivers near your hub see them in their app, and the first one to take a block gets it.',
    titulo: 'Post as an open block',
    ayuda:
      'Divoox Motodrivers within 40 km (25 mi) of the loading hub see it in their app. The first one to take it is assigned to the route.',
    desde: 'Starts',
    hasta: 'Ends',
    pago: 'Block pay',
    publicar: 'Post the block for Divoox drivers',
    publicado: 'Posted for Divoox drivers.',
    pagoAl: (p: string) => `You pay for the block: ${p}`,
    tomado: (n: string) => `${n} took the block.`,
    retirado: 'You withdrew this block. You can post it again.',
    retirar: 'Withdraw the block',
    confirmarRetirar: 'Withdraw the block? Drivers will stop seeing it.',
    apagado: 'To post open blocks, turn on “Open blocks for Divoox drivers” under “Routes.”',
  },
  zh: {
    ajuste: '向 Divoox 司机开放运力班次',
    ajusteAyuda:
      '将线路以班次形式发布，并注明时段和报酬。集散中心附近的 Divoox 摩托司机会在 App 中看到，先接单者获得该班次。',
    titulo: '发布为开放班次',
    ayuda:
      '距离装货集散中心 40 公里以内的 Divoox 摩托司机会在 App 中看到该班次，先接单的司机将被指派到这条线路。',
    desde: '开始时间',
    hasta: '结束时间',
    pago: '班次报酬',
    publicar: '向 Divoox 司机发布班次',
    publicado: '已向 Divoox 司机发布。',
    pagoAl: (p: string) => `您需为该班次支付：${p}`,
    tomado: (n: string) => `${n} 已接下该班次。`,
    retirado: '您已撤回该班次，可以重新发布。',
    retirar: '撤回班次',
    confirmarRetirar: '确定撤回该班次吗？司机将无法再看到它。',
    apagado: '如需发布开放班次，请在“线路”中开启“向 Divoox 司机开放运力班次”。',
  },
};
const T = TEXTOS_BLOQUES_ABIERTOS;

type Bloque = {
  estado: 'abierto' | 'tomado' | 'retirado';
  conductor: string | null;
  pagoBloque: number | null;
};

export function AjusteBloquesAbiertos({ ctx }: { ctx: Contexto }) {
  const t = enIdiomaFlex(T, ctx.idioma);
  const [encendido, setEncendido] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const ruta = `${BASE_FLEX}/empresas/${ctx.empresa.id}/bloques-abiertos/ajuste`;
  useEffect(() => {
    pedir<{ encendido: boolean }>('GET', ruta)
      .then((r) => setEncendido(r.encendido))
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [ruta]);
  if (encendido === null && !error) return null;
  return (
    <div className="campo-casilla" data-testid="ajuste-bloques-abiertos">
      <label>
        <input
          type="checkbox"
          checked={Boolean(encendido)}
          disabled={!ctx.permisos.includes('empresa.editar')}
          onChange={(e) => {
            const valor = e.target.checked;
            setEncendido(valor);
            pedir<{ encendido: boolean }>('PUT', ruta, { encendido: valor })
              .then((r) => setEncendido(r.encendido))
              .catch((x: unknown) => {
                setEncendido(!valor);
                setError(mensajeDe(x));
              });
          }}
        />{' '}
        {t.ajuste}
      </label>
      <p className="pista">{t.ajusteAyuda}</p>
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function BloqueAbiertoRuta({
  ctx,
  rutaId,
  cambio,
}: {
  ctx: Contexto;
  rutaId: string;
  cambio: () => void;
}) {
  const t = enIdiomaFlex(T, ctx.idioma);
  const { empresa } = ctx;
  const base = `${BASE_FLEX}/empresas/${empresa.id}/rutas/${rutaId}/bloque-abierto`;
  const [bloque, setBloque] = useState<Bloque | null | undefined>(undefined);
  const [encendido, setEncendido] = useState(false);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  // C-BORRADOR-TODOS: el horario y el pago escritos no se pierden al salir o recargar.
  const b = useBorrador({
    formulario: `flex-bloque-abierto-${empresa.id}-${rutaId}`,
    inicial: { desde: '', hasta: '', pago: '' },
    almacen: almacenNavegador,
  });
  const cargar = useCallback(() => {
    Promise.all([
      pedir<{ bloque: Bloque | null }>('GET', base),
      pedir<{ encendido: boolean }>(
        'GET',
        `${BASE_FLEX}/empresas/${empresa.id}/bloques-abiertos/ajuste`,
      ),
    ])
      .then(([x, a]) => {
        setBloque(x.bloque);
        setEncendido(a.encendido);
      })
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [base, empresa.id]);
  useEffect(cargar, [cargar]);
  if (bloque === undefined) return null;
  const pago = (c: number | null) =>
    c == null ? '' : formatearMonto(c, empresa.moneda, idiomaBase(ctx.idioma));
  async function publicar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setOcupado(true);
    try {
      await pedir('POST', base, {
        bloqueDesde: b.valores.desde,
        bloqueHasta: b.valores.hasta,
        pagoBloque: montoEscrito(b.valores.pago, empresa.moneda) || 0,
      });
      await b.limpiar();
      cargar();
      cambio();
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setOcupado(false);
    }
  }
  async function retirar() {
    if (!window.confirm(t.confirmarRetirar)) return;
    setError('');
    try {
      await pedir('DELETE', base);
      cargar();
    } catch (x) {
      setError(mensajeDe(x));
    }
  }
  return (
    <div className="flex-form flex-inline" data-testid="bloque-abierto">
      <h2>{t.titulo}</h2>
      {bloque?.estado === 'abierto' ? (
        <>
          <p className="texto-exito" role="status">
            {t.publicado}
          </p>
          {bloque.pagoBloque != null && (
            <p className="pista">{t.pagoAl(pago(bloque.pagoBloque))}</p>
          )}
          <button type="button" className="boton secundario" onClick={() => void retirar()}>
            {t.retirar}
          </button>
        </>
      ) : bloque?.estado === 'tomado' ? (
        <p className="texto-exito" role="status">
          {t.tomado(bloque.conductor ?? '')}
        </p>
      ) : !encendido ? (
        <p className="pista">{t.apagado}</p>
      ) : (
        <form noValidate onSubmit={(e) => void publicar(e)}>
          {bloque?.estado === 'retirado' && <p className="pista">{t.retirado}</p>}
          <p className="pista">{t.ayuda}</p>
          <Campo
            etiqueta={t.desde}
            tipo="datetime-local"
            valor={b.valores.desde}
            cambiar={(v) => b.cambiar('desde', v)}
          />
          <Campo
            etiqueta={t.hasta}
            tipo="datetime-local"
            valor={b.valores.hasta}
            cambiar={(v) => b.cambiar('hasta', v)}
          />
          <Campo
            etiqueta={`${t.pago} (${empresa.moneda})`}
            tipo="number"
            valor={b.valores.pago}
            cambiar={(v) => b.cambiar('pago', v)}
          />
          <button type="submit" className="boton" disabled={ocupado}>
            {t.publicar}
          </button>
        </form>
      )}
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
