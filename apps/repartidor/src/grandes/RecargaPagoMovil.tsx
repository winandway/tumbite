import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  type Api,
  BANCOS_VENEZUELA,
  ErrorApi,
  type Idioma,
  enIdioma,
  equivalenteLocal,
} from '@tumbite/compartido';
import { Boton, C, Campo, Text, fotoConOrigen } from '@tumbite/movil';
import { CAMARA, deArchivos } from '../viajes/AltaPasajeros';

/**
 * C-RECARGA-PAGO-MOVIL (13 dic 2026, Richard) — Venezuela. Debajo del pago móvil de su Gerente, el
 * conductor toca «Ya pagué»: el monto en dólares de saldo, si pagó en bolívares o en dólares (en
 * bolívares ve el monto exacto a la tasa BCV del día), la referencia, el banco desde donde pagó y la
 * captura (Tomar foto o galería). Ve el estado de cada solicitud y corrige la que no se encontró.
 * La misma pantalla está en la web (divoox.com/panel/top-up).
 */
type Estado = {
  disponible: boolean;
  motivo:
    null | 'servicio_apagado' | 'sin_responsable' | 'sin_pago_movil' | 'sin_saldo' | 'sin_zona';
  receptor: {
    nombre: string;
    pagoMovil: {
      banco: string;
      bancoNombre: string;
      telefono: string | null;
      documento: string | null;
    };
  } | null;
  tasa: { tasa: number; fecha: string } | null;
  minimo: number;
  maximo: number;
  recargas: {
    id: string;
    monto: number;
    pagadoEn: 'USD' | 'VES';
    bs: number | null;
    referencia: string;
    estado: 'pendiente' | 'aprobada' | 'rechazada';
    motivo: string | null;
  }[];
};

export const TEXTOS_RECARGA_PM = {
  es: {
    yaPague: 'Ya pagué',
    yaPagueAyuda: 'Cuando le pagues por pago móvil, avísale aquí con la captura.',
    pagaA: (n: string) => `Las recargas las confirma ${n}. Págale a este pago móvil:`,
    monto: 'Saldo que recargas (dólares)',
    limites: (min: string, max: string) => `Desde ${min} hasta ${max}.`,
    bajoMinimo: (m: string) => `La recarga mínima en tu ciudad es de ${m}.`,
    sobreMaximo: (m: string) => `Lo más que puedes recargar ahora es ${m}.`,
    moneda: '¿En qué moneda pagaste?',
    enBolivares: 'Bolívares',
    enDolares: 'Dólares',
    pagaBs: (bs: string, tasa: string) => `Paga exactamente ${bs} (tasa BCV de hoy: ${tasa}).`,
    sinTasa: 'Todavía no hay tasa BCV de hoy. Paga en dólares o espera unos minutos.',
    referencia: 'Referencia del pago',
    bancoOrigen: 'Banco desde donde pagaste',
    captura: 'Captura del pago',
    tomarFoto: 'Tomar foto',
    galeria: 'Elegir de la galería',
    capturaLista: 'Captura lista',
    faltaCaptura: 'Adjunta la captura del pago.',
    permiso: 'Permite la cámara o la galería para adjuntar la captura.',
    enviar: 'Enviar a mi Gerente',
    cancelar: 'Cancelar',
    enviado: 'Enviado a tu Gerente. Te avisamos cuando lo confirme.',
    mis: 'Mis recargas',
    estado: {
      pendiente: 'Enviado a tu Gerente',
      aprobada: 'Aprobado, ya tienes tu saldo',
      rechazada: 'No se encontró el pago',
    },
    corregir: 'Corregir y enviar de nuevo',
    noDisponible: {
      servicio_apagado: 'La recarga con tu Gerente todavía no está encendida en tu ciudad.',
      sin_responsable: 'Tu ciudad todavía no tiene quién confirme recargas. Escribe a soporte.',
      sin_pago_movil: 'Tu Gerente todavía no cargó su pago móvil. Escríbele por WhatsApp.',
      sin_saldo:
        'Tu Gerente no tiene saldo para vender en este momento. No le pagues todavía: ya le avisamos.',
      sin_zona: 'Tu cuenta todavía no tiene ciudad. Escribe a soporte.',
    },
  },
  en: {
    yaPague: 'I paid',
    yaPagueAyuda: 'Once you pay by mobile payment, let them know here with the screenshot.',
    pagaA: (n: string) => `${n} confirms top-ups. Pay to this mobile payment:`,
    monto: 'Balance to top up (dollars)',
    limites: (min: string, max: string) => `From ${min} up to ${max}.`,
    bajoMinimo: (m: string) => `The minimum top-up in your city is ${m}.`,
    sobreMaximo: (m: string) => `The most you can top up right now is ${m}.`,
    moneda: 'Which currency did you pay in?',
    enBolivares: 'Bolívares',
    enDolares: 'Dollars',
    pagaBs: (bs: string, tasa: string) => `Pay exactly ${bs} (today’s BCV rate: ${tasa}).`,
    sinTasa: 'Today’s BCV rate is not in yet. Pay in dollars or wait a few minutes.',
    referencia: 'Payment reference',
    bancoOrigen: 'Bank you paid from',
    captura: 'Payment screenshot',
    tomarFoto: 'Take photo',
    galeria: 'Choose from gallery',
    capturaLista: 'Screenshot ready',
    faltaCaptura: 'Attach the payment screenshot.',
    permiso: 'Allow the camera or the gallery to attach the screenshot.',
    enviar: 'Send to my Manager',
    cancelar: 'Cancel',
    enviado: 'Sent to your Manager. We will let you know when they confirm it.',
    mis: 'My top-ups',
    estado: {
      pendiente: 'Sent to your Manager',
      aprobada: 'Approved, you have your balance',
      rechazada: 'Payment not found',
    },
    corregir: 'Fix it and send again',
    noDisponible: {
      servicio_apagado: 'Top-ups with your Manager are not on in your city yet.',
      sin_responsable: 'Your city has no one to confirm top-ups yet. Write to support.',
      sin_pago_movil:
        'Your Manager has not added their mobile payment yet. Message them on WhatsApp.',
      sin_saldo:
        'Your Manager has no balance to sell right now. Do not pay yet: we already let them know.',
      sin_zona: 'Your account has no city yet. Write to support.',
    },
  },
};

