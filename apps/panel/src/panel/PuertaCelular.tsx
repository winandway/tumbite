import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  type IdiomaFlex,
  ErrorApi,
  almacenNavegador,
  datosPais,
  enIdiomaFlex,
  soloNumerosTelefono,
  useBorrador,
} from '@tumbite/compartido';
import { SesionArmazon } from './armazon/Armazon';
import { pedir } from './api';
import { PaisTelefono } from './PaisTelefono';
import { Campo } from './CampoClave';

/**
 * C-CODIGO-LLEGA (6 dic 2026, Richard por Gerencia) — todos los países. En la web, la misma pantalla de
 * confirmar el celular que tienen las apps (C-TELEFONO-AL-REGISTRARSE): mandar el código, escribirlo,
 * «Verificar por WhatsApp», «Enviármelo por SMS» y cambiar el número (con su país y su casilla de
 * celular). Lo dice el servidor con `GET /datos/cuentas/telefono`:
 * - `obligatorio`: no se pasa de esta pantalla hasta confirmar (no se afloja ninguna puerta).
 * - `sugerido`: una tarjeta arriba del panel, que se puede cerrar.
 * Si el servidor no responde, no se bloquea a nadie (el servidor frena lo que haga falta).
 * El número nuevo se guarda en borrador; el código nunca (es de un solo uso).
 */
const T = {
  es: {
    titulo: 'Confirma tu celular',
    // C-COMERCIO-CONTACTOS: por qué el comercio lo confirma, en una línea.
    paraComercio: 'Por este WhatsApp te avisamos al instante de cada pedido nuevo de tu negocio.',
    enviamos: 'Te mandamos un código de 6 números por SMS al número que termina en',
    enviamosWa: 'Te enviamos un código de 6 números por WhatsApp al número que termina en',
    fin: '.',
    escribe: 'Escribe tu número de celular. Te mandamos un código para confirmarlo.',
    codigo: 'Código de 6 números',
    confirmar: 'Confirmar',
    confirmando: 'Confirmando…',
    mandar: 'Mandarme el código',
    otro: 'Mandar otro código',
    otroEn: (s: number) => `Puedes pedir otro en ${s} s`,
    porSms: 'Enviármelo por SMS',
    porSmsEn: (s: number) => `Puedes pedirlo por SMS en ${s} s`,
    enviando: 'Mandando el código…',
    porWhatsapp: 'Verificar por WhatsApp',
    porWhatsappAyuda:
      'Se abre WhatsApp con tu código ya escrito. Envía el mensaje tal cual, desde este mismo número, y vuelve aquí.',
    porWhatsappEsperando: 'Esperando tu mensaje de WhatsApp… Esta pantalla avanza sola.',
    cambiar: '¿Número equivocado? Cámbialo',
    numero: 'Número de celular',
    guardar: 'Guardar y mandar el código',
    cancelar: 'Cancelar',
    listo: 'Tu celular quedó confirmado.',
    seguir: 'Continuar',
    tarjeta: 'Confirma tu celular para proteger tu cuenta.',
    tarjetaBoton: 'Confirmar ahora',
    ahoraNo: 'Ahora no',
    noLlega:
      '¿No te llega? Revisa que el número esté bien y prueba «Verificar por WhatsApp». Si sigue sin llegar, escribe a Soporte.',
  },
  en: {
    titulo: 'Confirm your cell phone',
    paraComercio: 'We use this WhatsApp number to alert you instantly about every new order.',
    enviamos: 'We texted a 6-digit code to the number ending in',
    enviamosWa: 'We sent a 6-digit code on WhatsApp to the number ending in',
    fin: '.',
    escribe: 'Enter your cell phone number. We’ll send you a code to confirm it.',
    codigo: '6-digit code',
    confirmar: 'Confirm',
    confirmando: 'Confirming…',
    mandar: 'Send me the code',
    otro: 'Send another code',
    otroEn: (s: number) => `You can request another in ${s}s`,
    porSms: 'Text it to me instead',
    porSmsEn: (s: number) => `You can get it by text in ${s}s`,
    enviando: 'Sending the code…',
    porWhatsapp: 'Verify with WhatsApp',
    porWhatsappAyuda:
      'WhatsApp opens with your code already typed. Send the message as is, from this same number, and come back here.',
    porWhatsappEsperando: 'Waiting for your WhatsApp message… This screen moves on by itself.',
    cambiar: 'Wrong number? Change it',
    numero: 'Cell phone number',
    guardar: 'Save and send the code',
    cancelar: 'Cancel',
    listo: 'Your cell phone is confirmed.',
    seguir: 'Continue',
    tarjeta: 'Confirm your cell phone to protect your account.',
    tarjetaBoton: 'Confirm now',
    ahoraNo: 'Not now',
    noLlega:
      'Not getting it? Check your number and try “Verify with WhatsApp”. If it still doesn’t arrive, contact Support.',
  },
  // C-FLEX-IDIOMA-CHINO: la puerta del celular del panel de empresas de Divoox Flex.
  zh: {
    titulo: '验证手机号码',
    paraComercio: '我们会通过此 WhatsApp 号码即时通知您每一笔新订单。',
    enviamos: '6 位验证码已通过短信发送至尾号',
    enviamosWa: '6 位验证码已通过 WhatsApp 发送至尾号',
    fin: ' 的手机。',
    escribe: '请输入手机号码，我们将发送验证码进行确认。',
    codigo: '6 位验证码',
    confirmar: '确认',
    confirmando: '确认中…',
    mandar: '发送验证码',
    otro: '重新发送验证码',
    otroEn: (s: number) => `${s} 秒后可重新获取`,
    porSms: '改为短信接收',
    porSmsEn: (s: number) => `${s} 秒后可通过短信获取`,
    enviando: '正在发送验证码…',
    porWhatsapp: '通过 WhatsApp 验证',
    porWhatsappAyuda:
      '系统将打开 WhatsApp 并自动填好验证码。请使用本手机号原样发送该消息，然后返回此页面。',
    porWhatsappEsperando: '正在等待您的 WhatsApp 消息… 收到后页面将自动继续。',
    cambiar: '号码有误？点此修改',
    numero: '手机号码',
    guardar: '保存并发送验证码',
    cancelar: '取消',
    listo: '您的手机号码已验证。',
    seguir: '继续',
    tarjeta: '验证手机号码，保护您的账户安全。',
    tarjetaBoton: '立即验证',
    ahoraNo: '暂不',
    noLlega:
      '没有收到？请检查号码是否正确，并尝试“通过 WhatsApp 验证”。如仍未收到，请联系客服支持。',
  },
};

