import { type ReactNode, useEffect, useState } from 'react';
import { ChatSoporte } from './ChatSoporte';
import { MARCA, type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { SelectorIdioma } from '../SelectorIdioma';
import { TEXTOS_SITIO } from './textos';
import { Pie } from './Pie';
import { BotonDescargas } from './Tiendas';

export function Sitio({
  idioma,
  cambiar,
  selector,
  children,
}: {
  idioma: Idioma;
  cambiar: (i: Idioma) => void;
  /**
   * C-FLEX-DOCS-CHINO: en las guías de Divoox Flex el selector ofrece también el chino (tres idiomas).
   * Sin esto, el selector de siempre, de dos.
   */
  selector?: ReactNode;
  children: ReactNode;
}) {
  const t = enIdioma(TEXTOS_SITIO, idioma);
  // C-MENU-MOVIL (4 nov 2026, Richard): en el celular el menú va en la hamburguesa (tres rayitas).
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    if (!menu) return;
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(false);
    };
    document.addEventListener('keydown', alTecla);
    return () => document.removeEventListener('keydown', alTecla);
  }, [menu]);
  const enlaces = (alTocar?: () => void) => (
    <>
      {!alTocar ? (
        <>
          <a href={idioma === 'es' ? '/es#servicios' : '/#servicios'}>
            {idioma === 'es' ? 'Servicios' : 'Services'}
          </a>
          <a href={idioma === 'es' ? '/es#negocios' : '/#negocios'}>
            {idioma === 'es' ? 'Negocios' : 'Business'}
          </a>
          <a href={idioma === 'es' ? '/es#conductores' : '/#conductores'}>
            {idioma === 'es' ? 'Conductores' : 'Drivers'}
          </a>
          <Enlace a="/flex" className="cab-flex">
            Divoox Flex
          </Enlace>
        </>
      ) : (
        <>
          <a href={idioma === 'es' ? '/es#customers' : '/#customers'} onClick={alTocar}>
            {t.menu.comensales}
          </a>
          <a href={idioma === 'es' ? '/es#restaurants' : '/#restaurants'} onClick={alTocar}>
            {t.menu.restaurantes}
          </a>
          <a href={idioma === 'es' ? '/es#drivers' : '/#drivers'} onClick={alTocar}>
            {t.menu.repartidores}
          </a>
          <Enlace a="/flex" onClick={alTocar}>
            {t.menu.flex}
          </Enlace>
          <a href={idioma === 'es' ? '/es/how-it-works' : '/how-it-works'} onClick={alTocar}>
            {t.menu.como}
          </a>
          <Enlace a="/calculator" onClick={alTocar}>
            {t.menu.calculadora}
          </Enlace>
          <Enlace a="/docs" onClick={alTocar}>
            {t.menu.docs}
          </Enlace>
        </>
      )}
      <a href={idioma === 'es' ? '/es#company' : '/#company'} onClick={alTocar}>
        {idioma === 'es' ? 'Empresa' : 'Company'}
      </a>
      <Enlace a="/investor-relations" onClick={alTocar}>
        {idioma === 'es' ? 'Inversionistas' : 'Investors'}
      </Enlace>
    </>
  );
  return (
    <div className="pagina web-publica">
      <header className="cabecera">
        <Enlace a="/" className="logo">
          <img
            className="logo-marca"
            src="/marca/web/divoox.svg"
            alt={MARCA.nombre}
            width={138}
            height={34}
          />
        </Enlace>
        <nav className="ld-nav" aria-label={t.menu.como}>
          {enlaces()}
        </nav>
        <div className="cabecera-derecha">
          {/* C-DESCARGAS: la zona de descarga de las tres apps, desde cualquier página. */}
          <BotonDescargas idioma={idioma} className="boton-tienda cabecera-tienda" />
          <Enlace a="/panel" className="boton-panel">
            {t.menu.panel}
          </Enlace>
          {selector ?? <SelectorIdioma idioma={idioma} cambiar={cambiar} />}
          <button
            type="button"
            className="menu-hamburguesa"
            aria-label={
              menu
                ? idioma === 'en'
                  ? 'Close menu'
                  : 'Cerrar el menú'
                : idioma === 'en'
                  ? 'Open menu'
                  : 'Abrir el menú'
            }
            aria-expanded={menu}
            aria-controls="menu-movil"
            onClick={() => setMenu((m) => !m)}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
        {menu ? (
          <nav id="menu-movil" className="menu-movil" aria-label={t.menu.como}>
            {enlaces(() => setMenu(false))}
            <Enlace a="/panel" onClick={() => setMenu(false)}>
              {t.menu.panel}
            </Enlace>
            <Enlace a="/download" onClick={() => setMenu(false)}>
              {idioma === 'en' ? 'Download the apps' : 'Descarga las apps'}
            </Enlace>
          </nav>
        ) : null}
      </header>
      {children}
      <Pie idioma={idioma} />
      {/* C-CAMILA-CHAT: la burbuja del chat de soporte, en todas las páginas públicas. */}
      {/* C-MERCHANT-SIN-DORMIDOS (14 dic 2026): el chat se monta igual en todos los aparatos, también
          dentro de la app de iPhone; pide su permiso de IA antes de mandar nada (C-PERMISO-IA-CHAT). */}
      <ChatSoporte idioma={idioma} />
    </div>
  );
}
