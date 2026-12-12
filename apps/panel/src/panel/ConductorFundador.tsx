import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  NOMBRE_PROMO_FUNDADOR,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR en el panel (11 dic 2026, Richard por Gerencia) — «El Aguinaldo Divoox»
 * (el nombre vive en `NOMBRE_PROMO_FUNDADOR`). Dentro de Promociones (Configuración). Todo el equipo
 * ve los cupos de conductores (cuántos de 100, cuántos en Bronce), las invitaciones (vivas, usadas y
 * dormidas: solo medición) y cada conductor con sus carreras; solo el DUEÑO enciende o apaga una
 * ciudad, ajusta la fecha tope y nombra a un Conductor Fundador Bronce (con motivo; lo decide el
 * servidor).
 */
type ZonaFundador = {
  zonaId: string;
  zonaNombre: string;
  activa: boolean;
  encendidaEn: string | null;
  venceEn: string | null;
  terminadaEn: string | null;
  topeConductores: number;
  cupos: number;
  llena: boolean;
  bronce: number;
  carrerasMax: number;
  montoMax: number;
  topeDiario: number;
  radioKm: number;
  usadas: number;
  enCurso: number;
  invitado: number;
  vivas: number;
  dormidas: number;
};
type ConductorFundador = {
  conductorId: string;
  nombre: string;
  telefono: string | null;
  zonaId: string | null;
  apuntadoEn: string | null;
  puntos: number;
  carreras: number;
  hechas: number;
  nivel: 'ninguno' | 'inicio' | 'bronce';
  sinCobroHasta: string | null;
  nombrado: boolean;
};
type Datos = { zonas: ZonaFundador[]; conductores: ConductorFundador[]; dueno: boolean };
type Zona = { id: string; nombre: string };

