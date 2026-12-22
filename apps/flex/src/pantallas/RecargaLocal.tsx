/* eslint-disable security/detect-object-injection -- índices sobre los textos fijos de la pantalla */
import { Insignia } from '../../../panel/src/panel/diseno/Insignia';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  almacenNavegador,
  enIdiomaFlex,
  fechaHoraLocal,
  formatearMonto,
  idiomaBase,
  montoATexto,
  textoAMonto,
  useBorrador,
} from '@tumbite/compartido';
import { BotonCamara } from '../../../panel/src/panel/camara';
import { Campo } from '../../../panel/src/panel/CampoClave';
import { FotoIlegible, mensajeDeFoto, reducirFoto } from '../../../panel/src/panel/SubirFoto';
import { pedir } from '../../../panel/src/panel/api';
import { BASE_FLEX, type Contexto, mensajeDe } from './PanelEmpresa';
import { DATOS } from '../sitio';

/**
 * C-FLEX-RECARGA-LOCAL (Flex Fase 7). Venezuela y cualquier país sin Stripe. La empresa declara un
 * pago móvil, una transferencia, un Zelle o un pago en efectivo con su referencia y la foto del
 * comprobante; el equipo de Divoox lo revisa y lo acredita una sola vez. El navegador nunca
 * acredita nada.
 */
export const METODOS_LOCALES = ['pago_movil', 'transferencia', 'zelle', 'efectivo'] as const;

export const TEXTOS_RECARGA_LOCAL = {
  es: {
    titulo: 'Recargar con pago local',
    ayuda:
      'Paga por pago móvil, transferencia, Zelle o en efectivo y declara aquí el pago con su referencia y la foto del comprobante. Nuestro equipo lo revisa y suma el saldo a tu billetera.',
    noActivas: 'Las recargas con pago local todavía no están activas en tu país.',
    dondePagar: 'Dónde pagar',
    metodo: 'Método de pago',
    metodos: {
      pago_movil: 'Pago móvil',
      transferencia: 'Transferencia bancaria',
      zelle: 'Zelle',
      efectivo: 'Efectivo',
    } as Record<string, string>,
    monto: 'Monto pagado',
    referencia: 'Número de referencia',
    banco: 'Banco de origen (opcional)',
    fecha: 'Fecha del pago',
    comprobante: 'Foto del comprobante',
    subir: 'Subir desde archivos',
    fotoLista: 'Foto lista',
    declarar: 'Enviar para revisión',
    enviando: 'Enviando…',
    enviada: 'Recibimos tu recarga. Te avisamos cuando la revisemos.',
    limites: 'El monto va de {min} a {max}.',
    faltaFoto: 'Falta la foto del comprobante.',
    historial: 'Tus recargas con pago local',
    sin: 'Todavía no declaraste ninguna.',
    estados: {
      pendiente: 'En revisión',
      acreditada: 'Acreditada',
      rechazada: 'Rechazada',
    } as Record<string, string>,
    motivo: 'Motivo',
  },
  en: {
    titulo: 'Top up with a local payment',
    ayuda:
      'Pay by mobile payment, bank transfer, Zelle, or cash, then report the payment here with its reference number and a photo of the receipt. Our team reviews it and adds the balance to your wallet.',
    noActivas: 'Local-payment top-ups aren’t available in your country yet.',
    dondePagar: 'Where to pay',
    metodo: 'Payment method',
    metodos: {
      pago_movil: 'Mobile payment',
      transferencia: 'Bank transfer',
      zelle: 'Zelle',
      efectivo: 'Cash',
    } as Record<string, string>,
    monto: 'Amount paid',
    referencia: 'Reference number',
    banco: 'Sending bank (optional)',
    fecha: 'Payment date',
    comprobante: 'Receipt photo',
    subir: 'Upload from files',
    fotoLista: 'Photo ready',
    declarar: 'Send for review',
    enviando: 'Sending…',
    enviada: 'We got your top-up. We’ll let you know once it’s reviewed.',
    limites: 'The amount goes from {min} to {max}.',
    faltaFoto: 'The receipt photo is missing.',
    historial: 'Your local-payment top-ups',
    sin: 'You haven’t reported any yet.',
    estados: {
      pendiente: 'In review',
      acreditada: 'Credited',
      rechazada: 'Declined',
    } as Record<string, string>,
    motivo: 'Reason',
  },
  zh: {
    titulo: '本地支付充值',
    ayuda:
      '通过 Pago Móvil、银行转账、Zelle 或现金付款后，请在此登记付款信息，填写参考号并上传付款凭证照片。我们的团队审核后会将余额充入您的钱包。',
    noActivas: '您所在的国家/地区暂未开通本地支付充值。',
    dondePagar: '付款信息',
    metodo: '支付方式',
    metodos: {
      pago_movil: 'Pago Móvil（委内瑞拉移动支付）',
      transferencia: '银行转账',
      zelle: 'Zelle',
      efectivo: '现金',
    } as Record<string, string>,
    monto: '付款金额',
    referencia: '参考号',
    banco: '付款银行（选填）',
    fecha: '付款日期',
    comprobante: '付款凭证照片',
    subir: '从文件上传',
    fotoLista: '照片已就绪',
    declarar: '提交审核',
    enviando: '提交中…',
    enviada: '已收到您的充值申请，审核完成后我们会通知您。',
    limites: '金额范围为 {min} 至 {max}。',
    faltaFoto: '请上传付款凭证照片。',
    historial: '您的本地支付充值记录',
    sin: '暂无充值登记。',
    estados: {
      pendiente: '审核中',
      acreditada: '已入账',
      rechazada: '已拒绝',
    } as Record<string, string>,
    motivo: '原因',
  },
};

