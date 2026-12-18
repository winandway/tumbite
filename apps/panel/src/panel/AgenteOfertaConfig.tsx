import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';

/**
 * C-AGENTE-OFERTA (17 dic 2026, orden de Richard por Gerencia). «Agente de oferta» en Configuración: si un
 * viaje lleva unos 45 segundos buscando y no hay conductores conectados cerca, avisa en escalera a los
 * conductores desconectados de ese servicio y esa ciudad. Interruptor general, por país y por ciudad
 * (encendido en Venezuela) y los topes para no molestar. Se cambia al instante, sin compilar.
 */
type Ajustes = {
  encendido: boolean;
  paises: string[];
  zonasEncendidas: string[];
  zonasApagadas: string[];
  minViajes: number;
  porPersonaDia: number;
  minutosEntreAvisos: number;
  extrasPorZonaDia: number;
  [clave: string]: unknown;
};
type Estado = {
  ajustes: Ajustes;
  resumen: {
    hoy: number;
    hoyConectados: number;
    semana: number;
    semanaConectados: number;
    escalados: number;
  };
  zonas: { id: string; nombre: string; pais: string }[];
};

const T = {
  es: {
    titulo: 'Avisos de oferta',
    ayuda:
      'Solo cuando hay demanda real: si varios viajes llevan unos 45 segundos buscando y hay más viajes que conductores conectados cerca, avisa a los conductores desconectados de ese servicio y de esa ciudad, del más cercano al más lejos. Primero la notificación de la app; si a los 2 minutos sigue faltando, SMS o WhatsApp a pocos. También le dice al Gerente cuántos viajes esperan. Nunca de madrugada, salvo a quien trabaja a esa hora.',
    general: 'Encendido',
    paises: 'Países encendidos',
    ciudades: 'Ciudades',
    ciudadEncendida: 'Encendida',
    ciudadApagada: 'Apagada aquí',
    topes: 'Topes para no molestar',
    minViajes: 'Viajes esperando para avisar (mínimo)',
    porPersonaDia: 'Avisos por persona al día',
    minutosEntre: 'Minutos entre un aviso y otro',
    extras: 'SMS y WhatsApp por ciudad al día',
    guardar: 'Guardar',
    resumen: (r: Estado['resumen']) =>
      `Últimos 7 días: ${r.semana} avisos, ${r.semanaConectados} se conectaron después; ${r.escalados} por SMS o WhatsApp. Hoy: ${r.hoy} avisos, ${r.hoyConectados} conectados.`,
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    guardado: 'Guardado. Se aplica en la siguiente vuelta del reloj.',
    falla: 'No se pudo guardar. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Supply alerts',
    ayuda:
      'Only when demand is real: if several rides have been searching for about 45 seconds and there are more rides than drivers online nearby, it alerts offline drivers of that service and city, nearest first. App notification first; if it is still short after 2 minutes, SMS or WhatsApp to a few. It also tells the city manager how many rides are waiting. Never at night, except to people who work at that hour.',
    general: 'On',
    paises: 'Countries on',
    ciudades: 'Cities',
    ciudadEncendida: 'On',
    ciudadApagada: 'Off here',
    topes: 'Limits so it does not bother anyone',
    minViajes: 'Rides waiting before alerting (minimum)',
    porPersonaDia: 'Alerts per person per day',
    minutosEntre: 'Minutes between one alert and the next',
    extras: 'SMS and WhatsApp per city per day',
    guardar: 'Save',
    resumen: (r: Estado['resumen']) =>
      `Last 7 days: ${r.semana} alerts, ${r.semanaConectados} went online afterwards; ${r.escalados} by SMS or WhatsApp. Today: ${r.hoy} alerts, ${r.hoyConectados} online.`,
    sinPermiso: 'Only people with configuration permission can change it.',
    guardado: 'Saved. It applies on the next clock round.',
    falla: 'Could not save. Try again.',
  },
};

function nombrePais(codigo: string, idioma: Idioma) {
  try {
    return new Intl.DisplayNames([idioma], { type: 'region' }).of(codigo) ?? codigo;
  } catch {
    return codigo;
  }
}

