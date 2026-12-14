import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { AvisoBorrador } from './AvisoBorrador';
import { CampoFecha } from './CampoFecha';

/**
 * C-PROMO-VENCE-ZONA en el panel (11 dic 2026, decisión de Richard) — todos los países. Dentro de
 * «Regalos automáticos» (Configuración): las reglas que hacen vencer el saldo de PROMOCIÓN de una zona
 * en una fecha (nunca el dinero que la persona pagó, recargó o ganó). Cada regla: su zona, las
 * campañas que vencen, si toca el regalo de arranque del conductor, el día que vence (hasta las
 * 23:59:59 de la ciudad) y el día desde el que la app avisa (con aviso al celular ese día y el último,
 * a las 9:00 de la ciudad). Todo el equipo la ve; solo el DUEÑO la cambia o la revierte, con motivo
 * (lo decide el servidor).
 */
type Campana = 'bienvenida' | 'masiva' | 'fidelidad' | 'regalo_manual';
type ReglaVence = {
  id: string;
  nombre: string;
  zonas: string[];
  origenes: Campana[];
  reglas: string[];
  avisar: boolean;
  textoFin: {
    es: { titulo: string; cuerpo: string };
    en: { titulo: string; cuerpo: string };
  } | null;
  conductores: boolean;
  venceEn: string;
  avisoDesde: string;
  avisosCelular: string[];
  zonaHoraria: string;
  activa: boolean;
};
type Resumen = {
  regla: ReglaVence;
  clientes: number;
  saldoClientes: number;
  conductores: number;
  vencidoClientes: number;
} & DespuesDelFin;
type DespuesDelFin = {
  /** C-PROMO-FIN-SE-CUMPLE: saldo de la campaña que todavía no se cortó después del fin. */
  vivosDespuesDelFin?: { cuentas: number; saldo: number };
  /** Lo que se gastó de la campaña después del fin, por ciudad. */
  gastadoDespuesDelFin?: { zona: string; cuentas: number; monto: number }[];
};

/**
 * C-PROMO-FIN-SE-CUMPLE (14 dic 2026, Richard por Gerencia): en palabras, lo que la regla todavía no
 * alcanzó después del fin y lo que se gastó tarde, por ciudad. Null si no hay nada de eso.
 */
