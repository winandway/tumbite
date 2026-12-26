import { useEffect, useState } from 'react';
import {
  enIdioma,
  enlaceWhatsappVehiculoSinFotos,
  type Idioma,
  nombreVehiculoSinFotos,
  type VehiculoSinFotos as Conductor,
} from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { pedir } from './api';
import { haceCuanto } from './armazon/Campana';
import { ListaCasos, TarjetaCaso, useFiltroCiudad } from './armazon/Piezas';

/**
 * C-VEHICULO-SIN-FOTOS (26 dic 2026, caso de Gerencia) — todos los países. La lista «Vehículo sin
 * fotos»: los conductores reales que guardaron su vehículo en Divoox Driver y no subieron la foto del
 * frente y todavía no han hecho ningún viaje. Cada uno en su tarjeta, con su ciudad, su celular y, dentro
 * de la tarjeta, el botón que le abre el WhatsApp con el mensaje ya escrito y el de llamarlo.
 *
 * La usan el panel de operaciones (dentro de «Cuentas trabadas», con el alcance de quien mira) y el
 * panel del Gerente de Zona (solo su ciudad; sin enlace a la ficha del equipo). Mirarla no escribe
 * nada y abrir el WhatsApp no manda nada: lo manda la persona desde su propio WhatsApp.
 */
const T = {
  es: {
    titulo: 'Vehículo sin fotos',
    detalle:
      'Guardaron su vehículo en Divoox Driver y no subieron la foto del frente. Les falta ese paso para terminar su registro y todavía no han hecho ningún viaje. Escríbeles o llámalos: el mensaje ya sale escrito.',
    vacio: 'Nadie tiene el vehículo guardado sin su foto.',
    cargando: 'Cargando la lista',
    error: 'No pudimos leer la lista. Vuelve a intentar en un momento.',
    guardado: 'Vehículo guardado',
    identidad: 'Identidad',
    app: 'Divoox Driver en su celular',
    si: 'Sí, con avisos',
    no: 'No registrada: los avisos de la app no le llegan',
    mensaje: 'Último mensaje sobre su vehículo',
    nunca: 'Ninguno',
    celular: 'Celular',
    sinCelular: 'Sin celular registrado',
    escribir: (n: string) => `Escribirle por WhatsApp a ${n}`,
    llamar: (n: string) => `Llamar a ${n}`,
    ficha: (n: string) => `Abrir la ficha de ${n}`,
    estados: new Map([
      ['aprobado', 'Aprobada'],
      ['pendiente', 'En revisión'],
      ['rechazado', 'Rechazada'],
      ['sin_enviar', 'Sin enviar'],
    ]),
  },
  en: {
    titulo: 'Vehicle with no photos',
    detalle:
      'They saved their vehicle in Divoox Driver but never uploaded the front photo. That step is missing to finish their sign-up, and they haven’t done a trip yet. Message or call them: the message is already written.',
    vacio: 'Nobody has a saved vehicle without its photo.',
    cargando: 'Loading the list',
    error: 'We couldn’t load the list. Try again in a moment.',
    guardado: 'Vehicle saved',
    identidad: 'Identity',
    app: 'Divoox Driver on their phone',
    si: 'Yes, with notifications',
    no: 'Not registered: app notifications don’t reach them',
    mensaje: 'Last message about their vehicle',
    nunca: 'None',
    celular: 'Phone',
    sinCelular: 'No phone on file',
    escribir: (n: string) => `Message ${n} on WhatsApp`,
    llamar: (n: string) => `Call ${n}`,
    ficha: (n: string) => `Open ${n}’s profile`,
    estados: new Map([
      ['aprobado', 'Approved'],
      ['pendiente', 'Under review'],
      ['rechazado', 'Rejected'],
      ['sin_enviar', 'Not submitted'],
    ]),
  },
};

const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] || nombre.trim();

