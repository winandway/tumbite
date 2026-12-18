import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { type Api, ErrorApi, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import {
  Boton,
  C,
  COLOR,
  ESPACIO,
  EstadoVacio,
  LETRA,
  MontoEnMano,
  Pildora,
  RADIO,
  Text,
} from '@tumbite/movil';
import { Hoja } from './ClientesFijos';
import type { ClientesFijos as DatosFijos } from './agendaFijos';
import {
  type DatosProgramadas,
  type ProgramadaDriver,
  TEXTOS_PROGRAMADAS,
  agendaPorDia,
  cuandoProgramada,
  lugarDe,
  tituloDiaProgramada,
} from './agendaProgramadas';

const SERVICIO = {
  es: { moto: 'Moto', carro: 'Carro' } as Record<string, string>,
  en: { moto: 'Moto', carro: 'Car' } as Record<string, string>,
};
const PAGO = {
  es: { efectivo: 'Efectivo', tarjeta: 'Tarjeta', pago_movil: 'Pago móvil' } as Record<
    string,
    string
  >,
  en: { efectivo: 'Cash', tarjeta: 'Card', pago_movil: 'Mobile payment' } as Record<string, string>,
};
const de = (m: Record<string, string>, k: string) => new Map(Object.entries(m)).get(k) ?? k;

/** La tarjeta de una carrera: de qué sector a qué sector, el día, la hora, el precio fijo y lo que gana. */
function TarjetaProgramada({
  p,
  idioma,
  accion,
}: {
  p: ProgramadaDriver;
  idioma: Idioma;
  accion: React.ReactNode;
}) {
  const t = enIdioma(TEXTOS_PROGRAMADAS, idioma);
  const lengua = idioma === 'en' ? 'en' : 'es';
  const cuando = cuandoProgramada(p.programadoPara, p.zonaHoraria, lengua);
  const moneda = p.moneda ?? 'USD';
  return (
    <View
      testID={`programada-${p.id}`}
      style={{
        borderWidth: 1,
        borderColor: '#2a2a2a',
        borderRadius: RADIO.l,
        padding: ESPACIO.l,
        gap: ESPACIO.s,
        backgroundColor: COLOR.fondo,
      }}
    >
      <Text style={[LETRA.subtitulo, { color: COLOR.texto }]}>{cuando.dia}</Text>
      <Text style={{ fontSize: 28, fontWeight: '900', color: COLOR.texto }}>{cuando.hora}</Text>
      <Text style={[LETRA.tarjeta, { color: COLOR.texto }]} numberOfLines={2}>
        {lugarDe(p.origenSector, p.origen)}
      </Text>
      <Text style={LETRA.secundario} numberOfLines={1}>
        ↓
      </Text>
      <Text style={[LETRA.tarjeta, { color: COLOR.texto }]} numberOfLines={2}>
        {lugarDe(p.destinoSector, p.destino)}
      </Text>
      <Text style={LETRA.pequeno}>
        {de(enIdioma(SERVICIO, idioma), p.servicio)} · {de(enIdioma(PAGO, idioma), p.metodoPago)}
        {p.distanciaM != null
          ? ` · ${
              lengua === 'en'
                ? `${((p.distanciaM / 1000) * 0.621371).toFixed(1)} mi`
                : `${(p.distanciaM / 1000).toFixed(1)} km`
            }`
          : ''}
      </Text>
      {p.menor ? <Pildora tono="aviso" texto={t.menor} icono="person-outline" /> : null}
      {/* Lo que gana, en verde (C-GANANCIA-EN-VERDE), y el precio fijo que paga el pasajero. */}
      <View
        style={{
          backgroundColor: '#EAF7EE',
          borderRadius: RADIO.m,
          padding: ESPACIO.m,
          gap: 2,
        }}
      >
        <MontoEnMano
          testID={`programada-ganancia-${p.id}`}
          monto={{ monto: p.ganancia, moneda, local: null, sinTasa: false }}
          idioma={lengua}
          quien="conductor"
          etiqueta={t.ganas}
          color={C.exito}
          tamano="grande"
        />
        <Text style={LETRA.pequeno}>
          {t.precioFijo}: {formatearMonto(p.precio, moneda, idioma)}
        </Text>
      </View>
      {accion}
    </View>
  );
}

/**
 * C-PROGRAMADA-ANTICIPADA (17 dic 2026, Richard; idea de Yuswaldo Silva) — todos los países, Moto y
 * Carro. «Carreras programadas» de Driver, como las reservas de Uber Driver: las disponibles de su
 * ciudad con «Tomar esta carrera» y su agenda (sus programadas y sus viajes fijos, la misma agenda de
 * «Clientes fijos») con «Soltar». Tomar y soltar llevan confirmación; soltar tarde dice que es falta.
 */
export function Programadas({ api, idioma }: { api: Api; idioma: Idioma }) {
  const t = enIdioma(TEXTOS_PROGRAMADAS, idioma);
  const lengua = idioma === 'en' ? 'en' : 'es';
  const [datos, setDatos] = useState<DatosProgramadas | null>(null);
  const [fijos, setFijos] = useState<DatosFijos['agenda']>([]);
  const [vuelta, setVuelta] = useState(0);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [tomar, setTomar] = useState<ProgramadaDriver | null>(null);
  const [soltar, setSoltar] = useState<ProgramadaDriver | null>(null);
  const [trabajando, setTrabajando] = useState(false);

  useEffect(() => {
    let vivo = true;
    api
      .pedir<DatosProgramadas>('GET', '/datos/conductor/agendaProgramadas')
      .then((r) => vivo && setDatos(r))
      .catch((x: unknown) => vivo && setError(x instanceof ErrorApi ? x.message : String(x)));
    // La misma agenda de «Clientes fijos» (un servidor viejo o sin viajes fijos: lista vacía).
    api
      .pedir<DatosFijos>('GET', '/datos/conductor/clientes-fijos')
      .then((r) => vivo && setFijos(Array.isArray(r?.agenda) ? r.agenda : []))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, vuelta]);

  async function hacer(ruta: string, aviso: string) {
    setTrabajando(true);
    setError('');
    setOk('');
    try {
      await api.pedir('POST', ruta, {});
      setOk(aviso);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setTomar(null);
      setSoltar(null);
      setTrabajando(false);
      setVuelta((n) => n + 1);
    }
  }

  const agenda = agendaPorDia(datos?.mias ?? [], fijos);
  const zona = datos?.mias[0]?.zonaHoraria ?? datos?.disponibles[0]?.zonaHoraria ?? 'UTC';

  return (
    <View style={{ padding: 16, gap: ESPACIO.l }} testID="programadas">
      <Text style={[LETRA.titulo, { color: COLOR.texto }]} accessibilityRole="header">
        {t.titulo}
      </Text>
      <Text style={LETRA.secundario}>{t.ayuda}</Text>
      {error ? (
        <Text accessibilityRole="alert" style={[LETRA.secundario, { color: COLOR.error }]}>
          {error}
        </Text>
      ) : null}
      {ok ? (
        <Text style={[LETRA.secundario, { color: COLOR.exito, fontWeight: '700' }]}>{ok}</Text>
      ) : null}
      {datos && !datos.acceso.ok ? (
        <View
          testID="programadas-sin-acceso"
          style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: RADIO.l, padding: 12 }}
        >
          <Text style={[LETRA.cuerpoFuerte, { color: COLOR.texto }]}>
            {t.sinAcceso(datos.acceso.faltas)}
          </Text>
          {datos.acceso.vuelveEn ? (
            <Text style={LETRA.secundario}>
              {t.vuelve(cuandoProgramada(datos.acceso.vuelveEn, zona, lengua).dia)}
            </Text>
          ) : null}
        </View>
      ) : null}

      <Text style={[LETRA.subtitulo, { color: COLOR.texto }]}>{t.mias}</Text>
      {datos && agenda.length === 0 ? <Text style={LETRA.secundario}>{t.sinMias}</Text> : null}
      {agenda.map((d) => (
        <View key={d.fecha} style={{ gap: ESPACIO.s }}>
          <Text style={[LETRA.cuerpoFuerte, { color: COLOR.textoSuave }]}>
            {tituloDiaProgramada(d.fecha, zona, lengua)}
          </Text>
          {d.renglones.map((r) =>
            r.tipo === 'programada' ? (
              <TarjetaProgramada
                key={r.programada.id}
                p={r.programada}
                idioma={idioma}
                accion={
                  <Boton
                    tipo="borde"
                    texto={t.soltar}
                    alTocar={() => setSoltar(r.programada)}
                    testID={`programada-soltar-${r.programada.id}`}
                  />
                }
              />
            ) : (
              <View
                key={`${r.salida.rutinaId}-${r.salida.fecha}-${r.salida.sentido}`}
                testID={`programadas-fijo-${r.salida.rutinaId}-${r.salida.fecha}`}
                style={{
                  borderWidth: 1,
                  borderColor: COLOR.borde,
                  borderRadius: RADIO.l,
                  padding: ESPACIO.m,
                  gap: 2,
                }}
              >
                <Text style={[LETRA.cuerpoFuerte, { color: COLOR.texto }]}>
                  {cuandoProgramada(r.salida.hora, r.salida.zonaHoraria, lengua).hora} ·{' '}
                  {t.viajeFijo}
                </Text>
                <Text style={LETRA.secundario} numberOfLines={2}>
                  {r.salida.origen} → {r.salida.destino}
                </Text>
              </View>
            ),
          )}
        </View>
      ))}

      <Text style={[LETRA.subtitulo, { color: COLOR.texto }]}>{t.disponibles}</Text>
      {datos && !datos.encendido ? <Text style={LETRA.secundario}>{t.apagadas}</Text> : null}
      {datos?.encendido && datos.acceso.ok && datos.disponibles.length === 0 ? (
        <EstadoVacio icono="calendar-outline" titulo={t.disponibles} texto={t.sinDisponibles} />
      ) : null}
      {datos?.disponibles.map((p) => (
        <TarjetaProgramada
          key={p.id}
          p={p}
          idioma={idioma}
          accion={
            <Boton
              texto={t.tomar}
              alTocar={() => setTomar(p)}
              testID={`programada-tomar-${p.id}`}
            />
          }
        />
      ))}
      {datos?.encendido ? <Text style={LETRA.pequeno}>{t.tope(datos.topeDia)}</Text> : null}

      <Hoja
        abierta={tomar != null}
        alCerrar={() => setTomar(null)}
        etiqueta={t.cancelar}
        testID="confirmar-tomar-programada"
      >
        <View style={{ padding: ESPACIO.xl, gap: ESPACIO.m }}>
          <Text style={[LETRA.subtitulo, { color: COLOR.texto }]}>{t.confirmarTomar}</Text>
          {tomar ? (
            <Text style={[LETRA.cuerpoFuerte, { color: COLOR.texto }]}>
              {(() => {
                const c = cuandoProgramada(tomar.programadoPara, tomar.zonaHoraria, lengua);
                return `${c.dia} · ${c.hora}`;
              })()}
            </Text>
          ) : null}
          <Text style={LETRA.secundario}>
            {t.confirmarTomarAyuda(datos?.minutosSinConexion ?? 15)}
          </Text>
          <Boton
            texto={t.siTomar}
            cargando={trabajando}
            alTocar={() =>
              tomar && void hacer(`/datos/conductor/programadas/${tomar.id}/aceptar`, t.tomadaOk)
            }
            testID="si-tomar-programada"
          />
          <Boton tipo="borde" texto={t.cancelar} alTocar={() => setTomar(null)} />
        </View>
      </Hoja>

      <Hoja
        abierta={soltar != null}
        alCerrar={() => setSoltar(null)}
        etiqueta={t.cancelar}
        testID="confirmar-soltar-programada"
      >
        <View style={{ padding: ESPACIO.xl, gap: ESPACIO.m }}>
          <Text style={[LETRA.subtitulo, { color: COLOR.texto }]}>{t.confirmarSoltar}</Text>
          <Text
            style={[
              LETRA.secundario,
              soltar?.soltarEsFalta ? { color: COLOR.error, fontWeight: '700' } : null,
            ]}
          >
            {soltar?.soltarEsFalta
              ? t.soltarConFalta(datos?.horasSoltarSinFalta ?? 2)
              : t.soltarSinFalta}
          </Text>
          <Boton
            texto={t.siSoltar}
            cargando={trabajando}
            alTocar={() =>
              soltar && void hacer(`/datos/conductor/programadas/${soltar.id}/soltar`, t.soltadaOk)
            }
            testID="si-soltar-programada"
          />
          <Boton tipo="borde" texto={t.cancelar} alTocar={() => setSoltar(null)} />
        </View>
      </Hoja>
    </View>
  );
}