export function AgenteOfertaConfig({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const cargar = useCallback(() => {
    pedir<Estado>('GET', '/datos/admin/agente-oferta')
      .then(setEstado)
      .catch((e: unknown) => console.error('agente de oferta', e));
  }, []);
  useEffect(cargar, [cargar]);

  async function guardar(cambio: Partial<Ajustes>) {
    if (!estado) return;
    setEnviando(true);
    setAviso(null);
    try {
      await pedir('PUT', '/datos/admin/agente-oferta', { ...estado.ajustes, ...cambio });
      setAviso({ ok: true, texto: t.guardado });
      cargar();
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla });
    } finally {
      setEnviando(false);
    }
  }

  const a = estado?.ajustes;
  const paises = estado ? [...new Set(estado.zonas.map((z) => z.pais))].sort() : [];
  const encendidaZona = (id: string) =>
    Boolean(
      a &&
      a.encendido &&
      !a.zonasApagadas.includes(id) &&
      (a.zonasEncendidas.includes(id) || a.paises.includes(id.slice(0, 2).toUpperCase())),
    );
  /** Enciende o apaga UNA ciudad sin tocar las demás de su país. */
  function cambiarCiudad(id: string, encender: boolean) {
    if (!a) return;
    const pais = id.slice(0, 2).toUpperCase();
    const delPais = a.paises.includes(pais);
    const quitar = (l: string[]) => l.filter((x) => x !== id);
    void guardar(
      encender
        ? {
            zonasApagadas: quitar(a.zonasApagadas),
            zonasEncendidas: delPais
              ? quitar(a.zonasEncendidas)
              : [...quitar(a.zonasEncendidas), id],
          }
        : {
            zonasEncendidas: quitar(a.zonasEncendidas),
            zonasApagadas: delPais ? [...quitar(a.zonasApagadas), id] : quitar(a.zonasApagadas),
          },
    );
  }
  function cambiarPais(pais: string, encender: boolean) {
    if (!a) return;
    void guardar({
      paises: encender ? [...a.paises, pais] : a.paises.filter((p) => p !== pais),
    });
  }
  function numero(
    clave: 'minViajes' | 'porPersonaDia' | 'minutosEntreAvisos' | 'extrasPorZonaDia',
    v: string,
  ) {
    const n = Math.round(Number(v));
    if (Number.isFinite(n)) void guardar({ [clave]: n });
  }

  return (
    <section
      className="tarjeta-form"
      aria-labelledby="agente-oferta-titulo"
      data-testid="agente-oferta"
    >
      <h2 id="agente-oferta-titulo">
        {t.titulo}
        <AyudaAqui guia="agente-oferta" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {estado && a ? (
        <>
          <label className="casilla-fila">
            <input
              type="checkbox"
              role="switch"
              checked={a.encendido}
              disabled={!puede || enviando}
              onChange={(e) => void guardar({ encendido: e.target.checked })}
              data-testid="agente-oferta-general"
            />{' '}
            {t.general}
          </label>
          <h3>{t.paises}</h3>
          {paises.map((p) => (
            <label key={p} className="casilla-fila">
              <input
                type="checkbox"
                role="switch"
                checked={a.paises.includes(p)}
                disabled={!puede || enviando}
                onChange={(e) => cambiarPais(p, e.target.checked)}
                data-testid={`agente-oferta-pais-${p}`}
              />{' '}
              {nombrePais(p, idioma)}
            </label>
          ))}
          <h3>{t.ciudades}</h3>
          {estado.zonas.map((z) => (
            <label key={z.id} className="casilla-fila">
              <input
                type="checkbox"
                role="switch"
                checked={encendidaZona(z.id)}
                disabled={!puede || enviando || !a.encendido}
                onChange={(e) => cambiarCiudad(z.id, e.target.checked)}
                data-testid={`agente-oferta-ciudad-${z.id}`}
              />{' '}
              {z.nombre}{' '}
              <span className="suave">
                · {encendidaZona(z.id) ? t.ciudadEncendida : t.ciudadApagada}
              </span>
            </label>
          ))}
          <h3>{t.topes}</h3>
          {(
            [
              ['minViajes', t.minViajes, 1, 50, a.minViajes],
              ['porPersonaDia', t.porPersonaDia, 1, 10, a.porPersonaDia],
              ['minutosEntreAvisos', t.minutosEntre, 10, 1440, a.minutosEntreAvisos],
              ['extrasPorZonaDia', t.extras, 0, 300, a.extrasPorZonaDia],
            ] as const
          ).map(([clave, etiqueta, min, max, valor]) => (
            <label key={clave} className="campo-fila">
              {etiqueta}{' '}
              <input
                type="number"
                min={min}
                max={max}
                defaultValue={valor}
                disabled={!puede || enviando}
                onBlur={(e) => {
                  if (Number(e.target.value) !== valor) numero(clave, e.target.value);
                }}
                data-testid={`agente-oferta-${clave}`}
              />
            </label>
          ))}
          <p className="suave">{t.resumen(estado.resumen)}</p>
        </>
      ) : null}
      {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
      {aviso ? (
        <p
          className={aviso.ok ? 'texto-exito' : 'error-general'}
          role={aviso.ok ? 'status' : 'alert'}
        >
          {aviso.texto}
        </p>
      ) : null}
    </section>
  );
}
