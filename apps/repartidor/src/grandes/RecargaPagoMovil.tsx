import type { BorradorRecarga } from './borradorRecarga';
import { avisoLectura, montoDeRecarga } from '@tumbite/compartido/src/comprobante';
import { avisoDelMonto, faltaDelMonto } from './recargaFalta';
import { useLectorComprobante } from './LectorComprobante';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import {
  type Api,
  BANCOS_VENEZUELA,
  ErrorApi,
  type Idioma,
  enIdioma,
  equivalenteLocal,
} from '@tumbite/compartido';
import { Boton, C, Campo, Text, fotoConOrigen } from '@tumbite/movil';
import { FilaCopiar } from './FilaCopiar';
import { centavosDe } from '../retiroPagoMovil/logica';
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
    pagaA: (n: string) => `Pago móvil de ${n}`,
    monto: 'Saldo que recargas (dólares)',
    limites: (min: string, max: string) => `Desde ${min} hasta ${max}.`,
    bajoMinimo: (m: string) => `La recarga mínima en tu ciudad es de ${m}.`,
    sobreMaximo: (m: string) => `Lo más que puedes recargar ahora es ${m}.`,
    moneda: 'Moneda del pago',
    enBolivares: 'Bolívares',
    enDolares: 'Dólares',
    pagaBs: (bs: string, tasa: string, fecha: string) =>
      `Paga exactamente ${bs} (tasa BCV del ${fecha}: ${tasa}).`,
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
    cancelar: 'Descartar recarga',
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
      sin_pago_movil: 'No hay un pago móvil disponible en tu zona. No transfieras dinero.',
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
    moneda: 'Payment currency',
    enBolivares: 'Bolívares',
    enDolares: 'Dollars',
    pagaBs: (bs: string, tasa: string, fecha: string) =>
      `Pay exactly ${bs} (BCV rate on ${fecha}: ${tasa}).`,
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
    cancelar: 'Discard top-up',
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
      sin_pago_movil: 'No mobile payment account is available in your area. Do not send money.',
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

