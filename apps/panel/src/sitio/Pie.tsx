import { useState } from 'react';
import { VersionPublicada } from '../VersionPublicada';
import { MARCA, type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { Icono } from './Icono';
import { SiguenosPie } from './RedesSociales';
import { BotonGooglePlay } from './Tiendas';
import { CIUDADES, COCINAS, PAISES, REGIONES } from './cobertura';
import { TEXTOS_SITIO } from './textos';
import { useCiudadesEnVivo } from './ciudadesEnVivo';
import { useCiudadesAbiertas, usePaisesAbiertos } from './paisesAbiertos';
import {
  CANAL_YOUTUBE,
  TEXTOS_VIDEO,
  VIDEOS,
  type VideoDocs,
  canalConVideos,
  videosEnIdioma,
} from './docs/videos';

/**
 * Pie de página: fondo oscuro con muchos enlaces reales (estilo DoorDash, bueno para el SEO)
 * y arriba el bloque de cobertura de Uber Eats: ciudades, países y tipos de comida, cada uno
 * con su propia página. Lo activo va en verde; lo que viene, «muy pronto».
 */
export function Pie({
  idioma,
  videos: todosLosVideos = VIDEOS,
}: {
  idioma: Idioma;
  /** C-DOCS-VIDEO: los videos de Docs (por defecto, los publicados). */
  videos?: readonly VideoDocs[];
}) {
  const t = enIdioma(TEXTOS_SITIO, idioma).pie;
  const tv = enIdioma(TEXTOS_VIDEO, idioma);
  const videos = videosEnIdioma(todosLosVideos, idioma);
  const [pestana, setPestana] = useState<'ciudades' | 'paises' | 'cocinas'>('ciudades');
  const pronto = (
    <span className="pie-pronto">
      <Icono nombre="reloj" tamano={12} /> {t.pronto}
    </span>
  );
  const estadoCiudad = useCiudadesEnVivo();
  // C-PAIS-ABIERTO-SIN-PRONTO: un país abierto (Venezuela con Moto) va en verde, nunca «muy pronto».
  const estadoPais = usePaisesAbiertos();
  // C-CIUDAD-ABIERTA-SIN-PRONTO: una ciudad con clave (Venezuela) va en verde si tiene algo abierto;
  // si no, sin etiqueta: nunca «muy pronto».
  const ciudadAbierta = useCiudadesAbiertas();
  const estadoDeLaCiudad = (c: (typeof CIUDADES)[number]) =>
    c.clave
      ? ciudadAbierta(c, PAISES.find((p) => p.slug === c.pais)?.codigo).abierta
        ? ('activo' as const)
        : null
      : estadoCiudad(c);
  const activo = (
    <span className="pie-activo">
      <Icono nombre="listo" tamano={12} /> {t.activo}
    </span>
  );
  const lista =
    pestana === 'ciudades'
      ? CIUDADES.map((c) => ({
          a: `/city/${c.slug}`,
          nombre: enIdioma(c.nombre, idioma),
          estado: estadoDeLaCiudad(c),
        }))
      : pestana === 'paises'
        ? PAISES.map((p) => ({
            a: `/country/${p.slug}`,
            nombre: enIdioma(p.nombre, idioma),
            estado: estadoPais(p).estado,
          }))
        : COCINAS.map((c) => ({
            a: `/food/${c.slug}`,
            nombre: enIdioma(c.nombre, idioma),
            estado: null,
          }));

  return (
    <footer className="pie">
      <section className="pie-cobertura" aria-labelledby="pie-cobertura-titulo">
        <h2 id="pie-cobertura-titulo">{t.cobertura}</h2>
        <div className="pie-pestanas" role="tablist">
          {(['ciudades', 'paises', 'cocinas'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={pestana === k}
              className={pestana === k ? 'activa' : undefined}
              onClick={() => setPestana(k)}
            >
              {k === 'ciudades' ? t.ciudades : k === 'paises' ? t.paises : t.cocinas}
            </button>
          ))}
        </div>
        {pestana === 'paises' ? (
          // Los países, agrupados por región (son muchos: así se encuentran rápido).
          <div className="pie-regiones" role="tabpanel">
            {REGIONES.map((r) => {
              const deRegion = PAISES.filter((p) => p.region === r.id);
              if (deRegion.length === 0) return null;
              return (
                <section key={r.id} className="pie-region">
                  <h3>{enIdioma(r.nombre, idioma)}</h3>
                  <ul className="pie-lugares">
                    {deRegion.map((p) => (
                      <li key={p.slug} className={estadoPais(p).estado}>
                        <Enlace a={`/country/${p.slug}`}>{enIdioma(p.nombre, idioma)}</Enlace>
                        {estadoPais(p).estado === 'activo' ? activo : pronto}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        ) : (
          // C-ACCESIBILIDAD-WEB: el panel de la pestaña envuelve la lista (con role en la <ul>,
          // los <li> quedaban fuera de una lista para los lectores de pantalla).
          <div role="tabpanel">
            <ul className="pie-lugares">
              {lista.map((l) => (
                <li key={l.a} className={l.estado ?? undefined}>
                  <Enlace a={l.a}>{l.nombre}</Enlace>
                  {l.estado === 'activo' ? activo : l.estado === 'pronto' ? pronto : null}
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* Para el SEO, las tres listas van completas en el HTML aunque solo una se vea. */}
        <nav className="pie-oculto" aria-label={t.cobertura}>
          {CIUDADES.map((c) => (
            <a key={c.slug} href={`/city/${c.slug}`}>
              {enIdioma(c.nombre, idioma)}
            </a>
          ))}
          {PAISES.map((p) => (
            <a key={p.slug} href={`/country/${p.slug}`}>
              {enIdioma(p.nombre, idioma)}
            </a>
          ))}
          {COCINAS.map((c) => (
            <a key={c.slug} href={`/food/${c.slug}`}>
              {enIdioma(c.nombre, idioma)}
            </a>
          ))}
        </nav>
      </section>

      <div className="pie-columnas">
        <nav aria-label={idioma === 'en' ? 'Company' : 'Empresa'}>
          <h3>{idioma === 'en' ? 'Company' : 'Empresa'}</h3>
          <Enlace a="/contact">{t.contacto}</Enlace>
          <Enlace a="/docs">{t.docs}</Enlace>
          {/* C-DOCS-VIDEO: «Videos» aparece con el primer video; el canal, cuando ya tiene videos. */}
          {videos.length > 0 ? <Enlace a="/docs/videos">{tv.titulo}</Enlace> : null}
          {canalConVideos(videos) ? (
            <a href={CANAL_YOUTUBE} target="_blank" rel="noopener noreferrer">
              {tv.canalCorto}
            </a>
          ) : null}
          <Enlace a="/support">{t.soporte}</Enlace>
          <Enlace a="/how-it-works">{t.sobre}</Enlace>
          <Enlace a="/country/united-states">{t.ciudadesTodas}</Enlace>
        </nav>
        <nav aria-label={t.ayuda}>
          <h3>{t.ayuda}</h3>
          <Enlace a="/docs/ordering/first-order">{t.comoPedir}</Enlace>
          <Enlace a="/docs/ordering/track-order">{t.seguir}</Enlace>
          <Enlace a="/docs/account/password">{t.clave}</Enlace>
          <Enlace a="/docs/account/support">{t.soporteHumano}</Enlace>
          <Enlace a="/panel">{t.panel}</Enlace>
        </nav>
        <nav aria-label={t.negocios}>
          <h3>{t.negocios}</h3>
          <Enlace a="/#restaurants">{t.restaurante}</Enlace>
          <Enlace a="/#drivers">{t.repartir}</Enlace>
          <Enlace a="/docs/restaurants/get-started">{t.guiaRestaurante}</Enlace>
          <Enlace a="/docs/drivers/get-started">{t.guiaRepartidor}</Enlace>
          <Enlace a="/calculator">{t.calculadora}</Enlace>
          <Enlace a="/franchise">{t.franquicias}</Enlace>
          <Enlace a="/flex">Divoox Flex</Enlace>
          <Enlace a="/track">{idioma === 'en' ? 'Track a package' : 'Rastrear un paquete'}</Enlace>
          <Enlace a="/how-it-works#launch">{t.arranque}</Enlace>
        </nav>
        <div className="pie-apps">
          <h3>{t.apps}</h3>
          {/* C-ENLACES-TIENDAS: las tres apps, publicadas en Google Play (el logo dice la tienda). El App
              Store, al aprobarse. */}
          <BotonGooglePlay app="cliente" texto="Divoox" className="pie-tienda" />
          <BotonGooglePlay app="driver" texto="Divoox Driver" className="pie-tienda" />
          <BotonGooglePlay app="restaurantes" texto="Divoox Merchant" className="pie-tienda" />
          <Enlace a="/download">{idioma === 'en' ? 'All the apps' : 'Todas las apps'}</Enlace>
          {/* Las apps también funcionan en el navegador. */}
          <a href="/app/">{t.appWeb}</a>
          <a href="/driver/">{t.repartidorWeb}</a>
        </div>
      </div>

      {/* C-REDES-SOCIALES: «Síguenos» con los cuatro íconos, en el pie de todas las páginas. */}
      <SiguenosPie idioma={idioma} />

      <div className="pie-legal">
        <nav aria-label="Legal">
          <Enlace a="/privacy">{t.privacidad}</Enlace>
          <Enlace a="/terms">{t.terminos}</Enlace>
          <Enlace a="/restaurant-terms">{t.terminosRestaurantes}</Enlace>
          <Enlace a="/driver-terms">{t.terminosRepartidores}</Enlace>
          <Enlace a="/promo-terms">{t.condicionesPromo}</Enlace>
          <Enlace a="/delete-account">{t.borrarCuenta}</Enlace>
          <Enlace a="/support">{t.soporte}</Enlace>
          <Enlace a="/sms-consent">
            {idioma === 'en' ? 'Text messages (SMS)' : 'Mensajes de texto (SMS)'}
          </Enlace>
        </nav>
        <p>
          © {new Date().getFullYear()} divoox.com | {t.derechos} {t.desarrollo}{' '}
          <a href={MARCA.sitioEmpresa} target="_blank" rel="noopener noreferrer">
            {MARCA.empresa}
          </a>
        </p>
        <VersionPublicada idioma={idioma} />
      </div>
    </footer>
  );
}
