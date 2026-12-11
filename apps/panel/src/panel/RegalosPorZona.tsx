import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { AyudaAqui } from './AyudaAqui';
import { Insignia } from './diseno/Insignia';
import { pedir } from './api';

/**
 * C-REGALOS-TOPE-ZONA (9 dic 2026, orden de Richard por Gerencia) — todos los países, por zona. En
 * Configuración, qué programas de regalo hay ENCENDIDOS en cada zona (bienvenida y fidelidad de los
 * clientes, arranque de los conductores, bienvenida de los comercios, cupos de campaña), con lo
 * gastado, y la suma de la zona frente al tope (100 USD de presupuesto, 25 USD al día). Encender o
 * subir lo firma solo el dueño: aquí se ve si quien mira lo es. Solo lee.
 */
const T = {
  es: {
    titulo: 'Regalos encendidos por zona',
    ayuda:
      'Cada zona con sus regalos encendidos y lo gastado. Encender o subir un regalo, o pasar el tope de la zona, lo firma solo el dueño de Divoox.',
    tope: (p: string, d: string) =>
      `Tope de la zona sin firma del dueño: ${p} en total y ${d} al día.`,
    eresDueno: 'Eres el dueño: tus cambios piden tu motivo y quedan en la auditoría.',
    noDueno: 'Puedes apagar o bajar un regalo. Para encenderlo o subirlo, pídeselo al dueño.',
    ninguno: 'Ninguna zona tiene regalos encendidos.',
    suma: (p: string, d: string) =>
      `Suma de la zona: ${p} de presupuesto · ${d} al día como máximo`,
    pasa: 'Pasa el tope: lo firmó el dueño',
    gastado: (g: string, p: string, pct: number) => `Gastado ${g} de ${p} (${pct} %)`,
    hoy: (g: string) => `Últimas 24 horas: ${g}`,
    alerta: 'Llegó al 80 %',
    programas: {
      clientes_bienvenida: 'Bienvenida de clientes',
      clientes_fidelidad: 'Fidelidad de clientes',
      conductor_nuevo: 'Arranque de conductores',
      comercio_nuevo: 'Bienvenida de comercios',
      campana_clientes: 'Cupos de campaña: clientes',
      campana_motos: 'Cupos de campaña: motos',
      campana_autos: 'Cupos de campaña: autos',
    } as Record<string, string>,
    cargando: 'Cargando…',
  },
  en: {
    titulo: 'Gifts turned on by zone',
    ayuda:
      'Each zone with its gifts that are on and what they spent. Turning on or raising a gift, or going over the zone limit, can only be signed by the Divoox owner.',
    tope: (p: string, d: string) =>
      `Zone limit without the owner’s signature: ${p} in total and ${d} a day.`,
    eresDueno: 'You’re the owner: your changes ask for your reason and go into the audit log.',
    noDueno: 'You can turn a gift off or lower it. To turn it on or raise it, ask the owner.',
    ninguno: 'No zone has gifts turned on.',
    suma: (p: string, d: string) => `Zone total: ${p} budget · up to ${d} a day`,
    pasa: 'Over the limit: signed by the owner',
    gastado: (g: string, p: string, pct: number) => `Spent ${g} of ${p} (${pct}%)`,
    hoy: (g: string) => `Last 24 hours: ${g}`,
    alerta: 'Reached 80%',
    programas: {
      clientes_bienvenida: 'Customer welcome',
      clientes_fidelidad: 'Customer loyalty',
      conductor_nuevo: 'Driver starter',
      comercio_nuevo: 'Merchant welcome',
      campana_clientes: 'Campaign spots: customers',
      campana_motos: 'Campaign spots: motorcycles',
      campana_autos: 'Campaign spots: cars',
    } as Record<string, string>,
    cargando: 'Loading…',
  },
};

type Programa = {
  programa: string;
  zonaId: string;
  activo: boolean;
  monto: number;
  presupuesto: number;
  diario: number | null;
  moneda: string;
  gastado: number;
  gastado24h: number | null;
};
type Zona = { id: string; nombre: string; pais: string; moneda: string | null };
type Datos = {
  programas: Programa[];
  zonas: Zona[];
  tope: { moneda: string; presupuesto: number; diario: number };
  dueno: boolean;
};

