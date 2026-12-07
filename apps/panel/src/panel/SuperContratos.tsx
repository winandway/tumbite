import { useCallback, useEffect, useMemo, useState } from 'react';
import { TablaContrato } from '../sitio/TablaContrato';
import {
  ErrorApi,
  type DatosContratoZona,
  type EjemploGanancia,
  type EstadoContrato,
  type Idioma,
  almacenNavegador,
  bloquesContrato,
  datosContratoNuevo,
  enIdioma,
  fechaHoraLocal,
  montoACentavos,
  prohibidasEnContrato,
  textoContrato,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { BotonCamara } from './camara';
import { MenuTresPuntos } from './MenuTresPuntos';
import { api, pedir } from './api';

/**
 * C-CONTRATO-FIRMA (6 dic 2026, orden de Richard por Gerencia) — todos los países. La sección
 * «Contratos» del superadmin: crea el contrato de zona desde la plantilla con sus datos y montos, lo
 * edita mientras nadie lo firmó, copia el enlace privado, sube el escaneo firmado a mano, contrafirma y
 * descarga los PDF. Lo firmado se ve, pero no se edita. Se explica en la ayuda interna «?».
 */
type Resumen = {
  id: string;
  plantilla: 'gerente-zona';
  zonaId: string;
  zonaNombre: string | null;
  estado: EstadoContrato;
  idioma: Idioma;
  gerenteNombre: string;
  ciudad: string;
  vistoEn: string | null;
  firmadoEn: string | null;
  contrafirmadoEn: string | null;
  escaneo: boolean;
  integro: boolean;
  creadoEn: string;
};
type Detalle = Resumen & {
  datos: DatosContratoZona;
  texto: string;
  huella: string;
  firma: {
    nombre: string;
    cedula: string;
    correo: string;
    celular: string;
    ip: string;
    aparato: string;
    en: string;
  } | null;
  contrafirma: { nombre: string; en: string } | null;
};
type Zona = { id: string; nombre: string; pais: string };

/** El formulario se guarda como texto (borrador); los montos se escriben en unidades, no centavos. */
type Formulario = {
  zonaId: string;
  idioma: Idioma;
  gerenteNombre: string;
  ciudad: string;
  estado: string;
  pais: string;
  paisIso: string;
  moneda: string;
  aporteSemanal: string;
  aporteTotal: string;
  regalo: string;
  regaloClientes: string;
  regaloMotos: string;
  regaloAutos: string;
  pctSaldo: string;
  pctEquipo: string;
  fecha: string;
  pctComision: string;
  ciudadGrande: '' | 'si';
  ciudad2: string;
  estado2: string;
  derechosTraspasables: '' | 'si';
  e1Nombre: string;
  e1Motos: string;
  e1RecargaMoto: string;
  e1Autos: string;
  e1RecargaAuto: string;
  e1Carreras: string;
  e2Nombre: string;
  e2Motos: string;
  e2RecargaMoto: string;
  e2Autos: string;
  e2RecargaAuto: string;
  e2Carreras: string;
};

const unidades = (centavos: number) => (centavos ? String(centavos / 100) : '');

function formularioDe(d: DatosContratoZona, zonaId = ''): Formulario {
  return {
    zonaId,
    idioma: d.idioma,
    gerenteNombre: d.gerenteNombre,
    ciudad: d.ciudad,
    estado: d.estado,
    pais: d.pais,
    paisIso: d.paisIso,
    moneda: d.moneda,
    aporteSemanal: unidades(d.aporteSemanal),
    aporteTotal: unidades(d.aporteTotal),
    regalo: unidades(d.regalo),
    regaloClientes: d.regaloClientes ? String(d.regaloClientes) : '',
    regaloMotos: d.regaloMotos ? String(d.regaloMotos) : '',
    regaloAutos: d.regaloAutos ? String(d.regaloAutos) : '',
    pctSaldo: String(d.pctSaldo),
    pctEquipo: String(d.pctEquipo),
    fecha: d.fecha,
    pctComision: d.pctComision ? String(d.pctComision) : '',
    ciudadGrande: d.ciudadGrande ? 'si' : '',
    ciudad2: d.ciudad2 ?? '',
    estado2: d.estado2 ?? '',
    derechosTraspasables: d.derechosTraspasables ? 'si' : '',
    ...ejemplosAFormulario(d.ejemplos ?? []),
  };
}

const VACIO_EJEMPLO = {
  nombre: '',
  motos: '',
  recargaMoto: '',
  autos: '',
  recargaAuto: '',
  carreras: '',
};

/** Los dos ejemplos de ganancia como casillas de texto (montos en unidades, no centavos). */
function ejemplosAFormulario(ej: EjemploGanancia[]) {
  const [a, b] = [ej.at(0), ej.at(1)].map((e) =>
    e
      ? {
          nombre: e.nombre,
          motos: String(e.motos),
          recargaMoto: unidades(e.recargaMoto),
          autos: String(e.autos),
          recargaAuto: unidades(e.recargaAuto),
          carreras: String(e.carreras),
        }
      : VACIO_EJEMPLO,
  );
  const x = a ?? VACIO_EJEMPLO;
  const y = b ?? VACIO_EJEMPLO;
  return {
    e1Nombre: x.nombre,
    e1Motos: x.motos,
    e1RecargaMoto: x.recargaMoto,
    e1Autos: x.autos,
    e1RecargaAuto: x.recargaAuto,
    e1Carreras: x.carreras,
    e2Nombre: y.nombre,
    e2Motos: y.motos,
    e2RecargaMoto: y.recargaMoto,
    e2Autos: y.autos,
    e2RecargaAuto: y.recargaAuto,
    e2Carreras: y.carreras,
  };
}

const entero = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : 0);
const centavos = (s: string) => montoACentavos(s.replace(/\s/g, '')) ?? 0;

