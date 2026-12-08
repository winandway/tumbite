import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { ChuloGerente } from './ChuloGerente';
import { useZonas } from './equipo/Piezas';
import type { Zona } from './equipo/textos';
import { usePermisos } from './permisosPanel';
import { pedir } from './api';
import { SelectorCiudad, zonasConPais } from './SelectorCiudad';

/**
 * C-GERENTE-ZONA (30 nov 2026) — todos los países. Piezas que comparten la sección «Gerentes de Zona»
 * y las fichas de Verificaciones y de Repartidores:
 * - `SelectorZona`: la zona con la pieza única de ciudades; si ya tiene Gerente lo dice («Esta zona ya
 *   tiene Gerente: …») y deja sumarse como otro (C-VARIOS-GERENTES, 30 nov 2026: una zona puede tener
 *   varios Gerentes de Zona, cada uno con su código y su equipo).
 * - `HacerGerente`: el botón de la ficha que nombra a la persona (`POST /admin/gerentes-zona`).
 * - `errorGerente`: los 409 del servidor (`zona_ocupada`, `ya_es_gerente`, `falta_acuerdo`) en
 *   palabras claras, nunca el código pelado.
 */
const T = {
  es: {
    buscar: 'Buscar zona',
    buscarPista: 'Escribe el nombre de la zona',
    ocupada: (n: string) =>
      `Esta zona ya tiene Gerente: ${n}. Se suma como otro Gerente de Zona, con su propio código y su equipo.`,
    sinZonas: 'Ninguna zona con ese nombre.',
    hacer: 'Hacer Gerente de Zona',
    cargo: 'Gerente de Zona',
    nombrar: 'Nombrar Gerente de Zona',
    cancelar: 'Cancelar',
    elige: 'Elige la zona que va a dirigir. Una zona puede tener varios Gerentes de Zona.',
    listo: (n: string, z: string) =>
      `Listo: ${n} ya es Gerente de Zona de ${z}. Le llegó el aviso con su código y su enlace, y ya entra a su panel con su celular.`,
    listoSinPanel: (n: string, z: string) => `${n} ya es Gerente de Zona de ${z}.`,
    sinPanel: {
      sin_celular:
        'Todavía no puede entrar a su panel: su cuenta no tiene celular. Agrégale el celular en esta ficha y entra con él.',
      celular_de_otro:
        'Todavía no puede entrar a su panel: su celular ya es el de la cuenta del panel de otra persona. Revisa el celular de su cuenta.',
      suspendido:
        'Todavía no puede entrar a su panel: su cuenta del panel está suspendida. Reactívala en «Saldo de Gerentes de Zona».',
    } as Record<string, string>,
    ver: 'Ver en Gerentes de Zona',
    errores: {
      zona_ocupada:
        'Esa zona ya tiene Gerente de Zona. Quítale primero el cargo en «Gerentes de Zona» o elige otra zona.',
      ya_es_gerente:
        'Esta persona ya tiene un cargo de Gerente de Zona. Búscala en «Gerentes de Zona».',
      falta_acuerdo:
        'Todavía no aceptó su acuerdo de Gerente de Zona en Divoox Driver. Sin el acuerdo no se le puede pagar.',
      sin_cuenta: 'Esa cuenta no existe.',
    } as Record<string, string>,
  },
  en: {
    buscar: 'Search zone',
    buscarPista: 'Type the zone’s name',
    ocupada: (n: string) =>
      `This zone already has a Manager: ${n}. They join as another Zone Manager, with their own code and team.`,
    sinZonas: 'No zone with that name.',
    hacer: 'Make Zone Manager',
    cargo: 'Zone Manager',
    nombrar: 'Appoint Zone Manager',
    cancelar: 'Cancel',
    elige: 'Choose the zone they will lead. A zone can have several Zone Managers.',
    listo: (n: string, z: string) =>
      `Done: ${n} is now the Zone Manager of ${z}. They got the notice with their code and link, and can sign in to their panel with their mobile number.`,
    listoSinPanel: (n: string, z: string) => `${n} is now the Zone Manager of ${z}.`,
    sinPanel: {
      sin_celular:
        'They can’t sign in to their panel yet: their account has no mobile number. Add it on this profile and they sign in with it.',
      celular_de_otro:
        'They can’t sign in to their panel yet: their mobile number already belongs to someone else’s panel account. Check the number on their account.',
      suspendido:
        'They can’t sign in to their panel yet: their panel account is suspended. Reactivate it in “Zone Manager balance.”',
    } as Record<string, string>,
    ver: 'View in Zone Managers',
    errores: {
      zona_ocupada:
        'That zone already has a Zone Manager. First remove their role in “Zone Managers” or choose another zone.',
      ya_es_gerente: 'This person already holds a Zone Manager role. Find them in “Zone Managers.”',
      falta_acuerdo:
        'They haven’t accepted their Zone Manager agreement in Divoox Driver yet. Without it they can’t be paid.',
      sin_cuenta: 'That account doesn’t exist.',
    } as Record<string, string>,
  },
};

/** Un error del servidor en palabras: los códigos conocidos con su explicación, lo demás tal cual. */
export function errorGerente(e: unknown, idioma: Idioma): string {
  const t = enIdioma(T, idioma);
  const errores = new Map(Object.entries(t.errores));
  if (e instanceof ErrorApi) {
    const codigo = typeof e.datos?.codigo === 'string' ? e.datos.codigo : e.message;
    const claro = errores.get(codigo);
    if (claro) return claro;
    if (e.estado === 404) return errores.get('sin_cuenta') ?? e.message;
    return e.message;
  }
  return e instanceof Error ? e.message : String(e);
}