const diarioDe = (p: Programa) =>
  p.diario == null ? p.presupuesto : Math.min(p.diario, p.presupuesto);

export function RegalosPorZona({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<Datos>('GET', '/datos/admin/regalos-zona')
      .then((d) => vivo && setDatos(d))
      .catch((x: unknown) => vivo && setError(x instanceof ErrorApi ? x.message : String(x)));
    return () => {
      vivo = false;
    };
  }, []);
  const dinero = (c: number, moneda = 'USD') => formatearMonto(c, moneda, idioma);
  const activos = (datos?.programas ?? []).filter((p) => p.activo);
  const porZona = new Map<string, Programa[]>();
  for (const p of activos) porZona.set(p.zonaId, [...(porZona.get(p.zonaId) ?? []), p]);
  const nombre = (id: string) => datos?.zonas.find((z) => z.id === id)?.nombre ?? id;
  return (
    <section
      id="regalos-zona"
      className="tarjeta-form"
      aria-labelledby="regalos-zona-titulo"
      data-testid="regalos-por-zona"
    >
      <h2 id="regalos-zona-titulo">
        {t.titulo}
        <AyudaAqui guia="zone-gift-limits" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {!datos ? (
        error ? null : (
          <p className="pista">{t.cargando}</p>
        )
      ) : (
        <>
          <p className="pista">
            {t.tope(dinero(datos.tope.presupuesto), dinero(datos.tope.diario))}
          </p>
          <p>
            <Insignia
              tono={datos.dueno ? 'hecho' : 'apagado'}
              testId="regalos-zona-dueno"
              clase="frase-larga"
            >
              {datos.dueno ? t.eresDueno : t.noDueno}
            </Insignia>
          </p>
          {porZona.size === 0 ? <p className="pista">{t.ninguno}</p> : null}
          <div className="formulario">
            {[...porZona.entries()]
              .sort((a, b) => nombre(a[0]).localeCompare(nombre(b[0])))
              .map(([zonaId, lista]) => {
                const enUsd = lista.filter((p) => p.moneda.toUpperCase() === 'USD');
                const total = enUsd.reduce((s, p) => s + p.presupuesto, 0);
                const dia = enUsd.reduce((s, p) => s + diarioDe(p), 0);
                const pasa = total > datos.tope.presupuesto || dia > datos.tope.diario;
                return (
                  <div key={zonaId} className="flex-tarjeta" data-testid={`regalos-zona-${zonaId}`}>
                    <h3>{nombre(zonaId)}</h3>
                    {enUsd.length ? (
                      <p className="pista">
                        {t.suma(dinero(total), dinero(dia))}{' '}
                        {pasa ? <Insignia tono="pendiente">{t.pasa}</Insignia> : null}
                      </p>
                    ) : null}
                    {lista.map((p) => {
                      const pct = p.presupuesto
                        ? Math.min(100, Math.round((p.gastado / p.presupuesto) * 100))
                        : 0;
                      return (
                        <div key={p.programa} data-testid={`regalo-${zonaId}-${p.programa}`}>
                          <p>
                            <strong>
                              {new Map(Object.entries(t.programas)).get(p.programa) ?? p.programa}
                            </strong>{' '}
                            · {dinero(p.monto, p.moneda)}{' '}
                            {pct >= 80 ? <Insignia tono="problema">{t.alerta}</Insignia> : null}
                          </p>
                          <div
                            className="barra-activacion-progreso"
                            role="progressbar"
                            aria-valuemin={0}
                            aria-valuemax={p.presupuesto}
                            aria-valuenow={p.gastado}
                            aria-label={t.gastado(
                              dinero(p.gastado, p.moneda),
                              dinero(p.presupuesto, p.moneda),
                              pct,
                            )}
                          >
                            <span style={{ width: `${pct}%` }} />
                          </div>
                          <p className="pista">
                            {t.gastado(
                              dinero(p.gastado, p.moneda),
                              dinero(p.presupuesto, p.moneda),
                              pct,
                            )}
                            {p.gastado24h != null
                              ? ` · ${t.hoy(dinero(p.gastado24h, p.moneda))}`
                              : ''}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
          </div>
        </>
      )}
    </section>
  );
}
