import { useEffect, useState } from 'react';
import { Share, View } from 'react-native';
import {
  type Api,
  type Idioma,
  type MesResumen,
  csvResumenAnual,
  enIdioma,
  formatearMonto,
} from '@tumbite/compartido';
import { Boton, C, e, Text } from '@tumbite/movil';
import { textosResumenAnual } from './resumenAnualTextos';

const T = {
  es: {
    titulo: 'Tu año',
    entrega: 'entrega',
    entregas: 'entregas',
    compartir: 'Compartir para mi contador (CSV)',
    sin: 'Este resumen anual solo incluye entregas de pedidos. Las carreras aparecen en el informe de arriba.',
  },
  en: {
    titulo: 'Your year',
    entrega: 'delivery',
    entregas: 'deliveries',
    compartir: 'Share with my accountant (CSV)',
    sin: 'This annual summary only covers order deliveries. See the report above for rides.',
  },
};

/** C-RESUMEN-ANUAL: el resumen del año, como el de Dasher, con el CSV para el contador. */
export function ResumenAnual({
  api,
  idioma,
  millas,
}: {
  api: Api;
  idioma: Idioma;
  /** C-RESUMEN-ANUAL-POR-PAIS: lo decide el país del conductor (usaMillas). */
  millas: boolean;
}) {
  const t = enIdioma(T, idioma);
  const u = textosResumenAnual(idioma, millas);
  const [d, setD] = useState<{
    anio: number;
    meses: MesResumen[];
    total: { entregas: number; millas: number };
  } | null>(null);
  useEffect(() => {
    let vivo = true;
    void api
      .pedir<NonNullable<typeof d>>('GET', '/datos/repartidor/resumen-anual')
      .then((r) => {
        if (vivo) setD(r);
      })
      .catch((x: unknown) => console.warn('resumen anual', x));
    return () => {
      vivo = false;
    };
  }, [api]);
  if (!d) return null;
  const mesNombre = (m: string) =>
    new Date(`${m}-15T12:00:00Z`).toLocaleDateString(idioma === 'en' ? 'en-US' : 'es-US', {
      month: 'long',
    });
  return (
    <View style={e.tarjeta} testID="resumen-anual">
      <Text style={{ fontWeight: '800', fontSize: 17 }}>
        {t.titulo} {d.anio}
      </Text>
      <Text style={{ color: '#666B73', marginVertical: 6 }}>{u.ayuda}</Text>
      {d.meses.length === 0 ? <Text style={{ color: '#666B73' }}>{t.sin}</Text> : null}
      {d.meses.map((m) => (
        <View
          key={m.mes}
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            paddingVertical: 6,
            gap: 8,
          }}
        >
          <Text style={{ fontWeight: '700', textTransform: 'capitalize', flexShrink: 1 }}>
            {mesNombre(m.mes)}
          </Text>
          <Text style={{ color: '#666B73' }}>
            {m.entregas} {m.entregas === 1 ? t.entrega : t.entregas} · {millas ? m.millas : m.km}{' '}
            {u.unidad}
          </Text>
          {/* C-GANANCIA-EN-VERDE: lo ganado, en verde. */}
          <Text style={{ fontWeight: '700', color: C.exito }}>
            {m.ganado.map((g) => formatearMonto(g.total, g.moneda, idioma)).join(' · ')}
          </Text>
        </View>
      ))}
      {d.meses.length ? (
        <Boton
          texto={t.compartir}
          secundario
          alTocar={() =>
            void Share.share({ message: csvResumenAnual(d.meses, idioma) }).catch(() => undefined)
          }
        />
      ) : null}
    </View>
  );
}