export type PuertaCelularDatos = {
  motivo: 'registro' | 'vuelta' | 'sugerido';
  ultimos: string | null;
  obligatorio: boolean;
  pais?: string | null;
  vigente?: boolean;
  proximoEnSegundos?: number;
  canal?: 'whatsapp' | 'sms' | null;
  smsDisponible?: boolean;
  whatsappVerificar?: boolean;
};

type Paso = 'leyendo' | 'libre' | 'puerta' | 'tarjeta' | 'listo';

const pasoDe = (p: PuertaCelularDatos | null): Paso =>
  !p ? 'libre' : p.obligatorio ? 'puerta' : 'tarjeta';

export function PuertaCelular({
  activa,
  idioma,
  children,
}: {
  /** Solo para cuentas de clientes, conductores y negocios (nunca el equipo). */
  activa: boolean;
  idioma: IdiomaFlex;
  children: ReactNode;
}) {
  const t = enIdiomaFlex(T, idioma);
  const [paso, setPaso] = useState<Paso>(activa ? 'leyendo' : 'libre');
  const [puerta, setPuerta] = useState<PuertaCelularDatos | null>(null);
  const [abierta, setAbierta] = useState(false);

  useEffect(() => {
    if (!activa) return;
    let vivo = true;
    pedir<{ puerta: PuertaCelularDatos | null }>('GET', '/datos/cuentas/telefono')
      .then((r) => {
        if (!vivo) return;
        setPuerta(r.puerta);
        setPaso(pasoDe(r.puerta));
      })
      .catch((e: unknown) => {
        console.warn('celular de la cuenta: no se pudo leer', e);
        if (vivo) setPaso('libre');
      });
    return () => {
      vivo = false;
    };
  }, [activa]);

  if (paso === 'leyendo') return null;
  if (paso === 'listo')
    return (
      <section className="super puerta-celular" data-testid="celular-confirmado">
        <div className="tarjeta-form">
          <h1>{t.listo}</h1>
          <button
            type="button"
            className="boton"
            data-testid="celular-continuar"
            onClick={() => setPaso('libre')}
          >
            {t.seguir}
          </button>
        </div>
      </section>
    );
  if (puerta && (paso === 'puerta' || abierta))
    return (
      <ConfirmarCelular
        puerta={puerta}
        idioma={idioma}
        alConfirmar={() => {
          setAbierta(false);
          setPuerta(null);
          setPaso('listo');
        }}
        alAhoraNo={
          puerta.obligatorio
            ? undefined
            : () => {
                setAbierta(false);
                setPaso('libre');
              }
        }
      />
    );
  return (
    <>
      {paso === 'tarjeta' ? (
        <div className="aviso tarjeta-celular" data-testid="tarjeta-celular" role="status">
          <span>{t.tarjeta}</span>{' '}
          <button type="button" className="boton chico" onClick={() => setAbierta(true)}>
            {t.tarjetaBoton}
          </button>{' '}
          <button type="button" className="boton terciario chico" onClick={() => setPaso('libre')}>
            {t.ahoraNo}
          </button>
        </div>
      ) : null}
      {children}
    </>
  );
}

