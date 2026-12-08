import { useEffect, useId, useRef, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { MenuTresPuntos } from './MenuTresPuntos';
import { reducirFoto } from './SubirFoto';
import { api, pedir } from './api';
import {
  EncabezadoPagina,
  EstadoVacio,
  Metricas,
  Pastilla,
  Tarjeta,
  TarjetaAvance,
  TarjetaMetrica,
} from './armazon/Piezas';
import { BotonCamara } from './camara';

/**
 * C-APORTES-GERENTE (8 dic 2026, orden de Richard) — todos los países. Dinero → Aportes de Gerentes: lo
 * que cada Gerente de Zona le aporta a Divoox para la campaña de su zona, por ciudad. Meta con barra y
 * cuotas (al día o atrasado), «Anotar aporte» con captura OBLIGATORIA, lo gastado contra el aporte y
 * «Quién paga qué» del contrato, editable. Nada se borra: se anula con motivo y queda en la auditoría.
 */
export const MEDIOS = [
  'usdt',
  'efectivo_usd',
  'zelle',
  'transferencia',
  'bolivares',
  'otro',
] as const;
export const CONCEPTOS = ['publicidad', 'videos', 'operacion', 'otro'] as const;
export const PAGA = ['gerente', 'aporte', 'divoox', 'no_dice'] as const;
export const ESTADOS = ['pagado', 'pendiente', 'a_cargo_divoox', 'a_cargo_gerente'] as const;

const T = {
  es: {
    titulo: 'Aportes de Gerentes',
    ayuda:
      'Lo que cada Gerente de Zona le aporta a Divoox para la campaña de su zona, por ciudad. Solo cuenta lo anotado con su captura.',
    gerente: 'Gerente de Zona',
    abrirOtro: 'Abrir una meta para otro Gerente',
    elegir: 'Elige un Gerente',
    sinNada:
      'Todavía no hay aportes ni metas. Elige un Gerente de Zona para abrir su primera meta.',
    meta: 'Meta',
    aportado: 'Aportado',
    falta: 'Falta',
    atrasado: 'Atrasado',
    alDia: 'Al día',
    disponible: 'Disponible del aporte',
    usado: 'Usado',
    cuota: (m: string, d: number, desde: string) => `${m} cada ${d} días desde el ${desde}`,
    sinCuota: (desde: string) => `Todo el ${desde}`,
    proxima: (f: string, m: string) => `Próxima fecha: ${f}, hasta completar ${m}`,
    completa: 'Meta completa',
    fechas: 'Fechas comprometidas',
    cubierta: 'Cubierta',
    vencida: 'Vencida sin cubrir',
    porVenir: 'Por venir',
    gastado: 'Publicidad, videos y operación',
    regalos: (n: number) => `Regalos de campaña entregados (${n})`,
    sinZona: 'Sin zona ligada: los regalos de campaña no se cuentan aquí.',
    editarMeta: 'Cambiar meta',
    agregarCiudad: 'Agregar ciudad',
    anotarAporte: 'Anotar aporte',
    anotarGasto: 'Anotar gasto',
    ciudad: 'Ciudad',
    zona: 'Zona de Divoox (si ya existe)',
    sinZonaOpcion: 'Todavía sin zona',
    montoMeta: 'Meta en dólares',
    montoCuota: 'Cuota en dólares',
    cadaDias: 'Cada cuántos días',
    desde: 'Primera fecha',
    fechaGasto: 'Fecha del gasto',
    nuevaFila: 'Nuevo concepto',
    nota: 'Nota (solo para el equipo)',
    guardar: 'Guardar',
    cancelar: 'Cancelar',
    repartido: 'Repartido entre sus ciudades según la meta',
    fecha: 'Fecha y hora del pago',
    monto: 'Monto en dólares',
    medio: 'Medio de pago',
    medios: {
      usdt: 'USDT',
      efectivo_usd: 'Efectivo en dólares',
      zelle: 'Zelle',
      transferencia: 'Transferencia',
      bolivares: 'Bolívares',
      otro: 'Otro',
    },
    original: 'Lo que pagó en su moneda',
    originalPista: '2.000 USDT o 70.000 Bs.',
    referencia: 'Referencia o destinatario',
    captura: 'Captura del pago',
    capturaGasto: 'Captura o factura del gasto',
    subirCaptura: 'Subir desde archivos',
    cambiarCaptura: 'Cambiar captura',
    subiendo: 'Subiendo…',
    faltaCaptura: 'Falta la captura: sin captura no se anota.',
    faltaMonto: 'Falta el monto.',
    faltaFecha: 'Falta la fecha.',
    faltaDescripcion: 'Falta decir en qué se gastó.',
    concepto: 'Concepto',
    conceptos: { publicidad: 'Publicidad', videos: 'Videos', operacion: 'Operación', otro: 'Otro' },
    descripcion: 'En qué se gastó',
    aportes: 'Aportes anotados',
    gastos: 'Gastado contra el aporte',
    sinAportes: 'Todavía no hay aportes anotados.',
    sinGastos: 'Todavía no hay gastos anotados.',
    anotadoPor: 'Anotado por',
    ver: 'Ver captura',
    ocultar: 'Ocultar',
    opciones: 'Opciones',
    anular: 'Anular',
    motivo: 'Motivo (lo verá el equipo)',
    confirmarAnular: 'Anular la anotación',
    anulado: (por: string, motivo: string) => `Anulado por ${por}: ${motivo}`,
    quienPaga: 'Quién paga qué',
    quienPagaAyuda:
      'Lo que dice el contrato, cláusula por cláusula. Lo que el contrato no dice queda como «No está en el contrato».',
    cargarPlantilla: 'Cargar la lista del contrato',
    agregarFila: 'Agregar fila',
    que: 'Qué',
    clausula: 'Cláusula',
    paga: 'Quién paga',
    estado: 'Estado',
    pagas: {
      gerente: 'El Gerente',
      aporte: 'Sale del aporte',
      divoox: 'Divoox',
      no_dice: 'No está en el contrato',
    },
    estados: {
      pagado: 'Pagado',
      pendiente: 'Pendiente',
      a_cargo_divoox: 'A cargo de Divoox',
      a_cargo_gerente: 'A cargo del Gerente',
    },
    editar: 'Editar',
    quitar: 'Quitar',
    detalle: 'Detalle',
    listo: 'Guardado.',
    hoy: (d: string) => `Cuentas al ${d}`,
  },
  en: {
    titulo: 'Zone Manager contributions',
    ayuda:
      'What each Zone Manager contributes to Divoox for their zone’s campaign, by city. Only entries with their screenshot count.',
    gerente: 'Zone Manager',
    abrirOtro: 'Open a goal for another Zone Manager',
    elegir: 'Choose a Zone Manager',
    sinNada:
      'There are no contributions or goals yet. Choose a Zone Manager to open their first goal.',
    meta: 'Goal',
    aportado: 'Contributed',
    falta: 'Remaining',
    atrasado: 'Behind',
    alDia: 'Up to date',
    disponible: 'Contribution available',
    usado: 'Used',
    cuota: (m: string, d: number, desde: string) => `${m} every ${d} days from ${desde}`,
    sinCuota: (desde: string) => `All on ${desde}`,
    proxima: (f: string, m: string) => `Next date: ${f}, up to ${m}`,
    completa: 'Goal complete',
    fechas: 'Committed dates',
    cubierta: 'Covered',
    vencida: 'Due and not covered',
    porVenir: 'Upcoming',
    gastado: 'Advertising, videos and operations',
    regalos: (n: number) => `Campaign gifts given (${n})`,
    sinZona: 'No zone linked: campaign gifts aren’t counted here.',
    editarMeta: 'Change goal',
    agregarCiudad: 'Add city',
    anotarAporte: 'Record contribution',
    anotarGasto: 'Record expense',
    ciudad: 'City',
    zona: 'Divoox zone (if it exists)',
    sinZonaOpcion: 'No zone yet',
    montoMeta: 'Goal in dollars',
    montoCuota: 'Installment in dollars',
    cadaDias: 'Every how many days',
    desde: 'First date',
    fechaGasto: 'Expense date',
    nuevaFila: 'New item',
    nota: 'Note (team only)',
    guardar: 'Save',
    cancelar: 'Cancel',
    repartido: 'Split across their cities by goal',
    fecha: 'Payment date and time',
    monto: 'Amount in dollars',
    medio: 'Payment method',
    medios: {
      usdt: 'USDT',
      efectivo_usd: 'Cash in dollars',
      zelle: 'Zelle',
      transferencia: 'Bank transfer',
      bolivares: 'Bolívars',
      otro: 'Other',
    },
    original: 'What they paid in their currency',
    originalPista: '2,000 USDT',
    referencia: 'Reference or recipient',
    captura: 'Payment screenshot',
    capturaGasto: 'Expense screenshot or invoice',
    subirCaptura: 'Upload from files',
    cambiarCaptura: 'Change screenshot',
    subiendo: 'Uploading…',
    faltaCaptura: 'The screenshot is missing: without it nothing is recorded.',
    faltaMonto: 'The amount is missing.',
    faltaFecha: 'The date is missing.',
    faltaDescripcion: 'Say what it was spent on.',
    concepto: 'Category',
    conceptos: {
      publicidad: 'Advertising',
      videos: 'Videos',
      operacion: 'Operations',
      otro: 'Other',
    },
    descripcion: 'What it was spent on',
    aportes: 'Recorded contributions',
    gastos: 'Spent against the contribution',
    sinAportes: 'No contributions recorded yet.',
    sinGastos: 'No expenses recorded yet.',
    anotadoPor: 'Recorded by',
    ver: 'See screenshot',
    ocultar: 'Hide',
    opciones: 'Options',
    anular: 'Void',
    motivo: 'Reason (the team will see it)',
    confirmarAnular: 'Void the entry',
    anulado: (por: string, motivo: string) => `Voided by ${por}: ${motivo}`,
    quienPaga: 'Who pays what',
    quienPagaAyuda:
      'What the agreement says, clause by clause. What it doesn’t say is marked “Not in the agreement”.',
    cargarPlantilla: 'Load the agreement list',
    agregarFila: 'Add row',
    que: 'What',
    clausula: 'Clause',
    paga: 'Who pays',
    estado: 'Status',
    pagas: {
      gerente: 'The Zone Manager',
      aporte: 'Paid from the contribution',
      divoox: 'Divoox',
      no_dice: 'Not in the agreement',
    },
    estados: {
      pagado: 'Paid',
      pendiente: 'Pending',
      a_cargo_divoox: 'Divoox’s responsibility',
      a_cargo_gerente: 'Zone Manager’s responsibility',
    },
    editar: 'Edit',
    quitar: 'Remove',
    detalle: 'Detail',
    listo: 'Saved.',
    hoy: (d: string) => `Figures as of ${d}`,
  },
};

type Textos = (typeof T)['es'];
type Cuota = { fecha: string; acumulado: number; cubierta: boolean; vencida: boolean };
export type Ciudad = {
  id: string;
  ciudad: string;
  zonaId: string | null;
  zonaNombre: string | null;
  meta: number;
  cuota: number;
  cadaDias: number;
  desde: string;
  nota: string;
  aportado: number;
  falta: number;
  atrasado: number;
  proxima: { fecha: string; acumulado: number } | null;
  cuotas: Cuota[];
  gastado: number;
  regalos: number;
  regalosPersonas: number;
  usado: number;
  disponible: number;
};
export type Resumen = {
  hoy: string;
  ciudades: Ciudad[];
  total: {
    meta: number;
    aportado: number;
    falta: number;
    atrasado: number;
    usado: number;
    disponible: number;
  };
};
type Anulado = { en: string; por: string; motivo: string } | null;
type Aporte = {
  id: string;
  metaId: string | null;
  fecha: string;
  monto: number;
  medio: (typeof MEDIOS)[number];
  montoOriginal: string;
  referencia: string;
  nota: string;
  anotadoPor: string;
  anulado: Anulado;
};
type Gasto = {
  id: string;
  metaId: string | null;
  fecha: string;
  concepto: (typeof CONCEPTOS)[number];
  descripcion: string;
  monto: number;
  anotadoPor: string;
  anulado: Anulado;
};
type FilaQuien = {
  id: string;
  orden: number;
  concepto: string;
  detalle: string;
  clausula: string;
  paga: (typeof PAGA)[number];
  estado: (typeof ESTADOS)[number];
};
type Ficha = {
  gerenteId: string;
  nombre: string;
  resumen: Resumen;
  aportes: Aporte[];
  gastos: Gasto[];
  quienPaga: FilaQuien[];
};
type Lista = {
  gerentes: { gerenteId: string; nombre: string; ciudades: string[] }[];
  sinMeta: { gerenteId: string; nombre: string; zonaId: string | null; zona: string | null }[];
};
type Zona = { id: string; nombre: string };

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
/** «2.000» o «12.500.000»: grupos de tres cifras separados por punto (sin decimales). */
function conPuntoDeMiles(texto: string): boolean {
  const [primero, ...resto] = texto.split('.');
  const cifras = (x: string | undefined, min: number, max: number) =>
    !!x && x.length >= min && x.length <= max && [...x].every((d) => d >= '0' && d <= '9');
  return resto.length > 0 && cifras(primero, 1, 3) && resto.every((g) => cifras(g, 3, 3));
}
/** «1.234,56» o «1234.56» → centavos. Null si no es un monto. */
export function aCentavos(texto: string): number | null {
  const limpio = texto.trim().replace(/\s/g, '');
  if (!limpio) return null;
  // «2.000» en español son dos mil (punto de miles), no dos dólares.
  const normal = /,\d{1,2}$/.test(limpio)
    ? limpio.replace(/\./g, '').replace(',', '.')
    : conPuntoDeMiles(limpio)
      ? limpio.replace(/\./g, '')
      : limpio.replace(/,/g, '');
  const n = Number(normal);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}
const usd = (c: number, idioma: Idioma) => formatearMonto(c, 'USD', idioma);

/** La casilla de la captura: archivos o cámara, se sube al elegirla y se ve en miniatura. */
function CasillaCaptura({
  etiqueta,
  idioma,
  t,
  clave,
  cambiar,
  prueba,
}: {
  prueba: string;
  etiqueta: string;
  idioma: Idioma;
  t: Textos;
  clave: string;
  cambiar: (clave: string, vista: string) => void;
}) {
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  const [vista, setVista] = useState('');
  async function recibir(archivo: File) {
    setError('');
    setSubiendo(true);
    try {
      const foto = await reducirFoto(archivo);
      const r = await api.subirFotoCon<{ captura: string }>(
        foto,
        '/datos/admin/aportes-gerentes/captura',
      );
      const url = URL.createObjectURL(foto);
      setVista(url);
      cambiar(r.captura, url);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setSubiendo(false);
    }
  }
  return (
    <div className="campo aportes-captura">
      <label htmlFor={id}>{etiqueta}</label>
      {clave && vista ? <img src={vista} alt={etiqueta} className="super-rpm-captura" /> : null}
      <div className="fila-botones">
        <button
          type="button"
          className="boton secundario"
          disabled={subiendo}
          onClick={() => entrada.current?.click()}
        >
          {subiendo ? t.subiendo : clave ? t.cambiarCaptura : t.subirCaptura}
        </button>
        <BotonCamara
          idioma={idioma}
          alTomar={(a) => void recibir(a)}
          alFallar={setError}
          deshabilitado={subiendo}
        />
      </div>
      <input
        ref={entrada}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        data-testid={prueba}
        hidden
        onChange={(e) => {
          const a = e.target.files?.[0];
          e.target.value = '';
          if (a) void recibir(a);
        }}
      />
      {error ? (
        <p className="error-campo" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const ahoraLocal = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

const APORTE_VACIO = {
  metaId: '',
  fecha: '',
  monto: '',
  medio: 'usdt',
  montoOriginal: '',
  referencia: '',
  captura: '',
  nota: '',
};

function FormAporte({
  ficha,
  idioma,
  t,
  cuenta,
  alListo,
  alCancelar,
}: {
  ficha: Ficha;
  idioma: Idioma;
  t: Textos;
  cuenta: string;
  alListo: (f: Ficha) => void;
  alCancelar: () => void;
}) {
  const b = useBorrador({
    formulario: `aporte-gerente-${ficha.gerenteId}`,
    cuenta,
    inicial: { ...APORTE_VACIO, fecha: ahoraLocal() },
    almacen: almacenNavegador,
    noBastan: ['medio', 'fecha'],
  });
  const v = b.valores;
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const centavos = aCentavos(v.monto);
  const faltan = [
    !v.fecha ? t.faltaFecha : '',
    centavos === null ? t.faltaMonto : '',
    !v.captura ? t.faltaCaptura : '',
  ].filter(Boolean);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (faltan.length || centavos === null) return;
    setError('');
    setEnviando(true);
    try {
      const f = await pedir<Ficha>(
        'POST',
        `/datos/admin/aportes-gerentes/${ficha.gerenteId}/aportes`,
        {
          metaId: v.metaId || null,
          fecha: v.fecha.replace('T', ' ').slice(0, 16),
          monto: centavos,
          medio: v.medio,
          montoOriginal: v.montoOriginal,
          referencia: v.referencia,
          captura: v.captura,
          nota: v.nota,
        },
      );
      await b.limpiar();
      alListo(f);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <form className="formulario tarjeta-form" onSubmit={guardar} data-testid="form-aporte">
      <h2>{t.anotarAporte}</h2>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <label className="campo">
        <span>{t.ciudad}</span>
        <select value={v.metaId} onChange={(e) => b.cambiar('metaId', e.target.value)}>
          <option value="">{t.repartido}</option>
          {ficha.resumen.ciudades.map((c) => (
            <option key={c.id} value={c.id}>
              {c.ciudad}
            </option>
          ))}
        </select>
      </label>
      <label className="campo">
        <span>{t.fecha}</span>
        <input
          type="datetime-local"
          value={v.fecha}
          onChange={(e) => b.cambiar('fecha', e.target.value)}
        />
      </label>
      <label className="campo">
        <span>{t.monto}</span>
        <input
          inputMode="decimal"
          value={v.monto}
          placeholder="0,00"
          onChange={(e) => b.cambiar('monto', e.target.value.replace(/[^\d.,]/g, ''))}
        />
      </label>
      <label className="campo">
        <span>{t.medio}</span>
        <select value={v.medio} onChange={(e) => b.cambiar('medio', e.target.value)}>
          {Object.entries(t.medios).map(([m, nombre]) => (
            <option key={m} value={m}>
              {nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="campo">
        <span>{t.original}</span>
        <input
          value={v.montoOriginal}
          maxLength={60}
          placeholder={t.originalPista}
          onChange={(e) => b.cambiar('montoOriginal', e.target.value)}
        />
      </label>
      <label className="campo">
        <span>{t.referencia}</span>
        <input
          value={v.referencia}
          maxLength={120}
          onChange={(e) => b.cambiar('referencia', e.target.value)}
        />
      </label>
      <CasillaCaptura
        etiqueta={t.captura}
        prueba="aporte-subir-captura"
        idioma={idioma}
        t={t}
        clave={v.captura}
        cambiar={(clave) => b.cambiar('captura', clave)}
      />
      <label className="campo">
        <span>{t.nota}</span>
        <input value={v.nota} maxLength={300} onChange={(e) => b.cambiar('nota', e.target.value)} />
      </label>
      {faltan.length ? (
        <ul className="pista aportes-faltan" data-testid="aporte-faltan">
          {faltan.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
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
          data-testid="aporte-guardar"
          disabled={enviando || faltan.length > 0}
        >
          {t.guardar}
        </button>
        <button
          type="button"
          className="boton secundario"
          onClick={() => {
            void b.limpiar();
            alCancelar();
          }}
        >
          {t.cancelar}
        </button>
      </div>
    </form>
  );
}

const GASTO_VACIO = {
  metaId: '',
  fecha: '',
  concepto: 'publicidad',
  descripcion: '',
  monto: '',
  captura: '',
};

function FormGasto({
  ficha,
  idioma,
  t,
  cuenta,
  alListo,
  alCancelar,
}: {
  ficha: Ficha;
  idioma: Idioma;
  t: Textos;
  cuenta: string;
  alListo: (f: Ficha) => void;
  alCancelar: () => void;
}) {
  const b = useBorrador({
    formulario: `gasto-aporte-${ficha.gerenteId}`,
    cuenta,
    inicial: { ...GASTO_VACIO, fecha: ahoraLocal().slice(0, 10) },
    almacen: almacenNavegador,
    noBastan: ['concepto', 'fecha'],
  });
  const v = b.valores;
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const centavos = aCentavos(v.monto);
  const faltan = [
    !v.fecha ? t.faltaFecha : '',
    v.descripcion.trim().length < 3 ? t.faltaDescripcion : '',
    centavos === null ? t.faltaMonto : '',
    !v.captura ? t.faltaCaptura : '',
  ].filter(Boolean);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (faltan.length || centavos === null) return;
    setError('');
    setEnviando(true);
    try {
      const f = await pedir<Ficha>(
        'POST',
        `/datos/admin/aportes-gerentes/${ficha.gerenteId}/gastos`,
        {
          metaId: v.metaId || null,
          fecha: v.fecha,
          concepto: v.concepto,
          descripcion: v.descripcion,
          monto: centavos,
          captura: v.captura,
        },
      );
      await b.limpiar();
      alListo(f);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <form className="formulario tarjeta-form" onSubmit={guardar} data-testid="form-gasto">
      <h2>{t.anotarGasto}</h2>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <label className="campo">
        <span>{t.ciudad}</span>
        <select value={v.metaId} onChange={(e) => b.cambiar('metaId', e.target.value)}>
          <option value="">{t.repartido}</option>
          {ficha.resumen.ciudades.map((c) => (
            <option key={c.id} value={c.id}>
              {c.ciudad}
            </option>
          ))}
        </select>
      </label>
      <label className="campo">
        <span>{t.fechaGasto}</span>
        <input type="date" value={v.fecha} onChange={(e) => b.cambiar('fecha', e.target.value)} />
      </label>
      <label className="campo">
        <span>{t.concepto}</span>
        <select value={v.concepto} onChange={(e) => b.cambiar('concepto', e.target.value)}>
          {Object.entries(t.conceptos).map(([c, nombre]) => (
            <option key={c} value={c}>
              {nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="campo">
        <span>{t.descripcion}</span>
        <input
          value={v.descripcion}
          maxLength={200}
          onChange={(e) => b.cambiar('descripcion', e.target.value)}
        />
      </label>
      <label className="campo">
        <span>{t.monto}</span>
        <input
          inputMode="decimal"
          value={v.monto}
          placeholder="0,00"
          onChange={(e) => b.cambiar('monto', e.target.value.replace(/[^\d.,]/g, ''))}
        />
      </label>
      <CasillaCaptura
        etiqueta={t.capturaGasto}
        prueba="gasto-subir-captura"
        idioma={idioma}
        t={t}
        clave={v.captura}
        cambiar={(clave) => b.cambiar('captura', clave)}
      />
      {faltan.length ? (
        <ul className="pista aportes-faltan">
          {faltan.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <div className="fila-botones">
        <button type="submit" className="boton" disabled={enviando || faltan.length > 0}>
          {t.guardar}
        </button>
        <button
          type="button"
          className="boton secundario"
          onClick={() => {
            void b.limpiar();
            alCancelar();
          }}
        >
          {t.cancelar}
        </button>
      </div>
    </form>
  );
}

function FormMeta({
  gerenteId,
  ciudad,
  zonas,
  idioma,
  t,
  cuenta,
  alListo,
  alCancelar,
}: {
  gerenteId: string;
  ciudad: Ciudad | null;
  zonas: Zona[];
  idioma: Idioma;
  t: Textos;
  cuenta: string;
  alListo: (f: Ficha) => void;
  alCancelar: () => void;
}) {
  const b = useBorrador({
    formulario: `meta-aporte-${gerenteId}-${ciudad?.id ?? 'nueva'}`,
    cuenta,
    inicial: {
      ciudad: ciudad?.ciudad ?? '',
      zonaId: ciudad?.zonaId ?? '',
      meta: ciudad ? String(ciudad.meta / 100) : '',
      cuota: ciudad ? String(ciudad.cuota / 100) : '',
      cadaDias: String(ciudad?.cadaDias ?? 7),
      desde: ciudad?.desde ?? '',
      nota: ciudad?.nota ?? '',
    },
    almacen: almacenNavegador,
    noBastan: ['cadaDias'],
  });
  const v = b.valores;
  const [error, setError] = useState('');
  const meta = aCentavos(v.meta);
  const cuota = v.cuota.trim() ? aCentavos(v.cuota) : 0;
  const listo = v.ciudad.trim().length >= 2 && meta !== null && cuota !== null && Boolean(v.desde);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!listo) return;
    setError('');
    try {
      const f = await pedir<Ficha>('POST', `/datos/admin/aportes-gerentes/${gerenteId}/metas`, {
        ...(ciudad ? { id: ciudad.id } : {}),
        ciudad: v.ciudad,
        zonaId: v.zonaId || null,
        meta,
        cuota,
        cadaDias: Number(v.cadaDias) || 7,
        desde: v.desde,
        nota: v.nota,
      });
      await b.limpiar();
      alListo(f);
    } catch (x) {
      setError(mensaje(x));
    }
  }
  return (
    <form className="formulario tarjeta-form" onSubmit={guardar} data-testid="form-meta">
      <h2>{ciudad ? `${t.editarMeta}: ${ciudad.ciudad}` : t.agregarCiudad}</h2>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <label className="campo">
        <span>{t.ciudad}</span>
        <input
          value={v.ciudad}
          maxLength={60}
          onChange={(e) => b.cambiar('ciudad', e.target.value)}
        />
      </label>
      <label className="campo">
        <span>{t.zona}</span>
        <select value={v.zonaId} onChange={(e) => b.cambiar('zonaId', e.target.value)}>
          <option value="">{t.sinZonaOpcion}</option>
          {zonas.map((z) => (
            <option key={z.id} value={z.id}>
              {z.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="campo">
        <span>{t.montoMeta}</span>
        <input
          inputMode="decimal"
          value={v.meta}
          onChange={(e) => b.cambiar('meta', e.target.value.replace(/[^\d.,]/g, ''))}
        />
      </label>
      <label className="campo">
        <span>{t.montoCuota}</span>
        <input
          inputMode="decimal"
          value={v.cuota}
          onChange={(e) => b.cambiar('cuota', e.target.value.replace(/[^\d.,]/g, ''))}
        />
      </label>
      <label className="campo">
        <span>{t.cadaDias}</span>
        <input
          inputMode="numeric"
          value={v.cadaDias}
          onChange={(e) => b.cambiar('cadaDias', e.target.value.replace(/\D/g, '').slice(0, 2))}
        />
      </label>
      <label className="campo">
        <span>{t.desde}</span>
        <input type="date" value={v.desde} onChange={(e) => b.cambiar('desde', e.target.value)} />
      </label>
      <label className="campo">
        <span>{t.nota}</span>
        <input value={v.nota} maxLength={300} onChange={(e) => b.cambiar('nota', e.target.value)} />
      </label>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <div className="fila-botones">
        <button type="submit" className="boton" disabled={!listo}>
          {t.guardar}
        </button>
        <button
          type="button"
          className="boton secundario"
          onClick={() => {
            void b.limpiar();
            alCancelar();
          }}
        >
          {t.cancelar}
        </button>
      </div>
    </form>
  );
}

/** La tarjeta de una ciudad: barra, cuotas y lo usado. La usa también el panel del Gerente. */
export function TarjetaCiudadAporte({
  c,
  idioma,
  accion,
  paraGerente = false,
}: {
  c: Ciudad;
  idioma: Idioma;
  accion?: React.ReactNode;
  /** En el panel del Gerente: sin las notas internas del equipo. */
  paraGerente?: boolean;
}) {
  const t = enIdioma(T, idioma);
  const pct = c.meta ? (c.aportado / c.meta) * 100 : 0;
  return (
    <Tarjeta titulo={c.ciudad} className="aportes-ciudad">
      <div data-testid={`aporte-ciudad-${c.ciudad}`}>
        <TarjetaAvance
          titulo={`${t.aportado}: ${usd(c.aportado, idioma)} / ${usd(c.meta, idioma)}`}
          porcentaje={pct}
          tono={c.atrasado > 0 ? 'problema' : 'exito'}
          detalle={`${t.falta}: ${usd(c.falta, idioma)}`}
        />
        <p className="aportes-estado">
          {c.falta === 0 ? (
            <Pastilla tono="exito">{t.completa}</Pastilla>
          ) : c.atrasado > 0 ? (
            <Pastilla tono="problema">{`${t.atrasado}: ${usd(c.atrasado, idioma)}`}</Pastilla>
          ) : (
            <Pastilla tono="exito">{t.alDia}</Pastilla>
          )}{' '}
          <span className="pista">
            {c.cuota > 0 ? t.cuota(usd(c.cuota, idioma), c.cadaDias, c.desde) : t.sinCuota(c.desde)}
          </span>
        </p>
        {c.proxima ? (
          <p className="pista">{t.proxima(c.proxima.fecha, usd(c.proxima.acumulado, idioma))}</p>
        ) : null}
        <details className="aportes-cuotas">
          <summary>{t.fechas}</summary>
          <ul>
            {c.cuotas.map((q) => (
              <li key={q.fecha}>
                <span>{q.fecha}</span> <span>{usd(q.acumulado, idioma)}</span>{' '}
                <Pastilla tono={q.cubierta ? 'exito' : q.vencida ? 'problema' : 'neutro'}>
                  {q.cubierta ? t.cubierta : q.vencida ? t.vencida : t.porVenir}
                </Pastilla>
              </li>
            ))}
          </ul>
        </details>
        <dl className="aportes-uso">
          <dt>{t.gastado}</dt>
          <dd>{usd(c.gastado, idioma)}</dd>
          {c.zonaId ? (
            <>
              <dt>{t.regalos(c.regalosPersonas)}</dt>
              <dd>{usd(c.regalos, idioma)}</dd>
            </>
          ) : null}
          <dt>
            <strong>{t.disponible}</strong>
          </dt>
          <dd>
            <strong className={c.disponible < 0 ? 'peligro' : undefined}>
              {usd(c.disponible, idioma)}
            </strong>
          </dd>
        </dl>
        {!c.zonaId && !paraGerente ? <p className="pista">{t.sinZona}</p> : null}
        {accion}
      </div>
    </Tarjeta>
  );
}

function FilaQuienPaga({
  q,
  t,
  guardar,
  quitar,
}: {
  q: FilaQuien;
  t: Textos;
  guardar: (q: FilaQuien) => Promise<void>;
  quitar: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState({
    concepto: q.concepto,
    detalle: q.detalle,
    clausula: q.clausula,
  });
  return (
    <tr>
      <td>
        {editando ? (
          <div className="aportes-editar">
            <input
              aria-label={t.que}
              value={texto.concepto}
              maxLength={120}
              onChange={(e) => setTexto({ ...texto, concepto: e.target.value })}
            />
            <textarea
              aria-label={t.detalle}
              value={texto.detalle}
              maxLength={600}
              rows={3}
              onChange={(e) => setTexto({ ...texto, detalle: e.target.value })}
            />
            <div className="fila-botones">
              <button
                type="button"
                className="boton"
                disabled={texto.concepto.trim().length < 2}
                onClick={() => void guardar({ ...q, ...texto }).then(() => setEditando(false))}
              >
                {t.guardar}
              </button>
              <button type="button" className="enlace" onClick={() => setEditando(false)}>
                {t.cancelar}
              </button>
            </div>
          </div>
        ) : (
          <>
            <strong>{q.concepto}</strong>
            {q.detalle ? (
              <>
                <br />
                <small className="pista">{q.detalle}</small>
              </>
            ) : null}
          </>
        )}
      </td>
      <td>
        {editando ? (
          <input
            aria-label={t.clausula}
            value={texto.clausula}
            maxLength={30}
            size={6}
            onChange={(e) => setTexto({ ...texto, clausula: e.target.value })}
          />
        ) : (
          q.clausula || '—'
        )}
      </td>
      <td>
        <select
          aria-label={t.paga}
          value={q.paga}
          onChange={(e) => void guardar({ ...q, paga: e.target.value as FilaQuien['paga'] })}
        >
          {Object.entries(t.pagas).map(([p, nombre]) => (
            <option key={p} value={p}>
              {nombre}
            </option>
          ))}
        </select>
      </td>
      <td>
        <select
          aria-label={t.estado}
          value={q.estado}
          onChange={(e) => void guardar({ ...q, estado: e.target.value as FilaQuien['estado'] })}
        >
          {Object.entries(t.estados).map(([s, nombre]) => (
            <option key={s} value={s}>
              {nombre}
            </option>
          ))}
        </select>
      </td>
      <td>
        <MenuTresPuntos
          etiqueta={t.opciones}
          opciones={[
            { texto: t.editar, alTocar: () => setEditando(true) },
            { texto: t.quitar, peligro: true, alTocar: quitar },
          ]}
        />
      </td>
    </tr>
  );
}

export function SuperAportesGerentes({ idioma, miId }: { idioma: Idioma; miId: string }) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<Lista | null>(null);
  // Desde la ficha del Gerente («Ver sus aportes») llega ya elegido: ?gerente=<id>.
  const [gerenteId, setGerenteId] = useState(
    () => new URLSearchParams(window.location.search).get('gerente') ?? '',
  );
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [zonas, setZonas] = useState<Zona[]>([]);
  const [abierto, setAbierto] = useState<'' | 'aporte' | 'gasto' | 'meta' | `meta:${string}`>('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [captura, setCaptura] = useState<{ id: string; imagen: string } | null>(null);
  const [anulando, setAnulando] = useState<{ tipo: 'aporte' | 'gasto'; id: string } | null>(null);
  const [motivo, setMotivo] = useState('');

  useEffect(() => {
    let vivo = true;
    pedir<Lista>('GET', '/datos/admin/aportes-gerentes')
      .then((l) => {
        if (!vivo) return;
        setLista(l);
        setGerenteId((g) => g || l.gerentes[0]?.gerenteId || '');
      })
      .catch((x: unknown) => vivo && setError(mensaje(x)));
    pedir<{ zonas: Zona[] }>('GET', '/datos/admin/zonas')
      .then((r) => vivo && setZonas(r.zonas))
      .catch((x: unknown) => vivo && setError(mensaje(x)));
    return () => {
      vivo = false;
    };
  }, []);
  useEffect(() => {
    // Sin Gerente elegido no hay ficha que pedir (una vez elegido, la lista no vuelve a vacío).
    if (!gerenteId) return;
    let vivo = true;
    pedir<Ficha>('GET', `/datos/admin/aportes-gerentes/${gerenteId}`)
      .then((f) => vivo && setFicha(f))
      .catch((x: unknown) => vivo && setError(mensaje(x)));
    return () => {
      vivo = false;
    };
  }, [gerenteId]);

  const listo = (f: Ficha) => {
    setFicha(f);
    void pedir<Lista>('GET', '/datos/admin/aportes-gerentes')
      .then(setLista)
      .catch(() => undefined);
    setAbierto('');
    setOk(t.listo);
    setError('');
  };
  async function verCaptura(tipo: 'aporte' | 'gasto', id: string) {
    if (captura?.id === id) return setCaptura(null);
    try {
      setCaptura({
        id,
        imagen: await api.verFoto(`/datos/admin/aportes-gerentes/${tipo}/${id}/captura`),
      });
    } catch (x) {
      setError(mensaje(x));
    }
  }
  async function anular() {
    if (!anulando) return;
    try {
      listo(
        await pedir<Ficha>(
          'POST',
          `/datos/admin/aportes-gerentes/${anulando.tipo}/${anulando.id}/anular`,
          {
            motivo,
          },
        ),
      );
      setAnulando(null);
      setMotivo('');
    } catch (x) {
      setError(mensaje(x));
    }
  }
  async function guardarFila(q: Partial<FilaQuien> & Omit<FilaQuien, 'id' | 'orden'>) {
    if (!ficha) return;
    try {
      listo(
        await pedir<Ficha>(
          'POST',
          `/datos/admin/aportes-gerentes/${ficha.gerenteId}/quien-paga`,
          q,
        ),
      );
    } catch (x) {
      setError(mensaje(x));
    }
  }
  async function accionFicha(metodo: 'POST' | 'DELETE', ruta: string) {
    if (!ficha) return;
    try {
      listo(await pedir<Ficha>(metodo, `/datos/admin/aportes-gerentes/${ficha.gerenteId}/${ruta}`));
    } catch (x) {
      setError(mensaje(x));
    }
  }
  const ciudadDe = (metaId: string | null) =>
    ficha?.resumen.ciudades.find((c) => c.id === metaId)?.ciudad ?? t.repartido;

  const filaAnular = (tipo: 'aporte' | 'gasto', id: string, anulado: Anulado) =>
    anulado ? (
      <small className="pista">{t.anulado(anulado.por, anulado.motivo)}</small>
    ) : anulando?.id === id ? (
      <div className="super-rpm-anular">
        <label htmlFor={`anular-${id}`}>{t.motivo}</label>
        <input
          id={`anular-${id}`}
          value={motivo}
          maxLength={200}
          onChange={(e) => setMotivo(e.target.value)}
        />
        <button
          type="button"
          className="boton peligro"
          disabled={motivo.trim().length < 5}
          onClick={() => void anular()}
        >
          {t.confirmarAnular}
        </button>
        <button type="button" className="enlace" onClick={() => setAnulando(null)}>
          {t.cancelar}
        </button>
      </div>
    ) : (
      <MenuTresPuntos
        etiqueta={t.opciones}
        opciones={[{ texto: t.anular, peligro: true, alTocar: () => setAnulando({ tipo, id }) }]}
      />
    );
  const celdaCaptura = (tipo: 'aporte' | 'gasto', id: string) => (
    <>
      <button type="button" className="enlace" onClick={() => void verCaptura(tipo, id)}>
        {captura?.id === id ? t.ocultar : t.ver}
      </button>
      {captura?.id === id ? (
        <img className="super-rpm-captura" src={captura.imagen} alt={t.captura} />
      ) : null}
    </>
  );

  return (
    <div className="super aportes-gerentes" data-testid="super-aportes-gerentes">
      <EncabezadoPagina titulo={t.titulo} detalle={t.ayuda}>
        <AyudaAqui guia="manager-contributions" idioma={idioma} />
      </EncabezadoPagina>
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
      {lista ? (
        <div className="aportes-elegir">
          <label className="campo">
            <span>{t.gerente}</span>
            <select value={gerenteId} onChange={(e) => setGerenteId(e.target.value)}>
              {!gerenteId ? <option value="">{t.elegir}</option> : null}
              {lista.gerentes.length ? (
                <optgroup label={t.titulo}>
                  {lista.gerentes.map((g) => (
                    <option key={g.gerenteId} value={g.gerenteId}>
                      {`${g.nombre} · ${g.ciudades.join(', ')}`}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {lista.sinMeta.length ? (
                <optgroup label={t.abrirOtro}>
                  {lista.sinMeta.map((g) => (
                    <option key={g.gerenteId} value={g.gerenteId}>
                      {g.zona ? `${g.nombre} · ${g.zona}` : g.nombre}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          </label>
        </div>
      ) : null}
      {lista && !gerenteId ? <EstadoVacio titulo={t.sinNada} /> : null}
      {ficha ? (
        <>
          <p className="pista">{t.hoy(ficha.resumen.hoy)}</p>
          <Metricas>
            <TarjetaMetrica
              etiqueta={t.meta}
              valor={usd(ficha.resumen.total.meta, idioma)}
              icono="manager-contributions"
            />
            <TarjetaMetrica
              etiqueta={t.aportado}
              valor={usd(ficha.resumen.total.aportado, idioma)}
              icono="money"
              tono="exito"
            />
            <TarjetaMetrica
              etiqueta={t.falta}
              valor={usd(ficha.resumen.total.falta, idioma)}
              icono="approvals"
            />
            <TarjetaMetrica
              etiqueta={t.atrasado}
              valor={
                ficha.resumen.total.atrasado ? usd(ficha.resumen.total.atrasado, idioma) : t.alDia
              }
              icono="waitlist"
              tono={ficha.resumen.total.atrasado ? 'problema' : 'exito'}
            />
            <TarjetaMetrica
              etiqueta={t.disponible}
              valor={usd(ficha.resumen.total.disponible, idioma)}
              icono="driver-balance"
              detalle={`${t.usado}: ${usd(ficha.resumen.total.usado, idioma)}`}
            />
          </Metricas>
          <div className="fila-botones aportes-acciones">
            {ficha.resumen.ciudades.length ? (
              <>
                <button type="button" className="boton" onClick={() => setAbierto('aporte')}>
                  {t.anotarAporte}
                </button>
                <button
                  type="button"
                  className="boton secundario"
                  onClick={() => setAbierto('gasto')}
                >
                  {t.anotarGasto}
                </button>
              </>
            ) : null}
            <button type="button" className="boton secundario" onClick={() => setAbierto('meta')}>
              {t.agregarCiudad}
            </button>
          </div>
          {abierto === 'aporte' ? (
            <FormAporte
              ficha={ficha}
              idioma={idioma}
              t={t}
              cuenta={miId}
              alListo={listo}
              alCancelar={() => setAbierto('')}
            />
          ) : null}
          {abierto === 'gasto' ? (
            <FormGasto
              ficha={ficha}
              idioma={idioma}
              t={t}
              cuenta={miId}
              alListo={listo}
              alCancelar={() => setAbierto('')}
            />
          ) : null}
          {abierto === 'meta' || abierto.startsWith('meta:') ? (
            <FormMeta
              key={abierto}
              gerenteId={ficha.gerenteId}
              ciudad={ficha.resumen.ciudades.find((c) => `meta:${c.id}` === abierto) ?? null}
              zonas={zonas}
              idioma={idioma}
              t={t}
              cuenta={miId}
              alListo={listo}
              alCancelar={() => setAbierto('')}
            />
          ) : null}
          <div className="aportes-ciudades">
            {ficha.resumen.ciudades.map((c) => (
              <TarjetaCiudadAporte
                key={c.id}
                c={c}
                idioma={idioma}
                accion={
                  <button
                    type="button"
                    className="enlace"
                    onClick={() => setAbierto(`meta:${c.id}`)}
                  >
                    {t.editarMeta}
                  </button>
                }
              />
            ))}
          </div>
          <Tarjeta titulo={t.aportes}>
            {ficha.aportes.length ? (
              <div className="tabla-ancha">
                <table className="tabla" data-testid="tabla-aportes">
                  <thead>
                    <tr>
                      <th>{t.fecha}</th>
                      <th>{t.ciudad}</th>
                      <th>{t.monto}</th>
                      <th>{t.medio}</th>
                      <th>{t.referencia}</th>
                      <th>{t.anotadoPor}</th>
                      <th>{t.captura}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {ficha.aportes.map((a) => (
                      <tr key={a.id} className={a.anulado ? 'aportes-anulado' : undefined}>
                        <td>{a.fecha}</td>
                        <td>{ciudadDe(a.metaId)}</td>
                        <td>{usd(a.monto, idioma)}</td>
                        <td>
                          {t.medios[a.medio]}
                          {a.montoOriginal ? (
                            <>
                              <br />
                              <small className="pista">{a.montoOriginal}</small>
                            </>
                          ) : null}
                        </td>
                        <td className="aportes-referencia">
                          {a.referencia}
                          {a.nota ? (
                            <>
                              <br />
                              <small className="pista">{a.nota}</small>
                            </>
                          ) : null}
                        </td>
                        <td>{a.anotadoPor}</td>
                        <td>{celdaCaptura('aporte', a.id)}</td>
                        <td>{filaAnular('aporte', a.id, a.anulado)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="pista">{t.sinAportes}</p>
            )}
          </Tarjeta>
          <Tarjeta titulo={t.gastos}>
            {ficha.gastos.length ? (
              <div className="tabla-ancha">
                <table className="tabla" data-testid="tabla-gastos">
                  <thead>
                    <tr>
                      <th>{t.fecha}</th>
                      <th>{t.ciudad}</th>
                      <th>{t.concepto}</th>
                      <th>{t.monto}</th>
                      <th>{t.anotadoPor}</th>
                      <th>{t.captura}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {ficha.gastos.map((g) => (
                      <tr key={g.id} className={g.anulado ? 'aportes-anulado' : undefined}>
                        <td>{g.fecha}</td>
                        <td>{ciudadDe(g.metaId)}</td>
                        <td>
                          {t.conceptos[g.concepto]}
                          <br />
                          <small className="pista">{g.descripcion}</small>
                        </td>
                        <td>{usd(g.monto, idioma)}</td>
                        <td>{g.anotadoPor}</td>
                        <td>{celdaCaptura('gasto', g.id)}</td>
                        <td>{filaAnular('gasto', g.id, g.anulado)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="pista">{t.sinGastos}</p>
            )}
          </Tarjeta>
          <Tarjeta titulo={t.quienPaga}>
            <p className="pista">{t.quienPagaAyuda}</p>
            {ficha.quienPaga.length ? (
              <div className="tabla-ancha">
                <table className="tabla aportes-quien" data-testid="tabla-quien-paga">
                  <thead>
                    <tr>
                      <th>{t.que}</th>
                      <th>{t.clausula}</th>
                      <th>{t.paga}</th>
                      <th>{t.estado}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {ficha.quienPaga.map((q) => (
                      <FilaQuienPaga
                        key={`${q.id}-${q.paga}-${q.estado}-${q.concepto}`}
                        q={q}
                        t={t}
                        guardar={(x) => guardarFila(x)}
                        quitar={() => void accionFicha('DELETE', `quien-paga/${q.id}`)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <button
                type="button"
                className="boton"
                onClick={() => void accionFicha('POST', 'quien-paga/plantilla')}
              >
                {t.cargarPlantilla}
              </button>
            )}
            {ficha.quienPaga.length ? (
              <button
                type="button"
                className="boton secundario"
                onClick={() =>
                  void guardarFila({
                    concepto: t.nuevaFila,
                    detalle: '',
                    clausula: '',
                    paga: 'no_dice',
                    estado: 'pendiente',
                  })
                }
              >
                {t.agregarFila}
              </button>
            ) : null}
          </Tarjeta>
        </>
      ) : null}
    </div>
  );
}