const T = {
  es: {
    titulo: NOMBRE_PROMO_FUNDADOR.es as string,
    ayuda:
      'Divoox no pone dinero: cada Conductor Fundador invita la primera carrera de clientes nuevos, hasta el tope, y como máximo sus 20 carreras. Al completarlas sube a Bronce y recibe su aguinaldo: quince días sin cobro. Los clientes no tienen tope. La promoción termina sola cuando todos los cupos completan sus carreras o en la fecha tope.',
    ciudad: 'Ciudad',
    encendida: 'Encendida',
    apagada: 'Apagada',
    desde: (f: string) => `desde ${f} (UTC)`,
    hasta: (f: string) => `fecha tope ${f} (UTC)`,
    terminada: (f: string) => `Terminada el ${f} (UTC)`,
    cupo: (n: number, de: number, b: number) =>
      `${n} de ${de} cupos de Conductor Fundador · ${b} en Bronce`,
    lleno: 'Cupos completos: nadie más se apunta',
    carreras: (n: number, m: string, c: number) => `${n} carreras invitadas (${m}) · ${c} en curso`,
    invitaciones: (v: number, d: number) =>
      `${v} invitaciones vivas sin usar · ${d} con tres días o más sin usarse`,
    topeConductores: 'Cupos de conductores',
    carrerasMax: 'Carreras invitadas por conductor (total)',
    venceEn: 'Fecha tope (vacía = 30 días o la que ya tiene)',
    montoMax: 'Hasta (centavos de dólar)',
    topeDiario: 'Carreras invitadas por conductor al día',
    radioKm: 'Buscar un Conductor Fundador hasta (km)',
    motivo: 'Motivo del cambio',
    encender: 'Encender en esta ciudad',
    apagar: 'Apagar en esta ciudad',
    guardar: 'Guardar',
    soloDueno:
      'Solo el dueño de Divoox enciende el programa o nombra a un Conductor Fundador Bronce.',
    sinCiudades: 'Todavía no está encendido en ninguna ciudad.',
    nombrarTitulo: 'Nombrar Conductor Fundador Bronce',
    nombrarAyuda:
      'El premio del Gerente de Zona. Pasa directo a Bronce, con su perfil nuevo y su aguinaldo: quince días sin cobro desde hoy (una sola vez en su vida). No gasta cupo ni lo apunta a invitar carreras: eso lo decide él en su app.',
    telefono: 'Celular del conductor',
    nombrar: 'Nombrar Bronce',
    nombrado: (n: string, f: string | null) =>
      f
        ? `${n} ya es Conductor Fundador Bronce. Sin cobro hasta ${f} (UTC).`
        : `${n} ya es Conductor Fundador Bronce.`,
    yaTuvo: 'Ya había tenido sus días sin cobro: no se le dan otra vez.',
    conductoresTitulo: 'Conductores del programa',
    nadie: 'Todavía no hay conductores en el programa.',
    colNombre: 'Conductor',
    colNivel: 'Nivel',
    colPuntos: 'Puntos',
    colCarreras: 'Carreras',
    deMax: (n: number, m: number) => `${n} de ${m}`,
    colSinCobro: 'Sin cobro hasta',
    colApuntado: 'Invita carreras',
    si: 'Sí',
    no: 'No',
    niveles: { ninguno: 'Apuntado', inicio: 'Fundador · Inicio', bronce: 'Fundador Bronce' },
    guardado: 'Guardado. Quedó en la auditoría con tu nombre.',
    cargando: 'Cargando…',
  },
  en: {
    titulo: NOMBRE_PROMO_FUNDADOR.en as string,
    ayuda:
      'Divoox puts in no money: each Founding Driver treats new customers to their first ride, up to the cap, and at most their 20 rides. When they finish, they move up to Bronze and get their aguinaldo: fifteen days with no fees. Customers have no cap. The promotion ends on its own when every spot completes its rides or on the end date.',
    ciudad: 'City',
    encendida: 'On',
    apagada: 'Off',
    desde: (f: string) => `since ${f} (UTC)`,
    hasta: (f: string) => `end date ${f} (UTC)`,
    terminada: (f: string) => `Ended on ${f} (UTC)`,
    cupo: (n: number, de: number, b: number) =>
      `${n} of ${de} Founding Driver spots · ${b} at Bronze`,
    lleno: 'All spots taken: no one else can join',
    carreras: (n: number, m: string, c: number) => `${n} rides treated (${m}) · ${c} in progress`,
    invitaciones: (v: number, d: number) =>
      `${v} unused invitations · ${d} unused for three days or more`,
    topeConductores: 'Driver spots',
    carrerasMax: 'Treated rides per driver (total)',
    venceEn: 'End date (empty = 30 days or the current one)',
    montoMax: 'Up to (US cents)',
    topeDiario: 'Treated rides per driver per day',
    radioKm: 'Look for a Founding Driver within (km)',
    motivo: 'Reason for the change',
    encender: 'Turn on in this city',
    apagar: 'Turn off in this city',
    guardar: 'Save',
    soloDueno: 'Only the Divoox owner turns the program on or names a Founding Driver Bronze.',
    sinCiudades: 'It isn’t on in any city yet.',
    nombrarTitulo: 'Name a Founding Driver Bronze',
    nombrarAyuda:
      'The Zone Manager’s award. They go straight to Bronze, with their new profile and their aguinaldo: fifteen days with no fees starting today (once in a lifetime). It doesn’t use a spot or sign them up to treat rides: they choose that in their app.',
    telefono: 'Driver’s phone number',
    nombrar: 'Name Bronze',
    nombrado: (n: string, f: string | null) =>
      f
        ? `${n} is now a Founding Driver Bronze. No fees until ${f} (UTC).`
        : `${n} is now a Founding Driver Bronze.`,
    yaTuvo: 'They already had their fee-free days: they don’t get them again.',
    conductoresTitulo: 'Drivers in the program',
    nadie: 'No drivers in the program yet.',
    colNombre: 'Driver',
    colNivel: 'Level',
    colPuntos: 'Points',
    colCarreras: 'Rides',
    deMax: (n: number, m: number) => `${n} of ${m}`,
    colSinCobro: 'No fees until',
    colApuntado: 'Treats rides',
    si: 'Yes',
    no: 'No',
    niveles: { ninguno: 'Joined', inicio: 'Founding · Starter', bronce: 'Founding Bronze' },
    guardado: 'Saved. It’s in the audit log with your name.',
    cargando: 'Loading…',
  },
};

type Form = {
  zonaId: string;
  topeConductores: string;
  carrerasMax: string;
  venceEn: string;
  montoMax: string;
  topeDiario: string;
  radioKm: string;
  motivo: string;
  telefono: string;
  motivoBronce: string;
};
const ZONA_INICIAL = 'VE-BOL-GUAYANA';