const tarjeta = {
  borderWidth: 1,
  borderColor: '#E3E5E8',
  borderRadius: 16,
  padding: 16,
  gap: 10,
  backgroundColor: '#fff',
} as const;

const usd = (c: number, idioma: Idioma) =>
  `$${(c / 100).toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const bsTexto = (c: number, idioma: Idioma) =>
  `Bs ${(c / 100).toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Opcion({
  texto,
  elegida,
  alTocar,
  testID,
}: {
  texto: string;
  elegida: boolean;
  alTocar: () => void;
  testID: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="radio"
      accessibilityState={{ selected: elegida }}
      testID={testID}
      style={{
        minHeight: 44,
        borderRadius: 12,
        borderWidth: elegida ? 2 : 1,
        borderColor: elegida ? C.secundario : '#C9CDD2',
        paddingHorizontal: 14,
        justifyContent: 'center',
        flexGrow: 1,
      }}
    >
      <Text style={{ color: C.secundario, fontWeight: elegida ? '800' : '500' }}>{texto}</Text>
    </Pressable>
  );
}

export function RecargaPagoMovil({ api, idioma }: { api: Api; idioma: Idioma }) {
  const t = enIdioma(TEXTOS_RECARGA_PM, idioma);
  const [estado, setEstado] = useState<Estado | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [monto, setMonto] = useState('');
  const [pagadoEn, setPagadoEn] = useState<'VES' | 'USD'>('VES');
  const [referencia, setReferencia] = useState('');
  const [banco, setBanco] = useState('');
  const [verBancos, setVerBancos] = useState(false);
  const [captura, setCaptura] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const cargar = useCallback(() => {
    api
      .pedir<Estado>('GET', '/datos/repartidor/recargas-pago-movil')
      .then(setEstado)
      // Sin señal no dibuja nada: el pago móvil de su Gerente sigue a la vista.
      .catch(() => undefined);
  }, [api]);
  useEffect(cargar, [cargar]);
  if (!estado) return null;

  const centavos = Math.round(Number(monto.replace(',', '.')) * 100);
  const enRango =
    Number.isSafeInteger(centavos) && centavos >= estado.minimo && centavos <= estado.maximo;
  const motivoMonto =
    !monto.trim() || enRango
      ? ''
      : !Number.isSafeInteger(centavos) || centavos < estado.minimo
        ? t.bajoMinimo(usd(estado.minimo, idioma))
        : t.sobreMaximo(usd(estado.maximo, idioma));
  const faltaTasa = pagadoEn === 'VES' && !estado.tasa;
  const bs =
    enRango && pagadoEn === 'VES' && estado.tasa
      ? equivalenteLocal(centavos, estado.tasa.tasa)
      : null;
  const listo =
    enRango &&
    !faltaTasa &&
    referencia.replace(/[^A-Za-z0-9]/g, '').length >= 4 &&
    Boolean(banco) &&
    Boolean(captura);

  async function adjuntar(desde: 'camara' | 'galeria') {
    setError('');
    // C-CAMARA-EN-TODA-SUBIDA: la pieza única (cámara o archivos, JPEG compatible en el iPhone).
    const foto = await fotoConOrigen(
      idioma,
      CAMARA,
      deArchivos,
      desde === 'camara' ? 'camara' : 'archivos',
    ).catch(() => {
      setError(t.permiso);
      return null;
    });
    if (!foto) return;
    setSubiendo(true);
    try {
      const blob = await (await fetch(foto.uri)).blob();
      const s = await api.subirFotoCon<{ captura: string }>(
        blob,
        '/datos/repartidor/recargas-pago-movil/captura',
        {},
      );
      setCaptura(s.captura);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setSubiendo(false);
    }
  }
  async function enviar() {
    if (!listo || enviando) return;
    setError('');
    setEnviando(true);
    try {
      await api.pedir('POST', '/datos/repartidor/recargas-pago-movil', {
        monto: centavos,
        pagadoEn,
        tasaVista: pagadoEn === 'VES' ? (estado?.tasa?.tasa ?? null) : null,
        referencia,
        bancoOrigen: banco,
        captura,
      });
      setMonto('');
      setReferencia('');
      setBanco('');
      setCaptura('');
      setAbierto(false);
      setOk(t.enviado);
      cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setEnviando(false);
    }
  }

  const lista = estado.recargas.length ? (
    <View style={tarjeta} testID="recarga-pm-mis">
      <Text style={{ fontWeight: '800', color: C.secundario }}>{t.mis}</Text>
      {estado.recargas.map((r) => (
        <View key={r.id} style={{ gap: 4 }}>
          <Text style={{ color: C.secundario }}>
            {usd(r.monto, idioma)}
            {r.pagadoEn === 'VES' && r.bs != null ? ` · ${bsTexto(r.bs, idioma)}` : ''} ·{' '}
            {r.referencia}
          </Text>
          <Text
            style={{
              color:
                r.estado === 'aprobada'
                  ? C.exito
                  : r.estado === 'rechazada'
                    ? C.primario
                    : '#666B73',
              fontWeight: '700',
            }}
          >
            {t.estado[r.estado]}
            {r.estado === 'rechazada' && r.motivo ? `: ${r.motivo}` : ''}
          </Text>
          {r.estado === 'rechazada' && estado.disponible ? (
            <Boton
              texto={t.corregir}
              secundario
              alTocar={() => {
                setMonto(String(r.monto / 100));
                setPagadoEn(r.pagadoEn);
                setOk('');
                setAbierto(true);
              }}
              testID={`recarga-pm-corregir-${r.id}`}
            />
          ) : null}
        </View>
      ))}
    </View>
  ) : null;

  if (!estado.disponible)
    return (
      <View style={{ gap: 12 }}>
        <View style={tarjeta} testID="recarga-pm-no-disponible">
          <Text style={{ color: C.secundario }}>
            {estado.motivo ? t.noDisponible[estado.motivo] : ''}
          </Text>
        </View>
        {lista}
      </View>
    );

  return (
    <View style={{ gap: 12 }} testID="recarga-pm">
      {ok ? (
        <Text style={{ color: C.exito, fontWeight: '700' }} accessibilityLiveRegion="polite">
          {ok}
        </Text>
      ) : null}
      {!abierto ? (
        <View style={tarjeta}>
          {estado.receptor ? (
            <View style={{ gap: 2 }} testID="recarga-pm-receptor">
              <Text style={{ color: C.secundario, fontWeight: '700' }}>
                {t.pagaA(estado.receptor.nombre)}
              </Text>
              <Text style={{ color: C.secundario }}>
                {[
                  `${estado.receptor.pagoMovil.bancoNombre} (${estado.receptor.pagoMovil.banco})`,
                  estado.receptor.pagoMovil.telefono,
                  estado.receptor.pagoMovil.documento,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          ) : null}
          <Text style={{ color: '#666B73' }}>{t.yaPagueAyuda}</Text>
          <Boton
            texto={t.yaPague}
            exito
            alTocar={() => {
              setOk('');
              setAbierto(true);
            }}
            testID="recarga-pm-ya-pague"
          />
        </View>
      ) : (
        <View style={tarjeta} testID="recarga-pm-form">
          <Campo
            etiqueta={t.monto}
            value={monto}
            onChangeText={(x) => setMonto(x.replace(/[^\d.,]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="0.00"
            error={motivoMonto || undefined}
            testID="recarga-pm-monto"
          />
          <Text style={{ color: '#666B73' }}>
            {t.limites(usd(estado.minimo, idioma), usd(estado.maximo, idioma))}
          </Text>
          <Text style={{ fontWeight: '700', color: C.secundario }}>{t.moneda}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Opcion
              texto={t.enBolivares}
              elegida={pagadoEn === 'VES'}
              alTocar={() => setPagadoEn('VES')}
              testID="recarga-pm-ves"
            />
            <Opcion
              texto={t.enDolares}
              elegida={pagadoEn === 'USD'}
              alTocar={() => setPagadoEn('USD')}
              testID="recarga-pm-usd"
            />
          </View>
          {pagadoEn === 'VES' ? (
            <Text style={{ color: C.secundario, fontWeight: '700' }} testID="recarga-pm-bs">
              {faltaTasa
                ? t.sinTasa
                : bs !== null && estado.tasa
                  ? t.pagaBs(
                      bsTexto(bs, idioma),
                      estado.tasa.tasa.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE'),
                    )
                  : ''}
            </Text>
          ) : null}
          <Campo
            etiqueta={t.referencia}
            value={referencia}
            onChangeText={setReferencia}
            autoCapitalize="characters"
            autoCorrect={false}
            testID="recarga-pm-referencia"
          />
          <Text style={{ fontWeight: '700', color: C.secundario }}>{t.bancoOrigen}</Text>
          <Pressable
            onPress={() => setVerBancos(!verBancos)}
            accessibilityRole="button"
            testID="recarga-pm-banco"
            style={{
              minHeight: 44,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: '#C9CDD2',
              paddingHorizontal: 14,
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: C.secundario }}>
              {BANCOS_VENEZUELA.find((x) => x.codigo === banco)?.nombre ?? t.bancoOrigen}
            </Text>
          </Pressable>
          {verBancos ? (
            <View style={{ gap: 4 }}>
              {BANCOS_VENEZUELA.map((x) => (
                <Pressable
                  key={x.codigo}
                  onPress={() => {
                    setBanco(x.codigo);
                    setVerBancos(false);
                  }}
                  accessibilityRole="button"
                  style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 8 }}
                >
                  <Text style={{ color: C.secundario }}>
                    {x.codigo} · {x.nombre}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <Text style={{ fontWeight: '700', color: C.secundario }}>{t.captura}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Boton
                texto={t.tomarFoto}
                secundario
                icono="camera-outline"
                alTocar={() => void adjuntar('camara')}
                testID="recarga-pm-foto"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Boton
                texto={t.galeria}
                secundario
                icono="images-outline"
                alTocar={() => void adjuntar('galeria')}
                testID="recarga-pm-galeria"
              />
            </View>
          </View>
          <Text style={{ color: captura ? C.exito : '#666B73' }}>
            {subiendo ? '…' : captura ? t.capturaLista : t.faltaCaptura}
          </Text>
          {error ? (
            <Text style={{ color: C.primario }} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Boton
            texto={t.enviar}
            exito
            cargando={enviando || subiendo}
            alTocar={() => void enviar()}
            testID="recarga-pm-enviar"
          />
          <Boton
            texto={t.cancelar}
            secundario
            alTocar={() => setAbierto(false)}
            testID="recarga-pm-cancelar"
          />
        </View>
      )}
      {lista}
    </View>
  );
}