export function textoDespuesDelFin(
  n: DespuesDelFin,
  idioma: 'es' | 'en',
  nombreZona: (id: string) => string,
  dinero: (centavos: number) => string,
): string | null {
  const en = idioma === 'en';
  const quien = (k: number) =>
    en ? `${k} ${k === 1 ? 'customer' : 'customers'}` : `${k} ${k === 1 ? 'cliente' : 'clientes'}`;
  const partes: string[] = [];
  const v = n.vivosDespuesDelFin;
  if (v && v.cuentas > 0)
    partes.push(
      en
        ? `After the end: ${quien(v.cuentas)} with ${dinero(v.saldo)} that is cut on the next pass`
        : `Después del fin: ${quien(v.cuentas)} con ${dinero(v.saldo)} que se cortan en la próxima pasada`,
    );
  const g = (n.gastadoDespuesDelFin ?? []).filter((x) => x.monto !== 0);
  if (g.length)
    partes.push(
      `${en ? 'spent after the end' : 'gastado después del fin'}: ${g
        .map((x) => `${nombreZona(x.zona)}, ${dinero(x.monto)} (${quien(x.cuentas)})`)
        .join('; ')}`,
    );
  if (!partes.length) return null;
  const t = partes.join(' · ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

type Zona = { id: string; nombre: string; pais: string; zonaHoraria?: string };

const CAMPANAS: Campana[] = ['bienvenida', 'masiva', 'fidelidad', 'regalo_manual'];

const T = {
  es: {
    titulo: 'Vencimiento del saldo de promoción por zona',
    nota: 'Lo promocional sin usar de la zona vence ese día a las 11:59 p. m. de la ciudad. Nunca vence lo que la persona pagó, recargó o ganó. Si eliges avisar, desde el día del aviso la app muestra cuánto vence y los días que faltan, y llega un aviso al celular ese día y el último, a las 9:00 a. m. Al terminar, quien tenía la promoción ve el mensaje final que escribas.',
    nueva: 'Nueva regla',
    editar: 'Editar',
    revertir: 'Revertir',
    revertirCuenta: 'Revertir una cuenta',
    cuentaId: 'Número de cuenta (opcional: vacío revierte la regla entera)',
    nombre: 'Nombre de la regla',
    corto: 'Nombre corto (minúsculas y guiones)',
    zona: 'Zona',
    elegir: 'Elegir…',
    vence: 'Vence el día',
    aviso: 'La app avisa desde el día',
    campanas: 'Campañas que vencen',
    campana: {
      bienvenida: 'Bienvenida',
      masiva: 'Carga masiva',
      fidelidad: 'Premios y fidelidad',
      regalo_manual: 'Regalos del equipo',
    } as Record<Campana, string>,
    conductores: 'También el regalo de arranque de los conductores',
    activa: 'Regla encendida',
    avisar: 'Avisar antes del fin (cuenta regresiva en la app y aviso al celular)',
    reglas: 'Solo estas campañas (códigos separados por coma; vacío: todas)',
    finTitulo: 'Mensaje al terminar: título (español)',
    finCuerpo: 'Mensaje al terminar: texto (español)',
    finTituloEn: 'Mensaje al terminar: título (inglés)',
    finCuerpoEn: 'Mensaje al terminar: texto (inglés)',
    motivo: 'Motivo del cambio',
    guardar: 'Guardar',
    cancelar: 'Cancelar',
    guardado: 'Guardado. Quedó en la auditoría con tu nombre.',
    revertido: (n: number) => `Revertido: ${n} saldos volvieron.`,
    soloDueno: 'Solo el dueño de Divoox cambia o revierte estas reglas.',
    cargando: 'Cargando…',
    falta: 'Elige la zona y el día en que termina (y el día del aviso, si avisas).',
    ninguna: 'No hay reglas de vencimiento.',
    cuentas: (n: number) => `${n} ${n === 1 ? 'cliente' : 'clientes'}`,
    porVencer: 'por vencer',
    vencido: 'ya vencido',
    conductoresN: (n: number) => `${n} ${n === 1 ? 'conductor' : 'conductores'} con regalo`,
    encendida: 'Encendida',
    apagada: 'Apagada',
    venceTexto: 'Vence',
    avisaTexto: 'Avisa desde',
  },
  en: {
    titulo: 'Promo balance expiry by zone',
    nota: 'Unused promo balance in the zone expires that day at 11:59 p.m. local time. What people paid, topped up or earned never expires. If you choose to warn, from the notice day the app shows how much expires and the days left, and a phone notification goes out that day and on the last day, at 9:00 a.m. When it ends, people who had the promotion see the end message you write.',
    nueva: 'New rule',
    editar: 'Edit',
    revertir: 'Revert',
    revertirCuenta: 'Revert one account',
    cuentaId: 'Account number (optional: empty reverts the whole rule)',
    nombre: 'Rule name',
    corto: 'Short name (lowercase and dashes)',
    zona: 'Zone',
    elegir: 'Choose…',
    vence: 'Expires on',
    aviso: 'The app warns from',
    campanas: 'Campaigns that expire',
    campana: {
      bienvenida: 'Welcome',
      masiva: 'Bulk credit',
      fidelidad: 'Rewards and loyalty',
      regalo_manual: 'Team gifts',
    } as Record<Campana, string>,
    conductores: 'Also the drivers’ starter gift',
    activa: 'Rule on',
    avisar: 'Warn before the end (countdown in the app and phone notification)',
    reglas: 'Only these campaigns (codes separated by commas; empty: all)',
    finTitulo: 'End message: title (Spanish)',
    finCuerpo: 'End message: text (Spanish)',
    finTituloEn: 'End message: title (English)',
    finCuerpoEn: 'End message: text (English)',
    motivo: 'Reason for the change',
    guardar: 'Save',
    cancelar: 'Cancel',
    guardado: 'Saved. It’s in the audit log with your name.',
    revertido: (n: number) => `Reverted: ${n} balances came back.`,
    soloDueno: 'Only the Divoox owner can change or revert these rules.',
    cargando: 'Loading…',
    falta: 'Choose the zone and the end day (and the notice day, if you warn).',
    ninguna: 'No expiry rules.',
    cuentas: (n: number) => `${n} ${n === 1 ? 'customer' : 'customers'}`,
    porVencer: 'to expire',
    vencido: 'already expired',
    conductoresN: (n: number) => `${n} ${n === 1 ? 'driver' : 'drivers'} with a gift`,
    encendida: 'On',
    apagada: 'Off',
    venceTexto: 'Expires',
    avisaTexto: 'Warns from',
  },
};

/** «AAAA-MM-DD» y «HH:MM:SS» en la hora de `tz` → «AAAA-MM-DD HH:MM:SS» en UTC. */
export function horaLocalAUtc(dia: string, hora: string, tz: string): string {
  const supuesto = new Date(`${dia}T${hora}Z`);
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(supuesto);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '00';
  const comoLocal = Date.parse(
    `${g('year')}-${g('month')}-${g('day')}T${g('hour')}:${g('minute')}:${g('second')}Z`,
  );
  return new Date(supuesto.getTime() - (comoLocal - supuesto.getTime()))
    .toISOString()
    .replace('T', ' ')
    .slice(0, 19);
}

/** «AAAA-MM-DD HH:MM:SS» UTC → el día en la hora de `tz` («AAAA-MM-DD»). */
export function diaLocal(utc: string, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(`${utc.replace(' ', 'T')}Z`));
}

/** La regla que sale del formulario: fin a las 23:59:59, aviso desde las 00:00, avisos a las 9:00. */
export function reglaDelFormulario(f: {
  id: string;
  nombre: string;
  zona: string;
  zonaHoraria: string;
  venceDia: string;
  avisoDia: string;
  origenes: Campana[];
  reglasTexto: string;
  avisar: boolean;
  fin: { es: { titulo: string; cuerpo: string }; en: { titulo: string; cuerpo: string } };
  conductores: boolean;
  activa: boolean;
}): ReglaVence {
  const tz = f.zonaHoraria;
  const venceEn = horaLocalAUtc(f.venceDia, '23:59:59', tz);
  // Sin aviso: corta en silencio al fin (ni cuenta regresiva ni avisos al celular).
  const avisos = f.avisar
    ? [...new Set([f.avisoDia, f.venceDia])].map((d) => horaLocalAUtc(d, '09:00:00', tz))
    : [];
  return {
    id: f.id.trim(),
    nombre: f.nombre.trim(),
    zonas: [f.zona],
    origenes: f.origenes,
    reglas: f.reglasTexto
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
    avisar: f.avisar,
    textoFin: f.fin.es.titulo.trim() ? f.fin : null,
    conductores: f.conductores,
    venceEn,
    avisoDesde: f.avisar && f.avisoDia ? horaLocalAUtc(f.avisoDia, '00:00:00', tz) : venceEn,
    avisosCelular: avisos,
    zonaHoraria: tz,
    activa: f.activa,
  };
}

type Form = {
  id: string;
  nombre: string;
  zona: string;
  venceDia: string;
  avisoDia: string;
  origenes: Campana[];
  reglasTexto: string;
  avisar: boolean;
  fin: { es: { titulo: string; cuerpo: string }; en: { titulo: string; cuerpo: string } };
  conductores: boolean;
  activa: boolean;
};

const formVacio: Form = {
  id: '',
  nombre: '',
  zona: '',
  venceDia: '',
  avisoDia: '',
  origenes: [...CAMPANAS],
  reglasTexto: '',
  avisar: false,
  fin: {
    es: { titulo: 'Promoción terminada', cuerpo: 'Gracias por estrenar Divoox con nosotros.' },
    en: { titulo: 'Promotion ended', cuerpo: 'Thank you for riding with Divoox.' },
  },
  conductores: false,
  activa: true,
};

export function VencePromoZona({ idioma, zonas }: { idioma: Idioma; zonas: Zona[] }) {
  const t = enIdioma(T, idioma);
  const dinero = (c: number) => formatearMonto(c, 'USD', idioma);
  const [datos, setDatos] = useState<{ reglas: Resumen[]; dueno: boolean } | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  // Lo que el dueño va escribiendo (la regla y el motivo) se guarda solo y vuelve si se cae la página.
  const b = useBorrador<{ form: Form | null; motivo: string }>({
    formulario: 'promo-vence-zona',
    cuenta: 'superadmin',
    inicial: { form: null, motivo: '' },
    almacen: almacenNavegador,
  });
  const form = b.valores.form;
  const motivo = b.valores.motivo;
  const setForm = (f: Form | null) => b.cambiar('form', f);
  const setMotivo = (m: string) => b.cambiar('motivo', m);
  const [revertir, setRevertir] = useState<{ id: string; cuenta: string } | null>(null);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    pedir<{ reglas: Resumen[]; dueno: boolean }>('GET', '/datos/admin/saldo-regalos/promo-vence')
      .then((d) => vivo && setDatos(d))
      .catch((x: unknown) => vivo && setError(x instanceof ErrorApi ? x.message : String(x)));
    return () => {
      vivo = false;
    };
  }, [vuelta]);

  const tzDe = (zonaId: string) =>
    zonas.find((z) => z.id === zonaId)?.zonaHoraria ?? 'America/Caracas';
  const nombreZona = (id: string) => zonas.find((z) => z.id === id)?.nombre ?? id;
  const fechaLocal = (utc: string, tz: string) =>
    new Date(`${utc.replace(' ', 'T')}Z`).toLocaleString(idioma === 'en' ? 'en-US' : 'es-US', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: tz,
    });

  async function guardar() {
    if (!datos || !form) return;
    setError('');
    setOk('');
    if (!form.zona || !form.venceDia || (form.avisar && !form.avisoDia)) {
      setError(t.falta);
      return;
    }
    try {
      const nueva = reglaDelFormulario({ ...form, zonaHoraria: tzDe(form.zona) });
      const otras = datos.reglas.map((r) => r.regla).filter((r) => r.id !== nueva.id);
      const d = await pedir<{ reglas: Resumen[] }>(
        'PUT',
        '/datos/admin/saldo-regalos/promo-vence',
        {
          reglas: [...otras, nueva],
          motivo: motivo.trim(),
        },
      );
      setDatos({ ...datos, reglas: d.reglas });
      await b.limpiar();
      setOk(t.guardado);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  async function hacerReversa() {
    if (!revertir) return;
    setError('');
    setOk('');
    try {
      const d = await pedir<{ revertidos: number }>(
        'POST',
        `/datos/admin/saldo-regalos/promo-vence/${encodeURIComponent(revertir.id)}/revertir`,
        { cuentaId: revertir.cuenta.trim() || null, motivo: motivo.trim() },
      );
      setRevertir(null);
      await b.limpiar();
      setOk(t.revertido(d.revertidos));
      setVuelta((n) => n + 1);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  const editarRegla = (r: ReglaVence) =>
    setForm({
      id: r.id,
      nombre: r.nombre,
      zona: r.zonas[0] ?? '',
      venceDia: diaLocal(r.venceEn, r.zonaHoraria),
      avisoDia: diaLocal(r.avisoDesde, r.zonaHoraria),
      origenes: r.origenes,
      reglasTexto: r.reglas.join(', '),
      avisar: r.avisar,
      fin: r.textoFin ?? {
        es: { titulo: '', cuerpo: '' },
        en: { titulo: '', cuerpo: '' },
      },
      conductores: r.conductores,
      activa: r.activa,
    });

  return (
    <div className="flex-tarjeta" data-testid="vence-promo-zona">
      <h3>{t.titulo}</h3>
      <p className="ficha-nota">{t.nota}</p>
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
          {datos.reglas.length === 0 ? <p className="pista">{t.ninguna}</p> : null}
          {datos.reglas.map(({ regla: r, ...n }) => (
            <div key={r.id} className="ficha-fila" data-testid={`vence-regla-${r.id}`}>
              <p>
                <strong>{r.nombre}</strong> · {r.zonas.map(nombreZona).join(', ')} ·{' '}
                {r.activa ? t.encendida : t.apagada}
              </p>
              <p className="pista">
                {t.venceTexto}: {fechaLocal(r.venceEn, r.zonaHoraria)} · {t.avisaTexto}:{' '}
                {fechaLocal(r.avisoDesde, r.zonaHoraria)}
              </p>
              <p className="pista" data-testid={`vence-cifras-${r.id}`}>
                {t.cuentas(n.clientes)}: {dinero(n.saldoClientes)} {t.porVencer} ·{' '}
                {dinero(n.vencidoClientes)} {t.vencido}
                {r.conductores ? ` · ${t.conductoresN(n.conductores)}` : ''}
              </p>
              {textoDespuesDelFin(n, idioma === 'en' ? 'en' : 'es', nombreZona, dinero) ? (
                <p className="pista" data-testid={`vence-despues-fin-${r.id}`}>
                  {textoDespuesDelFin(n, idioma === 'en' ? 'en' : 'es', nombreZona, dinero)}
                </p>
              ) : null}
              {datos.dueno ? (
                <div className="fila-campos">
                  <button type="button" className="boton secundario" onClick={() => editarRegla(r)}>
                    {t.editar}
                  </button>
                  <button
                    type="button"
                    className="boton secundario"
                    onClick={() => setRevertir({ id: r.id, cuenta: '' })}
                    data-testid={`vence-revertir-${r.id}`}
                  >
                    {t.revertir}
                  </button>
                </div>
              ) : null}
            </div>
          ))}
          {!datos.dueno ? (
            <p className="pista" data-testid="vence-solo-dueno">
              {t.soloDueno}
            </p>
          ) : null}
          {datos.dueno && !form && !revertir ? (
            <button
              type="button"
              className="boton"
              onClick={() => setForm({ ...formVacio })}
              data-testid="vence-nueva"
            >
              {t.nueva}
            </button>
          ) : null}
          {datos.dueno && revertir ? (
            <form className="formulario" noValidate onSubmit={(e) => e.preventDefault()}>
              <label className="campo">
                {t.cuentaId}
                <input
                  value={revertir.cuenta}
                  onChange={(e) => setRevertir({ ...revertir, cuenta: e.target.value })}
                  data-testid="vence-revertir-cuenta"
                />
              </label>
              <label className="campo">
                {t.motivo}
                <input
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  data-testid="vence-motivo"
                />
              </label>
              <div className="fila-campos">
                <button type="button" className="boton" onClick={() => void hacerReversa()}>
                  {revertir.cuenta.trim() ? t.revertirCuenta : t.revertir}
                </button>
                <button
                  type="button"
                  className="boton secundario"
                  onClick={() => setRevertir(null)}
                >
                  {t.cancelar}
                </button>
              </div>
            </form>
          ) : null}
          {datos.dueno && form ? (
            <form
              className="formulario"
              noValidate
              onSubmit={(e) => e.preventDefault()}
              data-testid="vence-form"
            >
              <AvisoBorrador
                visible={b.recuperado}
                idioma={idioma}
                empezar={() => void b.empezarDeNuevo()}
              />
              <div className="fila-campos">
                <label className="campo">
                  {t.nombre}
                  <input
                    value={form.nombre}
                    onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  />
                </label>
                <label className="campo">
                  {t.corto}
                  <input
                    value={form.id}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                      })
                    }
                    data-testid="vence-id"
                  />
                </label>
                <label className="campo">
                  {t.zona}
                  <select
                    value={form.zona}
                    onChange={(e) => setForm({ ...form, zona: e.target.value })}
                    data-testid="vence-zona"
                  >
                    <option value="">{t.elegir}</option>
                    {zonas.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="fila-campos">
                {form.avisar ? (
                  <CampoFecha
                    etiqueta={t.aviso}
                    valor={form.avisoDia}
                    cambiar={(iso) => setForm({ ...form, avisoDia: iso })}
                    idioma={idioma}
                  />
                ) : null}
                <CampoFecha
                  etiqueta={t.vence}
                  valor={form.venceDia}
                  cambiar={(iso) => setForm({ ...form, venceDia: iso })}
                  idioma={idioma}
                />
              </div>
              <fieldset className="campo">
                <legend>{t.campanas}</legend>
                {CAMPANAS.map((c) => (
                  <label key={c} className="casilla">
                    <input
                      type="checkbox"
                      checked={form.origenes.includes(c)}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          origenes: e.target.checked
                            ? [...form.origenes, c]
                            : form.origenes.filter((x) => x !== c),
                        })
                      }
                    />{' '}
                    {new Map(Object.entries(t.campana)).get(c)}
                  </label>
                ))}
              </fieldset>
              <label className="campo">
                {t.reglas}
                <input
                  value={form.reglasTexto}
                  onChange={(e) => setForm({ ...form, reglasTexto: e.target.value })}
                  data-testid="vence-reglas"
                />
              </label>
              <label className="casilla">
                <input
                  type="checkbox"
                  checked={form.avisar}
                  onChange={(e) => setForm({ ...form, avisar: e.target.checked })}
                />{' '}
                {t.avisar}
              </label>
              <div className="fila-campos">
                <label className="campo">
                  {t.finTitulo}
                  <input
                    value={form.fin.es.titulo}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        fin: { ...form.fin, es: { ...form.fin.es, titulo: e.target.value } },
                      })
                    }
                  />
                </label>
                <label className="campo">
                  {t.finCuerpo}
                  <input
                    value={form.fin.es.cuerpo}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        fin: { ...form.fin, es: { ...form.fin.es, cuerpo: e.target.value } },
                      })
                    }
                  />
                </label>
                <label className="campo">
                  {t.finTituloEn}
                  <input
                    value={form.fin.en.titulo}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        fin: { ...form.fin, en: { ...form.fin.en, titulo: e.target.value } },
                      })
                    }
                  />
                </label>
                <label className="campo">
                  {t.finCuerpoEn}
                  <input
                    value={form.fin.en.cuerpo}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        fin: { ...form.fin, en: { ...form.fin.en, cuerpo: e.target.value } },
                      })
                    }
                  />
                </label>
              </div>
              <label className="casilla">
                <input
                  type="checkbox"
                  checked={form.conductores}
                  onChange={(e) => setForm({ ...form, conductores: e.target.checked })}
                />{' '}
                {t.conductores}
              </label>
              <label className="casilla">
                <input
                  type="checkbox"
                  checked={form.activa}
                  onChange={(e) => setForm({ ...form, activa: e.target.checked })}
                />{' '}
                {t.activa}
              </label>
              <label className="campo">
                {t.motivo}
                <input
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  data-testid="vence-motivo"
                />
              </label>
              <div className="fila-campos">
                <button
                  type="button"
                  className="boton"
                  onClick={() => void guardar()}
                  data-testid="vence-guardar"
                >
                  {t.guardar}
                </button>
                <button type="button" className="boton secundario" onClick={() => void b.limpiar()}>
                  {t.cancelar}
                </button>
              </div>
            </form>
          ) : null}
        </>
      )}
    </div>
  );
}
