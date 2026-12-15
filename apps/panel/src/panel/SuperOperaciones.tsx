import { PalancaKyc, textoPalancaKyc } from './PalancaKyc';
import { useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  montoACentavos,
  telefonoParaMostrar,
  useBorrador,
} from '@tumbite/compartido';
import { type AvancePerfil, nombrePieza, textosPerfil } from '../agente/textosPerfil';
import { AvisoBorrador } from './AvisoBorrador';
import { Campo } from './CampoClave';
import {
  type EstadoBienvenida,
  EstadoBienvenidaOperador,
  SugerenciaCelular,
  textosBienvenidaOperador,
  useSugerenciaCelular,
} from '../agente/BienvenidaOperador';
import { CorregirCelularOperador, textosCorregirCelular } from './CorregirCelularOperador';
import { pedir } from './api';

/**
 * C-GERENTE-OPERACIONES (8 dic 2026): en la ficha de cada Gerente de Zona, el equipo ve a sus
 * Gerentes de Operaciones (nombre, celular, estado, su parte, topes, efectivo en mano y qué le falta
 * de su perfil). Los pausa y quita el propio Gerente desde su panel.
 *
 * C-OPERACIONES-DESDE-SUPERADMIN (10 dic 2026, orden de Richard) — todos los países: el equipo de
 * Divoox también los AGREGA desde aquí («Agregar Gerente de Operaciones»), sin esperar a que el
 * Gerente entre. Nombre y celular con su tipo; la parte y los topes traen sus valores por defecto
 * (0 % y sin tope) y se pueden cambiar. Al guardar, la lista se refresca con el nuevo.
 */
export type OperadorEquipo = {
  id: string;
  nombre: string;
  telefono: string;
  estado: 'activo' | 'pausado' | 'quitado';
  bloqueado: boolean;
  parteBp: number;
  vehiculo?: string;
  /** C-PALANCA-KYC: «Puede verificar conductores (KYC)». Nace apagado. */
  puedeKyc?: boolean;
  topeVentaDia: number | null;
  topePagoDia: number | null;
  efectivoEnMano: number;
  /** C-OPERACIONES-PERFIL: cuánto llenó de «Mi perfil» y qué le falta. */
  perfil?: AvancePerfil;
  creadoEn: string;
  /** C-OPERACIONES-BIENVENIDA: su bienvenida por WhatsApp y si ya entró alguna vez. */
  bienvenida?: EstadoBienvenida;
  nuncaEntro?: boolean;
  sinEntrarAviso?: boolean;
  whatsapp?: string | null;
  /** C-CONTACTO-DE-ATENCION: es quien atiende a los conductores de la zona. */
  atiende?: boolean;
};

