import { useEffect, useState } from 'react';
import { enIdiomaFlex } from '@tumbite/compartido';
import { crear, pedir } from '../../../panel/src/panel/api';
import { BASE_FLEX, type Contexto, mensajeDe } from './PanelEmpresa';
import { bajarTexto, celdaCsv } from './pdfManifiesto';

/**
 * C-FLEX-UBICACION-LOTE (21 dic 2026) — todos los países. «Pedir la ubicación a todo el lote»: el
 * servidor arma el enlace «confirma dónde recibes» de cada envío sin ubicación confirmada y avisa por
 * la app, el correo y el mensaje de texto (una sola vez por envío). La empresa baja además un CSV con
 * cada enlace y su mensaje, para mandarlos por su propio WhatsApp. El interruptor decide si se pide
 * solo al recibir cada paquete en el centro del país.
 */

export const TEXTOS_UBICACION_LOTE = {
  es: {
    pedir: 'Pedir la ubicación a quienes reciben',
    pidiendo: (n: number) =>
      `Pidiendo la ubicación… ${n.toLocaleString('es')} ${n === 1 ? 'envío' : 'envíos'}`,
    listo: (n: number, a: number) =>
      n === 0
        ? 'Todos los envíos de este lote ya tienen la ubicación confirmada.'
        : `Listo: ${n === 1 ? '1 enlace' : `${n.toLocaleString('es')} enlaces`}, ${a === 1 ? '1 aviso enviado' : `${a.toLocaleString('es')} avisos enviados`}. Quien ya lo recibió no recibe otro.`,
    csv: 'Bajar los enlaces para WhatsApp (CSV)',
    ayuda:
      'Cada persona recibe un enlace para marcar en el mapa dónde recibe su paquete. Llega por la app Divoox, por correo y por mensaje de texto, según los datos que tenga.',
    ajuste: 'Pedir la ubicación sola cuando cada paquete se recibe en el centro',
    ajusteAyuda:
      'Al escanear un paquete en la recepción del manifiesto, Divoox le pide a quien lo recibe que confirme dónde lo recibe. Es el momento que usan las grandes empresas de paquetería: cuando el paquete ya está en el país.',
    columnas: [
      'Seguimiento / Tracking',
      'Destinatario / Recipient',
      'Enlace / Link',
      'Mensaje / Message',
      'WhatsApp',
    ],
  },
  en: {
    pedir: 'Ask recipients for their location',
    pidiendo: (n: number) => `Asking for locations… ${n.toLocaleString('en')} shipments`,
    listo: (n: number, a: number) =>
      n === 0
        ? 'Every shipment in this batch already has a confirmed location.'
        : `Done: ${n === 1 ? '1 link' : `${n.toLocaleString('en')} links`}, ${a === 1 ? '1 notice' : `${a.toLocaleString('en')} notices`} sent. Anyone who already got one won’t get another.`,
    csv: 'Download the links for WhatsApp (CSV)',
    ayuda:
      'Each person gets a link to mark on the map where they receive their package. It arrives through the Divoox app, email and text message, depending on the details they have.',
    ajuste: 'Ask for the location automatically when each parcel is received at the hub',
    ajusteAyuda:
      'When a parcel is scanned in at manifest receiving, Divoox asks the recipient to confirm where they get it. That’s when the big carriers do it: once the parcel is in the country.',
    columnas: [
      'Seguimiento / Tracking',
      'Destinatario / Recipient',
      'Enlace / Link',
      'Mensaje / Message',
      'WhatsApp',
    ],
  },
  zh: {
    pedir: '向收件人请求位置',
    pidiendo: (n: number) => `正在请求位置… ${n.toLocaleString('zh-CN')} 笔运单`,
    listo: (n: number, a: number) =>
      n === 0
        ? '该批次的所有运单均已确认派送位置。'
        : `已完成：生成 ${n.toLocaleString('zh-CN')} 个链接，发送 ${a.toLocaleString('zh-CN')} 条通知。已收到过通知的收件人不会重复收到。`,
    csv: '下载 WhatsApp 用的链接（CSV）',
    ayuda:
      '每位收件人都会收到一个链接，可在地图上标出收货位置。根据已有的联系方式，通过 Divoox App、电子邮件和短信送达。',
    ajuste: '包裹到达集散中心时自动请求位置',
    ajusteAyuda:
      '在舱单到货扫描包裹时，Divoox 会请收件人确认收货位置。大型快递公司也是在这个时点发起：包裹已经入境之后。',
    columnas: [
      '运单号 / Tracking',
      '收件人 / Recipient',
      '链接 / Link',
      '消息 / Message',
      'WhatsApp',
    ],
  },
};
const T = TEXTOS_UBICACION_LOTE;