function datosDe(f: Formulario): DatosContratoZona {
  return {
    idioma: f.idioma,
    gerenteNombre: f.gerenteNombre.trim().replace(/\s+/g, ' '),
    ciudad: f.ciudad.trim(),
    estado: f.estado.trim(),
    pais: f.pais.trim(),
    paisIso: f.paisIso.trim().toUpperCase(),
    moneda: f.moneda.trim().toUpperCase(),
    aporteSemanal: centavos(f.aporteSemanal),
    aporteTotal: centavos(f.aporteTotal),
    regalo: centavos(f.regalo),
    regaloClientes: entero(f.regaloClientes),
    regaloMotos: entero(f.regaloMotos),
    regaloAutos: entero(f.regaloAutos),
    pctSaldo: Number(f.pctSaldo.replace(',', '.')) || 0,
    pctEquipo: Number(f.pctEquipo.replace(',', '.')) || 0,
    fecha: f.fecha,
    pctComision: Number(f.pctComision.replace(',', '.')) || 0,
    ciudadGrande: f.ciudadGrande === 'si',
    ciudad2: f.ciudad2.trim(),
    estado2: f.ciudad2.trim() ? f.estado2.trim() : '',
    derechosTraspasables: f.derechosTraspasables === 'si',
    ejemplos: [
      {
        nombre: f.e1Nombre,
        motos: f.e1Motos,
        recargaMoto: f.e1RecargaMoto,
        autos: f.e1Autos,
        recargaAuto: f.e1RecargaAuto,
        carreras: f.e1Carreras,
      },
      {
        nombre: f.e2Nombre,
        motos: f.e2Motos,
        recargaMoto: f.e2RecargaMoto,
        autos: f.e2Autos,
        recargaAuto: f.e2RecargaAuto,
        carreras: f.e2Carreras,
      },
    ]
      // Un ejemplo sin nombre no va al contrato.
      .filter((e) => e.nombre.trim())
      .map((e) => ({
        nombre: e.nombre.trim(),
        motos: entero(e.motos),
        recargaMoto: centavos(e.recargaMoto),
        autos: entero(e.autos),
        recargaAuto: centavos(e.recargaAuto),
        carreras: entero(e.carreras),
      })),
  };
}