export const TEXTOS_SUPER_OPERACIONES = {
  es: {
    titulo: 'Gerentes de Operaciones',
    ayuda:
      'Trabajan con las mismas herramientas del Gerente de Zona. Los agregas tú desde aquí o el Gerente desde su panel; el Gerente los pausa y los quita. Cada movimiento queda firmado con su nombre.',
    vacio: 'Este Gerente de Zona no tiene Gerentes de Operaciones.',
    nombre: 'Nombre',
    celular: 'Celular',
    estado: 'Estado',
    parte: 'Su parte',
    atiende: 'Atiende',
    vehiculo: 'Vehículo que atiende',
    elegirTipo: 'Elige el vehículo',
    tipos: { moto: 'Motos', carro: 'Carros', camion: 'Camiones', todos: 'Todos' },
    topes: 'Topes del día (venta / pago)',
    enMano: 'Efectivo en mano',
    perfil: 'Perfil',
    sinTope: 'Sin tope',
    estados: {
      activo: 'Activo',
      pausado: 'En pausa',
      quitado: 'Quitado',
      bloqueado: 'Bloqueado por PIN',
    },
    hechoPor: 'Hecho por',
    gerente: 'Gerente',
    deOperaciones: (n: string) => `${n} · Operaciones`,
    agregar: 'Agregar Gerente de Operaciones',
    agregarAyuda:
      'Entra al panel del Gerente con este celular: recibe su código por WhatsApp y crea su PIN la primera vez. No hace falta que el Gerente haya entrado.',
    nombreCompleto: 'Nombre y apellido',
    nombreEjemplo: 'Por ejemplo, Carla Mendoza',
    whatsapp: 'Celular con WhatsApp',
    celularEjemplo: 'Por ejemplo, 0414-1234567',
    parteCampo: 'Su parte de las ganancias del Gerente (%)',
    parteAyuda: 'De 0 % a 50 %. La paga el Gerente de lo suyo; 0 % si no se acordó otra.',
    parteMal: 'La parte va de 0 % a 50 %.',
    topeMal:
      'Escribe el tope como un monto (por ejemplo 500 o 250.50), o déjalo vacío para no poner tope.',
    topeVenta: 'Tope de ventas del día',
    topePago: 'Tope de pagos del día',
    topeAyuda: 'Vacío = sin tope propio (rigen los del Gerente).',
    guardar: 'Agregar',
    guardando: 'Agregando…',
    cancelar: 'Cancelar',
    agregado: (n: string) => `Listo: ${n} ya puede entrar con su celular.`,
    atiendeEtiqueta: 'Atiende a los conductores',
    hacerAtiende: 'Que atienda a los conductores',
    dejarAtender: 'Volver al Gerente de Zona',
    atiendeListo: (n: string) => `Listo. ${n} es ahora quien atiende a los conductores de la zona.`,
    atiendeQuitado: 'Listo. Los conductores vuelven a ver al Gerente de Zona.',
    atiendeError: 'No se pudo cambiar quién atiende. Inténtalo de nuevo.',
  },
  en: {
    titulo: 'Operations Managers',
    ayuda:
      'They work with the same tools as the Zone Manager. You add them here, or the Zone Manager adds them from their panel; the Zone Manager pauses and removes them. Every transaction is signed with their name.',
    vacio: 'This Zone Manager has no Operations Managers.',
    nombre: 'Name',
    celular: 'Phone',
    estado: 'Status',
    parte: 'Their share',
    atiende: 'Takes care of',
    vehiculo: 'Vehicle they take care of',
    elegirTipo: 'Choose the vehicle',
    tipos: { moto: 'Motorcycles', carro: 'Cars', camion: 'Trucks', todos: 'All' },
    topes: 'Daily limits (sales / payouts)',
    enMano: 'Cash on hand',
    perfil: 'Profile',
    sinTope: 'No limit',
    estados: {
      activo: 'Active',
      pausado: 'Paused',
      quitado: 'Removed',
      bloqueado: 'Locked (PIN)',
    },
    hechoPor: 'Done by',
    gerente: 'Manager',
    deOperaciones: (n: string) => `${n} · Operations`,
    agregar: 'Add Operations Manager',
    agregarAyuda:
      'They sign in to the Manager panel with this mobile number: they get their code on WhatsApp and create their PIN the first time. The Zone Manager doesn’t need to have signed in.',
    nombreCompleto: 'First and last name',
    nombreEjemplo: 'For example, Emily Carter',
    whatsapp: 'Mobile number with WhatsApp',
    celularEjemplo: 'For example, (248) 555-0142',
    parteCampo: 'Their share of the Zone Manager’s earnings (%)',
    parteAyuda:
      'From 0% to 50%. The Zone Manager pays it out of their own; 0% unless agreed otherwise.',
    parteMal: 'The share goes from 0% to 50%.',
    topeMal:
      'Enter the limit as an amount (for example 500 or 250.50), or leave it empty for no limit.',
    topeVenta: 'Daily sales limit',
    topePago: 'Daily payout limit',
    topeAyuda: 'Empty = no limit of their own (the Zone Manager’s apply).',
    guardar: 'Add',
    guardando: 'Adding…',
    cancelar: 'Cancel',
    agregado: (n: string) => `Done: ${n} can now sign in with their mobile number.`,
    atiendeEtiqueta: 'Helps the drivers',
    hacerAtiende: 'Make them the drivers’ contact',
    dejarAtender: 'Back to the Zone Manager',
    atiendeListo: (n: string) => `Done. ${n} is now who helps the zone’s drivers.`,
    atiendeQuitado: 'Done. Drivers see the Zone Manager again.',
    atiendeError: 'Could not change who helps the drivers. Try again.',
  },
};

export const textosSuperOperaciones = (idioma: Idioma) =>
  enIdioma(TEXTOS_SUPER_OPERACIONES, idioma);