export function ConductorFundador({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [zonas, setZonas] = useState<Zona[]>([]);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const b = useBorrador<Form>({
    formulario: 'promo-conductor-fundador',
    cuenta: 'superadmin',
    inicial: {
      zonaId: ZONA_INICIAL,
      topeConductores: '100',
      carrerasMax: '20',
      venceEn: '',
      montoMax: '200',
      topeDiario: '6',
      radioKm: '9',
      motivo: '',
      telefono: '',
      motivoBronce: '',
    },
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const dinero = (c: number) => formatearMonto(c, 'USD', idioma);
  useEffect(() => {
    let vivo = true;
    pedir<Datos>('GET', '/datos/admin/fundador')
      .then((d) => {
        if (!vivo) return;
        // Una respuesta sin sus listas no rompe la pantalla de Promociones: se dice y se sigue.
        if (Array.isArray(d?.zonas) && Array.isArray(d?.conductores)) setDatos(d);
        else console.error('fundador: respuesta sin zonas ni conductores', d);
      })
      .catch((x: unknown) => vivo && setError(x instanceof ErrorApi ? x.message : String(x)));
    pedir<{ zonas: Zona[] }>('GET', '/datos/admin/zonas')
      .then((d) => vivo && setZonas(Array.isArray(d?.zonas) ? d.zonas : []))
      .catch((x: unknown) => console.error('fundador: no se pudieron leer las ciudades', x));
    return () => {
      vivo = false;
    };
  }, []);
  const actual = datos?.zonas.find((z) => z.zonaId === v.zonaId) ?? null;

  async function guardarZona(activa: boolean) {
    setError('');
    setOk('');
    try {
      const d = await pedir<Omit<Datos, 'dueno'>>(
        'PUT',
        `/datos/admin/fundador/zonas/${encodeURIComponent(v.zonaId)}`,
        {
          activa,
          topeConductores: Number(v.topeConductores),
          carrerasMax: Number(v.carrerasMax),
          venceEn: v.venceEn.trim() || null,
          montoMax: Number(v.montoMax),
          topeDiario: Number(v.topeDiario),
          radioKm: Number(v.radioKm),
          motivo: v.motivo.trim(),
        },
      );
      setDatos((x) => (x ? { ...x, ...d } : x));
      b.cambiar('motivo', '');
      setOk(t.guardado);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  async function nombrar() {
    setError('');
    setOk('');
    try {
      const d = await pedir<
        Omit<Datos, 'dueno'> & {
          nombrado: { nombre: string; sinCobroHasta: string | null; diasNuevos: boolean };
        }
      >('POST', '/datos/admin/fundador/bronce', {
        telefono: v.telefono.trim(),
        zonaId: v.zonaId,
        motivo: v.motivoBronce.trim(),
      });
      setDatos((x) => (x ? { ...x, zonas: d.zonas, conductores: d.conductores } : x));
      b.cambiar('telefono', '');
      b.cambiar('motivoBronce', '');
      setOk(
        `${t.nombrado(d.nombrado.nombre, d.nombrado.sinCobroHasta)}${d.nombrado.diasNuevos ? '' : ` ${t.yaTuvo}`}`,
      );
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  return (
    <div className="flex-tarjeta" data-testid="conductor-fundador">
      <h4>
        {t.titulo}
        <AyudaAqui guia="divoox-aguinaldo" idioma={idioma} />
      </h4>
      <p className="ficha-nota">{t.ayuda}</p>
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
      {!datos ? (
        <p className="pista">{t.cargando}</p>
      ) : (
        <>
          {datos.zonas.length ? (
            <ul className="lista-simple" data-testid="fundador-zonas">
              {datos.zonas.map((z) => (
                <li key={z.zonaId} data-testid={`fundador-zona-${z.zonaId}`}>
                  <strong>{z.zonaNombre}</strong> · {z.activa ? t.encendida : t.apagada}
                  {z.encendidaEn ? ` ${t.desde(z.encendidaEn)}` : ''}
                  {z.terminadaEn ? (
                    <>
                      <br />
                      <strong>{t.terminada(z.terminadaEn)}</strong>
                    </>
                  ) : z.venceEn ? (
                    ` · ${t.hasta(z.venceEn)}`
                  ) : (
                    ''
                  )}
                  <br />
                  <span data-testid="fundador-cupo">
                    {t.cupo(z.cupos, z.topeConductores, z.bronce)}
                  </span>
                  {z.llena ? <strong> · {t.lleno}</strong> : null}
                  <br />
                  {t.carreras(z.usadas, dinero(z.invitado), z.enCurso)}
                  <br />
                  <span data-testid="fundador-invitaciones">
                    {t.invitaciones(z.vivas, z.dormidas)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pista">{t.sinCiudades}</p>
          )}
          {datos.dueno ? (
            <form className="formulario" noValidate onSubmit={(e) => e.preventDefault()}>
              <AvisoBorrador
                visible={b.recuperado}
                idioma={idioma}
                empezar={() => void b.empezarDeNuevo()}
              />
              <div className="fila-campos">
                <label className="campo">
                  {t.ciudad}
                  <select
                    value={v.zonaId}
                    onChange={(e) => b.cambiar('zonaId', e.target.value)}
                    data-testid="fundador-ciudad"
                  >
                    {(zonas.some((z) => z.id === v.zonaId)
                      ? zonas
                      : [{ id: v.zonaId, nombre: v.zonaId }, ...zonas]
                    ).map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.nombre}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="campo">
                  {t.topeConductores}
                  <input
                    inputMode="numeric"
                    value={v.topeConductores}
                    onChange={(e) =>
                      b.cambiar('topeConductores', e.target.value.replace(/\D/g, ''))
                    }
                  />
                </label>
                <label className="campo">
                  {t.carrerasMax}
                  <input
                    inputMode="numeric"
                    value={v.carrerasMax}
                    onChange={(e) => b.cambiar('carrerasMax', e.target.value.replace(/\D/g, ''))}
                  />
                </label>
                <label className="campo">
                  {t.venceEn}
                  <input
                    type="date"
                    value={v.venceEn}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => b.cambiar('venceEn', e.target.value)}
                    data-testid="fundador-vence"
                  />
                </label>
                <label className="campo">
                  {t.montoMax}
                  <input
                    inputMode="numeric"
                    value={v.montoMax}
                    onChange={(e) => b.cambiar('montoMax', e.target.value.replace(/\D/g, ''))}
                  />
                </label>
                <label className="campo">
                  {t.topeDiario}
                  <input
                    inputMode="numeric"
                    value={v.topeDiario}
                    onChange={(e) => b.cambiar('topeDiario', e.target.value.replace(/\D/g, ''))}
                  />
                </label>
                <label className="campo">
                  {t.radioKm}
                  <input
                    inputMode="numeric"
                    value={v.radioKm}
                    onChange={(e) => b.cambiar('radioKm', e.target.value.replace(/\D/g, ''))}
                    data-testid="fundador-radio"
                  />
                </label>
              </div>
              <label className="campo">
                {t.motivo}
                <input
                  value={v.motivo}
                  onChange={(e) => b.cambiar('motivo', e.target.value)}
                  data-testid="fundador-motivo"
                />
              </label>
              <div className="fila-campos">
                {actual?.terminadaEn ? null : actual?.activa ? (
                  <>
                    <button
                      type="button"
                      className="boton"
                      onClick={() => void guardarZona(true)}
                      data-testid="fundador-guardar"
                    >
                      {t.guardar}
                    </button>
                    <button
                      type="button"
                      className="boton secundario"
                      onClick={() => void guardarZona(false)}
                      data-testid="fundador-apagar"
                    >
                      {t.apagar}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="boton"
                    onClick={() => void guardarZona(true)}
                    data-testid="fundador-encender"
                  >
                    {t.encender}
                  </button>
                )}
              </div>

              <h4>{t.nombrarTitulo}</h4>
              <p className="pista">{t.nombrarAyuda}</p>
              <div className="fila-campos">
                <label className="campo">
                  {t.telefono}
                  <input
                    type="tel"
                    inputMode="tel"
                    value={v.telefono}
                    onChange={(e) => b.cambiar('telefono', e.target.value)}
                    data-testid="fundador-telefono"
                  />
                </label>
                <label className="campo">
                  {t.motivo}
                  <input
                    value={v.motivoBronce}
                    onChange={(e) => b.cambiar('motivoBronce', e.target.value)}
                    data-testid="fundador-motivo-bronce"
                  />
                </label>
                <button
                  type="button"
                  className="boton"
                  onClick={() => void nombrar()}
                  data-testid="fundador-nombrar"
                >
                  {t.nombrar}
                </button>
              </div>
            </form>
          ) : (
            <p className="pista">{t.soloDueno}</p>
          )}

          <h4>{t.conductoresTitulo}</h4>
          {datos.conductores.length ? (
            <div className="tabla-ancha">
              <table className="tabla" data-testid="fundador-conductores">
                <thead>
                  <tr>
                    <th>{t.colNombre}</th>
                    <th>{t.colNivel}</th>
                    <th>{t.colPuntos}</th>
                    <th>{t.colCarreras}</th>
                    <th>{t.colApuntado}</th>
                    <th>{t.colSinCobro}</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.conductores.map((c) => (
                    <tr key={c.conductorId}>
                      <td>
                        {c.nombre}
                        {c.telefono ? <div className="pista">{c.telefono}</div> : null}
                      </td>
                      <td>{t.niveles[c.nivel]}</td>
                      <td>{c.puntos.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE')}</td>
                      <td>
                        {c.nombrado && !c.apuntadoEn
                          ? '—'
                          : t.deMax(c.hechas, actual?.carrerasMax ?? 20)}
                      </td>
                      <td>{c.apuntadoEn ? t.si : t.no}</td>
                      <td>{c.sinCobroHasta ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="pista">{t.nadie}</p>
          )}
        </>
      )}
    </div>
  );
}