const T = {
  es: {
    titulo: 'Contratos',
    ayuda:
      'Contratos de zona que el Gerente de Zona firma en línea con un enlace privado. Créalo desde la plantilla, copia el enlace y mándaselo. Cuando firme, contrafírmalo: los dos reciben el PDF final por correo.',
    nuevo: 'Nuevo contrato',
    editar: 'Editar contrato',
    plantilla: 'Plantilla',
    plantillaZona: 'Contrato de Gerente de Zona',
    zona: 'Zona',
    sinZona: 'Sin zona asignada todavía',
    idioma: 'Idioma del contrato',
    espanol: 'Español',
    ingles: 'English',
    persona: 'Persona',
    gerenteNombre: 'Nombre y apellido del Gerente de Zona',
    lugar: 'Lugar',
    ciudad: 'Ciudad',
    estado: 'Estado o provincia',
    pais: 'País',
    paisIso: 'Código del país (2 letras)',
    moneda: 'Moneda',
    montos: 'Aporte y regalo de bienvenida',
    aporteSemanal: 'Aporte semanal',
    aporteTotal: 'Total estimado del aporte',
    regalo: 'Regalo de bienvenida por persona o vehículo',
    regaloClientes: 'Primeros clientes con regalo',
    regaloMotos: 'Primeras motos con regalo',
    regaloAutos: 'Primeros autos y camionetas con regalo',
    ganancias: 'Ganancias del Gerente de Zona',
    pctSaldo: '% del saldo vendido',
    pctEquipo: '% de lo que Divoox gana con su equipo',
    pctComision: 'Comisión de Divoox por carrera (%)',
    ciudadGrande: 'Ciudad grande y extensa (más consumo de saldo)',
    ciudad2: 'Segunda ciudad de la zona (opcional)',
    estado2: 'Estado de la segunda ciudad (vacío = el mismo)',
    derechosTraspasables:
      'Derechos de operación sin plazo, que el Gerente puede ceder, traspasar o vender',
    ejemplosTitulo: 'Ejemplos de ganancia (van en tabla, como ejemplo ilustrativo)',
    ejemplosAyuda:
      'Un ejemplo sin nombre no va al contrato. Los montos son la recarga diaria por vehículo.',
    ejemplo: (n: string) => `Ejemplo ${n}`,
    eNombre: 'Nombre del ejemplo',
    eMotos: 'Motos',
    eRecargaMoto: 'Recarga diaria por moto',
    eAutos: 'Autos y camionetas',
    eRecargaAuto: 'Recarga diaria por auto',
    eCarreras: 'Carreras diarias por conductor',
    fecha: 'Fecha de emisión',
    vista: 'Así queda el contrato',
    prohibidas: (p: string) => `El texto lleva palabras que no se usan en Divoox: ${p}.`,
    crear: 'Crear contrato',
    guardar: 'Guardar cambios',
    cancelar: 'Cancelar',
    creando: 'Guardando…',
    creado: 'Contrato creado. Copia el enlace y mándaselo al Gerente de Zona.',
    guardado: 'Cambios guardados. El enlace sigue siendo el mismo.',
    enlace: 'Enlace privado para firmar',
    copiar: 'Copiar enlace',
    copiado: 'Enlace copiado.',
    nuevoEnlace: 'Copiar un enlace nuevo',
    confirmarEnlace: 'Se crea un enlace nuevo y el anterior deja de funcionar. ¿Seguimos?',
    lista: 'Contratos creados',
    sinContratos: 'Todavía no hay contratos.',
    cargando: 'Cargando…',
    estados: {
      enviado: 'Enviado',
      visto: 'Visto',
      firmado: 'Firmado',
      contrafirmado: 'Contrafirmado',
      alterado: 'Alterado',
    } as Record<EstadoContrato, string>,
    alterado:
      'El texto guardado no coincide con su huella. No se puede contrafirmar: avisa a Richard.',
    noSeEdita: 'Firmado: se puede ver y descargar, pero no editar.',
    firmaDe: 'Firma del Gerente de Zona',
    contrafirmaDe: 'Contrafirma de Windoce LLC',
    nombre: 'Nombre',
    cedula: 'Cédula',
    correo: 'Correo',
    celular: 'Celular',
    cuando: 'Fecha y hora',
    ip: 'Dirección de internet',
    aparato: 'Aparato',
    huella: 'Huella SHA-256 del texto',
    contrafirmar: 'Contrafirmar',
    confirmarContrafirma: (n: string) =>
      `¿Contrafirmar el contrato de ${n} a nombre de Windoce LLC? Los dos recibirán el PDF final por correo.`,
    contrafirmado: (n: number): string =>
      n === 2
        ? 'Contrafirmado. El PDF final salió por correo a las dos partes.'
        : 'Contrafirmado. Revisa: algún correo no salió.',
    pdf: 'Descargar PDF firmado',
    aMano: 'Descargar para firmar a mano',
    escaneo: 'Escaneo firmado a mano',
    subirEscaneo: 'Subir escaneo (PDF, JPG o PNG)',
    verEscaneo: 'Descargar escaneo',
    escaneoSubido: 'Escaneo guardado.',
    borrar: 'Borrar contrato',
    masAcciones: 'Más acciones',
    confirmarBorrar: (n: string) =>
      `¿Borrar el contrato de ${n}? Todavía no está firmado. No se puede deshacer.`,
    borrado: 'Contrato borrado.',
    abrir: 'Abrir',
    creadoEn: 'Creado',
    vistoEn: 'Visto',
    firmadoEn: 'Firmado',
    contrafirmadoEn: 'Contrafirmado',
  },
  en: {
    titulo: 'Agreements',
    ayuda:
      'Zone agreements the Zone Manager signs online with a private link. Create it from the template, copy the link and send it. Once signed, countersign it: both parties get the final PDF by email.',
    nuevo: 'New agreement',
    editar: 'Edit agreement',
    plantilla: 'Template',
    plantillaZona: 'Zone Manager agreement',
    zona: 'Zone',
    sinZona: 'No zone assigned yet',
    idioma: 'Agreement language',
    espanol: 'Español',
    ingles: 'English',
    persona: 'Person',
    gerenteNombre: 'Zone Manager full name',
    lugar: 'Location',
    ciudad: 'City',
    estado: 'State or province',
    pais: 'Country',
    paisIso: 'Country code (2 letters)',
    moneda: 'Currency',
    montos: 'Contribution and welcome gift',
    aporteSemanal: 'Weekly contribution',
    aporteTotal: 'Estimated total contribution',
    regalo: 'Welcome gift per person or vehicle',
    regaloClientes: 'First customers with a gift',
    regaloMotos: 'First motorcycles with a gift',
    regaloAutos: 'First cars and SUVs with a gift',
    ganancias: 'Zone Manager earnings',
    pctSaldo: '% of balance sold',
    pctEquipo: '% of what Divoox earns from the team',
    pctComision: 'Divoox commission per ride (%)',
    ciudadGrande: 'Large, wide city (more balance used)',
    ciudad2: 'Second city in the zone (optional)',
    estado2: 'State of the second city (blank = the same)',
    derechosTraspasables:
      'Operating rights with no time limit, which the manager may assign, transfer or sell',
    ejemplosTitulo: 'Earnings examples (shown in a table, as illustrative examples)',
    ejemplosAyuda:
      'An example without a name is left out. Amounts are the daily top-up per vehicle.',
    ejemplo: (n: string) => `Example ${n}`,
    eNombre: 'Example name',
    eMotos: 'Motorcycles',
    eRecargaMoto: 'Daily top-up per motorcycle',
    eAutos: 'Cars and SUVs',
    eRecargaAuto: 'Daily top-up per car',
    eCarreras: 'Daily rides per driver',
    fecha: 'Issue date',
    vista: 'How the agreement reads',
    prohibidas: (p: string) => `The text contains words Divoox doesn’t use: ${p}.`,
    crear: 'Create agreement',
    guardar: 'Save changes',
    cancelar: 'Cancel',
    creando: 'Saving…',
    creado: 'Agreement created. Copy the link and send it to the Zone Manager.',
    guardado: 'Changes saved. The link stays the same.',
    enlace: 'Private signing link',
    copiar: 'Copy link',
    copiado: 'Link copied.',
    nuevoEnlace: 'Copy a new link',
    confirmarEnlace: 'A new link is created and the previous one stops working. Continue?',
    lista: 'Agreements created',
    sinContratos: 'There are no agreements yet.',
    cargando: 'Loading…',
    estados: {
      enviado: 'Sent',
      visto: 'Viewed',
      firmado: 'Signed',
      contrafirmado: 'Countersigned',
      alterado: 'Altered',
    } as Record<EstadoContrato, string>,
    alterado:
      'The stored text doesn’t match its fingerprint. It can’t be countersigned: let Richard know.',
    noSeEdita: 'Signed: it can be viewed and downloaded, but not edited.',
    firmaDe: 'Zone Manager signature',
    contrafirmaDe: 'Windoce LLC countersignature',
    nombre: 'Name',
    cedula: 'ID number',
    correo: 'Email',
    celular: 'Mobile',
    cuando: 'Date and time',
    ip: 'Internet address',
    aparato: 'Device',
    huella: 'SHA-256 fingerprint of the text',
    contrafirmar: 'Countersign',
    confirmarContrafirma: (n: string) =>
      `Countersign ${n}’s agreement on behalf of Windoce LLC? Both parties will get the final PDF by email.`,
    contrafirmado: (n: number): string =>
      n === 2
        ? 'Countersigned. The final PDF was emailed to both parties.'
        : 'Countersigned. Check: an email didn’t go out.',
    pdf: 'Download signed PDF',
    aMano: 'Download to sign by hand',
    escaneo: 'Hand-signed scan',
    subirEscaneo: 'Upload scan (PDF, JPG or PNG)',
    verEscaneo: 'Download scan',
    escaneoSubido: 'Scan saved.',
    borrar: 'Delete agreement',
    masAcciones: 'More actions',
    confirmarBorrar: (n: string) =>
      `Delete ${n}’s agreement? It isn’t signed yet. This can’t be undone.`,
    borrado: 'Agreement deleted.',
    abrir: 'Open',
    creadoEn: 'Created',
    vistoEn: 'Viewed',
    firmadoEn: 'Signed',
    contrafirmadoEn: 'Countersigned',
  },
};

