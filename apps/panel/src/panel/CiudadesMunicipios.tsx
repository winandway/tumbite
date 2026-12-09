import { useEffect, useMemo, useState } from 'react';
import {
  type FilaPenetracion,
  type Idioma,
  ESTADOS_CATALOGO_VE,
  ErrorApi,
  almacenNavegador,
  enIdioma,
  EJES_POR_ESTADO,
  MAX_LARGO_EJE,
  errorCiudadEnIdioma,
  leerImportacionCiudades,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { MenuTresPuntos } from './MenuTresPuntos';
import { pedir } from './api';
import { TablaPenetracion } from './TablaPenetracion';

/**
 * C-CIUDADES-MUNICIPIOS (8 dic 2026, orden de Richard: abrir Aragua con Maracay a la cabeza y después
 * Carabobo) — Venezuela. «Ciudades y municipios», en el grupo PERSONAS junto al Embudo de registro y
 * «Ciudades por abrir»: el catálogo de ciudades de Divoox con su penetración (habitantes estimados,
 * clientes, conductores y comercios que viven ahí, porcentaje, verificados y pendientes).
 *
 * Se carga sin tocar código: «Importar lista» lee un JSON con el formato de la lista de Richard
 * (`estado, ciudad, municipio, habitantes_estimados, prioridad` y `zona_id` opcional) y «Agregar
 * ciudad» suma una a mano. Cada fila se edita o se quita desde sus tres puntos. Cada ciudad abre
 * Verificaciones filtrado por ella.
 */
const T = {
  es: {
    titulo: 'Ciudades y municipios',
    ayuda:
      'Las ciudades donde Divoox abre o va a abrir, con su municipio, sus habitantes estimados y cuántas personas ya tienen cuenta ahí. Toca una ciudad para ver sus verificaciones.',
    estado: 'Estado',
    todos: 'Todos',
    importar: 'Importar lista',
    agregar: 'Agregar ciudad',
    cargando: 'Cargando…',
    reintentar: 'Reintentar',
    archivo: 'Archivo JSON con la lista de ciudades',
    archivoPista:
      'Una lista con estado, ciudad, municipio, habitantes_estimados y prioridad (del 1 al 3) en cada fila; zona_id y eje son opcionales (sin eje, toma el de su prioridad).',
    zona: 'Zona de Divoox de estas ciudades',
    zonaPista: 'Se usa en las filas que no traen su zona. Escribe el código o elígelo de la lista.',
    leidas: (n: number) =>
      n === 1 ? '1 ciudad lista para cargar.' : `${n} ciudades listas para cargar.`,
    filaMala: (fila: number, error: string) => `Fila ${fila}: ${error}`,
    cargar: (n: number) => (n === 1 ? 'Cargar 1 ciudad' : `Cargar ${n} ciudades`),
    cargandoLista: 'Cargando…',
    listo: (nuevas: number, ya: number) =>
      `Listo: ${nuevas} ${nuevas === 1 ? 'ciudad nueva' : 'ciudades nuevas'} y ${ya} que ya estaban, puestas al día.`,
    noEsJson: 'El archivo no es un JSON válido.',
    cancelar: 'Cancelar',
    ciudad: 'Ciudad',
    municipio: 'Municipio',
    habitantes: 'Habitantes estimados',
    prioridad: 'Prioridad',
    prioridades: ['1 · Primero', '2 · Después', '3 · Más adelante'],
    eje: 'Eje de campaña',
    ejePista:
      'Agrupa ciudades para segmentar campañas («Gran Maracay»). Vacío: el de su prioridad en ese estado.',
    guardar: 'Guardar ciudad',
    guardando: 'Guardando…',
    guardada: (c: string) => `${c} quedó guardada.`,
    opciones: (c: string) => `Opciones de ${c}`,
    editar: 'Editar',
    quitar: 'Quitar del catálogo',
    seguroQuitar: (c: string) =>
      `¿Quitar ${c} del catálogo? Las cuentas no cambian: solo deja de salir en esta tabla.`,
    quitada: (c: string) => `${c} salió del catálogo.`,
    editando: (c: string) => `Editar ${c}`,
  },
  en: {
    titulo: 'Cities and municipalities',
    ayuda:
      'The cities where Divoox opens or will open, with their municipality, estimated population and how many people already have an account there. Click a city to see its verifications.',
    estado: 'State',
    todos: 'All',
    importar: 'Import list',
    agregar: 'Add city',
    cargando: 'Loading…',
    reintentar: 'Try again',
    archivo: 'JSON file with the list of cities',
    archivoPista:
      'A list with estado, ciudad, municipio, habitantes_estimados and prioridad (1 to 3) on each row; zona_id and eje are optional (without eje, it takes the one for its priority).',
    zona: 'Divoox zone for these cities',
    zonaPista:
      'Used for rows that do not bring their own zone. Type the code or pick it from the list.',
    leidas: (n: number) => (n === 1 ? '1 city ready to load.' : `${n} cities ready to load.`),
    filaMala: (fila: number, error: string) => `Row ${fila}: ${error}`,
    cargar: (n: number) => (n === 1 ? 'Load 1 city' : `Load ${n} cities`),
    cargandoLista: 'Loading…',
    listo: (nuevas: number, ya: number) =>
      `Done: ${nuevas} new ${nuevas === 1 ? 'city' : 'cities'} and ${ya} already there, updated.`,
    noEsJson: 'The file is not valid JSON.',
    cancelar: 'Cancel',
    ciudad: 'City',
    municipio: 'Municipality',
    habitantes: 'Estimated population',
    prioridad: 'Priority',
    prioridades: ['1 · First', '2 · Next', '3 · Later'],
    eje: 'Campaign axis',
    ejePista:
      'Groups cities to segment campaigns (“Greater Maracay”). Empty: the one for its priority in that state.',
    guardar: 'Save city',
    guardando: 'Saving…',
    guardada: (c: string) => `${c} was saved.`,
    opciones: (c: string) => `Options for ${c}`,
    editar: 'Edit',
    quitar: 'Remove from catalog',
    seguroQuitar: (c: string) =>
      `Remove ${c} from the catalog? Accounts do not change: it just stops showing in this table.`,
    quitada: (c: string) => `${c} was removed from the catalog.`,
    editando: (c: string) => `Edit ${c}`,
  },
};

type Zona = { id: string; nombre: string; pais: string };
type EstadoCatalogo = { pais: string; codigo: string; nombre: string; ciudades: number };
type Respuesta = { ciudades: FilaPenetracion[]; zonas: Zona[]; estados: EstadoCatalogo[] };

const mensaje = (e: unknown) => (e instanceof ErrorApi ? e.message : String(e));

export function CiudadesMunicipios({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [estado, setEstado] = useState('');
  const [res, setRes] = useState<Respuesta | null>(null);
  const [error, setError] = useState('');
  const [vuelta, setVuelta] = useState(0);
  const [abierto, setAbierto] = useState<'importar' | 'agregar' | null>(null);
  const [editando, setEditando] = useState<FilaPenetracion | null>(null);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    let vivo = true;
    pedir<Respuesta>('GET', `/datos/admin/ciudades-catalogo${estado ? `?estado=${estado}` : ''}`)
      .then((r) => {
        if (!vivo) return;
        setError('');
        setRes(r);
      })
      .catch((e: unknown) => vivo && setError(mensaje(e)));
    return () => {
      vivo = false;
    };
  }, [estado, vuelta]);

  const zonas = useMemo(
    () => new Map((res?.zonas ?? []).map((z) => [z.id, z.nombre] as const)),
    [res?.zonas],
  );
  const ejes = useMemo(
    () =>
      [
        ...new Set([
          ...(res?.ciudades ?? []).map((f) => f.eje),
          ...[...EJES_POR_ESTADO.values()].flat(),
        ]),
      ]
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b)),
    [res?.ciudades],
  );
  const recargar = (texto: string) => {
    setAviso(texto);
    setAbierto(null);
    setEditando(null);
    setVuelta((v) => v + 1);
  };

  async function quitar(f: FilaPenetracion) {
    if (!window.confirm(t.seguroQuitar(f.ciudad))) return;
    try {
      await pedir('DELETE', `/datos/admin/ciudades-catalogo/${encodeURIComponent(f.id)}`);
      recargar(t.quitada(f.ciudad));
    } catch (e) {
      setError(mensaje(e));
    }
  }

  return (
    <section className="super" data-testid="ciudades-municipios">
      <h1>
        {t.titulo} <AyudaAqui guia="cities-catalog" idioma={idioma} />
      </h1>
      <p className="pista">{t.ayuda}</p>
      <div className="super-busqueda" role="search">
        <label>
          {t.estado}
          <select
            value={estado}
            onChange={(e) => setEstado(e.target.value)}
            data-testid="ciudades-estado"
            style={{ minWidth: 160 }}
          >
            <option value="">{t.todos}</option>
            {(res?.estados ?? []).map((e) => (
              <option key={`${e.pais}-${e.codigo}`} value={e.codigo}>
                {e.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="fila-botones">
        <button
          type="button"
          className="boton secundario"
          onClick={() => setAbierto(abierto === 'importar' ? null : 'importar')}
          aria-expanded={abierto === 'importar'}
          data-testid="ciudades-importar"
        >
          {t.importar}
        </button>
        <button
          type="button"
          className="boton secundario"
          onClick={() => setAbierto(abierto === 'agregar' ? null : 'agregar')}
          aria-expanded={abierto === 'agregar'}
          data-testid="ciudades-agregar"
        >
          {t.agregar}
        </button>
        {aviso ? (
          <span className="ok" role="status">
            {aviso}
          </span>
        ) : null}
      </div>
      {abierto === 'importar' ? (
        <ImportarCiudades
          idioma={idioma}
          zonas={res?.zonas ?? []}
          alCerrar={() => setAbierto(null)}
          alListo={recargar}
        />
      ) : null}
      {abierto === 'agregar' ? (
        <FormCiudad
          idioma={idioma}
          zonas={res?.zonas ?? []}
          ejes={ejes}
          alCerrar={() => setAbierto(null)}
          alListo={recargar}
        />
      ) : null}
      {editando ? (
        <FormCiudad
          key={editando.id}
          idioma={idioma}
          zonas={res?.zonas ?? []}
          ejes={ejes}
          fila={editando}
          alCerrar={() => setEditando(null)}
          alListo={recargar}
        />
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}{' '}
          <button type="button" className="boton chico" onClick={() => setVuelta((v) => v + 1)}>
            {t.reintentar}
          </button>
        </p>
      ) : null}
      {!res && !error ? <p role="status">{t.cargando}</p> : null}
      {res ? (
        <TablaPenetracion
          filas={res.ciudades}
          idioma={idioma}
          zonas={zonas}
          verEnVerificaciones={(f) => `${base}/verifications?ciudad=${encodeURIComponent(f.id)}`}
          acciones={(f) => (
            <MenuTresPuntos
              etiqueta={t.opciones(f.ciudad)}
              opciones={[
                { texto: t.editar, alTocar: () => setEditando(f) },
                { texto: t.quitar, peligro: true, alTocar: () => void quitar(f) },
              ]}
            />
          )}
        />
      ) : null}
    </section>
  );
}

function ListaZonas({ id, zonas }: { id: string; zonas: Zona[] }) {
  return (
    <datalist id={id}>
      {zonas.map((z) => (
        <option key={z.id} value={z.id}>
          {z.nombre}
        </option>
      ))}
    </datalist>
  );
}

function ImportarCiudades({
  idioma,
  zonas,
  alCerrar,
  alListo,
}: {
  idioma: Idioma;
  zonas: Zona[];
  alCerrar: () => void;
  alListo: (aviso: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const b = useBorrador<{ zonaId: string }>({
    formulario: 'ciudades-importar',
    cuenta: 'superadmin',
    inicial: { zonaId: '' },
    almacen: almacenNavegador,
  });
  const [datos, setDatos] = useState<unknown>(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const zonaId = (b.valores.zonaId ?? '').trim();
  const leido = datos ? leerImportacionCiudades(datos, { zonaPorDefecto: zonaId || null }) : null;

  async function leerArchivo(archivo: File | undefined) {
    setError('');
    setDatos(null);
    if (!archivo) return;
    try {
      setDatos(JSON.parse(await archivo.text()));
    } catch {
      setError(t.noEsJson);
    }
  }

  async function cargar() {
    if (!leido?.ciudades.length) return;
    setEnviando(true);
    setError('');
    try {
      const r = await pedir<{ nuevas: number; actualizadas: number }>(
        'POST',
        '/datos/admin/ciudades-catalogo/importar',
        { ciudades: datos, zonaId: zonaId || null },
      );
      await b.limpiar();
      alListo(t.listo(r.nuevas, r.actualizadas));
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form
      className="formulario"
      data-testid="form-importar-ciudades"
      onSubmit={(e) => {
        e.preventDefault();
        void cargar();
      }}
    >
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <label>
        {t.archivo}
        <input
          type="file"
          accept="application/json,.json"
          onChange={(e) => void leerArchivo(e.target.files?.[0])}
          data-testid="importar-archivo"
        />
        <small className="pista">{t.archivoPista}</small>
      </label>
      <label>
        {t.zona}
        <input
          value={b.valores.zonaId ?? ''}
          onChange={(e) => b.cambiar('zonaId', e.target.value)}
          list="zonas-importar"
          maxLength={40}
          autoComplete="off"
          spellCheck={false}
          data-testid="importar-zona"
        />
        <ListaZonas id="zonas-importar" zonas={zonas} />
        <small className="pista">{t.zonaPista}</small>
      </label>
      {leido ? (
        <div role="status" data-testid="importar-resumen">
          <p className="ok">{t.leidas(leido.ciudades.length)}</p>
          {leido.errores.map((x) => (
            <p key={x.fila} className="error-campo">
              {t.filaMala(x.fila, errorCiudadEnIdioma(x.error, idioma))}
            </p>
          ))}
        </div>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <div className="fila-botones">
        <button
          type="submit"
          className="boton"
          disabled={!leido?.ciudades.length || enviando}
          data-testid="importar-cargar"
        >
          {enviando ? t.cargandoLista : t.cargar(leido?.ciudades.length ?? 0)}
        </button>
        <button type="button" className="boton secundario" onClick={alCerrar}>
          {t.cancelar}
        </button>
      </div>
    </form>
  );
}

type ValoresCiudad = {
  estado: string;
  ciudad: string;
  municipio: string;
  habitantes: string;
  prioridad: string;
  eje: string;
  zonaId: string;
};

function FormCiudad({
  idioma,
  zonas,
  ejes,
  fila,
  alCerrar,
  alListo,
}: {
  idioma: Idioma;
  zonas: Zona[];
  /** Los ejes que ya existen, para elegir uno de la lista. */
  ejes: string[];
  fila?: FilaPenetracion;
  alCerrar: () => void;
  alListo: (aviso: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const b = useBorrador<ValoresCiudad>({
    formulario: fila ? `ciudad-catalogo-${fila.id}` : 'ciudad-catalogo-nueva',
    cuenta: 'superadmin',
    inicial: {
      estado: fila?.estadoCodigo ?? '',
      ciudad: fila?.ciudad ?? '',
      municipio: fila?.municipio ?? '',
      habitantes: fila ? String(fila.habitantes) : '',
      prioridad: fila ? String(fila.prioridad) : '2',
      eje: fila?.eje ?? '',
      zonaId: fila?.zonaId ?? '',
    },
    almacen: almacenNavegador,
    noBastan: ['prioridad'],
  });
  const v = b.valores;
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function guardar() {
    setEnviando(true);
    setError('');
    const nombreEstado = ESTADOS_CATALOGO_VE.find((e) => e.codigo === v.estado)?.nombre ?? '';
    const cuerpo = {
      estado: nombreEstado,
      ciudad: v.ciudad,
      municipio: v.municipio,
      habitantes_estimados: Number(String(v.habitantes).replace(/\D/g, '')),
      prioridad: Number(v.prioridad),
      eje: (v.eje ?? '').trim(),
      zona_id: v.zonaId.trim() || null,
    };
    try {
      const r = fila
        ? await pedir<{ ciudad: { ciudad: string } }>(
            'PUT',
            `/datos/admin/ciudades-catalogo/${encodeURIComponent(fila.id)}`,
            cuerpo,
          )
        : await pedir<{ ciudad: { ciudad: string } }>(
            'POST',
            '/datos/admin/ciudades-catalogo',
            cuerpo,
          );
      await b.limpiar();
      alListo(t.guardada(r.ciudad.ciudad));
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setEnviando(false);
    }
  }

  const completo =
    v.estado && v.ciudad.trim() && v.municipio.trim() && /\d/.test(String(v.habitantes));
  return (
    <form
      className="formulario"
      data-testid={fila ? 'form-editar-ciudad' : 'form-agregar-ciudad'}
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      {fila ? <h2>{t.editando(fila.ciudad)}</h2> : null}
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <label>
        {t.estado}
        <select
          value={v.estado}
          onChange={(e) => b.cambiar('estado', e.target.value)}
          data-testid="ciudad-estado"
        >
          <option value="" />
          {ESTADOS_CATALOGO_VE.map((e) => (
            <option key={e.codigo} value={e.codigo}>
              {e.nombre}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t.ciudad}
        <input
          value={v.ciudad}
          onChange={(e) => b.cambiar('ciudad', e.target.value)}
          maxLength={80}
          autoComplete="off"
          data-testid="ciudad-nombre"
        />
      </label>
      <label>
        {t.municipio}
        <input
          value={v.municipio}
          onChange={(e) => b.cambiar('municipio', e.target.value)}
          maxLength={80}
          autoComplete="off"
          data-testid="ciudad-municipio"
        />
      </label>
      <label>
        {t.habitantes}
        <input
          value={v.habitantes}
          onChange={(e) => b.cambiar('habitantes', e.target.value.replace(/[^\d.]/g, ''))}
          inputMode="numeric"
          maxLength={12}
          autoComplete="off"
          data-testid="ciudad-habitantes"
        />
      </label>
      <label>
        {t.prioridad}
        <select
          value={v.prioridad}
          onChange={(e) => b.cambiar('prioridad', e.target.value)}
          data-testid="ciudad-prioridad"
        >
          {t.prioridades.map((texto, i) => (
            <option key={texto} value={String(i + 1)}>
              {texto}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t.eje}
        <input
          value={v.eje ?? ''}
          onChange={(e) => b.cambiar('eje', e.target.value)}
          list="ejes-ciudad"
          maxLength={MAX_LARGO_EJE}
          autoComplete="off"
          data-testid="ciudad-eje"
        />
        <datalist id="ejes-ciudad">
          {ejes.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
        <small className="pista">{t.ejePista}</small>
      </label>
      <label>
        {t.zona}
        <input
          value={v.zonaId}
          onChange={(e) => b.cambiar('zonaId', e.target.value)}
          list="zonas-ciudad"
          maxLength={40}
          autoComplete="off"
          spellCheck={false}
          data-testid="ciudad-zona"
        />
        <ListaZonas id="zonas-ciudad" zonas={zonas} />
      </label>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <div className="fila-botones">
        <button
          type="submit"
          className="boton"
          disabled={!completo || enviando}
          data-testid="ciudad-guardar"
        >
          {enviando ? t.guardando : t.guardar}
        </button>
        <button type="button" className="boton secundario" onClick={alCerrar}>
          {t.cancelar}
        </button>
      </div>
    </form>
  );
}