export function RecargaPagoMovil({
  api,
  idioma,
  alAyuda,
  borradorRecarga,
  alActualizar,
}: {
  api: Api;
  idioma: Idioma;
  alAyuda?: () => void;
  borradorRecarga: BorradorRecarga;
  alActualizar?: () => void;
}) {
  const t = enIdioma(TEXTOS_RECARGA_PM, idioma);
  const [estado, setEstado] = useState<Estado | null>(null);
  const {
    abierto,
    setAbierto,
    monto,
    setMonto,
    pagadoEn,
    setPagadoEn,
    referencia,
    setReferencia,
    banco,
    setBanco,
    sugerencia,
    sugerir,
    captura,
    setCaptura,
    subiendo,
    setSubiendo,
    enviando,
    setEnviando,
    descartar,
  } = borradorRecarga;
  const [verBancos, setVerBancos] = useState(false);
  const { leer, lector } = useLectorComprobante();
  const [error, setError] = useState('');
  // C-RECARGA-MONTO-CLARO: leer la captura tarda; mientras tanto se puede enviar.
  const [leyendo, setLeyendo] = useState(false);
  const [pideMonto, setPideMonto] = useState(false);
  const turnoFoto = useRef(0);
  const [copiado, setCopiado] = useState('');
  const [enviada, setEnviada] = useState('');
  const [falloLectura, setFalloLectura] = useState(false);
  const lectura = useRef(0);
  const cargar = useCallback(() => {
    const turno = ++lectura.current;

    api
      .pedir<Estado>('GET', '/datos/repartidor/recargas-pago-movil')
      .then((d) => {
        if (turno === lectura.current) {
          setFalloLectura(false);
          setEstado(d);
          alActualizar?.();
        }
      })
      .catch(() => {
        if (turno === lectura.current) setFalloLectura(true);
      });
  }, [api, alActualizar]);
  useEffect(() => {
    cargar();
    const vuelta = AppState.addEventListener('change', (e) => {
      if (e === 'active') cargar();
    });
    const referenciaLectura = lectura;
    return () => {
      vuelta.remove();
      referenciaLectura.current++;
    };
  }, [cargar]);
  const en = idioma === 'en';
  const faltaBanco = en ? 'Select the bank you paid from.' : 'Elige el banco desde donde pagaste.';
  if (falloLectura)
    return (
      <View>
        <Text accessibilityRole="alert">
          {en
            ? 'Could not load payments. Check your requests before paying again.'
            : 'No se pudieron cargar los pagos. Revisa tus solicitudes antes de volver a pagar.'}
        </Text>
        <Boton
          testID="recarga-pm-reintentar"
          secundario
          texto={en ? 'Retry' : 'Reintentar'}
          alTocar={cargar}
        />
      </View>
    );
  if (!estado) return <Text>{en ? 'Loading payment details…' : 'Cargando datos de pago…'}</Text>;
  const centavos = centavosDe(monto) ?? 0;
  const enRango =
    Number.isSafeInteger(centavos) && centavos >= estado.minimo && centavos <= estado.maximo;
  const motivoMonto =
    !monto.trim() || enRango
      ? ''
      : !Number.isSafeInteger(centavos) || centavos < estado.minimo
        ? t.bajoMinimo(usd(estado.minimo, idioma))
        : t.sobreMaximo(usd(estado.maximo, idioma));
  const faltaMonto = estado.disponible
    ? faltaDelMonto(monto, centavos, estado.minimo, estado.maximo)
    : null;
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
    if (subiendo || enviando) return;
    const turno = ++turnoFoto.current;
    setLeyendo(false);
    setSubiendo(true);
    setCaptura('');
    if (referencia === sugerencia.referencia) setReferencia('');
    if (banco === sugerencia.banco) setBanco('');
    sugerir({});
    try {
      const blob = await (await fetch(foto.uri)).blob();
      const s = await api.subirFotoCon<{ captura: string }>(
        blob,
        '/datos/repartidor/recargas-pago-movil/captura',
        {},
      );
      // La captura ya está guardada: la lectura solo sugiere datos y nunca traba el envío.
      setCaptura(s.captura);
      setSubiendo(false);
      setLeyendo(true);
      const d = await leer(blob);
      // Cambió la foto mientras se leía la anterior: esos datos ya no valen.
      if (turno !== turnoFoto.current) return;
      setReferencia((actual) => actual || d.referencia || '');
      setBanco((actual) => actual || d.banco || '');
      setMonto((actual) => actual || montoDeRecarga(d, pagadoEn, estado?.tasa?.tasa));
      sugerir(d);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      if (turno === turnoFoto.current) {
        setSubiendo(false);
        setLeyendo(false);
      }
    }
  }
  async function enviar() {
    if (enviando || subiendo) return;
    if (!listo) {
      if (faltaMonto) {
        // Sale la casilla aquí mismo, con su motivo: la de arriba no se ve desde el botón.
        setError('');
        setPideMonto(true);
        return;
      }
      setError(
        faltaTasa
          ? t.sinTasa
          : referencia.replace(/[^A-Za-z0-9]/g, '').length < 4
            ? en
              ? 'Enter at least four reference characters.'
              : 'Escribe al menos cuatro letras o números de la referencia.'
            : !banco
              ? faltaBanco
              : t.faltaCaptura,
      );
      return;
    }
    setError('');
    setEnviando(true);
    try {
      const respuesta = await api.pedir<{ recarga: { id: string } }>(
        'POST',
        '/datos/repartidor/recargas-pago-movil',
        {
          monto: centavos,
          pagadoEn,
          tasaVista: pagadoEn === 'VES' ? (estado?.tasa?.tasa ?? null) : null,
          referencia,
          bancoOrigen: banco,
          captura,
        },
      );
      descartar();
      turnoFoto.current++;
      setLeyendo(false);
      setPideMonto(false);
      setEnviada(respuesta.recarga.id);
      cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setEnviando(false);
    }
  }

  const ultima = estado.recargas.find((r) => r.id === enviada);
  const ok = !enviada
    ? ''
    : ultima && ultima.estado !== 'pendiente'
      ? t.estado[ultima.estado]
      : t.enviado;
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
          {r.estado === 'rechazada' && estado.disponible && !abierto ? (
            <Boton
              texto={t.corregir}
              secundario
              alTocar={() => {
                setMonto(String(r.monto / 100));
                setPagadoEn(r.pagadoEn);
                setEnviada('');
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
            {estado.motivo
              ? t.noDisponible[estado.motivo]
              : en
                ? 'Payment unavailable.'
                : 'Pago no disponible.'}
          </Text>
          <Text>
            {en
              ? 'To buy in person, check the sales location or ask support before going.'
              : 'Para comprar en persona, consulta el punto de venta o pregunta a soporte antes de ir.'}
          </Text>
          {alAyuda ? (
            <>
              <Boton
                secundario
                texto={en ? 'Check availability' : 'Consultar disponibilidad'}
                alTocar={cargar}
                testID="recarga-pm-revisar"
              />

              <Boton
                texto={en ? 'Ask support' : 'Consultar a soporte'}
                alTocar={alAyuda}
                testID="recarga-pm-soporte"
              />
            </>
          ) : null}
        </View>
        {lista}
      </View>
    );

  return (
    <View style={{ gap: 12 }} testID="recarga-pm">
      {lector}
      {ok ? (
        <Text
          style={{
            color: ultima?.estado === 'rechazada' ? C.primario : C.exito,
            fontWeight: '700',
          }}
          accessibilityLiveRegion="polite"
        >
          {ok}
        </Text>
      ) : null}
      <View style={tarjeta}>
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
                    estado.tasa.tasa.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', {
                      maximumFractionDigits: 6,
                    }),
                    estado.tasa.fecha,
                  )
                : ''}
          </Text>
        ) : null}
      </View>
      {!abierto ? (
        <View style={tarjeta}>
          {estado.receptor ? (
            <View style={{ gap: 10 }} testID="recarga-pm-receptor">
              <Text style={{ color: C.secundario, fontWeight: '700' }}>
                {t.pagaA(estado.receptor.nombre)}
              </Text>
              <FilaCopiar
                etiqueta={estado.receptor.pagoMovil.bancoNombre}
                valor={estado.receptor.pagoMovil.banco}
                idioma={idioma}
                alCopiar={setCopiado}
                testID="recarga-copiar-banco"
              />
              {estado.receptor.pagoMovil.telefono ? (
                <FilaCopiar
                  etiqueta={en ? 'Phone' : 'Celular'}
                  valor={estado.receptor.pagoMovil.telefono}
                  idioma={idioma}
                  alCopiar={setCopiado}
                  testID="recarga-copiar-telefono"
                />
              ) : null}
              {estado.receptor.pagoMovil.documento ? (
                <FilaCopiar
                  etiqueta={en ? 'ID' : 'Cédula o RIF'}
                  valor={estado.receptor.pagoMovil.documento}
                  idioma={idioma}
                  alCopiar={setCopiado}
                  testID="recarga-copiar-documento"
                />
              ) : null}
              {copiado ? (
                <Text accessibilityLiveRegion="polite" style={{ color: C.exito }}>
                  {en ? 'Copied' : 'Copiado'} · {copiado}
                </Text>
              ) : null}
            </View>
          ) : null}
          <Text style={{ color: '#666B73' }}>{t.yaPagueAyuda}</Text>
          <Boton
            texto={t.yaPague}
            exito
            alTocar={() => {
              setEnviada('');
              setAbierto(true);
            }}
            testID="recarga-pm-ya-pague"
          />
        </View>
      ) : (
        <View style={tarjeta} testID="recarga-pm-form">
          <Text style={{ fontWeight: '700', color: C.secundario }}>{t.captura}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Boton
                texto={t.tomarFoto}
                secundario
                icono="camera-outline"
                cargando={subiendo || enviando}
                alTocar={() => void adjuntar('camara')}
                testID="recarga-pm-foto"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Boton
                texto={t.galeria}
                secundario
                icono="images-outline"
                cargando={subiendo || enviando}
                alTocar={() => void adjuntar('galeria')}
                testID="recarga-pm-galeria"
              />
            </View>
          </View>
          <Text style={{ color: captura ? C.exito : '#666B73' }}>
            {subiendo
              ? en
                ? 'Uploading receipt… You can enter the details manually now.'
                : 'Subiendo la captura… Puedes escribir los datos a mano mientras tanto.'
              : captura
                ? t.capturaLista
                : borradorRecarga.restaurado
                  ? en
                    ? 'Draft recovered. Check the amount and attach the receipt again.'
                    : 'Recuperamos tu borrador. Revisa el monto y vuelve a adjuntar el comprobante.'
                  : t.faltaCaptura}
          </Text>
          {captura && leyendo ? (
            <Text style={{ color: '#666B73' }} testID="recarga-pm-leyendo">
              {en
                ? 'We are reading the receipt. You can fill in the details and send now.'
                : 'Estamos leyendo la captura. Puedes completar los datos y enviar ya.'}
            </Text>
          ) : captura ? (
            <Text
              testID="lectura-comprobante"
              accessibilityLiveRegion="polite"
              style={{ color: C.secundario }}
            >
              {avisoLectura(sugerencia, en, pagadoEn, pagadoEn === 'VES' ? bs : centavos)}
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
                    setError((anterior) => (anterior === faltaBanco ? '' : anterior));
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
          {pideMonto ? (
            <View style={{ gap: 6 }}>
              <Campo
                etiqueta={t.monto}
                value={monto}
                onChangeText={(x) => setMonto(x.replace(/[^\d.,]/g, ''))}
                keyboardType="decimal-pad"
                placeholder="0.00"
                error={
                  faltaMonto
                    ? avisoDelMonto(
                        faltaMonto,
                        usd(estado.minimo, idioma),
                        usd(estado.maximo, idioma),
                        en,
                      )
                    : undefined
                }
                testID="recarga-pm-monto-abajo"
              />
              {pagadoEn === 'VES' && bs !== null ? (
                <Text style={{ color: C.secundario, fontWeight: '700' }}>
                  {bsTexto(bs, idioma)}
                </Text>
              ) : null}
            </View>
          ) : null}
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
            cargando={subiendo || enviando}
            alTocar={() => {
              setVerBancos(false);
              setError('');
              setPideMonto(false);
              turnoFoto.current++;
              setLeyendo(false);
              descartar();
            }}
            testID="recarga-pm-cancelar"
          />
        </View>
      )}
      {lista}
      {!abierto && (
        <Boton
          secundario
          testID="recarga-pm-actualizar"
          texto={en ? 'Refresh requests' : 'Actualizar solicitudes'}
          alTocar={cargar}
        />
      )}
    </View>
  );
}