type Enlace = {
  codigoSeguimiento: string;
  destinatario: string;
  url: string;
  mensaje: string;
  whatsapp: string | null;
};
export type FuenteUbicacion =
  { importacionId: string } | { loteId: string } | { manifiestoId: string };

export function BotonUbicacionLote({ ctx, fuente }: { ctx: Contexto; fuente: FuenteUbicacion }) {
  const t = enIdiomaFlex(T, ctx.idioma);
  const [enlaces, setEnlaces] = useState<Enlace[] | null>(null);
  const [avisados, setAvisados] = useState(0);
  const [andando, setAndando] = useState(false);
  const [error, setError] = useState('');
  if (!ctx.permisos.includes('envios.crear')) return null;
  async function pedirTodo() {
    setError('');
    setAndando(true);
    const juntos: Enlace[] = [];
    let a = 0;
    try {
      let despues: number | null = 0;
      while (despues !== null) {
        const r: {
          enlaces: Enlace[];
          avisados: number;
          siguiente: number | null;
        } = await crear(`${BASE_FLEX}/empresas/${ctx.empresa.id}/ubicacion-lote`, {
          ...fuente,
          despues,
        });
        juntos.push(...r.enlaces);
        a += r.avisados;
        setEnlaces([...juntos]);
        setAvisados(a);
        despues = r.siguiente;
      }
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setAndando(false);
    }
  }
  const csv = () =>
    `\uFEFF${[
      t.columnas.map(celdaCsv).join(','),
      ...(enlaces ?? []).map((e) =>
        [e.codigoSeguimiento, e.destinatario, e.url, e.mensaje, e.whatsapp ?? '']
          .map(celdaCsv)
          .join(','),
      ),
    ].join('\r\n')}\r\n`;
  return (
    <div className="flex-ubicacion-lote" data-testid="ubicacion-lote">
      <p className="pista">{t.ayuda}</p>
      <div className="flex-encabezado-botones">
        <button
          type="button"
          className="boton secundario"
          disabled={andando}
          onClick={() => void pedirTodo()}
        >
          {andando ? t.pidiendo(enlaces?.length ?? 0) : t.pedir}
        </button>
        {enlaces && enlaces.length > 0 && !andando && (
          <button
            type="button"
            className="boton secundario"
            onClick={() =>
              bajarTexto(
                csv(),
                `divoox-ubicacion-${new Date().toISOString().slice(0, 10)}.csv`,
                'text/csv;charset=utf-8',
              )
            }
          >
            {t.csv}
          </button>
        )}
      </div>
      {enlaces && !andando && !error && (
        <p className="texto-exito" role="status">
          {t.listo(enlaces.length, avisados)}
        </p>
      )}
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function AjusteUbicacion({ ctx }: { ctx: Contexto }) {
  const t = enIdiomaFlex(T, ctx.idioma);
  const [automatico, setAutomatico] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const ruta = `${BASE_FLEX}/empresas/${ctx.empresa.id}/ubicacion-lote/ajuste`;
  useEffect(() => {
    pedir<{ automatico: boolean }>('GET', ruta)
      .then((r) => setAutomatico(r.automatico))
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [ruta]);
  if (automatico === null && !error) return null;
  const puede = ctx.permisos.includes('empresa.editar');
  return (
    <div className="campo-casilla" data-testid="ajuste-ubicacion">
      <label>
        <input
          type="checkbox"
          checked={Boolean(automatico)}
          disabled={!puede}
          onChange={(e) => {
            const valor = e.target.checked;
            setAutomatico(valor);
            pedir<{ automatico: boolean }>('PUT', ruta, { automatico: valor })
              .then((r) => setAutomatico(r.automatico))
              .catch((x: unknown) => {
                setAutomatico(!valor);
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
