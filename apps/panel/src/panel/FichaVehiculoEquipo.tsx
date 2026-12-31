import { useRef, useState } from 'react';
import {
  CARROCERIAS,
  ErrorApi,
  type Idioma,
  esCarroceria,
  etiquetaCarroceria,
  plazasPorDefecto,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { BotonCamara } from './camara';
import { EtiquetaEstado } from './diseno/EtiquetaEstado';
import { palabra } from './diseno/palabras';
import { usePermisos } from './permisosPanel';

/**
 * C-FICHA-VEHICULO-EQUIPO (29 nov 2026, prueba piloto, encargo de Gerencia P3) — todos los países.
 * En la ficha del conductor, cada vehículo se puede corregir («Editar datos») y sus fotos se ven y se
 * cambian («Subir» / «Cambiar» / «Tomar foto»). Usa `PUT /admin/vehiculos/:id/datos` y
 * `POST /admin/vehiculos/:id/fotos`: mismas reglas de placa y archivo que Driver, lo que sube el
 * equipo queda aprobado por quien lo subió y todo queda en la auditoría. Sin el permiso de editar
 * conductores solo se ven los datos y las fotos.
 */
const T = {
  es: {
    editar: 'Editar datos',
    guardar: 'Guardar',
    cancelar: 'Cancelar',
    guardado: 'Listo, los datos del vehículo quedaron guardados.',
    marca: 'Marca',
    modelo: 'Modelo (opcional)',
    anio: 'Año',
    color: 'Color',
    placa: 'Placa',
    placaEstado: 'Estado que emitió la placa',
    tipo: 'Tipo de vehículo',
    tiposVehiculo: {
      moto: 'Moto',
      carro: 'Carro, camioneta o camión',
      scooter: 'Scooter (solo entregas)',
      bicicleta: 'Bicicleta (solo entregas)',
      a_pie: 'A pie (solo entregas)',
    } as Record<string, string>,
    fotos: 'Fotos y papeles',
    subir: 'Subir',
    cambiar: 'Cambiar',
    ver: 'Ver',
    sinFoto: 'Todavía no hay foto',
    subiendo: 'Subiendo…',
    subida: (n: string) => `Listo, ${n} quedó subida y aprobada.`,
    tipos: {
      foto_frente: 'Vehículo de frente',
      foto_lado: 'Vehículo de lado',
      foto_interior: 'Interior del vehículo',
      foto_placa: 'La placa',
      registro: 'Título o carnet de circulación',
      seguro: 'Seguro',
    },
    estados: {
      pendiente: 'Por revisar',
      aprobado: 'Aprobada',
      rechazado: 'Rechazada',
      vencido: 'Vencida',
    },
    sinConexion: 'No hay conexión. Revisa tu internet y vuelve a intentar.',
  },
  en: {
    editar: 'Edit details',
    guardar: 'Save',
    cancelar: 'Cancel',
    guardado: 'Done, the vehicle details are saved.',
    marca: 'Make',
    modelo: 'Model (optional)',
    anio: 'Year',
    color: 'Color',
    placa: 'Plate',
    placaEstado: 'State that issued the plate',
    tipo: 'Vehicle type',
    tiposVehiculo: {
      moto: 'Motorcycle',
      carro: 'Car, pickup or truck',
      scooter: 'Scooter (deliveries only)',
      bicicleta: 'Bicycle (deliveries only)',
      a_pie: 'On foot (deliveries only)',
    } as Record<string, string>,
    fotos: 'Photos and documents',
    subir: 'Upload',
    cambiar: 'Change',
    ver: 'View',
    sinFoto: 'No photo yet',
    subiendo: 'Uploading…',
    subida: (n: string) => `Done, ${n} is uploaded and approved.`,
    tipos: {
      foto_frente: 'Vehicle from the front',
      foto_lado: 'Vehicle from the side',
      foto_interior: 'Vehicle interior',
      foto_placa: 'The plate',
      registro: 'Title or registration card',
      seguro: 'Insurance',
    },
    estados: {
      pendiente: 'To review',
      aprobado: 'Approved',
      rechazado: 'Rejected',
      vencido: 'Expired',
    },
    sinConexion: 'No connection. Check your internet and try again.',
  },
};

const TIPOS = [
  'foto_frente',
  'foto_placa',
  'foto_lado',
  'foto_interior',
  'registro',
  'seguro',
] as const;

export type VehiculoFicha = {
  id: string;
  tipo: string;
  marca: string | null;
  modelo: string | null;
  anio: number | string | null;
  color: string | null;
  placa: string | null;
  placaEstado?: string | null;
  estado: string;
  /** C-CAMIONETA: la carrocería del carro y sus plazas para pasajeros. */
  carroceria?: string | null;
  plazas?: number | null;
};
export type DocumentoFicha = {
  id: string;
  vehiculoId: string;
  tipo: string;
  estado: string;
};

const mensaje = (e: unknown) => (e instanceof ErrorApi ? e.message : String(e));

export function EditarVehiculoEquipo({
  v,
  pais,
  idioma,
  alCambiar,
}: {
  v: VehiculoFicha;
  pais: string;
  idioma: Idioma;
  alCambiar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const puede = usePermisos().puedeVer('repartidores.editar');
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [enviando, setEnviando] = useState(false);
  // Lo escrito no se pierde si se cierra la ventana (regla de los formularios).
  const b = useBorrador({
    formulario: `vehiculo-equipo-${v.id}`,
    cuenta: 'superadmin',
    inicial: {
      tipo: v.tipo,
      marca: v.marca ?? '',
      modelo: v.modelo ?? '',
      anio: v.anio == null ? '' : String(v.anio),
      color: v.color ?? '',
      placa: v.placa ?? '',
      placaEstado: pais === 'US' ? (v.placaEstado ?? '') : '',
    },
    almacen: almacenNavegador,
  });
  if (!puede || v.estado === 'retirado') return null;
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setOk('');
    setEnviando(true);
    try {
      await pedir('PUT', `/datos/admin/vehiculos/${encodeURIComponent(v.id)}/datos`, {
        // C-SCOOTER-ES-MOTO: solo viaja cuando se corrige.
        ...(b.valores.tipo && b.valores.tipo !== v.tipo ? { tipo: b.valores.tipo } : {}),
        marca: b.valores.marca,
        modelo: b.valores.modelo,
        anio: b.valores.anio ? Number(b.valores.anio) : null,
        color: b.valores.color,
        placa: b.valores.placa.replace(/[^0-9A-Za-z]/g, '').toUpperCase(),
        placaEstado: b.valores.placaEstado,
      });
      await b.limpiar();
      setAbierto(false);
      setOk(t.guardado);
      alCambiar();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }
  const casilla = (
    c: 'marca' | 'modelo' | 'anio' | 'color' | 'placa' | 'placaEstado',
    etiqueta: string,
    extra: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label className="campo">
      <span>{etiqueta}</span>
      <input
        // eslint-disable-next-line security/detect-object-injection -- llave fija del formulario
        value={b.valores[c]}
        onChange={(e) => b.cambiar(c, e.target.value)}
        {...extra}
      />
    </label>
  );
  return (
    <div className="vehiculo-equipo" data-testid={`editar-vehiculo-${v.id}`}>
      {!abierto ? (
        <button type="button" className="boton secundario" onClick={() => setAbierto(true)}>
          {t.editar}
        </button>
      ) : (
        <form className="formulario" noValidate onSubmit={(e) => void guardar(e)}>
          <label className="campo">
            <span>{t.tipo}</span>
            <select value={b.valores.tipo} onChange={(e) => b.cambiar('tipo', e.target.value)}>
              {[...new Set([v.tipo, 'moto', 'carro'])].map((x) => (
                <option key={x} value={x}>
                  {palabra(t.tiposVehiculo, x)}
                </option>
              ))}
            </select>
          </label>
          {casilla('marca', t.marca, { maxLength: 40 })}
          {casilla('modelo', t.modelo, { maxLength: 40 })}
          {casilla('anio', t.anio, { inputMode: 'numeric', maxLength: 4 })}
          {casilla('color', t.color, { maxLength: 30 })}
          {casilla('placa', t.placa, { maxLength: 10, style: { textTransform: 'uppercase' } })}
          {pais === 'US' && casilla('placaEstado', t.placaEstado, { maxLength: 2 })}
          <div className="fila-botones">
            <button type="submit" className="boton" disabled={enviando}>
              {t.guardar}
            </button>
            <button type="button" className="boton secundario" onClick={() => setAbierto(false)}>
              {t.cancelar}
            </button>
          </div>
        </form>
      )}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
    </div>
  );
}

export function FotosVehiculoEquipo({
  v,
  documentos,
  idioma,
  alCambiar,
}: {
  v: VehiculoFicha;
  documentos: DocumentoFicha[];
  idioma: Idioma;
  alCambiar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const puede = usePermisos().puedeVer('repartidores.editar') && v.estado !== 'retirado';
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const entradas = useRef(new Map<string, HTMLInputElement | null>());
  async function subir(tipo: (typeof TIPOS)[number], archivo: File) {
    setError('');
    setOk('');
    setSubiendo(tipo);
    try {
      const r = await fetch(
        `/datos/admin/vehiculos/${encodeURIComponent(v.id)}/fotos?tipo=${tipo}`,
        {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': archivo.type || 'application/octet-stream' },
          body: archivo,
        },
      );
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) {
        setError(j.error || t.sinConexion);
        return;
      }
      // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
      setOk(t.subida(t.tipos[tipo]));
      alCambiar();
    } catch {
      setError(t.sinConexion);
    } finally {
      setSubiendo(null);
    }
  }
  return (
    <div className="vehiculo-fotos-equipo" data-testid={`fotos-vehiculo-${v.id}`}>
      <h3>{t.fotos}</h3>
      <ul className="lista">
        {TIPOS.filter(
          (x) => x !== 'foto_interior' || v.tipo === 'carro' || v.tipo === 'scooter',
        ).map((tipo) => {
          const d = documentos.find((x) => x.vehiculoId === v.id && x.tipo === tipo);
          const url = d
            ? `/datos/admin/vehiculos/${encodeURIComponent(v.id)}/documentos/${encodeURIComponent(d.id)}/archivo`
            : null;
          // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
          const nombre = t.tipos[tipo];
          return (
            <li key={tipo} data-foto={tipo}>
              <div className="lista-texto">
                <strong>
                  {nombre}{' '}
                  {d ? (
                    <EtiquetaEstado estado={d.estado} quien="equipo">
                      {palabra(t.estados, d.estado)}
                    </EtiquetaEstado>
                  ) : (
                    <span className="pista">{t.sinFoto}</span>
                  )}
                </strong>
                {url ? (
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    {t.ver}
                  </a>
                ) : null}
              </div>
              {puede ? (
                <div className="fila-botones">
                  <button
                    type="button"
                    className="boton secundario"
                    disabled={subiendo !== null}
                    onClick={() => entradas.current.get(tipo)?.click()}
                  >
                    {subiendo === tipo ? t.subiendo : d ? t.cambiar : t.subir}
                  </button>
                  <BotonCamara
                    idioma={idioma}
                    deshabilitado={subiendo !== null}
                    alTomar={(a) => void subir(tipo, a)}
                    alFallar={setError}
                  />
                  <input
                    ref={(el) => {
                      entradas.current.set(tipo, el);
                    }}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="oculto"
                    onChange={(e) => {
                      const a = e.target.files?.[0];
                      if (a) void subir(tipo, a);
                      e.target.value = '';
                    }}
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
    </div>
  );
}

const TC = {
  es: {
    titulo: 'Carrocería',
    plazas: 'Plazas para pasajeros',
    nPlazas: (n: number | null | undefined) => (n ? `${n} plazas` : 'sin plazas'),
    corregir: 'Corregir carrocería',
    motivo: 'Motivo',
    guardar: 'Guardar',
    cancelar: 'Cancelar',
    guardado: 'Listo, la carrocería quedó guardada. La aprobación del vehículo sigue igual.',
  },
  en: {
    titulo: 'Body type',
    plazas: 'Passenger seats',
    nPlazas: (n: number | null | undefined) => (n ? `${n} seats` : 'no seats'),
    corregir: 'Fix body type',
    motivo: 'Reason',
    guardar: 'Save',
    cancelar: 'Cancel',
    guardado: 'Done, the body type is saved. The vehicle approval stays the same.',
  },
};

/**
 * C-CAMIONETA (6 dic 2026, orden de Richard por Gerencia) — todos los países. La carrocería y las
 * plazas de un carro en su ficha, y «Corregir carrocería» para el equipo (`PUT
 * /admin/vehiculos/:id/carroceria`): el servidor guarda quién, cuándo, antes y después en la
 * auditoría y no toca la aprobación. Sin el permiso de editar conductores solo se ve.
 */
export function CarroceriaVehiculoEquipo({
  v,
  idioma,
  alCambiar,
}: {
  v: VehiculoFicha;
  idioma: Idioma;
  alCambiar: () => void;
}) {
  const t = enIdioma(TC, idioma);
  const puede = usePermisos().puedeVer('repartidores.editar');
  const actual = esCarroceria(v.carroceria) ? v.carroceria : 'auto';
  const [abierto, setAbierto] = useState(false);
  const [carroceria, setCarroceria] = useState<string>(actual);
  const [plazas, setPlazas] = useState<number>(v.plazas ?? plazasPorDefecto(actual));
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  if (v.tipo !== 'carro') return null;
  const lengua = idioma === 'en' ? 'en' : 'es';
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setOk('');
    setEnviando(true);
    try {
      await pedir('PUT', `/datos/admin/vehiculos/${encodeURIComponent(v.id)}/carroceria`, {
        carroceria,
        plazas,
        motivo: motivo.trim(),
      });
      setAbierto(false);
      setOk(t.guardado);
      alCambiar();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div className="vehiculo-equipo">
      <p data-testid={`carroceria-${v.id}`}>
        <strong>{t.titulo}:</strong> {etiquetaCarroceria(actual, lengua)} · {t.nPlazas(v.plazas)}
      </p>
      {!puede || v.estado === 'retirado' ? null : !abierto ? (
        <button type="button" className="boton secundario" onClick={() => setAbierto(true)}>
          {t.corregir}
        </button>
      ) : (
        <form className="formulario" noValidate onSubmit={(e) => void guardar(e)}>
          <label className="campo">
            <span>{t.titulo}</span>
            <select
              value={carroceria}
              onChange={(e) => {
                const nueva = e.target.value;
                setCarroceria(nueva);
                if (esCarroceria(nueva)) setPlazas(plazasPorDefecto(nueva));
              }}
            >
              {CARROCERIAS.map((c) => (
                <option key={c} value={c}>
                  {etiquetaCarroceria(c, lengua)}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>{t.plazas}</span>
            <select value={plazas} onChange={(e) => setPlazas(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>{t.motivo}</span>
            <input value={motivo} maxLength={200} onChange={(e) => setMotivo(e.target.value)} />
          </label>
          <div className="fila-botones">
            <button type="submit" className="boton" disabled={enviando}>
              {t.guardar}
            </button>
            <button type="button" className="boton secundario" onClick={() => setAbierto(false)}>
              {t.cancelar}
            </button>
          </div>
        </form>
      )}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
    </div>
  );
}