/**
 * Las zonas con la pieza única País → Estado → Ciudad (C-SELECTOR-CIUDAD-PANEL). `ocupadas`: zona →
 * nombres de sus Gerentes; esa zona dice quién está y se puede elegir igual (C-VARIOS-GERENTES).
 */
export function SelectorZona({
  zonas,
  ocupadas,
  valor,
  cambiar,
  idioma,
}: {
  zonas: Zona[];
  ocupadas: Map<string, string>;
  valor: string;
  cambiar: (zonaId: string) => void;
  idioma: Idioma;
}) {
  const t = enIdioma(T, idioma);
  const [vista, setVista] = useState<string | null>(valor || null);
  const de = vista ? ocupadas.get(vista) : undefined;
  return (
    <div className="gz-selector">
      <SelectorCiudad
        zonas={zonasConPais(zonas)}
        valor={vista}
        alCambiar={(id) => {
          setVista(id);
          cambiar(id ?? '');
        }}
        idioma={idioma}
        pantalla="gerentes-zona"
        recordar={false}
      />
      {de ? (
        <p className="pista" role="status">
          {t.ocupada(de)}
        </p>
      ) : null}
    </div>
  );
}

type GerenteCorto = { id: string; nombre: string; zona: { id: string; nombre: string } };

/** Zona → nombres de sus Gerentes activos («Ana y Luis»): una zona puede tener varios. */
export function gerentesPorZona(gerentes: { nombre: string; zona: { id: string } }[]) {
  const mapa = new Map<string, string>();
  for (const g of gerentes) {
    const antes = mapa.get(g.zona.id);
    mapa.set(g.zona.id, antes ? `${antes}, ${g.nombre}` : g.nombre);
  }
  return mapa;
}

/** Zona → nombre de su Gerente activo (de la misma lista que la sección). */
export function useOcupadas(activo: boolean): Map<string, string> {
  const [mapa, setMapa] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    pedir<{ gerentes: GerenteCorto[] }>('GET', '/datos/admin/gerentes-zona')
      .then((r) => {
        if (vivo) setMapa(gerentesPorZona(r.gerentes ?? []));
      })
      .catch((e: unknown) => console.warn('gerentes: no se pudo leer quién dirige cada zona', e));
    return () => {
      vivo = false;
    };
  }, [activo]);
  return mapa;
}

/**
 * El botón de la ficha. Si ya es Gerente, la insignia y «Ver en Gerentes de Zona»; si no, «Hacer
 * Gerente de Zona» abre el selector de zona y nombra. Sin el permiso de editar conductores no se ve.
 */
export function HacerGerente({
  usuarioId,
  esGerente,
  base,
  idioma,
  alCambiar,
}: {
  usuarioId: string;
  esGerente?: boolean | null;
  base: string;
  idioma: Idioma;
  alCambiar?: () => void;
}) {
  const t = enIdioma(T, idioma);
  const puede = usePermisos().puedeVer('repartidores.editar');
  const [abierto, setAbierto] = useState(false);
  const [zona, setZona] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [listo, setListo] = useState('');
  const [sinPanel, setSinPanel] = useState('');
  const zonas = useZonas();
  const ocupadas = useOcupadas(abierto);
  if (esGerente || listo)
    return (
      <div className="gz-ficha" data-testid="ficha-gerente">
        {listo ? (
          <p className="texto-exito" role="status">
            {listo}
          </p>
        ) : null}
        {sinPanel ? (
          <p className="error-general" role="alert" data-testid="nombrado-sin-panel">
            {sinPanel}
          </p>
        ) : null}
        <p className="gz-ficha-fila">
          <ChuloGerente si idioma={idioma} /> <strong>{t.cargo}</strong>
          <Enlace a={`${base}/zone-managers`} className="boton secundario chico">
            {t.ver}
          </Enlace>
        </p>
      </div>
    );
  if (!puede) return null;
  async function nombrar() {
    if (!zona) return;
    setEnviando(true);
    setError('');
    try {
      const r = await pedir<{
        gerente: { nombre: string; zona: { nombre: string }; panel?: { estado: string } };
      }>('POST', '/datos/admin/gerentes-zona', { usuarioId, zonaId: zona });
      // C-GERENTE-CON-PANEL: si no pudo nacer su panel, se dice claro por qué y qué hacer.
      const falta = new Map(Object.entries(t.sinPanel)).get(r.gerente.panel?.estado ?? '') ?? '';
      setSinPanel(falta);
      setListo((falta ? t.listoSinPanel : t.listo)(r.gerente.nombre, r.gerente.zona.nombre));
      alCambiar?.();
    } catch (e) {
      setError(errorGerente(e, idioma));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div className="gz-ficha" data-testid="ficha-hacer-gerente">
      {abierto ? (
        <div className="tarjeta-form">
          <h2>{t.hacer}</h2>
          <p className="pista">{t.elige}</p>
          <SelectorZona
            zonas={zonas}
            ocupadas={ocupadas}
            valor={zona}
            cambiar={setZona}
            idioma={idioma}
          />
          {error ? (
            <p className="error-general" role="alert">
              {error}
            </p>
          ) : null}
          <div className="gz-acciones">
            <button
              type="button"
              className="boton"
              disabled={!zona || enviando}
              onClick={() => void nombrar()}
            >
              {t.nombrar}
            </button>
            <button type="button" className="boton secundario" onClick={() => setAbierto(false)}>
              {t.cancelar}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="boton secundario chico" onClick={() => setAbierto(true)}>
          {t.hacer}
        </button>
      )}
    </div>
  );
}
