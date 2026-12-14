import { View } from 'react-native';
import {
  type DatosBilleteraGerente,
  type FilaBilleteraGerente,
  type Idioma,
  type SumaBilletera,
  TEXTOS_BILLETERA_GERENTE,
  enBolivaresBilletera,
  enIdioma,
  fechaSemanaBilletera,
  formatearMonto,
  nombreMesBilletera,
  partesDelMes,
} from '@tumbite/compartido';
import { C, Text } from '@tumbite/movil';

/**
 * C-BILLETERA-GANANCIAS (14 dic 2026, Richard por Gerencia): «Mi billetera» del Gerente de Zona en la
 * app Driver, igual que en su panel web. Arriba, grande, el total por cobrar (todo lo ganado y no
 * pagado, sin cortes de semana); debajo lo cobrado, cada mes con su venta de saldo y su equipo, las
 * liquidaciones con su estado y el dinero de sus ventas de saldo.
 */
const AZUL = '#1F4D69';
const ROJO = '#F20D20';
const VERDE = '#0D7A3A';
const VERDE_CLARO = '#7CE0A0';
const GRIS = '#666B73';
const BORDE = '#E3E4E6';
const LINEA = '#EEF0F2';

const PILDORA: Record<string, { fondo: string; texto: string }> = {
  en_curso: { fondo: '#E6EEF3', texto: AZUL },
  calculando: { fondo: LINEA, texto: '#3A3D42' },
  por_pagar: { fondo: '#FFB300', texto: '#101010' },
  pagada: { fondo: VERDE, texto: '#FFFFFF' },
};

const tarjeta = {
  backgroundColor: '#fff',
  borderWidth: 1,
  borderColor: BORDE,
  borderRadius: 14,
  padding: 14,
  gap: 10,
} as const;