export function VehiculosSinFotos({
  ruta,
  idioma,
  fichaBase,
  pedirLista = pedir,
  ocultarVacia = false,
}: {
  /** De dónde sale la lista (operaciones o el Gerente de Zona). */
  ruta: string;
  idioma: Idioma;
  /** La base del panel de operaciones, para abrir la ficha (el Gerente no la tiene). */
  fichaBase?: string;
  /** Con qué sesión se pide (la del panel de operaciones si no se da; el Gerente pasa la suya). */
  pedirLista?: <R>(metodo: 'GET', ruta: string) => Promise<R>;
  /** En el panel del Gerente: sin nadie en la lista (o mientras carga) no ocupa lugar. */
  ocultarVacia?: boolean;
}) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<Conductor[] | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    let vivo = true;
    pedirLista<{ conductores: Conductor[] }>('GET', ruta)
      .then((r) => {
        if (vivo) setLista(Array.isArray(r.conductores) ? r.conductores : []);
      })
      .catch(() => {
        if (vivo) setFallo(true);
      });
    return () => {
      vivo = false;
    };
  }, [ruta, pedirLista]);
  const { visibles, selector } = useFiltroCiudad(lista ?? [], idioma);
  if (ocultarVacia && !fallo && !lista?.length) return null;
  if (fallo)
    return (
      <p className="error-general" role="alert" data-testid="vehiculos-sin-fotos-error">
        {t.error}
      </p>
    );
  if (lista === null)
    return (
      <p className="suave" role="status">
        {t.cargando}…
      </p>
    );
  return (
    <section className="vehiculos-sin-fotos" data-testid="vehiculos-sin-fotos">
      <h2 className="trabadas-titulo">
        {t.titulo} ({lista.length})
      </h2>
      <p className="suave">{lista.length ? t.detalle : t.vacio}</p>
      {selector}
      {visibles.length ? (
        <ListaCasos testId="vehiculos-sin-fotos-lista">
          {visibles.map((c) => {
            const n = primerNombre(c.nombre);
            const whatsapp = enlaceWhatsappVehiculoSinFotos(c, idioma === 'en' ? 'en' : 'es');
            const vehiculo = nombreVehiculoSinFotos(c.tipo, idioma === 'en' ? 'en' : 'es');
            return (
              <TarjetaCaso
                key={c.conductorId}
                quien={c.nombre}
                ciudad={c.ciudad || null}
                testId="vehiculo-sin-fotos"
                detalle={`${t.guardado}: ${vehiculo} · ${haceCuanto(c.desde, idioma)}`}
                acciones={
                  <>
                    {whatsapp ? (
                      <a
                        className="boton chico"
                        href={whatsapp}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="vehiculo-sin-fotos-whatsapp"
                      >
                        {t.escribir(n)}
                      </a>
                    ) : null}
                    {c.telefono ? (
                      <a
                        className="boton secundario chico"
                        href={`tel:${c.telefono}`}
                        data-testid="vehiculo-sin-fotos-llamar"
                      >
                        {t.llamar(n)}
                      </a>
                    ) : null}
                    {fichaBase ? (
                      <Enlace
                        a={`${fichaBase}/drivers/${c.conductorId}`}
                        className="boton secundario chico"
                      >
                        {t.ficha(n)}
                      </Enlace>
                    ) : null}
                  </>
                }
              >
                <dl className="vehiculos-sin-fotos-datos">
                  <div>
                    <dt>{t.celular}</dt>
                    <dd data-testid="vehiculo-sin-fotos-celular">{c.telefono ?? t.sinCelular}</dd>
                  </div>
                  <div>
                    <dt>{t.identidad}</dt>
                    <dd>{t.estados.get(c.identidad) ?? c.identidad}</dd>
                  </div>
                  <div>
                    <dt>{t.app}</dt>
                    <dd>{c.conApp ? t.si : t.no}</dd>
                  </div>
                  <div>
                    <dt>{t.mensaje}</dt>
                    <dd>{c.ultimoMensajeEn ? haceCuanto(c.ultimoMensajeEn, idioma) : t.nunca}</dd>
                  </div>
                </dl>
              </TarjetaCaso>
            );
          })}
        </ListaCasos>
      ) : null}
    </section>
  );
}
