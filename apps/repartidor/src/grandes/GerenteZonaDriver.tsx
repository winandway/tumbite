import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  ACUERDO_GERENTE_VERSION,
  type Api,
  ErrorApi,
  type Idioma,
  enIdioma,
  formatearMonto,
} from '@tumbite/compartido';
import { Boton, C, Text } from '@tumbite/movil';
import { BilleteraGerenteDriver } from './BilleteraGerenteDriver';
import {
  type GerenteDriver,
  T_GERENTE,
  estadoLiquidacion,
  fechaGerenteDriver,
  necesitaAcuerdo,
  textoAcuerdo,
  textoGana,
} from './gerenteZonaTextos';

/**
 * C-GERENTE-ZONA (30 nov 2026) — todos los países. Lo del cargo en «Mi equipo» del Gerente de Zona
 * (Driver en el celular y en la web, el mismo código): la tarjeta del acuerdo con «Acepto» cuando
 * falta el vigente, y «Mis ganancias de Gerente de Zona» (semana en curso y últimas liquidaciones con
 * su estado). Solo lee lo suyo: el servidor decide quién es Gerente.
 */
const tarjeta = {
  borderWidth: 1,
  borderColor: '#2a2a2a',
  borderRadius: 12,
  padding: 12,
  gap: 8,
  backgroundColor: '#fff',
} as const;
const GRIS = '#666B73';
const AMBAR = '#8A5A00';