const editable = (e: EstadoContrato) => e === 'enviado' || e === 'visto';

export function SuperContratos({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<Resumen[] | null>(null);
  const [zonas, setZonas] = useState<Zona[]>([]);
  const [abierto, setAbierto] = useState<Detalle | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [enlace, setEnlace] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const b = useBorrador<Formulario>({
    formulario: 'contrato-zona',
    cuenta: 'superadmin',
    inicial: formularioDe(datosContratoNuevo()),
    almacen: almacenNavegador,
    noBastan: [
      'idioma',
      'paisIso',
      'moneda',
      'pctSaldo',
      'pctEquipo',
      'fecha',
      'zonaId',
      'pctComision',
    ],
  });
  const f = b.valores;
  const datos = useMemo(() => datosDe(f), [f]);
  const vista = useMemo(() => textoContrato('gerente-zona', datos), [datos]);
  const prohibidas = prohibidasEnContrato(vista);

  const cargar = useCallback(() => {
    pedir<{ contratos: Resumen[]; zonas: Zona[] }>('GET', '/datos/admin/contratos')
      .then((r) => {
        setLista(r.contratos);
        setZonas(r.zonas);
      })
      .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)));
  }, [setError]);
  useEffect(cargar, [cargar]);

  const avisar = (x: unknown) => {
    setOk('');
    setError(x instanceof ErrorApi ? x.message : String(x));
  };
  const abrir = async (id: string) => {
    setError('');
    setOk('');
    setEnlace('');
    try {
      const r = await pedir<{ contrato: Detalle }>('GET', `/datos/admin/contratos/${id}`);
      setAbierto(r.contrato);
    } catch (x) {
      avisar(x);
    }
  };

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (prohibidas.length) return;
    setError('');
    setOk('');
    setOcupado(true);
    try {
      if (editando) {
        const r = await pedir<{ contrato: Detalle }>('PUT', `/datos/admin/contratos/${editando}`, {
          zonaId: f.zonaId,
          datos,
        });
        setAbierto(r.contrato);
        setEditando(null);
        setOk(t.guardado);
      } else {
        const r = await pedir<{ contrato: Detalle; enlace: string }>(
          'POST',
          '/datos/admin/contratos',
          {
            plantilla: 'gerente-zona',
            zonaId: f.zonaId,
            datos,
          },
        );
        setAbierto(r.contrato);
        setEnlace(r.enlace);
        setOk(t.creado);
      }
      // Solo con la confirmación del servidor se borra lo escrito.
      await b.limpiar();
      cargar();
    } catch (x) {
      avisar(x);
    } finally {
      setOcupado(false);
    }
  }

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setOk(t.copiado);
    } catch {
      setOk('');
    }
  }

  async function enlaceNuevo(c: Detalle) {
    if (!window.confirm(t.confirmarEnlace)) return;
    try {
      const r = await pedir<{ enlace: string }>(
        'POST',
        `/datos/admin/contratos/${c.id}/enlace`,
        {},
      );
      setEnlace(r.enlace);
      await copiar(r.enlace);
    } catch (x) {
      avisar(x);
    }
  }

  async function contrafirmar(c: Detalle) {
    if (!window.confirm(t.confirmarContrafirma(c.gerenteNombre))) return;
    setOcupado(true);
    try {
      const r = await pedir<{ contrato: Detalle; correos: { ok: boolean }[] }>(
        'POST',
        `/datos/admin/contratos/${c.id}/contrafirmar`,
        {},
      );
      setAbierto(r.contrato);
      setError('');
      setOk(t.contrafirmado(r.correos.filter((x) => x.ok).length));
      cargar();
    } catch (x) {
      avisar(x);
      cargar();
      void abrir(c.id);
    } finally {
      setOcupado(false);
    }
  }

  async function borrar(c: Detalle) {
    if (!window.confirm(t.confirmarBorrar(c.gerenteNombre))) return;
    try {
      await pedir('DELETE', `/datos/admin/contratos/${c.id}`);
      setAbierto(null);
      setOk(t.borrado);
      cargar();
    } catch (x) {
      avisar(x);
    }
  }

  async function subirEscaneo(c: Detalle, archivo: File) {
    setOcupado(true);
    try {
      const r = await api.subirArchivo<{ contrato: Detalle }>(
        archivo,
        `/datos/admin/contratos/${c.id}/escaneo`,
      );
      setAbierto(r.contrato);
      setError('');
      setOk(t.escaneoSubido);
      cargar();
    } catch (x) {
      avisar(x);
    } finally {
      setOcupado(false);
    }
  }

  const empezarEdicion = (c: Detalle) => {
    b.setValores(formularioDe(c.datos, c.zonaId));
    setEditando(c.id);
    setOk('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const campo = (
    clave: keyof Formulario,
    etiqueta: string,
    extra: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label className="campo">
      <span>{etiqueta}</span>
      <input
        name={clave}
        value={String(new Map(Object.entries(f)).get(clave) ?? '')}
        onChange={(e) => b.cambiar(clave, e.target.value)}
        {...extra}
      />
    </label>
  );
  const fecha = (s: string | null) => (s ? fechaHoraLocal(s, idioma) : '—');

  return (
    <section className="super contratos" data-testid="contratos">
      <div className="contratos-cabecera">
        <h1>{t.titulo}</h1>
        <AyudaAqui guia="zone-agreements" idioma={idioma} />
      </div>
      <p className="pista">{t.ayuda}</p>
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
      {ok && (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      )}
      {enlace && (
        <div className="contratos-enlace">
          <span>{t.enlace}</span>
          <code>{enlace}</code>
          <button type="button" className="boton" onClick={() => void copiar(enlace)}>
            {t.copiar}
          </button>
        </div>
      )}

      <div className="contratos-dos">
        <form className="formulario tarjeta-form" onSubmit={(e) => void guardar(e)} noValidate>
          <h2>{editando ? t.editar : t.nuevo}</h2>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <div className="fila-campos">
            <label className="campo">
              <span>{t.plantilla}</span>
              <select value="gerente-zona" disabled>
                <option value="gerente-zona">{t.plantillaZona}</option>
              </select>
            </label>
            <label className="campo">
              <span>{t.idioma}</span>
              <select
                name="idioma"
                value={f.idioma}
                onChange={(e) => b.cambiar('idioma', e.target.value as Idioma)}
              >
                <option value="es">{t.espanol}</option>
                <option value="en">{t.ingles}</option>
              </select>
            </label>
          </div>
          <h3>{t.persona}</h3>
          {campo('gerenteNombre', t.gerenteNombre, { autoComplete: 'off' })}
          <h3>{t.lugar}</h3>
          <label className="campo">
            <span>{t.zona}</span>
            <select
              name="zonaId"
              value={f.zonaId}
              onChange={(e) => b.cambiar('zonaId', e.target.value)}
            >
              <option value="">{t.sinZona}</option>
              {zonas.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.nombre} · {z.pais}
                </option>
              ))}
            </select>
          </label>
          <div className="fila-campos">
            {campo('ciudad', t.ciudad)}
            {campo('estado', t.estado)}
          </div>
          <div className="fila-campos">
            {campo('ciudad2', t.ciudad2)}
            {campo('estado2', t.estado2)}
          </div>
          <label className="casilla-fila">
            <input
              type="checkbox"
              name="derechosTraspasables"
              checked={f.derechosTraspasables === 'si'}
              onChange={(e) => b.cambiar('derechosTraspasables', e.target.checked ? 'si' : '')}
            />
            <span>{t.derechosTraspasables}</span>
          </label>
          <div className="fila-campos">
            {campo('pais', t.pais)}
            {campo('paisIso', t.paisIso, { maxLength: 2, autoCapitalize: 'characters' })}
          </div>
          <h3>{t.montos}</h3>
          <div className="fila-campos">
            {campo('moneda', t.moneda, { maxLength: 3, autoCapitalize: 'characters' })}
            {campo('aporteSemanal', t.aporteSemanal, { inputMode: 'decimal' })}
            {campo('aporteTotal', t.aporteTotal, { inputMode: 'decimal' })}
          </div>
          <div className="fila-campos">
            {campo('regalo', t.regalo, { inputMode: 'decimal' })}
            {campo('regaloClientes', t.regaloClientes, { inputMode: 'numeric' })}
          </div>
          <div className="fila-campos">
            {campo('regaloMotos', t.regaloMotos, { inputMode: 'numeric' })}
            {campo('regaloAutos', t.regaloAutos, { inputMode: 'numeric' })}
          </div>
          <h3>{t.ganancias}</h3>
          <div className="fila-campos">
            {campo('pctSaldo', t.pctSaldo, { inputMode: 'decimal' })}
            {campo('pctEquipo', t.pctEquipo, { inputMode: 'decimal' })}
            {campo('fecha', t.fecha, { type: 'date' })}
          </div>
          <div className="fila-campos">
            {campo('pctComision', t.pctComision, { inputMode: 'decimal' })}
            <label className="casilla-fila">
              <input
                type="checkbox"
                name="ciudadGrande"
                checked={f.ciudadGrande === 'si'}
                onChange={(e) => b.cambiar('ciudadGrande', e.target.checked ? 'si' : '')}
              />
              <span>{t.ciudadGrande}</span>
            </label>
          </div>
          <h3>{t.ejemplosTitulo}</h3>
          <p className="pista">{t.ejemplosAyuda}</p>
          <h4>{t.ejemplo('A')}</h4>
          <div className="fila-campos">
            {campo('e1Nombre', t.eNombre)}
            {campo('e1Carreras', t.eCarreras, { inputMode: 'numeric' })}
          </div>
          <div className="fila-campos">
            {campo('e1Motos', t.eMotos, { inputMode: 'numeric' })}
            {campo('e1RecargaMoto', t.eRecargaMoto, { inputMode: 'decimal' })}
          </div>
          <div className="fila-campos">
            {campo('e1Autos', t.eAutos, { inputMode: 'numeric' })}
            {campo('e1RecargaAuto', t.eRecargaAuto, { inputMode: 'decimal' })}
          </div>
          <h4>{t.ejemplo('B')}</h4>
          <div className="fila-campos">
            {campo('e2Nombre', t.eNombre)}
            {campo('e2Carreras', t.eCarreras, { inputMode: 'numeric' })}
          </div>
          <div className="fila-campos">
            {campo('e2Motos', t.eMotos, { inputMode: 'numeric' })}
            {campo('e2RecargaMoto', t.eRecargaMoto, { inputMode: 'decimal' })}
          </div>
          <div className="fila-campos">
            {campo('e2Autos', t.eAutos, { inputMode: 'numeric' })}
            {campo('e2RecargaAuto', t.eRecargaAuto, { inputMode: 'decimal' })}
          </div>
          {prohibidas.length > 0 && (
            <p className="error-general" role="alert">
              {t.prohibidas(prohibidas.join(', '))}
            </p>
          )}
          <div className="fila-botones">
            <button type="submit" className="boton" disabled={ocupado || prohibidas.length > 0}>
              {ocupado ? t.creando : editando ? t.guardar : t.crear}
            </button>
            {editando && (
              <button
                type="button"
                className="boton secundario"
                onClick={() => {
                  setEditando(null);
                  void b.limpiar();
                }}
              >
                {t.cancelar}
              </button>
            )}
          </div>
        </form>

        <div className="contratos-vista">
          <h2>{t.vista}</h2>
          <article
            className="contratos-texto"
            lang={abierto && !editando ? abierto.idioma : datos.idioma}
          >
            {bloquesContrato(abierto && !editando ? abierto.texto : vista).map((bl, i) =>
              bl.tipo === 'titulo' ? (
                <h3 key={i}>{bl.texto}</h3>
              ) : bl.tipo === 'clausula' ? (
                <h4 key={i}>{bl.texto}</h4>
              ) : bl.tipo === 'tabla' ? (
                <TablaContrato key={i} filas={bl.filas} />
              ) : (
                <p key={i}>{bl.texto}</p>
              ),
            )}
          </article>
        </div>
      </div>

      {abierto && !editando && (
        <div className="tarjeta-form contratos-detalle" data-testid="contrato-detalle">
          <div className="contratos-detalle-cabecera">
            <h2>{abierto.gerenteNombre}</h2>
            <span className={`contratos-estado contratos-estado-${abierto.estado}`}>
              {new Map(Object.entries(t.estados)).get(abierto.estado)}
            </span>
            {editable(abierto.estado) && !abierto.escaneo && (
              <MenuTresPuntos
                etiqueta={t.masAcciones}
                opciones={[{ texto: t.borrar, peligro: true, alTocar: () => void borrar(abierto) }]}
              />
            )}
          </div>
          <p className="pista">
            {t.creadoEn}: {fecha(abierto.creadoEn)} · {t.vistoEn}: {fecha(abierto.vistoEn)} ·{' '}
            {t.firmadoEn}: {fecha(abierto.firmadoEn)} · {t.contrafirmadoEn}:{' '}
            {fecha(abierto.contrafirmadoEn)}
          </p>
          {!abierto.integro && (
            <p className="error-general" role="alert">
              {t.alterado}
            </p>
          )}
          {!editable(abierto.estado) && <p className="pista">{t.noSeEdita}</p>}
          {abierto.firma && (
            <dl className="contratos-datos">
              <dt>{t.firmaDe}</dt>
              <dd>
                {t.nombre}: {abierto.firma.nombre} · {t.cedula}: {abierto.firma.cedula}
              </dd>
              <dd>
                {t.correo}: {abierto.firma.correo} · {t.celular}: {abierto.firma.celular}
              </dd>
              <dd>
                {t.cuando}: {fecha(abierto.firma.en)} · {t.ip}: {abierto.firma.ip}
              </dd>
              <dd>
                {t.aparato}: {abierto.firma.aparato}
              </dd>
              {abierto.contrafirma && (
                <>
                  <dt>{t.contrafirmaDe}</dt>
                  <dd>
                    {abierto.contrafirma.nombre} · {fecha(abierto.contrafirma.en)}
                  </dd>
                </>
              )}
            </dl>
          )}
          <p className="contratos-huella">
            <span>{t.huella}</span>
            <code>{abierto.huella}</code>
          </p>
          <div className="fila-botones">
            {abierto.estado !== 'contrafirmado' && abierto.estado !== 'alterado' && (
              <button
                type="button"
                className="boton secundario"
                onClick={() => void enlaceNuevo(abierto)}
              >
                {t.nuevoEnlace}
              </button>
            )}
            {editable(abierto.estado) && !abierto.escaneo && (
              <button
                type="button"
                className="boton secundario"
                onClick={() => empezarEdicion(abierto)}
              >
                {t.editar}
              </button>
            )}
            {abierto.estado === 'firmado' && abierto.integro && (
              <button
                type="button"
                className="boton"
                disabled={ocupado}
                onClick={() => void contrafirmar(abierto)}
              >
                {t.contrafirmar}
              </button>
            )}
            {(abierto.estado === 'firmado' || abierto.estado === 'contrafirmado') &&
              abierto.integro && (
                <a
                  className="boton secundario"
                  href={`/datos/admin/contratos/${abierto.id}/pdf`}
                  download
                >
                  {t.pdf}
                </a>
              )}
            <a
              className="boton secundario"
              href={`/datos/admin/contratos/${abierto.id}/pdf-a-mano`}
              download
            >
              {t.aMano}
            </a>
          </div>
          <div className="contratos-escaneo">
            <h3>{t.escaneo}</h3>
            {abierto.escaneo && (
              <a
                className="boton secundario"
                href={`/datos/admin/contratos/${abierto.id}/escaneo`}
                download
              >
                {t.verEscaneo}
              </a>
            )}
            <div className="fila-botones">
              <label className="boton secundario contratos-archivo">
                {t.subirEscaneo}
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  onChange={(e) => {
                    const a = e.target.files?.[0];
                    e.target.value = '';
                    if (a) void subirEscaneo(abierto, a);
                  }}
                />
              </label>
              <BotonCamara
                idioma={idioma}
                alTomar={(a) => void subirEscaneo(abierto, a)}
                alFallar={(m) => setError(m)}
                deshabilitado={ocupado}
              />
            </div>
          </div>
        </div>
      )}

      <h2>{t.lista}</h2>
      {lista === null ? (
        <p className="pista">{t.cargando}</p>
      ) : lista.length === 0 ? (
        <p className="pista">{t.sinContratos}</p>
      ) : (
        <ul className="lista contratos-lista">
          {lista.map((c) => (
            <li key={c.id}>
              <div className="lista-texto">
                <strong>{c.gerenteNombre}</strong>
                <small>
                  {c.zonaNombre ?? c.ciudad} · {fecha(c.creadoEn)}
                </small>
              </div>
              <span
                className={`contratos-estado contratos-estado-${c.integro ? c.estado : 'alterado'}`}
              >
                {new Map(Object.entries(t.estados)).get(c.integro ? c.estado : 'alterado')}
              </span>
              <button type="button" className="boton secundario" onClick={() => void abrir(c.id)}>
                {t.abrir}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