/** Quién hizo un movimiento: el Gerente ('' o null) o un Gerente de Operaciones (su nombre). */
export const hechoPorEquipo = (idioma: Idioma, hechoPor: string | null | undefined) => {
  const t = textosSuperOperaciones(idioma);
  return hechoPor ? t.deOperaciones(hechoPor) : t.gerente;
};

export function OperadoresDelGerente({
  idioma,
  lista,
  dinero,
  agenteId,
  pais,
  puedeAgregar = false,
  alAgregar,
  alCorregir,
}: {
  idioma: Idioma;
  lista: OperadorEquipo[];
  dinero: (c: number) => string;
  /** C-OPERACIONES-DESDE-SUPERADMIN: con el id del Gerente, el botón «Agregar Gerente de Operaciones». */
  agenteId?: string;
  /** País (ISO) del Gerente: el celular se revisa con el suyo. */
  pais?: string | null;
  /** Solo con el Gerente activo (suspendido no se le agrega a nadie). */
  puedeAgregar?: boolean;
  alAgregar?: (r: { id: string; operaciones: OperadorEquipo[]; nombre: string }) => void;
  /** C-OPERACIONES-BIENVENIDA: la lista después de corregir un celular, con su aviso. */
  alCorregir?: (operaciones: OperadorEquipo[], aviso: string) => void;
}) {
  const [agregando, setAgregando] = useState(false);
  const [corrigiendo, setCorrigiendo] = useState<string | null>(null);
  const [errorAtencion, setErrorAtencion] = useState('');
  const tb = textosBienvenidaOperador(idioma);
  const tc = textosCorregirCelular(idioma);
  const t = textosSuperOperaciones(idioma);
  const tp = textosPerfil(idioma);
  const perfil = (a: AvancePerfil | undefined) =>
    !a
      ? '—'
      : a.hechos >= a.total
        ? tp.perfilCompleto
        : `${tp.deTotal(a.hechos, a.total)} · ${tp.leFalta} ${a.faltan.map((x) => nombrePieza(tp.piezasDe, x)).join(', ')}`;
  // C-CONTACTO-DE-ATENCION: elegir (o quitar) quién atiende a los conductores de la zona.
  async function elegirAtencion(o: OperadorEquipo, hacer: boolean) {
    if (!agenteId) return;
    setErrorAtencion('');
    try {
      const r = await pedir<{ operaciones: OperadorEquipo[] }>(
        'PUT',
        `/datos/admin/agentes/${agenteId}/atencion`,
        { operadorId: hacer ? o.id : null },
      );
      alCorregir?.(r.operaciones, hacer ? t.atiendeListo(o.nombre) : t.atiendeQuitado);
    } catch {
      setErrorAtencion(t.atiendeError);
    }
  }
  const estado = (o: OperadorEquipo) =>
    o.bloqueado && o.estado === 'activo' ? t.estados.bloqueado : t.estados[o.estado];
  const tope = (c: number | null) => (c == null ? t.sinTope : dinero(c));
  const parte = (bp: number) =>
    idioma === 'es'
      ? `${(bp / 100).toLocaleString('es', { maximumFractionDigits: 2 })} %`
      : `${(bp / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;
  return (
    <section data-testid="super-operaciones">
      <h3>{t.titulo}</h3>
      <p className="pista">{t.ayuda}</p>
      {agenteId && puedeAgregar && !agregando ? (
        <button
          type="button"
          className="boton"
          data-testid="super-operaciones-agregar"
          onClick={() => setAgregando(true)}
        >
          {t.agregar}
        </button>
      ) : null}
      {agenteId && puedeAgregar && agregando ? (
        <AgregarOperadorSuper
          agenteId={agenteId}
          idioma={idioma}
          pais={pais ?? null}
          alCancelar={() => setAgregando(false)}
          alListo={(r) => {
            setAgregando(false);
            alAgregar?.(r);
          }}
        />
      ) : null}
      {agenteId && corrigiendo
        ? (() => {
            const o = lista.find((x) => x.id === corrigiendo);
            return o ? (
              <CorregirCelularOperador
                idioma={idioma}
                agenteId={agenteId}
                operador={o}
                pais={pais ?? null}
                alCancelar={() => setCorrigiendo(null)}
                alListo={(ops, aviso) => {
                  setCorrigiendo(null);
                  alCorregir?.(ops, aviso);
                }}
              />
            ) : null;
          })()
        : null}
      {errorAtencion ? (
        <p role="alert" className="error-general">
          {errorAtencion}
        </p>
      ) : null}
      {lista.length === 0 ? (
        <p className="pista">{t.vacio}</p>
      ) : (
        <div className="tabla-ancha">
          <table className="tabla" aria-label={t.titulo}>
            <thead>
              <tr>
                <th>{t.nombre}</th>
                <th>{t.celular}</th>
                <th>{t.estado}</th>
                <th>{t.atiende}</th>
                <th>{t.parte}</th>
                <th>{t.topes}</th>
                <th>{t.enMano}</th>
                <th>{t.perfil}</th>
                {agenteId ? <th>{textoPalancaKyc(idioma)}</th> : null}
              </tr>
            </thead>
            <tbody>
              {lista.map((o) => (
                <tr key={o.id}>
                  <td>{o.nombre}</td>
                  <td data-testid="super-operaciones-celular">
                    {telefonoParaMostrar(o.telefono)}
                    <EstadoBienvenidaOperador
                      idioma={idioma}
                      bienvenida={o.bienvenida}
                      whatsapp={o.whatsapp}
                    />
                    {o.estado !== 'quitado' && o.nuncaEntro ? (
                      <small className={`agente-op-bienvenida${o.sinEntrarAviso ? ' mal' : ''}`}>
                        {tb.sinEntrarTitulo}
                      </small>
                    ) : null}
                    {agenteId && o.estado !== 'quitado' ? (
                      <button
                        type="button"
                        className="boton secundario chico"
                        data-testid="super-op-corregir"
                        onClick={() => setCorrigiendo(o.id)}
                      >
                        {tc.corregir}
                      </button>
                    ) : null}
                    {agenteId && o.estado === 'activo' ? (
                      <>
                        {o.atiende ? (
                          <small className="agente-op-bienvenida">{t.atiendeEtiqueta}</small>
                        ) : null}
                        <button
                          type="button"
                          className="boton secundario chico"
                          data-testid="super-op-atiende"
                          onClick={() => void elegirAtencion(o, !o.atiende)}
                        >
                          {o.atiende ? t.dejarAtender : t.hacerAtiende}
                        </button>
                      </>
                    ) : null}
                  </td>
                  <td>{estado(o)}</td>
                  <td>
                    {o.vehiculo === 'moto'
                      ? t.tipos.moto
                      : o.vehiculo === 'carro'
                        ? t.tipos.carro
                        : o.vehiculo === 'camion'
                          ? t.tipos.camion
                          : t.tipos.todos}
                  </td>
                  <td>{parte(o.parteBp)}</td>
                  <td>{`${tope(o.topeVentaDia)} / ${tope(o.topePagoDia)}`}</td>
                  <td>{dinero(o.efectivoEnMano)}</td>
                  <td data-testid="super-operaciones-perfil">{perfil(o.perfil)}</td>
                  {agenteId ? (
                    <td>
                      {o.estado === 'quitado' ? (
                        '—'
                      ) : (
                        <PalancaKyc
                          idioma={idioma}
                          agenteId={agenteId}
                          operadorId={o.id}
                          nombre={o.nombre}
                          valor={o.puedeKyc === true}
                          compacta
                        />
                      )}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** «12.5» o «12,5» → 1250 puntos básicos; null si no es un número de 0 a 50. */
export const parteABp = (texto: string): number | null => {
  const s = texto.trim().replace(',', '.') || '0';
  const [entero = '', dec, ...resto] = s.split('.');
  if (resto.length || !/^\d{1,2}$/.test(entero) || (dec !== undefined && !/^\d{1,2}$/.test(dec)))
    return null;
  const bp = Math.round(Number(s) * 100);
  return bp >= 0 && bp <= 5_000 ? bp : null;
};

function AgregarOperadorSuper({
  agenteId,
  idioma,
  pais,
  alCancelar,
  alListo,
}: {
  agenteId: string;
  idioma: Idioma;
  pais: string | null;
  alCancelar: () => void;
  alListo: (r: { id: string; operaciones: OperadorEquipo[]; nombre: string }) => void;
}) {
  const t = textosSuperOperaciones(idioma);
  // reglas-formularios: lo escrito se guarda solo, por Gerente (no se mezcla con la ficha de otro).
  const b = useBorrador({
    formulario: `super-operaciones-agregar:${agenteId}`,
    inicial: { nombre: '', telefono: '', vehiculo: '', parte: '0', topeVenta: '', topePago: '' },
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const sugerencia = useSugerenciaCelular(
    `/datos/admin/agentes/${agenteId}/operaciones/phone-check`,
    v.telefono,
  );
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const bp = parteABp(v.parte);
  const tope = (x: string) => (x.trim() ? montoACentavos(x) : null);
  // Un tope escrito que no es un monto nunca viaja como «sin tope»: se avisa y no se guarda.
  const topeMal = [v.topeVenta, v.topePago].some((x) => x.trim() !== '' && tope(x) === null);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (bp === null) {
      setError(t.parteMal);
      return;
    }
    if (topeMal) {
      setError(t.topeMal);
      return;
    }
    setOcupado(true);
    try {
      const r = await pedir<{ id: string; operaciones: OperadorEquipo[] }>(
        'POST',
        `/datos/admin/agentes/${agenteId}/operaciones`,
        {
          nombre: v.nombre,
          telefono: v.telefono,
          vehiculo: v.vehiculo,
          parteBp: bp,
          topeVentaDia: tope(v.topeVenta),
          topePagoDia: tope(v.topePago),
        },
      );
      const nombre = v.nombre.trim().split(/\s+/)[0] ?? v.nombre;
      await b.limpiar();
      alListo({ ...r, nombre });
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <form
      className="flex-tarjeta"
      onSubmit={(e) => void guardar(e)}
      noValidate
      data-testid="super-operaciones-formulario"
    >
      <h4>{t.agregar}</h4>
      <p className="pista">{t.agregarAyuda}</p>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <Campo
        casilla="nombreCompleto"
        etiqueta={t.nombreCompleto}
        valor={v.nombre}
        cambiar={(x) => b.cambiar('nombre', x)}
        placeholder={t.nombreEjemplo}
        idioma={idioma}
        obligatorio
      />
      <Campo
        casilla="celular"
        pais={pais}
        etiqueta={t.whatsapp}
        tipo="tel"
        valor={v.telefono}
        cambiar={(x) => b.cambiar('telefono', x)}
        placeholder={t.celularEjemplo}
        idioma={idioma}
        obligatorio
      />
      <SugerenciaCelular
        idioma={idioma}
        sugerencia={sugerencia}
        usar={(n) => b.cambiar('telefono', n)}
      />
      <div className="campo">
        <label htmlFor={`super-op-vehiculo-${agenteId}`}>{t.vehiculo}</label>
        <select
          id={`super-op-vehiculo-${agenteId}`}
          data-testid="super-op-vehiculo"
          value={v.vehiculo}
          onChange={(e) => b.cambiar('vehiculo', e.target.value)}
        >
          <option value="">{t.elegirTipo}</option>
          <option value="moto">{t.tipos.moto}</option>
          <option value="carro">{t.tipos.carro}</option>
          <option value="camion">{t.tipos.camion}</option>
        </select>
      </div>
      <Campo
        etiqueta={t.parteCampo}
        valor={v.parte}
        cambiar={(x) => b.cambiar('parte', x)}
        modoTeclado="numeric"
        error={bp === null ? t.parteMal : undefined}
        idioma={idioma}
      />
      <p className="pista">{t.parteAyuda}</p>
      <Campo
        casilla="monto"
        etiqueta={t.topeVenta}
        valor={v.topeVenta}
        cambiar={(x) => b.cambiar('topeVenta', x)}
        placeholder={t.sinTope}
        idioma={idioma}
      />
      <Campo
        casilla="monto"
        etiqueta={t.topePago}
        valor={v.topePago}
        cambiar={(x) => b.cambiar('topePago', x)}
        placeholder={t.sinTope}
        idioma={idioma}
      />
      <p className="pista">{t.topeAyuda}</p>
      {topeMal && !error ? (
        <p className="error" role="alert" data-testid="super-operaciones-tope-mal">
          {t.topeMal}
        </p>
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
          data-testid="super-operaciones-guardar"
          disabled={
            ocupado ||
            bp === null ||
            topeMal ||
            !v.nombre.trim() ||
            !v.telefono.trim() ||
            !v.vehiculo
          }
        >
          {ocupado ? t.guardando : t.guardar}
        </button>
        <button type="button" className="boton secundario" onClick={alCancelar}>
          {t.cancelar}
        </button>
      </div>
    </form>
  );
}
