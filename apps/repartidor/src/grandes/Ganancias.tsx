import { useEffect, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import {
  type Api,
  type Idioma,
  formatearMonto,
  planillaGanancias,
  textoLocal,
  contar,
  diaDelTelefono,
} from '@tumbite/compartido';
import { C, e, FilaMonto, Text } from '@tumbite/movil';
import { textosGrandes } from './textos';

type PedidoGanado = {
  pedidoId: string;
  codigo: string;
  restaurante: string;
  entregadoEn: string;
  base: number;
  bono: number;
  propina: number;
  propinaPosterior: number;
  total: number;
  /** C-MONEDA-RECORRIDO: la moneda del pedido. */
  moneda?: string;
};
type Totales = { entregas: number; base: number; bonos: number; propinas: number; total: number };
type Datos = {
  pedidos: PedidoGanado[];
  totales: Totales;
  /** Un total por moneda (nunca se suman monedas distintas). */
  totalesPorMoneda?: (Totales & { moneda: string })[];
  /** C-GANANCIAS-EN-MANO: viajes cobrados en mano (no pasan por la billetera). */
  viajesEnMano?: {
    viajeId: string;
    codigo: string;
    terminadoEn: string;
    monto: number;
    moneda: string;
    montoLocal: number | null;
  }[];
};

const fechaIso = diaDelTelefono;

/** Pestaña Earnings de Dasher: desglose base + bonos + propinas por periodo y por pedido. */
export function Ganancias({
  api,
  idioma,
  periodo,
}: {
  api: Api;
  idioma: Idioma;
  periodo: 'hoy' | 'semana' | 'mes';
}) {
  const t = textosGrandes(idioma).gan;
  const [d, setD] = useState<Datos | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const ahora = new Date();
  const inicioSemana = new Date(ahora);
  inicioSemana.setDate(ahora.getDate() - ((ahora.getDay() + 6) % 7));
  const desde =
    periodo === 'hoy'
      ? fechaIso(ahora)
      : periodo === 'semana'
        ? fechaIso(inicioSemana)
        : fechaIso(new Date(ahora.getFullYear(), ahora.getMonth(), 1));
  useEffect(() => {
    let vivo = true;
    void api
      .pedir<Datos>('GET', `/datos/repartidor/ganancias?desde=${desde}`)
      .then((r) => {
        if (vivo) setD(r);
      })
      .catch((x: unknown) => console.warn('ganancias', x));
    return () => {
      vivo = false;
    };
  }, [api, desde]);
  if (!d) return null;
  const linea = (nombre: string, valor: number, moneda: string, fuerte = false) => (
    <FilaMonto
      estilo={{ marginTop: 4 }}
      etiqueta={nombre}
      monto={formatearMonto(valor, moneda, idioma)}
      estiloEtiqueta={{
        color: fuerte ? C.secundario : '#666B73',
        fontWeight: fuerte ? '800' : '500',
      }}
      // C-GANANCIA-EN-VERDE (Richard, 15 dic 2026): lo que gana, siempre en verde.
      estiloMonto={{ color: C.exito, fontWeight: fuerte ? '900' : '700' }}
    />
  );
  return (
    <View style={{ gap: 12 }} testID="ganancias-desglose">
      {/* Sin entregas pero con carreras en mano (Venezuela, Perú) no se dibuja un desglose en cero. */}
      {(d.totalesPorMoneda?.length
        ? d.totalesPorMoneda
        : d.viajesEnMano?.length
          ? []
          : [{ moneda: 'USD', ...d.totales }]
      ).map((x) => (
        <View style={e.tarjeta} key={x.moneda}>
          {linea(t.base, x.base, x.moneda)}
          {x.bonos ? linea(t.bonos, x.bonos, x.moneda) : null}
          {linea(t.propinas, x.propinas, x.moneda)}
          {linea(`${t.total} · ${contar(x.entregas, 'entrega', idioma)}`, x.total, x.moneda, true)}
          <Text style={{ color: '#6B7078', fontSize: 12, marginTop: 6 }}>{t.garantia}</Text>
        </View>
      ))}
      {d.pedidos.length ? (
        // C-PLANILLA-GANANCIAS: como el estado de cuenta de Uber Driver, una fila por entrega.
        <Pressable
          onPress={() =>
            void Share.share({ title: t.planilla, message: planillaGanancias(d.pedidos) }).catch(
              (x: unknown) => console.warn('planilla de ganancias', x),
            )
          }
          accessibilityRole="button"
          accessibilityLabel={t.planilla}
          style={{ alignSelf: 'flex-start', paddingVertical: 6 }}
        >
          <Text style={{ color: C.primario, fontWeight: '800' }}>{t.planilla}</Text>
        </Pressable>
      ) : null}
      {d.viajesEnMano?.length ? (
        <View style={e.tarjeta} testID="ganancias-viajes-en-mano">
          <Text style={{ fontWeight: '800', color: C.secundario }}>{t.enMano}</Text>
          <Text style={{ color: '#6B7078', fontSize: 12, marginBottom: 4 }}>{t.enManoAyuda}</Text>
          {d.viajesEnMano.map((v) => (
            <View
              key={v.viajeId}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingVertical: 8,
                borderTopWidth: 1,
                borderTopColor: '#E6E7EA',
                gap: 8,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', color: C.secundario }}>#{v.codigo}</Text>
                <Text style={{ color: '#666B73', fontSize: 12 }}>
                  {new Date(`${v.terminadoEn.replace(' ', 'T')}Z`).toLocaleString(
                    idioma === 'en' ? 'en-US' : 'es-US',
                    { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' },
                  )}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontWeight: '800', color: C.secundario }}>
                  {formatearMonto(v.monto, v.moneda, idioma)}
                </Text>
                {v.montoLocal ? (
                  <Text style={{ color: '#666B73', fontSize: 12 }}>
                    {textoLocal({ moneda: 'VES', monto: v.montoLocal, tasa: 0, fecha: '' }, idioma)}
                  </Text>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {d.pedidos.length === 0 ? (
        d.viajesEnMano?.length ? null : (
          <Text style={{ color: '#666B73' }}>{t.sin}</Text>
        )
      ) : (
        d.pedidos.map((p) => (
          <Pressable
            key={p.pedidoId}
            onPress={() => setAbierto((a) => (a === p.pedidoId ? null : p.pedidoId))}
            accessibilityRole="button"
            accessibilityLabel={`#${p.codigo} ${p.restaurante}`}
            style={e.tarjeta}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '800', color: C.secundario }}>
                  #{p.codigo} · {p.restaurante}
                </Text>
                <Text style={{ color: '#666B73', fontSize: 12 }}>
                  {new Date(`${p.entregadoEn.replace(' ', 'T')}Z`).toLocaleString(
                    idioma === 'en' ? 'en-US' : 'es-US',
                    { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' },
                  )}
                </Text>
              </View>
              <Text style={{ fontWeight: '800', color: C.exito }} testID="ganancia-pedido">
                {formatearMonto(p.total, p.moneda ?? 'USD', idioma)}
              </Text>
            </View>
            {abierto === p.pedidoId ? (
              <View style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: '#E6E7EA' }}>
                {linea(t.base, p.base, p.moneda ?? 'USD')}
                {p.bono ? linea(t.bonos, p.bono, p.moneda ?? 'USD') : null}
                {linea(t.propinas, p.propina, p.moneda ?? 'USD')}
                {p.propinaPosterior
                  ? linea(`+ ${t.propinaPosterior}`, p.propinaPosterior, p.moneda ?? 'USD')
                  : null}
              </View>
            ) : (
              <Text style={{ color: C.primario, fontSize: 12, fontWeight: '700', marginTop: 4 }}>
                {t.detalle}
              </Text>
            )}
          </Pressable>
        ))
      )}
    </View>
  );
}
