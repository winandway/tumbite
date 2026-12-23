import { useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { type Idioma, formatearMonto, planillaGanancias, textoLocal } from '@tumbite/compartido';
import { C, e, FilaMonto, Text } from '@tumbite/movil';
import { type desgloseCobrado, textoTrabajos } from './resumenPeriodo';
import { textosGrandes } from './textos';

type PedidoGanado = {
  pedidoId: string;
  cobradoEnMano?: boolean;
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
export type DatosGanancias = {
  pedidos: PedidoGanado[];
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

// Inicio ya leyó el periodo completo. La cabecera y este desglose comparten esa lectura
// y el mismo día local, incluso cuando el servidor ya cambió de fecha en UTC.
export function Ganancias({
  datos: d,
  idioma,
  filas,
  trabajos,
}: {
  trabajos: { entregas: number; carreras: number };
  datos: DatosGanancias;
  idioma: Idioma;
  filas: ReturnType<typeof desgloseCobrado>;
}) {
  const t = textosGrandes(idioma).gan;
  const en = idioma === 'en';
  const [abierto, setAbierto] = useState<string | null>(null);
  // Base y bonos detallan la misma partida de entregas. Si la planilla aún no
  // concuerda con la billetera, se conserva la cifra acreditada, sin inventar importes.
  const detalleEntrega = (x: (typeof filas)[number]) => {
    const pedidos = d.pedidos.filter((p) => (p.moneda ?? 'USD') === x.moneda);
    const base = pedidos.reduce((s, p) => s + p.base, 0);
    const bonos = pedidos.reduce((s, p) => s + p.bono, 0);
    const propinas = pedidos.reduce((s, p) => s + p.propina + p.propinaPosterior, 0);
    if (pedidos.length && base + bonos + propinas === x.entregas + x.propinas) {
      return (
        <>
          {linea(t.base, base, x.moneda)}
          {bonos ? linea(t.bonos, bonos, x.moneda) : null}
          {propinas ? linea(t.propinas, propinas, x.moneda) : null}
        </>
      );
    }
    return (
      <>
        {x.entregas ? linea(en ? 'Deliveries' : 'Entregas', x.entregas, x.moneda) : null}
        {x.propinas ? linea(t.propinas, x.propinas, x.moneda) : null}
      </>
    );
  };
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
      {filas.map((x) => (
        <View style={e.tarjeta} key={x.moneda} testID="ganancias-partidas">
          {x.carrerasApp
            ? linea(
                en ? 'Rides paid through the app' : 'Carreras pagadas por la app',
                x.carrerasApp,
                x.moneda,
              )
            : null}
          {x.carrerasMano ? linea(t.enMano, x.carrerasMano, x.moneda) : null}
          {x.entregas || x.propinas ? detalleEntrega(x) : null}
          {x.otros ? linea(en ? 'Other credits' : 'Otros abonos', x.otros, x.moneda) : null}
          {linea(
            filas.length === 1 && (trabajos.entregas || trabajos.carreras)
              ? `${t.total} · ${textoTrabajos(trabajos.entregas, trabajos.carreras, idioma)}`
              : t.total,
            x.carrerasApp + x.carrerasMano + x.entregas + x.propinas + x.otros,
            x.moneda,
            true,
          )}
          {x.entregas ? (
            <Text style={{ color: '#6B7078', fontSize: 12, marginTop: 6 }}>{t.garantia}</Text>
          ) : null}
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
                <Text style={{ fontWeight: '800', color: C.exito }}>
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
        filas.length || d.viajesEnMano?.length ? null : (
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