/** El cargo del que entra (null si no es Gerente) y aceptar el acuerdo. */
export function useGerenteZona(api: Api) {
  const [g, setG] = useState<GerenteDriver | null>(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [aceptado, setAceptado] = useState(false);
  useEffect(() => {
    let vivo = true;
    api
      // C-ACUERDO-FUNDADOR: `?acuerdo=2` pide el texto vigente del acuerdo al servidor.
      .pedir<{ gerente?: GerenteDriver | null }>('GET', '/datos/repartidor/mi-equipo?acuerdo=2')
      .then((r) => {
        if (vivo) setG(r.gerente ?? null);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, [api]);
  const aceptar = useCallback(async () => {
    setEnviando(true);
    setError('');
    try {
      const r = await api.pedir<{ aceptadoEn: string }>(
        'POST',
        '/datos/repartidor/mi-equipo/acuerdo',
        { version: ACUERDO_GERENTE_VERSION },
      );
      setG((x) =>
        x ? { ...x, acuerdo: { version: ACUERDO_GERENTE_VERSION, aceptadoEn: r.aceptadoEn } } : x,
      );
      setAceptado(true);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setEnviando(false);
    }
  }, [api]);
  return { g, error, enviando, aceptado, aceptar };
}

/** La tarjeta del acuerdo, arriba de todo, solo si falta aceptar el vigente. */
export function AcuerdoGerente({
  estado,
  idioma,
}: {
  estado: ReturnType<typeof useGerenteZona>;
  idioma: Idioma;
}) {
  const t = enIdioma(T_GERENTE, idioma);
  const { g, enviando, aceptado, aceptar, error } = estado;
  if (!g) return null;
  if (aceptado && !necesitaAcuerdo(g))
    return (
      <Text style={{ color: C.exito, fontWeight: '700' }} testID="gerente-acuerdo-listo">
        {t.aceptado}
      </Text>
    );
  if (!necesitaAcuerdo(g)) return null;
  return (
    <View style={[tarjeta, { borderColor: C.secundario }]} testID="gerente-acuerdo">
      <Text style={{ fontSize: 18, fontWeight: '800', color: C.secundario }}>
        {t.acuerdoTitulo}
      </Text>
      <Text style={{ color: GRIS }}>{t.acuerdoAyuda}</Text>
      <Text style={{ color: C.secundario, lineHeight: 21 }} testID="gerente-acuerdo-texto">
        {textoAcuerdo(g, idioma)}
      </Text>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
          {error}
        </Text>
      ) : null}
      <Boton
        texto={t.acepto}
        exito
        cargando={enviando}
        alTocar={() => void aceptar()}
        testID="gerente-acepto"
      />
    </View>
  );
}

/** «Mis ganancias de Gerente de Zona»: lo de esta semana y las últimas liquidaciones. */
export function GananciasGerente({
  estado,
  idioma,
}: {
  estado: ReturnType<typeof useGerenteZona>;
  idioma: Idioma;
}) {
  const t = enIdioma(T_GERENTE, idioma);
  const { g } = estado;
  if (!g) return null;
  const semana = g.ganancias?.semanaEnCurso ?? [];
  const liquidaciones = g.ganancias?.liquidaciones ?? [];
  const dinero = (m: number, moneda: string) => {
    try {
      return formatearMonto(m, moneda, idioma);
    } catch {
      return '—';
    }
  };
  const fila = (etiqueta: string, valor: string, fuerte = false) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
      <Text style={{ flex: 1, color: fuerte ? C.secundario : GRIS }}>{etiqueta}</Text>
      <Text style={{ fontWeight: fuerte ? '800' : '600', color: fuerte ? C.exito : C.secundario }}>
        {valor}
      </Text>
    </View>
  );
  return (
    <View style={tarjeta} testID="gerente-ganancias">
      <Text style={{ fontSize: 18, fontWeight: '800', color: C.secundario }}>{t.ganancias}</Text>
      <Text style={{ color: GRIS }}>
        {new Map(Object.entries(t.cargos)).get(g.cargo) ?? g.cargo} · {g.zona.nombre}
      </Text>
      <Text style={{ color: C.secundario }} testID="gerente-gana">
        {textoGana(g, idioma)}
      </Text>
      {necesitaAcuerdo(g) ? (
        <Text style={{ color: AMBAR, fontWeight: '700' }}>{t.faltaAcuerdo}</Text>
      ) : null}
      {g.ganancias?.billetera ? (
        // C-BILLETERA-GANANCIAS: la billetera nueva (todo lo ganado y no pagado, sin cortes de semana).
        <BilleteraGerenteDriver datos={g.ganancias.billetera} idioma={idioma} />
      ) : (
        <>
          <Text style={{ fontWeight: '800', color: C.secundario, marginTop: 4 }}>{t.semana}</Text>
          {semana.length ? (
            semana.map((l) => (
              <View key={l.moneda} style={{ gap: 4 }} testID={`gerente-semana-${l.moneda}`}>
                {fila(t.deEquipo, dinero(l.montoEquipo, l.moneda))}
                {fila(t.total, dinero(l.total, l.moneda), true)}
              </View>
            ))
          ) : (
            <Text style={{ color: GRIS }}>{t.sinMovimiento}</Text>
          )}
          <Text style={{ fontWeight: '800', color: C.secundario, marginTop: 4 }}>
            {t.liquidaciones}
          </Text>
          {liquidaciones.length ? (
            liquidaciones.map((l) => {
              const e = estadoLiquidacion(l.estado, idioma);
              return (
                <View
                  key={l.id ?? `${l.semana}-${l.moneda}`}
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    borderTopWidth: 1,
                    borderTopColor: '#E3E4E6',
                    paddingTop: 6,
                  }}
                >
                  <Text style={{ flex: 1, minWidth: 140, color: C.secundario }}>
                    {t.semanaDel(fechaGerenteDriver(l.semana, idioma))}
                  </Text>
                  <Text style={{ fontWeight: '700', color: C.secundario }}>
                    {dinero(l.total, l.moneda)}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontWeight: '700',
                      fontSize: 12,
                      paddingHorizontal: 8,
                      paddingVertical: 2,
                      borderRadius: 999,
                      overflow: 'hidden',
                      color: e.tono === 'exito' ? C.exito : AMBAR,
                      backgroundColor: e.tono === 'exito' ? '#E8F4EC' : '#FFF6E0',
                    }}
                  >
                    {e.texto}
                  </Text>
                </View>
              );
            })
          ) : (
            <Text style={{ color: GRIS }}>{t.sinLiquidaciones}</Text>
          )}
        </>
      )}
    </View>
  );
}
