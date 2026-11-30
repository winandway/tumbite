import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { type Api, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { C, Text } from '@tumbite/movil';

/**
 * 0.5b-3 (30 nov 2026) — todos los países. «Metas con bono» en Ganancias de Driver, como los Desafíos
 * de Dasher y las Misiones de Uber: cada meta vigente de su ciudad con su barra de avance, cuánto le
 * falta, el bono y hasta cuándo. Al cumplirla, el bono entra solo a su saldo (lo hace el servidor).
 * Sin metas vigentes no se muestra nada (nada de «pronto»).
 */
type Meta = {
  id: string;
  nombre: string;
  objetivo: number;
  hechos: number;
  bono: number;
  moneda: string;
  fin: string;
  cobrado: boolean;
  agotada: boolean;
};

const T = {
  es: {
    titulo: 'Metas con bono',
    faltan: (n: number) => (n === 1 ? 'Te falta 1 para el bono' : `Te faltan ${n} para el bono`),
    cobrado: 'Cumpliste: el bono ya está en tu saldo',
    cumplida: 'Cumpliste: el bono entra a tu saldo en unos minutos',
    agotada: 'Esta meta ya repartió todos sus bonos',
    hasta: (f: string) => `Hasta el ${f}`,
    bono: (m: string) => `Bono de ${m}`,
  },
  en: {
    titulo: 'Goals with a bonus',
    faltan: (n: number) => (n === 1 ? '1 more to get the bonus' : `${n} more to get the bonus`),
    cobrado: 'Done: the bonus is in your balance',
    cumplida: 'Done: the bonus goes into your balance in a few minutes',
    agotada: 'This goal already gave out all its bonuses',
    hasta: (f: string) => `Until ${f}`,
    bono: (m: string) => `${m} bonus`,
  },
};

function fechaCorta(f: string, idioma: Idioma) {
  const d = new Date(`${f.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime())
    ? f.slice(0, 10)
    : d.toLocaleDateString(idioma === 'en' ? 'en-US' : 'es', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      });
}

export function MetasBono({ api, idioma }: { api: Api; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [metas, setMetas] = useState<Meta[]>([]);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ metas: Meta[] }>('GET', '/datos/repartidor/metas')
      .then((r) => {
        if (vivo) setMetas(r.metas);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api]);
  if (!metas.length) return null;
  return (
    <View style={{ gap: 8 }} testID="metas-bono">
      <Text style={{ fontWeight: '800', fontSize: 18, color: C.secundario }}>{t.titulo}</Text>
      {metas.map((m) => {
        const pct = Math.round((Math.min(m.hechos, m.objetivo) / m.objetivo) * 100);
        return (
          <View
            key={m.id}
            testID={`meta-${m.id}`}
            style={{
              borderWidth: 1,
              borderColor: '#2a2a2a',
              borderRadius: 12,
              padding: 12,
              gap: 6,
              backgroundColor: '#fff',
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ flex: 1, fontWeight: '800', color: C.secundario }}>{m.nombre}</Text>
              <Text style={{ fontWeight: '800', color: C.exito }}>
                {t.bono(formatearMonto(m.bono, m.moneda, idioma))}
              </Text>
            </View>
            <View
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: m.objetivo, now: m.hechos }}
              style={{ height: 8, borderRadius: 4, backgroundColor: '#E6E7EA', overflow: 'hidden' }}
            >
              <View style={{ width: `${pct}%`, height: 8, backgroundColor: C.exito }} />
            </View>
            <Text style={{ color: m.cobrado ? C.exito : m.agotada ? '#8A5A00' : C.secundario }}>
              {m.hechos} / {m.objetivo} ·{' '}
              {m.cobrado
                ? t.cobrado
                : m.agotada
                  ? t.agotada
                  : m.hechos >= m.objetivo
                    ? t.cumplida
                    : t.faltan(m.objetivo - m.hechos)}
            </Text>
            <Text style={{ color: '#666B73', fontSize: 12 }}>
              {t.hasta(fechaCorta(m.fin, idioma))}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
