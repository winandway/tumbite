import { useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { Icono } from './Icono';
import {
  type Lanzamiento,
  type ServicioLanzamiento,
  fechaLanzamiento,
  hoyLanzamientos,
  lanzamientosVigentes,
} from './datosLanzamientos';

/**
 * C-PORTADA-LANZAMIENTOS (30 nov 2026): el módulo «Lanzamientos» de la portada. Las ciudades salen de
 * lanzamientos.json (fechas confirmadas) y se dicen en positivo: «Llegamos el 12 de diciembre» y,
 * solo ese día, «Ya llegamos». Abajo, la invitación a ser Gerente de Zona, que lleva al formulario
 * en vivo (/zone-managers; en español /es/zone-managers, adonde lleva también divoox.com/gerentes).
 */
const T = {
  es: {
    etiqueta: 'Lanzamientos',
    titulo: 'Divoox llega a tu ciudad',
    texto: 'Estas son las próximas ciudades de Divoox, con su fecha de lanzamiento.',
    llega: (f: string) => `Llegamos el ${f}`,
    llego: 'Ya llegamos',
    servicios: {
      moto: 'Moto',
      carro: 'Carro',
      envios: 'Envíos',
      comida: 'Comida',
    } satisfies Record<ServicioLanzamiento, string>,
    suGerente: (n: string) => `Gerente de Zona: ${n}`,
    uneteEquipo: 'Únete a su equipo',
    gerenteTitulo: '¿Quieres ser el próximo Gerente de Zona de tu ciudad?',
    gerenteTexto:
      'Buscamos empresarios con local y ganas de organizar a los conductores y negocios de su zona.',
    gerenteBoton: 'Escríbenos',
    gerenteEnlace: '/es/zone-managers',
  },
  en: {
    etiqueta: 'Launches',
    titulo: 'Divoox is coming to your city',
    texto: 'These are the next Divoox cities, with their launch dates.',
    llega: (f: string) => `Launching ${f}`,
    llego: 'Now live',
    servicios: {
      moto: 'Moto',
      carro: 'Car',
      envios: 'Delivery',
      comida: 'Food',
    } satisfies Record<ServicioLanzamiento, string>,
    suGerente: (n: string) => `Zone Manager: ${n}`,
    uneteEquipo: 'Join their team',
    gerenteTitulo: 'Want to be the next Zone Manager in your city?',
    gerenteTexto:
      'We’re looking for business owners with a storefront and the drive to organize the drivers and businesses in their area.',
    gerenteBoton: 'Contact us',
    gerenteEnlace: '/zone-managers',
  },
};

export function Lanzamientos({
  idioma,
  hoy: fechaFija,
  lista,
}: {
  idioma: Idioma;
  hoy?: string;
  lista?: Lanzamiento[];
}) {
  const t = enIdioma(T, idioma);
  const [dia, cambiarDia] = useState(() => hoyLanzamientos());
  const hoy = fechaFija ?? dia;
  const vigentes = lanzamientosVigentes(hoy, lista);
  // Solo actualiza el reloj de una pestaña abierta. El contenido ya viene en el HTML.
  const conCalendario = !fechaFija && vigentes.length > 0;
  useEffect(() => {
    if (!conCalendario) return;
    const actualizar = () => cambiarDia(hoyLanzamientos());
    const medianoche = Date.parse(dia + 'T00:00:00-04:00') + 86400000;
    const reloj = window.setTimeout(actualizar, Math.max(0, medianoche - Date.now()));
    document.addEventListener('visibilitychange', actualizar);
    return () => {
      window.clearTimeout(reloj);
      document.removeEventListener('visibilitychange', actualizar);
    };
  }, [conCalendario, dia]);
  return (
    <section
      id="launches"
      className="ld-seccion ld-lanzamientos"
      aria-labelledby="lanzamientos-titulo"
      data-testid="lanzamientos"
    >
      {vigentes.length > 0 && (
        <>
          <span className="ld-etiqueta">{t.etiqueta}</span>
          <h2 id="lanzamientos-titulo">{t.titulo}</h2>
          <p className="ld-entrada">{t.texto}</p>
          <ul className="lz-lista">
            {vigentes.map((l) => {
              const llego = hoy >= l.fecha;
              return (
                <li
                  key={l.id}
                  className="lz-ciudad"
                  data-lz-fecha={l.fecha}
                  data-testid={`lanzamiento-${l.id}`}
                >
                  <div className="lz-fecha" aria-hidden="true">
                    <strong>{new Date(`${l.fecha}T12:00:00Z`).getUTCDate()}</strong>
                    <span>
                      {new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es', {
                        month: 'short',
                        timeZone: 'UTC',
                      })
                        .format(new Date(`${l.fecha}T12:00:00Z`))
                        .replace('.', '')}
                    </span>
                  </div>
                  <div className="lz-datos">
                    <h3>{enIdioma(l.ciudad, idioma)}</h3>
                    <p className="lz-zonas">{enIdioma(l.zonas, idioma)}</p>
                    <p className="lz-estado">{enIdioma(l.estado, idioma)}</p>
                    <p className={llego ? 'lz-cuando lz-llego' : 'lz-cuando'}>
                      <Icono nombre={llego ? 'listo' : 'reloj'} tamano={16} />{' '}
                      {llego ? t.llego : t.llega(fechaLanzamiento(l.fecha, idioma))}
                    </p>
                    <ul className="lz-servicios" aria-label={enIdioma(l.ciudad, idioma)}>
                      {l.servicios.map((s) => (
                        <li key={s}>{new Map(Object.entries(t.servicios)).get(s)}</li>
                      ))}
                    </ul>
                    {l.gerente ? (
                      // Su Gerente de Zona y su página para unirse a su equipo (C-PORTADA-LANZAMIENTOS).
                      <p className="lz-su-gerente">
                        <span>{t.suGerente(l.gerente.nombre)}</span>{' '}
                        <a href={`/join/${l.gerente.codigo}`}>
                          {t.uneteEquipo} <span aria-hidden="true">→</span>
                        </a>
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className="lz-gerente">
        <div>
          <h3 id={vigentes.length > 0 ? undefined : 'lanzamientos-titulo'}>{t.gerenteTitulo}</h3>
          <p>{t.gerenteTexto}</p>
        </div>
        <a className="boton" href={t.gerenteEnlace} data-testid="boton-gerente">
          {t.gerenteBoton} <span aria-hidden="true">→</span>
        </a>
      </div>
    </section>
  );
}