export function BilleteraGerenteDriver({
  datos,
  idioma,
}: {
  datos: DatosBilleteraGerente;
  idioma: Idioma;
}) {
  const t = enIdioma(TEXTOS_BILLETERA_GERENTE, idioma);
  const dinero = (c: number, moneda = 'USD') => {
    try {
      return formatearMonto(c, moneda, idioma);
    } catch {
      return '—';
    }
  };
  const bs = (x: SumaBilletera[]) => enBolivaresBilletera(x, datos.tasa, idioma) ?? '';
  const suma = (s: SumaBilletera[]) =>
    s.length ? s.map((x) => dinero(x.total, x.moneda)).join(' · ') : dinero(0);
  const fila = (a: string, b: string, fuerte = false, color: string = C.secundario) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
      <Text
        style={{
          flex: 1,
          color: fuerte ? C.secundario : '#3A3D42',
          fontWeight: fuerte ? '800' : '400',
        }}
      >
        {a}
      </Text>
      <Text style={{ color, fontWeight: fuerte ? '800' : '600' }}>{b}</Text>
    </View>
  );
  const ventas = datos.ventas;
  return (
    <View style={{ gap: 12 }} testID="billetera-gerente">
      <View
        style={{ backgroundColor: AZUL, borderRadius: 18, padding: 18, gap: 6 }}
        testID="billetera-por-cobrar"
      >
        <Text style={{ color: '#fff', opacity: 0.85, fontWeight: '600' }}>{t.porCobrar}</Text>
        <Text
          style={{ color: '#fff', fontSize: 36, fontWeight: '800' }}
          adjustsFontSizeToFit
          numberOfLines={1}
        >
          {suma(datos.porCobrar)}
        </Text>
        {bs(datos.porCobrar) ? (
          <Text
            style={{ color: '#fff', opacity: 0.85, fontSize: 13 }}
            testID="billetera-por-cobrar-bs"
          >
            {bs(datos.porCobrar)}
          </Text>
        ) : null}
        <Text style={{ color: '#fff', opacity: 0.85, fontSize: 13 }}>{t.porCobrarAyuda}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
          {[
            [t.estaSemana, `+${suma(datos.enCurso)}`],
            [t.porPagar, suma(datos.porPagar)],
          ].map(([a, b]) => (
            <View
              key={a}
              style={{
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.25)',
                backgroundColor: 'rgba(255,255,255,0.12)',
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 5,
              }}
            >
              <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>
                {a} <Text style={{ color: VERDE_CLARO, fontWeight: '800' }}>{b}</Text>
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[
          [t.cobrado, suma(datos.cobrado), VERDE, 'billetera-cobrado', bs(datos.cobrado)],
          [t.ganado, suma(datos.ganado), AZUL, 'billetera-ganado', bs(datos.ganado)],
        ].map(([a, b, color, id, enBs]) => (
          <View key={id} style={[tarjeta, { flex: 1, gap: 4 }]} testID={id}>
            <Text style={{ color: GRIS, fontWeight: '600', fontSize: 13 }}>{a}</Text>
            <Text style={{ color, fontWeight: '800', fontSize: 20 }}>{b}</Text>
            {enBs ? <Text style={{ color: GRIS, fontSize: 12 }}>{enBs}</Text> : null}
          </View>
        ))}
      </View>

      {datos.historial.length === 0 ? (
        <Text style={{ color: GRIS }} testID="billetera-vacia">
          {t.sinNada}
        </Text>
      ) : (
        <>
          <Text style={{ fontSize: 16, fontWeight: '800', color: C.secundario }}>{t.porMes}</Text>
          <View style={tarjeta}>
            {datos.meses.map((m) => {
              const partes = partesDelMes(m);
              return (
                <View
                  key={`${m.mes}-${m.moneda}`}
                  style={{
                    gap: 8,
                    borderBottomWidth: 1,
                    borderBottomColor: LINEA,
                    paddingBottom: 12,
                  }}
                  testID={`billetera-mes-${m.mes}-${m.moneda}`}
                >
                  {fila(nombreMesBilletera(m.mes, idioma), dinero(m.total, m.moneda), true, VERDE)}
                  <View
                    style={{
                      height: 8,
                      borderRadius: 99,
                      backgroundColor: LINEA,
                      overflow: 'hidden',
                      flexDirection: 'row',
                    }}
                  >
                    <View style={{ width: `${partes.venta}%`, backgroundColor: ROJO }} />
                    <View style={{ width: `${partes.equipo}%`, backgroundColor: AZUL }} />
                  </View>
                  {fila(t.venta(datos.pctVenta), dinero(m.venta, m.moneda))}
                  {fila(t.equipo(datos.pctEquipo), dinero(m.equipo, m.moneda))}
                </View>
              );
            })}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
              {[
                [t.leyendaVenta, ROJO],
                [t.leyendaEquipo, AZUL],
              ].map(([a, color]) => (
                <View key={a} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: color }} />
                  <Text style={{ color: GRIS, fontSize: 12, flexShrink: 1 }}>{a}</Text>
                </View>
              ))}
            </View>
          </View>

          <Text style={{ fontSize: 16, fontWeight: '800', color: C.secundario }}>
            {t.liquidaciones}
          </Text>
          <View style={tarjeta} testID="billetera-historial">
            {datos.historial.map((f, i) => {
              const p = PILDORA[f.estado] ?? PILDORA.por_pagar!;
              return (
                <View
                  key={f.id ?? `${f.semana}-${f.origen}-${f.moneda}-${f.estado}`}
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 8,
                    borderTopWidth: i === 0 ? 0 : 1,
                    borderTopColor: LINEA,
                    paddingTop: i === 0 ? 0 : 10,
                  }}
                  testID={`billetera-liq-${f.semana}-${f.origen}`}
                >
                  <View style={{ flex: 1, minWidth: 140 }}>
                    <Text style={{ color: C.secundario }}>
                      {t.semanaDel(fechaSemanaBilletera(f.semana, idioma))}
                    </Text>
                    <Text style={{ color: GRIS, fontSize: 12 }}>{detalleFila(f, t)}</Text>
                  </View>
                  <Text style={{ fontWeight: '800', color: C.secundario }}>
                    {dinero(f.total, f.moneda)}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontWeight: '700',
                      fontSize: 12,
                      paddingHorizontal: 9,
                      paddingVertical: 3,
                      borderRadius: 999,
                      overflow: 'hidden',
                      color: p.texto,
                      backgroundColor: p.fondo,
                    }}
                  >
                    {new Map(Object.entries(t.estados)).get(f.estado) ?? f.estado}
                  </Text>
                </View>
              );
            })}
          </View>
        </>
      )}

      {ventas &&
      (ventas.cobrado.ventas > 0 || ventas.entregado.usd > 0 || ventas.entregado.bs > 0) ? (
        <>
          <Text style={{ fontSize: 16, fontWeight: '800', color: C.secundario }}>
            {t.ventasTitulo}
          </Text>
          <View style={tarjeta} testID="billetera-ventas">
            {fila(t.ventasDolares, dinero(ventas.cobrado.usd))}
            {ventas.cobrado.bs > 0
              ? fila(t.ventasBolivares, dinero(ventas.cobrado.bs, 'VES'))
              : null}
            {ventas.prepago
              ? null
              : fila(t.ventasEntregado, dinero(ventas.entregado.usd + ventas.entregado.usdDeBs))}
            <View style={{ borderTopWidth: 1, borderTopColor: LINEA, paddingTop: 10 }}>
              {fila(
                t.ventasEnTuPoder,
                [
                  dinero(ventas.enSuPoder.usd),
                  ventas.enSuPoder.bs ? dinero(ventas.enSuPoder.bs, 'VES') : null,
                ]
                  .filter(Boolean)
                  .join(' · '),
                true,
                AZUL,
              )}
            </View>
            {ventas.prepago ? (
              <Text style={{ color: GRIS, fontSize: 12 }}>{t.ventasPrepago}</Text>
            ) : null}
          </View>
        </>
      ) : null}
    </View>
  );
}

/** El renglón chico de cada liquidación: de dónde sale y, si no está pagada, en qué va. */
function detalleFila(f: FilaBilleteraGerente, t: (typeof TEXTOS_BILLETERA_GERENTE)['es']) {
  const origen = f.origen === 'venta' ? t.deVenta : t.deEquipo;
  if (f.estado === 'en_curso') return `${origen} · ${t.seVaSumando}`;
  if (f.estado === 'calculando') return `${origen} · ${t.calculandoAyuda}`;
  if (f.referencia === 'SUMADA-AL-SALDO') return `${origen} · ${t.sumadaAlSaldo}`;
  return origen;
}
