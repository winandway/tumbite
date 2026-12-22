import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  IDIOMAS_FLEX,
  type IdiomaFlex,
  MARCA,
  type Usuario,
  almacenNavegador,
  borrarBorradoresDe,
  enIdiomaFlex,
  idiomaBase,
} from '@tumbite/compartido';
import { Acceso } from '../../panel/src/panel/Acceso';
import { PuertaCelular } from '../../panel/src/panel/PuertaCelular';
import { SesionArmazon } from '../../panel/src/panel/armazon/Armazon';
import { TEXTOS_PANEL } from '../../panel/src/panel/textos';
import { SelectorIdioma } from '../../panel/src/SelectorIdioma';
import { ir, useRuta } from '../../panel/src/ruta';
import { api, pedir } from './api';
import { useIdiomaFlex } from './idiomaFlex';
import { InvitacionDuenoSinSesion, tokenDueno } from './pantallas/InvitacionDueno';
import { PanelEmpresa } from './pantallas/PanelEmpresa';
import { SITIO_PRINCIPAL, esDelPanelFlex } from './sitio';

/** La portada del panel de empresas: la raíz del sitio aparte lleva aquí. */
export const PORTADA_FLEX = '/panel/business';

/**
 * C-DOMINIO-DIVISIONES (22 dic 2026, Richard por Gerencia): el caparazón del panel de empresas de
 * Divoox Flex cuando corre como software aparte. Solo sabe de la sesión, el acceso, la invitación del
 * dueño, la puerta del celular y el panel de la empresa: nada del superadmin ni de otros paneles.
 * Lo que no es del panel de empresas (Docs, la portada, la recuperación de la clave) se abre en el
 * sitio principal.
 */
export function destinoFueraDeFlex(ruta: string, principal: string): string | null {
  if (esDelPanelFlex(ruta)) return null;
  if (ruta === '/' || ruta === '' || ruta === '/es' || ruta === '/es/') return PORTADA_FLEX;
  return principal ? `${principal}${ruta}` : null;
}

type Estado = { cargando: true } | { cargando: false; usuario: Usuario | null };

export function AppFlex() {
  const ruta = useRuta();
  // C-FLEX-IDIOMA-CHINO: el panel de empresas habla inglés, español y chino.
  const [idioma, cambiarLocal] = useIdiomaFlex();
  const t = enIdiomaFlex(TEXTOS_PANEL, idioma);
  const [estado, setEstado] = useState<Estado>({ cargando: true });
  const conSesion = !estado.cargando && Boolean(estado.usuario);
  const cambiar = useCallback(
    (i: IdiomaFlex) => {
      cambiarLocal(i);
      // La cuenta guarda el idioma de dos que sabe el servidor (el chino, como inglés).
      if (conSesion)
        void pedir('PUT', '/datos/cuentas/idioma', { idioma: idiomaBase(i) }).catch(
          () => undefined,
        );
    },
    [cambiarLocal, conSesion],
  );

  // Lo que no es del panel de empresas no se dibuja aquí: va al sitio principal.
  const fuera = destinoFueraDeFlex(ruta, SITIO_PRINCIPAL);
  useEffect(() => {
    if (!fuera) return;
    if (fuera.startsWith('/')) ir(fuera);
    else window.location.replace(fuera);
  }, [fuera]);

  useEffect(() => {
    api
      .yo()
      .then((r) => setEstado({ cargando: false, usuario: r.usuario }))
      .catch(() => setEstado({ cargando: false, usuario: null }));
  }, []);

  const usuario = estado.cargando ? null : estado.usuario;
  const sesion = useMemo(
    () => ({
      usuario,
      idioma,
      cambiar,
      conChino: true,
      salir: () => {
        if (!usuario) return;
        void (async () => {
          try {
            await api.salir();
          } catch (e) {
            console.warn('salir: el servidor no respondió, se sale igual', e);
          }
          await borrarBorradoresDe(almacenNavegador, usuario.id);
          window.location.href = PORTADA_FLEX; // carga completa: nada queda de la sesión anterior
        })();
      },
    }),
    [usuario, idioma, cambiar],
  );

  if (fuera) return null;

  if (estado.cargando || !usuario) {
    const alEntrar = (u: Usuario) => setEstado({ cargando: false, usuario: u });
    const token = tokenDueno(ruta);
    return (
      <div className="pagina panel">
        <header className="cabecera">
          <a href={PORTADA_FLEX} className="logo">
            <img
              className="logo-marca"
              src="/marca/divoox-logo.svg"
              alt={MARCA.nombre}
              width={138}
              height={34}
            />
          </a>
          <div className="cabecera-derecha">
            <SelectorIdioma idioma={idioma} cambiar={cambiar} opciones={IDIOMAS_FLEX} />
          </div>
        </header>
        {estado.cargando ? (
          <main className="contenido">
            <p>{t.cargando}</p>
          </main>
        ) : token ? (
          <InvitacionDuenoSinSesion token={token} idioma={idioma} alEntrar={alEntrar} />
        ) : (
          <Acceso idioma={idioma} tipo="empresa" alEntrar={alEntrar} />
        )}
      </div>
    );
  }

  return (
    <SesionArmazon.Provider value={sesion}>
      <div className="pagina panel">
        {tokenDueno(ruta) ? (
          <PanelEmpresa ruta={ruta} idioma={idioma} />
        ) : (
          <PuertaCelular activa idioma={idioma}>
            <PanelEmpresa ruta={ruta} idioma={idioma} />
          </PuertaCelular>
        )}
      </div>
    </SesionArmazon.Provider>
  );
}
