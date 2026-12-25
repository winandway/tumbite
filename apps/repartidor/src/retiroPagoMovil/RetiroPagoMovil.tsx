import { type Consulta, recuperarLectura, unaLectura } from '../billetera/recuperarLectura';
import { Accion } from '../billetera/Portada';
import { type ReactNode, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import {
  type Api,
  ErrorApi,
  type Idioma,
  enIdioma,
  equivalenteLocal,
  textoLocal,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import {
  AvisoBorrador,
  Boton,
  C,
  Campo,
  Text,
  alSalirTelefono,
  almacenTelefono,
} from '@tumbite/movil';
import { CorregirDatos } from './CorregirDatos';
import { SelectorBanco } from './SelectorBanco';
import {
  BORRADOR_RETIRO,
  type DatosRetiro,
  type FalloRetiro,
  cambioDatos,
  centavosDe,
  falloRetiro,
} from './logica';

/**
 * C-RETIRO-PAGO-MOVIL (7 dic 2026, orden de Richard) — todos los países sin retiro por Stripe (hoy
 * Venezuela). «Retirar a mi banco» abre el formulario del pago móvil (banco, cédula y celular, que se
 * guardan para la próxima vez) y el monto. El monto queda apartado al pedirlo y el Gerente de Zona
 * lo transfiere en 24 a 72 horas; cuando lo paga, aquí se ve «Pagado» con la captura.
 * El conductor no lo cancela: el Gerente pudo haber transferido ya. C-RETIRO-CORREGIR-DATOS: mientras
 * siga en proceso sí corrige su banco, cédula o celular, y si su Gerente se lo devuelve ve el motivo.
 */
const T = {
  es: {
    retirar: 'Retirar',
    titulo: 'Retirar a mi pago móvil',
    ayuda: 'Tu Gerente de Zona te transfiere a tu pago móvil.',
    sinGerente:
      'Tu zona todavía no tiene Gerente de Zona para pagar retiros. Tu saldo está a salvo.',
    banco: 'Banco',
    elegirBanco: 'Elige tu banco',
    cedula: 'Cédula del titular',
    cedulaAyuda: 'V-12345678',
    telefono: 'Celular del pago móvil',
    telefonoAyuda: '0414-0000000',
    monto: 'Monto (dólares)',
    todo: 'Todo',
    limites: (a: string, b: string) => `Entre ${a} y ${b}.`,
    enBs: (bs: string, tasa: string, fecha: string) =>
      `Te llegan ${bs} (tasa del ${fecha}: Bs. ${tasa} por dólar).`,
    confirmar: 'Retirar',
    cancelar: 'Cancelar',
    listo:
      'Tu Gerente de Zona te transferirá el dinero a ese pago móvil en un plazo de 24 a 72 horas.',
    esperando: 'En proceso',
    oficina: 'Prefiero cobrar en la oficina de mi Gerente',
    esperandoAyuda: (g: string) =>
      `${g} te transferirá a tu pago móvil en un plazo de 24 a 72 horas. Ese dinero ya está apartado de tu saldo.`,
    tuGerente: 'Tu Gerente de Zona',
    historial: 'Tus retiros',
    pagado: 'Pagado',
    anulado: 'Anulado por Divoox: el dinero volvió a tu saldo',
    devuelto: 'Devuelto por tu Gerente: el dinero volvió a tus ganancias',
    motivo: (m: string) => `Motivo: ${m}`,
    revisa:
      'Te devolvieron un retiro con estos mismos datos. Revisa el banco, la cédula y el celular antes de pedirlo.',
    corregir: 'Corregir mis datos',
    corregido: 'Listo. Tu retiro quedó con tus datos nuevos.',
    verCaptura: 'Ver la captura',
    ocultarCaptura: 'Ocultar la captura',
    sinCaptura: 'No pudimos abrir la captura. Intenta de nuevo.',
    pocas: (m: string) => `Necesitas al menos ${m} para retirar.`,
    fallos: {
      banco: 'Elige el banco de tu pago móvil.',
      cedula: 'Revisa la cédula: una letra y de 6 a 9 números.',
      telefono: 'Revisa el celular del pago móvil: once números que empiezan por 04.',
      monto: 'Revisa el monto.',
    } satisfies Record<FalloRetiro, string>,
  },
  en: {
    retirar: 'Withdraw',
    titulo: 'Withdraw to my mobile payment',
    ayuda: 'Your Zone Manager sends it to your mobile payment account.',
    sinGerente:
      'Your zone doesn’t have a Zone Manager to pay withdrawals yet. Your balance is safe.',
    banco: 'Bank',
    elegirBanco: 'Choose your bank',
    cedula: 'Account holder ID',
    cedulaAyuda: 'V-12345678',
    telefono: 'Mobile payment phone',
    telefonoAyuda: '0414-0000000',
    monto: 'Amount (dollars)',
    todo: 'All',
    limites: (a: string, b: string) => `Between ${a} and ${b}.`,
    enBs: (bs: string, tasa: string, fecha: string) =>
      `You receive ${bs} (rate on ${fecha}: Bs. ${tasa} per dollar).`,
    confirmar: 'Withdraw',
    cancelar: 'Cancel',
    listo:
      'Your Zone Manager will send the money to that mobile payment account within 24 to 72 hours.',
    esperando: 'In process',
    oficina: 'I’d rather collect at my Zone Manager’s office',
    esperandoAyuda: (g: string) =>
      `${g} will send it to your mobile payment account within 24 to 72 hours. That money is already set aside from your balance.`,
    tuGerente: 'Your Zone Manager',
    historial: 'Your withdrawals',
    pagado: 'Paid',
    anulado: 'Canceled by Divoox: the money went back to your balance',
    devuelto: 'Returned by your Zone Manager: the money went back to your earnings',
    motivo: (m: string) => `Reason: ${m}`,
    revisa:
      'A withdrawal with these same details was returned to you. Check the bank, ID, and phone before you request it.',
    corregir: 'Correct my details',
    corregido: 'Done. Your withdrawal now has your new details.',
    verCaptura: 'See the screenshot',
    ocultarCaptura: 'Hide the screenshot',
    sinCaptura: 'We couldn’t open the screenshot. Try again.',
    pocas: (m: string) => `You need at least ${m} to withdraw.`,
    fallos: {
      banco: 'Choose the bank of your mobile payment account.',
      cedula: 'Check the ID number: one letter and 6 to 9 digits.',
      telefono: 'Check the mobile payment phone number: eleven digits starting with 04.',
      monto: 'Check the amount.',
    } satisfies Record<FalloRetiro, string>,
  },
};

type Retiro = {
  id: string;
  monto: number;
  moneda: string;
  banco: string;
  bancoNombre: string;
  cedula: string;
  telefono: string;
  estado: 'pendiente' | 'pagado' | 'anulado';
  conCaptura: boolean;
  pagoMontoLocal: number | null;
  pagadoEn: string | null;
  creadoEn: string;
  /** C-RETIRO-CORREGIR-DATOS: se lo devolvió su Gerente, con su motivo. */
  devuelto?: boolean;
  motivo?: string;
};
export type EstadoRetiroPagoMovil = {
  disponible: boolean;
  conGerente: boolean;
  pais: string;
  moneda: string;
  gerente: string | null;
  ganancias: number;
  minimo: number;
  maximo: number;
  tasa: { tasa: number; fecha: string } | null;
  guardado: DatosRetiro | null;
  /** C-RETIRO-CORREGIR-DATOS: igual que un retiro que le devolvieron; se escribe CON su aviso. */
  porRevisar?: DatosRetiro | null;
  pendiente: Retiro | null;
  historial: Retiro[];
};

const cuando = (sql: string, idioma: Idioma) => {
  const d = new Date(`${sql.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime())
    ? sql
    : d.toLocaleString(idioma === 'es' ? 'es' : 'en-US', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      });
};

export function RetiroPagoMovil({
  api,
  idioma,
  cuenta,
  alCambiar,
  alPreferirOficina,
  enRojo,
  pareja,
  revision,
  mostrarImportes,
  alAyuda,
}: {
  mostrarImportes?: () => void;
  alAyuda?: () => void;

  api: Api;
  idioma: Idioma;
  cuenta?: string;
  /** El saldo cambió (se apartó dinero): la billetera se refresca. */
  alCambiar?: () => void;
  /**
   * C-RETIRO-PAGO-MOVIL (Richard, 7 dic): la opción secundaria, cobrar con clave en la oficina del
   * Gerente (el cobro en efectivo que ya existe). Solo llega si la ciudad lo tiene.
   */
  alPreferirOficina?: () => void;
  /** C-AJUSTE-CON-NOMBRE: el saldo está en negativo (no se le dice «necesitas al menos…»). */
  enRojo?: boolean;
  revision?: number;
  pareja?: (boton: ReactNode) => ReactNode;
}) {
  const t = enIdioma(T, idioma);
  const [explicar, verMotivo] = useState(false);
  const [intento, reintentar] = useState(0);
  const [verificarEnvio, pedirVerificacion] = useState(false);
  const [falloLectura, setFalloLectura] = useState(false);
  const [e, setE] = useState<EstadoRetiroPagoMovil | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [fallo, setFallo] = useState<FalloRetiro | null>(null);
  const [captura, setCaptura] = useState<{ id: string; imagen: string } | null>(null);
  const b = useBorrador({
    formulario: 'driver-retiro-pago-movil',
    cuenta,
    inicial: BORRADOR_RETIRO,
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  function abrir(datos: EstadoRetiroPagoMovil) {
    mostrarImportes?.();
    if (datos.pendiente || !datos.disponible || datos.maximo < datos.minimo || enRojo) {
      verMotivo(true);
      return;
    }
    setAviso('');
    setError('');
    // Lo guardado la vez pasada (o su cuenta de pago móvil) ya viene escrito.
    const g = datos.guardado ?? datos.porRevisar;
    if (g && !b.valores.telefono) {
      b.cambiar('banco', g.banco);
      b.cambiar('cedula', g.cedula);
      b.cambiar('telefono', g.telefono);
    }
    setAbierto(true);
  }
  // Un toque durante el primer GET solo pide ver el formulario. No inicia otro GET ni un retiro.
  const abrirAlCargar = useRef(false);
  const alLeer = useEffectEvent((datos: EstadoRetiroPagoMovil) => {
    if (!abrirAlCargar.current) return;
    abrirAlCargar.current = false;
    if (!verificarEnvio) abrir(datos);
  });
  const consultaActiva = useRef<Consulta<EstadoRetiroPagoMovil>>(null);
  const leer = useCallback(
    () =>
      unaLectura(
        consultaActiva,
        () => api.pedir<EstadoRetiroPagoMovil>('GET', '/datos/repartidor/retiro-pago-movil'),
        api,
        cuenta,
        revision,
      ),
    [api, cuenta, revision],
  );
  useEffect(
    () =>
      recuperarLectura(
        leer,
        (d) => {
          setE(d);
          alLeer(d);
          setFalloLectura(false);
          pedirVerificacion(false);
        },
        () => {
          abrirAlCargar.current = false;
          setFalloLectura(true);
        },
      ),
    [leer, intento, revision],
  );
  const repetirLectura = () => {
    if (verificarEnvio) alCambiar?.();
    reintentar((x) => x + 1);
  };
  const consulta = pareja?.(
    <Accion
      id="retiro-pm-abrir"
      texto={idioma === 'en' ? 'Withdraw' : 'Retirar'}
      tono="verde"
      icono="push-outline"
      accion={
        falloLectura
          ? repetirLectura
          : () => {
              abrirAlCargar.current = !verificarEnvio;
            }
      }
    />,
  );
  const posibleRetiro = Boolean(e?.pendiente || verificarEnvio);
  if (falloLectura && (!e || verificarEnvio))
    return (
      <View>
        {consulta}
        <Text accessibilityRole="alert">
          {!posibleRetiro
            ? idioma === 'en'
              ? 'Unable to load withdrawal options.'
              : 'No pudimos cargar las opciones de retiro.'
            : idioma === 'en'
              ? 'Check your withdrawal status before trying again.'
              : 'Consulta el estado del retiro antes de volver a solicitarlo.'}
        </Text>
        <Boton
          testID="retiro-pm-reintentar"
          secundario
          texto={
            !posibleRetiro
              ? idioma === 'en'
                ? 'Retry'
                : 'Reintentar'
              : idioma === 'en'
                ? 'Check status'
                : 'Consultar estado'
          }
          alTocar={repetirLectura}
        />
      </View>
    );
  if (!e)
    return (
      <View>
        {consulta}
        <Text>{idioma === 'en' ? 'Loading withdrawals…' : 'Cargando retiros…'}</Text>
      </View>
    );
  const dinero = (c: number) => (mostrarImportes ? '••••' : formatearMonto(c, e.moneda, idioma));
  const bs = (c: number) => textoLocal({ moneda: 'VES', monto: c, tasa: 0, fecha: '' }, idioma);
  const tasaTexto = (n: number) =>
    n.toLocaleString(idioma === 'es' ? 'es' : 'en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });

  async function retirar() {
    if (!e || falloLectura || ocupado) return;
    const f = falloRetiro(b.valores, e.pais, e.minimo, e.maximo);
    setFallo(f);
    if (f)
      return setError(
        f === 'monto'
          ? t.limites(dinero(e.minimo), dinero(e.maximo))
          : // eslint-disable-next-line security/detect-object-injection -- f es una de las casillas fijas
            t.fallos[f],
      );
    setError('');
    setOcupado(true);
    try {
      await api.pedir('POST', '/datos/repartidor/retiro-pago-movil', {
        monto: centavosDe(b.valores.monto),
        banco: b.valores.banco.trim(),
        cedula: b.valores.cedula.trim(),
        telefono: b.valores.telefono.trim(),
      });
      // El monto se borra; banco, cédula y celular quedan para la próxima vez (los da el servidor).
      setAbierto(false);
      pedirVerificacion(true);
      setAviso(t.listo);
      alCambiar?.();
      setE(null);
      reintentar((x) => x + 1);
      await b.limpiar();
    } catch (x) {
      if (!(x instanceof ErrorApi) || x.sinConexion || x.estado >= 500) {
        // No repetir un envío con respuesta incierta. Primero se lee el estado.
        pedirVerificacion(true);
        setFalloLectura(true);
      } else setError(x.message);
    } finally {
      setOcupado(false);
    }
  }
  async function verCaptura(id: string) {
    if (captura?.id === id) return setCaptura(null);
    try {
      const imagen = await api.verFoto(`/datos/repartidor/retiro-pago-movil/${id}/captura`);
      setCaptura({ id, imagen });
    } catch {
      setError(t.sinCaptura);
    }
  }

  const monto = centavosDe(b.valores.monto);
  const oficina = alPreferirOficina ? (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        setAbierto(false);
        alPreferirOficina();
      }}
      style={{ paddingVertical: 10, alignItems: 'center' }}
      testID="retiro-pm-oficina"
    >
      <Text style={{ color: C.secundario, fontWeight: '700', textDecorationLine: 'underline' }}>
        {t.oficina}
      </Text>
    </Pressable>
  ) : null;
  return (
    <View style={{ marginBottom: 12, gap: 8 }} testID="retiro-pago-movil">
      {falloLectura ? (
        <View>
          <Text accessibilityRole="alert">
            {idioma === 'en'
              ? 'Reconnecting. Check your withdrawal options before sending.'
              : 'Reconectando. Verifica las opciones de retiro antes de enviar.'}
          </Text>
          <Boton
            testID="retiro-pm-reintentar"
            secundario
            texto={idioma === 'en' ? 'Retry' : 'Reintentar'}
            alTocar={repetirLectura}
          />
        </View>
      ) : null}
      {!mostrarImportes && aviso ? (
        <Text accessibilityRole="alert" style={{ color: C.exito, fontWeight: '700' }}>
          {aviso}
        </Text>
      ) : null}
      {pareja?.(
        <Accion
          id="retiro-pm-abrir"
          texto={idioma === 'en' ? 'Withdraw' : 'Retirar'}
          icono="push-outline"
          tono="verde"
          accion={() => abrir(e)}
        />,
      )}
      {explicar && (e.pendiente || !e.disponible || enRojo) ? (
        <View>
          <Text accessibilityRole="alert">
            {idioma === 'en'
              ? e.pendiente
                ? 'Wait until your current withdrawal is complete.'
                : enRojo
                  ? 'Review your balance adjustment first.'
                  : 'Ask support to check who handles withdrawals.'
              : e.pendiente
                ? 'Espera a que termine el retiro en proceso.'
                : enRojo
                  ? 'Revisa primero el ajuste de tu saldo.'
                  : 'Consulta con soporte quién atiende los retiros de tu zona.'}
          </Text>
          {alAyuda ? (
            <Boton
              texto={idioma === 'en' ? 'Ask support' : 'Consultar a soporte'}
              alTocar={alAyuda}
            />
          ) : null}
        </View>
      ) : null}
      {e.pendiente ? (
        <View style={tarjeta} testID="retiro-pm-pendiente">
          <Text style={{ fontWeight: '800', color: C.secundario }}>{t.esperando}</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 24, fontWeight: '800', color: '#087442' }}>
              {dinero(e.pendiente.monto)}
            </Text>
          </View>
          <Text style={{ color: '#666B73' }}>
            {e.pendiente.bancoNombre} · {e.pendiente.telefono}
          </Text>
          {!mostrarImportes && e.pendiente.cedula ? (
            <Text style={{ color: '#666B73' }}>{e.pendiente.cedula}</Text>
          ) : null}
          <Text style={{ color: '#666B73', fontSize: 13 }}>
            {t.esperandoAyuda(e.gerente ?? t.tuGerente)}
          </Text>
          {corrigiendo && !mostrarImportes ? (
            <CorregirDatos
              api={api}
              idioma={idioma}
              pais={e.pais}
              retiro={e.pendiente}
              alCerrar={() => setCorrigiendo(false)}
              alGuardar={() => {
                setCorrigiendo(false);
                setError('');
                setAviso(t.corregido);
                reintentar((x) => x + 1);
              }}
              alCambiarEstado={(mensaje) => {
                // Se dice fuera del formulario: al releer, el retiro (y el formulario) puede irse.
                setCorrigiendo(false);
                setError(mensaje);
                reintentar((x) => x + 1);
              }}
            />
          ) : (
            <Boton
              texto={t.corregir}
              secundario
              testID="retiro-pm-corregir"
              alTocar={() => {
                mostrarImportes?.();
                setAviso('');
                setError('');
                setCorrigiendo(true);
              }}
            />
          )}
        </View>
      ) : !e.disponible ? (
        <Text accessibilityRole="alert" style={{ color: explicar ? '#191919' : '#666B73' }}>
          {t.sinGerente}
        </Text>
      ) : e.maximo < e.minimo ? (
        // C-AJUSTE-CON-NOMBRE: con saldo negativo la tarjeta de arriba ya lo explica.
        enRojo || (pareja && !explicar) ? null : (
          <Text accessibilityRole="alert" style={{ color: '#666B73' }}>
            {t.pocas(dinero(e.minimo))}
          </Text>
        )
      ) : abierto && !mostrarImportes ? (
        <View style={tarjeta} testID="retiro-pm-formulario">
          <Text style={{ fontWeight: '800', fontSize: 18, color: C.secundario }}>{t.titulo}</Text>
          <Text style={{ color: '#666B73' }}>{t.ayuda}</Text>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          {e.porRevisar && !cambioDatos(b.valores, e.porRevisar) ? (
            <Text
              accessibilityRole="alert"
              testID="retiro-pm-revisa"
              style={{ color: C.primario, fontWeight: '700' }}
            >
              {t.revisa}
            </Text>
          ) : null}
          {e.pais === 'VE' ? (
            <SelectorBanco
              etiqueta={t.banco}
              elegir={t.elegirBanco}
              valor={b.valores.banco}
              cambiar={(x) => b.cambiar('banco', x)}
              conFallo={fallo === 'banco'}
            />
          ) : (
            <Campo
              etiqueta={t.banco}
              value={b.valores.banco}
              onChangeText={(x) => b.cambiar('banco', x)}
              placeholder={t.banco}
              error={fallo === 'banco' ? t.fallos.banco : undefined}
            />
          )}
          <Campo
            etiqueta={t.cedula}
            value={b.valores.cedula}
            onChangeText={(x) => b.cambiar('cedula', x)}
            placeholder={t.cedulaAyuda}
            autoCapitalize="characters"
            error={fallo === 'cedula' ? t.fallos.cedula : undefined}
          />
          <Campo
            etiqueta={t.telefono}
            value={b.valores.telefono}
            onChangeText={(x) => b.cambiar('telefono', x)}
            placeholder={t.telefonoAyuda}
            tipo="celular"
            pais={e.pais}
            error={fallo === 'telefono' ? t.fallos.telefono : undefined}
          />
          <Campo
            tipo="monto"
            etiqueta={t.monto}
            value={b.valores.monto}
            onChangeText={(x) => b.cambiar('monto', x.replace(/[^\d.,]/g, ''))}
            placeholder="0.00"
            error={fallo === 'monto' ? t.limites(dinero(e.minimo), dinero(e.maximo)) : undefined}
          />
          <Boton
            texto={`${t.todo}: ${dinero(e.maximo)}`}
            secundario
            alTocar={() => b.cambiar('monto', (e.maximo / 100).toFixed(2))}
          />
          <Text style={{ color: '#666B73', fontSize: 12 }}>
            {t.limites(dinero(e.minimo), dinero(e.maximo))}
          </Text>
          {e.tasa && monto && monto >= e.minimo ? (
            <Text style={{ color: '#087442', fontWeight: '700' }} testID="retiro-pm-bs">
              {t.enBs(
                bs(equivalenteLocal(monto, e.tasa.tasa)),
                tasaTexto(e.tasa.tasa),
                e.tasa.fecha,
              )}
            </Text>
          ) : null}
          <Boton
            texto={t.confirmar}
            exito
            cargando={ocupado || falloLectura}
            testID="retiro-pm-confirmar"
            alTocar={() => void retirar()}
          />
          <Boton texto={t.cancelar} secundario alTocar={() => setAbierto(false)} />
          {oficina}
        </View>
      ) : (
        <>
          {!pareja ? (
            <Boton texto={t.retirar} exito alTocar={() => abrir(e)} testID="retiro-pm-abrir" />
          ) : null}
          {!pareja ? oficina : null}
        </>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
          {error}
        </Text>
      ) : null}
      {e.historial.length ? (
        <View style={tarjeta} testID="retiro-pm-historial">
          <Text style={{ fontWeight: '800', color: C.secundario }}>{t.historial}</Text>
          {e.historial.map((r) => (
            <View key={r.id} style={{ gap: 6, paddingVertical: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ color: '#666B73', flex: 1 }}>
                  {cuando(r.pagadoEn ?? r.creadoEn, idioma)} ·{' '}
                  {r.estado === 'pagado' ? t.pagado : r.devuelto ? t.devuelto : t.anulado}
                </Text>
                <Text
                  style={{ fontWeight: '800', color: r.estado === 'pagado' ? C.exito : '#666B73' }}
                >
                  {dinero(r.monto)}
                </Text>
              </View>
              {r.devuelto && r.motivo ? (
                <Text style={{ color: C.secundario }} testID="retiro-pm-motivo">
                  {t.motivo(r.motivo)}
                </Text>
              ) : null}
              {r.estado === 'pagado' && r.pagoMontoLocal ? (
                <Text style={{ color: '#666B73', fontSize: 12 }}>
                  {mostrarImportes ? '••••' : bs(r.pagoMontoLocal)}
                </Text>
              ) : null}
              {!mostrarImportes && r.conCaptura ? (
                <Pressable accessibilityRole="button" onPress={() => void verCaptura(r.id)}>
                  <Text style={{ color: C.secundario, fontWeight: '700' }}>
                    {captura?.id === r.id ? t.ocultarCaptura : t.verCaptura}
                  </Text>
                </Pressable>
              ) : null}
              {!mostrarImportes && captura?.id === r.id ? (
                <Image
                  source={{ uri: captura.imagen }}
                  accessibilityLabel={t.verCaptura}
                  style={{ width: '100%', height: 420, borderRadius: 8 }}
                  resizeMode="contain"
                />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const tarjeta = {
  borderWidth: 1,
  borderColor: '#D6D8DC',
  borderRadius: 12,
  padding: 12,
  gap: 8,
  backgroundColor: '#fff',
} as const;
