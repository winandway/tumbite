import { type IdiomaFlex, duracionEnPalabras, enIdiomaFlex, localeFlex } from '@tumbite/compartido';
import { useEffect, useState } from 'react';
import { fechaHoraLocal } from '@tumbite/compartido';
import { pedir } from '../../../panel/src/panel/api';
import { BASE_FLEX, type Contexto, mensajeDe } from './PanelEmpresa';

/**
 * C-FLEX-RUTA-CALLES (Flex Fase 7). Todos los países. Kilómetros, duración y hora estimada por
 * parada de la ruta. Mirar solo lee lo guardado; «Calcular tiempos reales» confirma con el orden de
 * ahora (si ya estaba calculado para ese orden, no vuelve a preguntar a Google).
 */
export const TEXTOS_RECORRIDO_CALLES = {
  es: {
    titulo: 'Recorrido por calles',
    sin: 'Todavía sin calcular. Se calcula solo al asignar u ofrecer la ruta.',
    calcular: 'Calcular tiempos reales',
    calculando: 'Calculando…',
    km: 'km',
    manejo: 'de manejo',
    google: 'Distancia y tiempo por calles, sin tráfico.',
    estimada: 'Estimación aproximada (no había consultas disponibles).',
    llegada: 'Llegada estimada',
  },
  en: {
    titulo: 'Route by road',
    sin: 'Not calculated yet. It’s calculated when you assign or offer the route.',
    calcular: 'Calculate real times',
    calculando: 'Calculating…',
    km: 'km',
    manejo: 'of driving',
    google: 'Road distance and time, without traffic.',
    estimada: 'Rough estimate (no lookups were available).',
    llegada: 'Estimated arrival',
  },
  zh: {
    titulo: '道路行驶路线',
    sin: '尚未计算。指派或发布线路时将自动计算。',
    calcular: '计算实际用时',
    calculando: '计算中…',
    km: '公里',
    manejo: '车程',
    google: '按道路计算的距离和用时，未计入路况。',
    estimada: '粗略估算（暂无可用的路线查询）。',
    llegada: '预计到达时间',
  },
};
const T = TEXTOS_RECORRIDO_CALLES;

type Calles = { fuente: 'google' | 'estimada'; metros: number; segundos: number };
type Horas = { paradaId: string; llegada: string }[];

export function textoKm(metros: number, idioma: IdiomaFlex) {
  return (metros / 1000).toLocaleString(localeFlex(idioma), {
    maximumFractionDigits: 1,
  });
}
/** C-DURACION-EN-PALABRAS: la misma pieza de todo el panel («1 hora y 30 minutos»). */
export function textoDuracion(segundos: number, idioma: IdiomaFlex = 'es') {
  const redondo = Math.round(segundos / 60) * 60;
  if (idioma === 'zh') return duracionEnChino(redondo);
  return duracionEnPalabras(redondo, idioma);
}

/** C-FLEX-IDIOMA-CHINO: la duración en chino («1 小时 30 分钟», «2 天 3 小时»). */
function duracionEnChino(segundos: number): string {
  const min = Math.max(0, Math.round(segundos / 60));
  if (min < 60) return `${min} 分钟`;
  const horas = Math.floor(min / 60);
  if (horas < 24) {
    const resto = min - horas * 60;
    return resto ? `${horas} 小时 ${resto} 分钟` : `${horas} 小时`;
  }
  const dias = Math.floor(horas / 24);
  const restoH = horas - dias * 24;
  return restoH ? `${dias} 天 ${restoH} 小时` : `${dias} 天`;
}

export function RecorridoCalles({
  ctx,
  rutaId,
  nombres,
  puedeCalcular,
}: {
  ctx: Contexto;
  rutaId: string;
  /** Nombre visible de cada parada, en orden (para la lista de horas). */
  nombres: { id: string; nombre: string }[];
  puedeCalcular: boolean;
}) {
  const idioma = ctx.idioma;
  const t = enIdiomaFlex(T, idioma);
  const [d, setD] = useState<{ calles: Calles | null; horas: Horas } | null>(null);
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const url = `${BASE_FLEX}/empresas/${ctx.empresa.id}/rutas/${rutaId}/calles`;
  useEffect(() => {
    pedir<{ calles: Calles | null; horas: Horas }>('GET', url)
      .then(setD)
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [url]);
  async function calcular() {
    setTrabajando(true);
    setError('');
    try {
      setD(await pedir('POST', url, {}));
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setTrabajando(false);
    }
  }
  const nombre = new Map(nombres.map((n) => [n.id, n.nombre]));
  return (
    <div className="flex-tarjeta">
      <h3>{t.titulo}</h3>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {d?.calles ? (
        <>
          <p>
            <strong>
              {textoKm(d.calles.metros, idioma)} {t.km}
            </strong>{' '}
            · {textoDuracion(d.calles.segundos, idioma)} {t.manejo}
          </p>
          <p className="pista">{d.calles.fuente === 'google' ? t.google : t.estimada}</p>
          <details>
            <summary>{t.llegada}</summary>
            <ol>
              {d.horas.map((h) => (
                <li key={h.paradaId}>
                  {nombre.get(h.paradaId) ?? ''} · {fechaHoraLocal(h.llegada, ctx.idioma)}
                </li>
              ))}
            </ol>
          </details>
        </>
      ) : d ? (
        <p className="pista">{t.sin}</p>
      ) : null}
      {puedeCalcular ? (
        <button
          type="button"
          className="boton secundario"
          disabled={trabajando}
          onClick={() => void calcular()}
        >
          {trabajando ? t.calculando : t.calcular}
        </button>
      ) : null}
    </div>
  );
}