type Config = {
  activas: boolean;
  minimo: number;
  maximo: number;
  metodos: string[];
  instrucciones: string;
  moneda: string;
};
export type Fila = {
  id: string;
  monto: number;
  moneda: string;
  metodo: string;
  referencia: string;
  estado: string;
  motivo: string;
  creadoEn: string;
};

/** Sube la foto ya reducida (bytes crudos) y devuelve su id. */
export async function subirComprobante(empresaId: string, foto: Blob): Promise<string> {
  const res = await fetch(
    `${DATOS}${BASE_FLEX}/empresas/${empresaId}/billetera/recargas-locales/comprobante`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': foto.type || 'image/webp' },
      body: foto,
    },
  );
  const d = (await res.json().catch(() => ({}))) as { comprobanteId?: string; error?: string };
  if (!res.ok || !d.comprobanteId) throw new Error(d.error ?? `HTTP ${res.status}`);
  return d.comprobanteId;
}

export function RecargaLocal({ ctx }: { ctx: Contexto }) {
  const t = enIdiomaFlex(TEXTOS_RECARGA_LOCAL, ctx.idioma);
  const idioma = idiomaBase(ctx.idioma);
  const [cfg, setCfg] = useState<Config | null>(null);
  const [lista, setLista] = useState<Fila[]>([]);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [foto, setFoto] = useState<{ id: string; vista: string } | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [clave, setClave] = useState(() => crypto.randomUUID());
  const entrada = useRef<HTMLInputElement>(null);
  // La foto no va en el borrador (es un archivo); lo escrito sí, para no perderlo.
  const fb = useBorrador({
    formulario: `flex-recarga-local-${ctx.empresa.id}`,
    inicial: { metodo: '', monto: '', referencia: '', banco: '', fecha: '' },
    almacen: almacenNavegador,
  });
  const cargar = useCallback(() => {
    pedir<{ config: Config; recargas: Fila[] }>(
      'GET',
      `${BASE_FLEX}/empresas/${ctx.empresa.id}/billetera/recargas-locales`,
    )
      .then((r) => {
        setCfg(r.config);
        setLista(r.recargas);
      })
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [ctx.empresa.id]);
  useEffect(cargar, [cargar]);
  if (!cfg) return <p role={error ? 'alert' : 'status'}>{error || ctx.t.cargando}</p>;
  const m = (x: number) => formatearMonto(x, cfg.moneda, idioma);
  const puede = ctx.permisos.includes('finanzas.gestionar');

  async function recibir(archivo: File) {
    setError('');
    try {
      const reducida = await reducirFoto(archivo);
      const id = await subirComprobante(ctx.empresa.id, reducida);
      setFoto({ id, vista: URL.createObjectURL(reducida) });
    } catch (x) {
      // Una foto que el navegador no abre (HEIC) trae su aviso en palabras, no un error vacío.
      setError(
        x instanceof FotoIlegible
          ? mensajeDeFoto(x, ctx.idioma)
          : x instanceof Error
            ? x.message
            : String(x),
      );
    }
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setOk('');
    const monto = textoAMonto(fb.valores.monto, cfg!.moneda);
    if (!Number.isSafeInteger(monto) || monto < cfg!.minimo || monto > cfg!.maximo)
      return setError(t.limites.replace('{min}', m(cfg!.minimo)).replace('{max}', m(cfg!.maximo)));
    if (!foto) return setError(t.faltaFoto);
    setTrabajando(true);
    try {
      await pedir(
        'POST',
        `${BASE_FLEX}/empresas/${ctx.empresa.id}/billetera/recargas-locales`,
        {
          monto,
          metodo: fb.valores.metodo || cfg!.metodos[0],
          referencia: fb.valores.referencia.trim(),
          banco: fb.valores.banco.trim(),
          ...(fb.valores.fecha ? { fechaPago: fb.valores.fecha } : {}),
          comprobanteId: foto.id,
        },
        { cabeceras: { 'idempotency-key': clave } },
      );
      // Solo con la confirmación del servidor se limpia lo escrito.
      await fb.limpiar();
      setFoto(null);
      setClave(crypto.randomUUID());
      setOk(t.enviada);
      cargar();
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setTrabajando(false);
    }
  }

  return (
    <>
      <h2>{t.titulo}</h2>
      {!cfg.activas ? (
        <p className="pista">{t.noActivas}</p>
      ) : (
        <>
          <p className="pista">{t.ayuda}</p>
          {cfg.instrucciones ? (
            <div className="flex-tarjeta">
              <h3>{t.dondePagar}</h3>
              <p style={{ whiteSpace: 'pre-line' }}>{cfg.instrucciones}</p>
            </div>
          ) : null}
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
          {ok ? (
            <p className="exito" role="status">
              {ok}
            </p>
          ) : null}
          {puede ? (
            <form className="flex-form" noValidate onSubmit={(e) => void enviar(e)}>
              {fb.recuperado && (
                <p className="aviso-borrador">
                  {ctx.t.recuperado}{' '}
                  <button type="button" className="enlace" onClick={() => void fb.empezarDeNuevo()}>
                    {ctx.t.empezarDeNuevo}
                  </button>
                </p>
              )}
              <div className="campo">
                <label htmlFor="flex-local-metodo">{t.metodo}</label>
                <select
                  id="flex-local-metodo"
                  value={fb.valores.metodo || cfg.metodos[0]}
                  onChange={(e) => fb.cambiar('metodo', e.target.value)}
                >
                  {cfg.metodos.map((x) => (
                    <option key={x} value={x}>
                      {t.metodos[x] ?? x}
                    </option>
                  ))}
                </select>
              </div>
              <Campo
                casilla="monto"
                etiqueta={`${t.monto} (${cfg.moneda})`}
                valor={fb.valores.monto}
                cambiar={(v) => fb.cambiar('monto', v)}
                placeholder={montoATexto(cfg.minimo, cfg.moneda)}
              />
              <Campo
                etiqueta={t.referencia}
                valor={fb.valores.referencia}
                cambiar={(v) => fb.cambiar('referencia', v)}
                placeholder="00000000000"
              />
              <Campo
                etiqueta={t.banco}
                valor={fb.valores.banco}
                cambiar={(v) => fb.cambiar('banco', v)}
              />
              <div className="campo">
                <label htmlFor="flex-local-fecha">{t.fecha}</label>
                <input
                  id="flex-local-fecha"
                  type="date"
                  value={fb.valores.fecha}
                  onChange={(e) => fb.cambiar('fecha', e.target.value)}
                />
              </div>
              <div className="campo">
                <span>{t.comprobante}</span>
                {foto ? (
                  <p className="exito">
                    <img src={foto.vista} alt={t.comprobante} style={{ maxWidth: 160 }} />{' '}
                    {t.fotoLista}
                  </p>
                ) : null}
                <div className="fila-botones">
                  <input
                    ref={entrada}
                    type="file"
                    accept="image/*"
                    hidden
                    aria-label={t.subir}
                    onChange={(e) => {
                      const a = e.target.files?.[0];
                      e.target.value = '';
                      if (a) void recibir(a);
                    }}
                  />
                  <button
                    type="button"
                    className="boton secundario"
                    onClick={() => entrada.current?.click()}
                  >
                    {t.subir}
                  </button>
                  <BotonCamara
                    idioma={ctx.idioma}
                    alTomar={(a) => void recibir(a)}
                    alFallar={setError}
                  />
                </div>
              </div>
              <button type="submit" className="boton" disabled={trabajando}>
                {trabajando ? t.enviando : t.declarar}
              </button>
            </form>
          ) : null}
        </>
      )}
      <h3>{t.historial}</h3>
      {lista.length === 0 ? (
        <p className="pista">{t.sin}</p>
      ) : (
        <ul className="super-lista">
          {lista.map((r) => (
            <li key={r.id}>
              <strong>{m(r.monto)}</strong> · {t.metodos[r.metodo] ?? r.metodo} · {r.referencia} ·{' '}
              <Insignia estado={r.estado}>{t.estados[r.estado] ?? r.estado}</Insignia> ·{' '}
              {fechaHoraLocal(r.creadoEn, ctx.idioma)}
              {r.motivo ? ` · ${t.motivo}: ${r.motivo}` : ''}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