function ConfirmarCelular({
  puerta,
  idioma,
  alConfirmar,
  alAhoraNo,
}: {
  puerta: PuertaCelularDatos;
  idioma: IdiomaFlex;
  alConfirmar: () => void;
  alAhoraNo?: () => void;
}) {
  const t = enIdiomaFlex(T, idioma);
  const sesionArmazon = useContext(SesionArmazon);
  const cuenta = sesionArmazon.usuario?.id ?? 'sin-sesion';
  const esComercio = sesionArmazon.usuario?.rol === 'restaurante';
  const [ultimos, setUltimos] = useState(puerta.ultimos);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState<'' | 'enviar' | 'confirmar' | 'cambiar' | 'whatsapp'>('');
  const [enviado, setEnviado] = useState(puerta.vigente === true);
  const [espera, setEspera] = useState(Math.max(0, puerta.proximoEnSegundos ?? 0));
  const [canal, setCanal] = useState(puerta.canal ?? null);
  const [smsDisponible, setSmsDisponible] = useState(puerta.smsDisponible === true);
  const [cambiando, setCambiando] = useState(!puerta.ultimos);
  const [waEsperando, setWaEsperando] = useState(false);
  // NINGÚN FORMULARIO PIERDE LO ESCRITO: el número nuevo y su país se guardan solos; el código no.
  const b = useBorrador({
    formulario: 'puerta-celular-web',
    cuenta,
    inicial: { telefono: '', paisTelefono: '' },
    almacen: almacenNavegador,
  });
  const pais = b.valores.paisTelefono || puerta.pais || '';

  useEffect(() => {
    if (espera <= 0) return;
    const r = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(r);
  }, [espera]);

  // C-CODIGO-LLEGA: tras «Verificar por WhatsApp» se mira cada 5 segundos; cuando el servidor ya no
  // tiene puerta, la persona entra sola.
  const alConfirmarRef = useRef(alConfirmar);
  useEffect(() => {
    alConfirmarRef.current = alConfirmar;
  }, [alConfirmar]);
  useEffect(() => {
    if (!waEsperando) return;
    const reloj = setInterval(() => {
      pedir<{ puerta: PuertaCelularDatos | null }>('GET', '/datos/cuentas/telefono')
        .then((r) => {
          if (r.puerta === null) {
            setWaEsperando(false);
            alConfirmarRef.current();
          }
        })
        .catch(() => {
          // Sin red se vuelve a mirar en la próxima vuelta.
        });
    }, 5000);
    return () => clearInterval(reloj);
  }, [waEsperando]);

  async function enviar(porSms = false) {
    setError('');
    setOcupado('enviar');
    try {
      const r = await pedir<{
        ultimos: string;
        proximoEnSegundos: number;
        canal: 'whatsapp' | 'sms';
        smsDisponible: boolean;
      }>('POST', '/datos/cuentas/telefono/codigo', porSms ? { canal: 'sms' } : {});
      setUltimos(r.ultimos);
      setCanal(r.canal);
      setSmsDisponible(r.smsDisponible);
      setEnviado(true);
      setCodigo('');
      setEspera(Math.max(0, r.proximoEnSegundos));
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
      const s = /(\d+)/.exec(x instanceof Error ? x.message : '');
      if (x instanceof ErrorApi && x.estado === 429) {
        setEnviado(true);
        if (s) setEspera(Number(s[1]));
      }
    } finally {
      setOcupado('');
    }
  }

  // Como en las apps: si es obligatorio y no hay un código vigente, el primero sale solo al abrir.
  const primero = useRef(false);
  useEffect(() => {
    if (primero.current || !puerta.obligatorio || !puerta.ultimos || puerta.vigente) return;
    primero.current = true;
    void enviar();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir la pantalla
  }, []);

  async function confirmar(valor = codigo) {
    if (valor.length !== 6 || ocupado) return;
    setError('');
    setOcupado('confirmar');
    try {
      await pedir('POST', '/datos/cuentas/telefono/verificar', { codigo: valor });
      alConfirmar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
      setCodigo('');
    } finally {
      setOcupado('');
    }
  }

  async function porWhatsapp() {
    if (ocupado) return;
    setError('');
    setOcupado('whatsapp');
    try {
      const r = await pedir<{ enlace: string }>('POST', '/datos/cuentas/telefono/whatsapp', {});
      setWaEsperando(true);
      window.open(r.enlace, '_blank', 'noopener');
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado('');
    }
  }

  async function cambiar() {
    setError('');
    setOcupado('cambiar');
    try {
      const r = await pedir<{ puerta: PuertaCelularDatos | null }>(
        'PUT',
        '/datos/cuentas/telefono',
        {
          telefono: b.valores.telefono.trim(),
          ...(pais ? { paisTelefono: pais } : {}),
        },
      );
      await b.limpiar();
      setCambiando(false);
      if (!r.puerta) {
        alConfirmar();
        return;
      }
      setUltimos(r.puerta.ultimos);
      setOcupado('');
      await enviar();
    } catch (x) {
      // Si falla, lo escrito se queda en pantalla para reintentar.
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado('');
    }
  }

  return (
    <section className="super puerta-celular" data-testid="puerta-celular">
      <form
        className="tarjeta-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (cambiando) void cambiar();
          else void confirmar();
        }}
      >
        <h1>{t.titulo}</h1>
        {esComercio ? <p data-testid="celular-para-comercio">{t.paraComercio}</p> : null}
        {!cambiando && ultimos ? (
          <>
            <p className="pista">
              {!enviado
                ? ocupado === 'enviar'
                  ? t.enviando
                  : `${t.escribe}`
                : `${canal === 'whatsapp' ? t.enviamosWa : t.enviamos} ${ultimos}${t.fin}`}
            </p>
            {enviado ? (
              <label className="campo">
                <span>{t.codigo}</span>
                <input
                  data-testid="codigo-celular"
                  value={codigo}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  onChange={(e) => {
                    const limpio = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setCodigo(limpio);
                    if (limpio.length === 6) void confirmar(limpio);
                  }}
                />
              </label>
            ) : null}
          </>
        ) : (
          <p className="pista">{t.escribe}</p>
        )}
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
        {!cambiando && ultimos ? (
          <>
            {enviado ? (
              <button type="submit" className="boton" disabled={ocupado === 'confirmar'}>
                {ocupado === 'confirmar' ? t.confirmando : t.confirmar}
              </button>
            ) : (
              <button
                type="button"
                className="boton"
                data-testid="celular-mandar"
                disabled={ocupado === 'enviar'}
                onClick={() => void enviar()}
              >
                {ocupado === 'enviar' ? t.enviando : t.mandar}
              </button>
            )}
            {puerta.whatsappVerificar ? (
              <>
                <button
                  type="button"
                  className="boton secundario"
                  data-testid="verificar-por-whatsapp"
                  disabled={ocupado === 'whatsapp'}
                  onClick={() => void porWhatsapp()}
                >
                  {t.porWhatsapp}
                </button>
                <p className="pista" data-testid="verificar-por-whatsapp-ayuda">
                  {waEsperando ? t.porWhatsappEsperando : t.porWhatsappAyuda}
                </p>
              </>
            ) : null}
            {enviado && canal === 'whatsapp' && smsDisponible ? (
              <button
                type="button"
                className="boton secundario"
                data-testid="codigo-por-sms"
                disabled={espera > 0 || ocupado === 'enviar'}
                onClick={() => void enviar(true)}
              >
                {espera > 0 ? t.porSmsEn(espera) : t.porSms}
              </button>
            ) : enviado ? (
              <button
                type="button"
                className="boton secundario"
                disabled={espera > 0 || ocupado === 'enviar'}
                onClick={() => void enviar()}
              >
                {espera > 0 ? t.otroEn(espera) : t.otro}
              </button>
            ) : null}
            <button type="button" className="boton terciario" onClick={() => setCambiando(true)}>
              {t.cambiar}
            </button>
          </>
        ) : (
          <>
            <PaisTelefono
              pais={pais}
              alCambiar={(x) => b.cambiar('paisTelefono', x)}
              idioma={idioma}
            />
            <Campo
              etiqueta={t.numero}
              tipo="tel"
              valor={b.valores.telefono}
              cambiar={(x) => b.cambiar('telefono', soloNumerosTelefono(x))}
              casilla="celular"
              idioma={idioma}
              pais={pais || null}
              placeholder={datosPais(pais)?.ejemploCelular ?? t.numero}
            />
            <button
              type="submit"
              className="boton"
              data-testid="celular-guardar"
              disabled={ocupado === 'cambiar'}
            >
              {t.guardar}
            </button>
            {ultimos ? (
              <button
                type="button"
                className="boton secundario"
                onClick={() => setCambiando(false)}
              >
                {t.cancelar}
              </button>
            ) : null}
          </>
        )}
        <p className="pista">{t.noLlega}</p>
        {alAhoraNo ? (
          <button type="button" className="boton terciario" onClick={alAhoraNo}>
            {t.ahoraNo}
          </button>
        ) : null}
      </form>
    </section>
  );
}
