import { useCallback, useEffect, useRef, useState } from 'react';
import { almacenNavegador, enIdiomaFlex, useBorrador } from '@tumbite/compartido';
import { Enlace } from '../../../panel/src/Enlace';
import { ir } from '../../../panel/src/ruta';
import { Campo } from '../../../panel/src/panel/CampoClave';
import { crear, pedir } from '../../../panel/src/panel/api';
import { BASE_FLEX, type Contexto, mensajeDe } from './PanelEmpresa';
import { bajarPdf, logoEtiqueta } from './pdfEtiquetas';
import { AjusteUbicacion, BotonUbicacionLote } from './UbicacionLote';
import { EtapasPorCsv, MarcarEtapa } from './EtapasInternacionales';
import {
  type DatosManifiesto,
  bajarTexto,
  csvManifiesto,
  pdfManifiesto,
  traerPaquetesManifiesto,
} from './pdfManifiesto';

/**
 * C-FLEX-MANIFIESTO y C-FLEX-TRONCAL (21 dic 2026, importadora de China) — todos los países. El manifiesto de
 * carga de la empresa: qué paquetes van en el contenedor (o en el camión entre dos centros), su PDF
 * y su CSV para la empresa de carga, y la recepción en el centro de llegada escaneando cada etiqueta:
 * lo que llegó, lo que falta y lo que sobró.
 */

export const TEXTOS_MANIFIESTOS = {
  es: {
    titulo: 'Manifiestos de carga',
    ayuda:
      'Arma la lista de lo que va en cada envío de carga (de China al centro de Venezuela, o de un centro a otro). Mándale el PDF o el CSV a la empresa de carga y, cuando llegue, recíbelo escaneando cada etiqueta.',
    nuevo: 'Nuevo manifiesto',
    nombre: 'Nombre (por ejemplo, Contenedor 12 de enero)',
    tipo: 'Tipo',
    tipos: { origen: 'Carga que llega al centro', troncal: 'Traslado entre centros' } as Record<
      string,
      string
    >,
    centroOrigen: 'Centro de salida',
    centroDestino: 'Centro de llegada',
    referencia: 'Guía de carga (BL o AWB, opcional)',
    transportista: 'Transportista o empresa de carga (opcional)',
    bultos: 'Bultos o sacos (opcional)',
    crear: 'Crear el manifiesto',
    sinManifiestos: 'Todavía no hay manifiestos.',
    elegir: 'Elige…',
    estados: { abierto: 'Abierto', en_camino: 'En camino', recibido: 'Recibido' } as Record<
      string,
      string
    >,
    conteo: (total: number, recibidos: number, faltan: number, sobrantes: number) =>
      [
        `${total.toLocaleString('es')} ${total === 1 ? 'paquete' : 'paquetes'}`,
        `${recibidos.toLocaleString('es')} ${recibidos === 1 ? 'recibido' : 'recibidos'}`,
        `${faltan.toLocaleString('es')} ${faltan === 1 ? 'falta' : 'faltan'}`,
        `${sobrantes.toLocaleString('es')} ${sobrantes === 1 ? 'sobra' : 'sobran'}`,
      ].join(' · '),
    abrir: (n: string) => `Abrir ${n}`,
    volver: 'Volver a los manifiestos',
    agregar: 'Agregar paquetes',
    deImportacion: 'De una importación',
    bulto: 'Bulto o saco (opcional)',
    agregarImportacion: 'Agregar los paquetes de esa importación',
    porCodigo: 'O escribe o pega los códigos (uno por renglón)',
    agregarCodigos: 'Agregar esos códigos',
    agregados: (n: number) =>
      n === 1 ? 'Se agregó 1 paquete.' : `Se agregaron ${n.toLocaleString('es')} paquetes.`,
    enviar: (n: string) => `Marcar ${n} como enviado`,
    confirmarEnviar: (n: string, total: number) =>
      `¿Marcar ${n} como enviado con ${total} paquetes? Después ya no se le pueden agregar paquetes.`,
    bajarPdf: 'PDF del manifiesto',
    bajarCsv: 'CSV para la empresa de carga',
    etiquetas: 'Etiquetas de este manifiesto (PDF 4×6)',
    preparando: 'Preparando…',
    recibir: 'Recibir en el centro',
    recibirAyuda:
      'Escanea cada etiqueta con la pistola o la cámara (o escribe el código y pulsa Enter).',
    codigo: 'Código de la etiqueta',
    resultado: {
      recibido: 'Recibido',
      ya_recibido: 'Ya estaba recibido',
      sobrante: 'Sobra: es de otro manifiesto',
      desconocido: 'No es de esta empresa',
    } as Record<string, string>,
    faltan: 'Faltan',
    sobrantes: 'Sobraron',
    nadaFalta: 'No falta nada.',
    cerrar: (n: string) => `Cerrar la recepción de ${n}`,
    confirmarCerrar: (n: string, faltan: number) =>
      faltan
        ? `¿Cerrar la recepción de ${n}? Quedan ${faltan} paquetes sin llegar.`
        : `¿Cerrar la recepción de ${n}?`,
    cargando: 'Cargando…',
  },
  en: {
    titulo: 'Cargo manifests',
    ayuda:
      'List what goes in each cargo shipment (from China to your hub, or between two hubs). Send the PDF or CSV to your freight forwarder and, when it arrives, receive it by scanning each label.',
    nuevo: 'New manifest',
    nombre: 'Name (for example, Container January 12)',
    tipo: 'Type',
    tipos: { origen: 'Cargo arriving at a hub', troncal: 'Transfer between hubs' } as Record<
      string,
      string
    >,
    centroOrigen: 'From hub',
    centroDestino: 'To hub',
    referencia: 'Bill of lading or AWB (optional)',
    transportista: 'Carrier or freight forwarder (optional)',
    bultos: 'Bags or pieces (optional)',
    crear: 'Create manifest',
    sinManifiestos: 'No manifests yet.',
    elegir: 'Choose…',
    estados: { abierto: 'Open', en_camino: 'On the way', recibido: 'Received' } as Record<
      string,
      string
    >,
    conteo: (total: number, recibidos: number, faltan: number, sobrantes: number) =>
      [
        `${total.toLocaleString('en')} ${total === 1 ? 'parcel' : 'parcels'}`,
        `${recibidos.toLocaleString('en')} received`,
        `${faltan.toLocaleString('en')} missing`,
        `${sobrantes.toLocaleString('en')} extra`,
      ].join(' · '),
    abrir: (n: string) => `Open ${n}`,
    volver: 'Back to manifests',
    agregar: 'Add parcels',
    deImportacion: 'From an import',
    bulto: 'Bag or piece (optional)',
    agregarImportacion: 'Add that import’s parcels',
    porCodigo: 'Or type or paste the codes (one per line)',
    agregarCodigos: 'Add those codes',
    agregados: (n: number) =>
      n === 1 ? '1 parcel added.' : `${n.toLocaleString('en')} parcels added.`,
    enviar: (n: string) => `Mark ${n} as shipped`,
    confirmarEnviar: (n: string, total: number) =>
      `Mark ${n} as shipped with ${total} parcels? You won’t be able to add parcels afterwards.`,
    bajarPdf: 'Manifest PDF',
    bajarCsv: 'CSV for the freight forwarder',
    etiquetas: 'Labels for this manifest (4×6 PDF)',
    preparando: 'Preparing…',
    recibir: 'Receive at the hub',
    recibirAyuda: 'Scan each label with the scanner or camera (or type the code and press Enter).',
    codigo: 'Label code',
    resultado: {
      recibido: 'Received',
      ya_recibido: 'Already received',
      sobrante: 'Extra: belongs to another manifest',
      desconocido: 'Not from this company',
    } as Record<string, string>,
    faltan: 'Missing',
    sobrantes: 'Extra',
    nadaFalta: 'Nothing is missing.',
    cerrar: (n: string) => `Close receiving for ${n}`,
    confirmarCerrar: (n: string, faltan: number) =>
      faltan
        ? `Close receiving for ${n}? ${faltan} parcels haven’t arrived.`
        : `Close receiving for ${n}?`,
    cargando: 'Loading…',
  },
  zh: {
    titulo: '货运舱单',
    ayuda:
      '为每票货物建立装载清单（从中国发往委内瑞拉的集散中心，或在两个集散中心之间调拨）。将 PDF 或 CSV 发给货代公司；货物到达后，逐件扫描面单完成到货接收。',
    nuevo: '新建舱单',
    nombre: '名称（例如：1 月 12 日 深圳集装箱）',
    tipo: '类型',
    tipos: { origen: '到达集散中心的货物', troncal: '集散中心间调拨' } as Record<string, string>,
    centroOrigen: '始发集散中心',
    centroDestino: '目的集散中心',
    referencia: '提单号（BL 或 AWB，选填）',
    transportista: '承运商或货代公司（选填）',
    bultos: '件数或袋数（选填）',
    crear: '创建舱单',
    sinManifiestos: '暂无舱单。',
    elegir: '请选择…',
    estados: { abierto: '待发运', en_camino: '运输中', recibido: '已到货' } as Record<
      string,
      string
    >,
    conteo: (total: number, recibidos: number, faltan: number, sobrantes: number) =>
      [
        `共 ${total.toLocaleString('zh-CN')} 件`,
        `已收 ${recibidos.toLocaleString('zh-CN')} 件`,
        `缺少 ${faltan.toLocaleString('zh-CN')} 件`,
        `多出 ${sobrantes.toLocaleString('zh-CN')} 件`,
      ].join(' · '),
    abrir: (n: string) => `打开 ${n}`,
    volver: '返回舱单列表',
    agregar: '添加包裹',
    deImportacion: '从导入记录添加',
    bulto: '件号或袋号（选填）',
    agregarImportacion: '添加该导入记录中的包裹',
    porCodigo: '或输入、粘贴运单号（每行一个）',
    agregarCodigos: '添加这些运单号',
    agregados: (n: number) => `已添加 ${n.toLocaleString('zh-CN')} 个包裹。`,
    enviar: (n: string) => `将 ${n} 标记为已发运`,
    confirmarEnviar: (n: string, total: number) =>
      `确定将 ${n}（共 ${total} 个包裹）标记为已发运吗？发运后将无法再添加包裹。`,
    bajarPdf: '舱单 PDF',
    bajarCsv: '供货代使用的 CSV',
    etiquetas: '本舱单的面单（4×6 PDF）',
    preparando: '准备中…',
    recibir: '集散中心到货接收',
    recibirAyuda: '用扫码枪或摄像头逐件扫描面单（也可输入单号后按回车）。',
    codigo: '面单号',
    resultado: {
      recibido: '已接收',
      ya_recibido: '此前已接收',
      sobrante: '多出：属于其他舱单',
      desconocido: '不属于本公司',
    } as Record<string, string>,
    faltan: '缺少',
    sobrantes: '多出',
    nadaFalta: '货物齐全，无缺件。',
    cerrar: (n: string) => `结束 ${n} 的到货接收`,
    confirmarCerrar: (n: string, faltan: number) =>
      faltan
        ? `确定结束 ${n} 的到货接收吗？仍有 ${faltan} 个包裹未到。`
        : `确定结束 ${n} 的到货接收吗？`,
    cargando: '加载中…',
  },
};
const T = TEXTOS_MANIFIESTOS;

type Manifiesto = DatosManifiesto & {
  centroOrigenId: string | null;
  centroDestinoId: string;
  recibidos: number;
  faltan: number;
  sobrantes: number;
};
type Centro = { id: string; nombre: string; estado: string };
type Importacion = { id: string; nombreArchivo: string; procesadas: number; creadoEn?: string };

function Error_({ error }: { error: string }) {
  return error ? (
    <p className="error-general" role="alert">
      {error}
    </p>
  ) : null;
}

export function Manifiestos({ ctx }: { ctx: Contexto }) {
  const t = enIdiomaFlex(T, ctx.idioma);
  const { empresa, raiz } = ctx;
  const [lista, setLista] = useState<Manifiesto[] | null>(null);
  const [centros, setCentros] = useState<Centro[]>([]);
  const [error, setError] = useState('');
  // C-BORRADOR-TODOS: lo escrito del manifiesto nuevo no se pierde al salir o recargar.
  const b = useBorrador({
    formulario: `flex-manifiesto-nuevo-${empresa.id}`,
    inicial: {
      nombre: '',
      tipo: 'origen',
      centroOrigenId: '',
      centroDestinoId: '',
      referenciaCarga: '',
      transportista: '',
      bultos: '',
    },
    almacen: almacenNavegador,
  });
  const f = b.valores;
  const setF = b.setValores;
  const [trabajando, setTrabajando] = useState(false);
  const cargar = useCallback(() => {
    pedir<{ manifiestos: Manifiesto[] }>('GET', `${BASE_FLEX}/empresas/${empresa.id}/manifiestos`)
      .then((r) => setLista(r.manifiestos))
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [empresa.id]);
  useEffect(cargar, [cargar]);
  useEffect(() => {
    pedir<{ centros: Centro[] }>('GET', `${BASE_FLEX}/empresas/${empresa.id}/centros`)
      .then((r) => setCentros(r.centros.filter((c) => c.estado === 'activo')))
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [empresa.id]);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setTrabajando(true);
    try {
      const r = await crear<{ manifiesto: Manifiesto }>(
        `${BASE_FLEX}/empresas/${empresa.id}/manifiestos`,
        {
          nombre: f.nombre.trim(),
          tipo: f.tipo,
          centroOrigenId: f.tipo === 'troncal' ? f.centroOrigenId || null : null,
          centroDestinoId: f.centroDestinoId,
          referenciaCarga: f.referenciaCarga.trim(),
          transportista: f.transportista.trim(),
          bultos: Number(f.bultos) || 0,
        },
      );
      b.limpiar();
      ir(`${raiz}/manifests/${r.manifiesto.id}`);
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setTrabajando(false);
    }
  }
  return (
    <section className="super flex-panel" data-testid="manifiestos">
      <h1>{t.titulo}</h1>
      <p className="pista">{t.ayuda}</p>
      <AjusteUbicacion ctx={ctx} />
      <EtapasPorCsv ctx={ctx} />
      <Error_ error={error} />
      {lista === null ? (
        <p>{t.cargando}</p>
      ) : lista.length === 0 ? (
        <p className="pista">{t.sinManifiestos}</p>
      ) : (
        <ul className="super-lista">
          {lista.map((m) => (
            <li key={m.id}>
              <Enlace a={`${raiz}/manifests/${m.id}`}>
                <strong>{m.nombre}</strong>
              </Enlace>{' '}
              · {t.tipos[m.tipo]} · {t.estados[m.estado] ?? m.estado} ·{' '}
              {t.conteo(m.total, m.recibidos, m.faltan, m.sobrantes)}
            </li>
          ))}
        </ul>
      )}
      <h2>{t.nuevo}</h2>
      <form className="flex-form" noValidate onSubmit={guardar} data-testid="nuevo-manifiesto">
        <Campo etiqueta={t.nombre} valor={f.nombre} cambiar={(x) => setF({ ...f, nombre: x })} />
        <div className="campo">
          <label htmlFor="man-tipo">{t.tipo}</label>
          <select
            id="man-tipo"
            value={f.tipo}
            onChange={(e) => setF({ ...f, tipo: e.target.value })}
          >
            <option value="origen">{t.tipos.origen}</option>
            <option value="troncal">{t.tipos.troncal}</option>
          </select>
        </div>
        {f.tipo === 'troncal' && (
          <div className="campo">
            <label htmlFor="man-origen">{t.centroOrigen}</label>
            <select
              id="man-origen"
              value={f.centroOrigenId}
              onChange={(e) => setF({ ...f, centroOrigenId: e.target.value })}
            >
              <option value="">{t.elegir}</option>
              {centros.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="campo">
          <label htmlFor="man-destino">{t.centroDestino}</label>
          <select
            id="man-destino"
            value={f.centroDestinoId}
            onChange={(e) => setF({ ...f, centroDestinoId: e.target.value })}
          >
            <option value="">{t.elegir}</option>
            {centros.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </div>
        <Campo
          etiqueta={t.referencia}
          valor={f.referenciaCarga}
          cambiar={(x) => setF({ ...f, referenciaCarga: x })}
        />
        <Campo
          etiqueta={t.transportista}
          valor={f.transportista}
          cambiar={(x) => setF({ ...f, transportista: x })}
        />
        <Campo
          etiqueta={t.bultos}
          tipo="number"
          modoTeclado="numeric"
          valor={f.bultos}
          cambiar={(x) => setF({ ...f, bultos: x.replace(/\D/g, '') })}
        />
        <button type="submit" className="boton" disabled={trabajando}>
          {t.crear}
        </button>
      </form>
    </section>
  );
}

type Ficha = {
  manifiesto: Manifiesto;
  faltan: {
    codigoSeguimiento: string;
    codigoEtiqueta: string;
    bulto: string | null;
    destinatario: string;
    referenciaExterna: string | null;
  }[];
  sobrantes: { codigo: string; paqueteId: string | null; escaneadoEn: string }[];
};
type Escaneo = {
  resultado: 'recibido' | 'ya_recibido' | 'sobrante' | 'desconocido';
  codigo: string;
  paquete: { codigoSeguimiento: string; destinatario: string; bulto?: string } | null;
  total: number;
  recibidos: number;
  faltan: number;
  sobrantes: number;
};

export function DetalleManifiesto({ ctx, id }: { ctx: Contexto; id: string }) {
  const t = enIdiomaFlex(T, ctx.idioma);
  const { empresa, raiz } = ctx;
  const ruta = `${BASE_FLEX}/empresas/${empresa.id}/manifiestos/${id}`;
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [importaciones, setImportaciones] = useState<Importacion[]>([]);
  const [importacionId, setImportacionId] = useState('');
  const [bulto, setBulto] = useState('');
  const [codigos, setCodigos] = useState('');
  const [codigo, setCodigo] = useState('');
  const [ultimo, setUltimo] = useState<Escaneo | null>(null);
  const [ocupado, setOcupado] = useState('');
  const casilla = useRef<HTMLInputElement | null>(null);
  const cargar = useCallback(() => {
    pedir<Ficha>('GET', ruta)
      .then(setFicha)
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [ruta]);
  useEffect(cargar, [cargar]);
  useEffect(() => {
    pedir<{ importaciones: Importacion[] }>(
      'GET',
      `${BASE_FLEX}/empresas/${empresa.id}/importaciones`,
    )
      .then((r) => setImportaciones(r.importaciones.filter((i) => i.procesadas > 0)))
      .catch(() => setImportaciones([]));
  }, [empresa.id]);
  async function hacer(nombre: string, accion: () => Promise<void>) {
    setError('');
    setAviso('');
    setOcupado(nombre);
    try {
      await accion();
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setOcupado('');
    }
  }
  if (!ficha)
    return (
      <section className="super flex-panel">
        <Error_ error={error} />
        {!error && <p>{t.cargando}</p>}
      </section>
    );
  const m = ficha.manifiesto;
  const agregar = (cuerpo: Record<string, unknown>) =>
    hacer('agregar', async () => {
      const r = await crear<{ agregados: number }>(`${ruta}/paquetes`, cuerpo);
      setAviso(t.agregados(r.agregados));
      setCodigos('');
      cargar();
    });
  const escanear = (e: React.FormEvent) => {
    e.preventDefault();
    const valor = codigo.trim();
    if (!valor) return;
    setCodigo('');
    void hacer('recibir', async () => {
      const r = await crear<Escaneo>(`${ruta}/recibir`, { codigo: valor });
      setUltimo(r);
      // El paquete que llegó sale de «Faltan» al instante, sin volver a pedir la ficha (5.000
      // escaneos no son 5.000 lecturas). Un sobrante sí recarga: es raro y trae datos del servidor.
      const llego = (p: Ficha['faltan'][number]) =>
        p.codigoEtiqueta === r.codigo ||
        (r.paquete !== null && p.codigoSeguimiento === r.paquete.codigoSeguimiento);
      if (r.resultado === 'sobrante') cargar();
      setFicha((x) =>
        x
          ? {
              ...x,
              faltan:
                r.resultado === 'recibido' || r.resultado === 'ya_recibido'
                  ? x.faltan.filter((p) => !llego(p))
                  : x.faltan,
              manifiesto: {
                ...x.manifiesto,
                total: r.total,
                recibidos: r.recibidos,
                faltan: r.faltan,
                sobrantes: r.sobrantes,
              },
            }
          : x,
      );
      casilla.current?.focus();
    });
  };
  const nombreArchivo = (ext: string) =>
    `divoox-manifiesto-${m.nombre.replace(/[^\w-]+/g, '-').slice(0, 40)}.${ext}`;
  return (
    <section className="super flex-panel" data-testid="detalle-manifiesto">
      <p>
        <Enlace a={`${raiz}/manifests`}>{t.volver}</Enlace>
      </p>
      <h1>{m.nombre}</h1>
      <p>
        {t.tipos[m.tipo]} · {t.estados[m.estado] ?? m.estado}
        {m.centroOrigen ? ` · ${m.centroOrigen} → ${m.centroDestino ?? ''}` : ''}
        {!m.centroOrigen && m.centroDestino ? ` · ${m.centroDestino}` : ''}
        {m.referenciaCarga ? ` · ${m.referenciaCarga}` : ''}
        {m.transportista ? ` · ${m.transportista}` : ''}
      </p>
      <p data-testid="conteo-manifiesto">
        <strong>{t.conteo(m.total, m.recibidos, m.faltan, m.sobrantes)}</strong>
      </p>
      {aviso && (
        <p className="texto-exito" role="status">
          {aviso}
        </p>
      )}
      <Error_ error={error} />
      <div className="flex-encabezado-botones">
        <button
          type="button"
          className="boton secundario"
          disabled={!m.total || Boolean(ocupado)}
          onClick={() =>
            void hacer('pdf', async () => {
              const paquetes = await traerPaquetesManifiesto(BASE_FLEX, empresa.id, m.id);
              // C-FLEX-IDIOMA-CHINO: en chino, cada título suma el chino como tercer idioma.
              const bytes = await pdfManifiesto(
                m,
                empresa.nombre,
                paquetes,
                await logoEtiqueta(),
                undefined,
                ctx.idioma,
              );
              bajarPdf(bytes, nombreArchivo('pdf'));
            })
          }
        >
          {ocupado === 'pdf' ? t.preparando : t.bajarPdf}
        </button>
        <button
          type="button"
          className="boton secundario"
          disabled={!m.total || Boolean(ocupado)}
          onClick={() =>
            void hacer('csv', async () => {
              const paquetes = await traerPaquetesManifiesto(BASE_FLEX, empresa.id, m.id);
              bajarTexto(
                csvManifiesto(paquetes, ctx.idioma),
                nombreArchivo('csv'),
                'text/csv;charset=utf-8',
              );
            })
          }
        >
          {ocupado === 'csv' ? t.preparando : t.bajarCsv}
        </button>
        {m.total > 0 && (
          <Enlace a={`${raiz}/labels?manifiesto=${m.id}`} className="boton secundario">
            {t.etiquetas}
          </Enlace>
        )}
      </div>

      {m.total > 0 && m.estado !== 'recibido' && (
        <BotonUbicacionLote ctx={ctx} fuente={{ manifiestoId: m.id }} />
      )}
      {m.total > 0 && <MarcarEtapa ctx={ctx} fuente={{ manifiestoId: m.id }} />}

      {m.estado === 'abierto' && (
        <>
          <h2>{t.agregar}</h2>
          <div className="flex-form">
            <div className="campo">
              <label htmlFor="man-importacion">{t.deImportacion}</label>
              <select
                id="man-importacion"
                value={importacionId}
                onChange={(e) => setImportacionId(e.target.value)}
              >
                <option value="">{t.elegir}</option>
                {importaciones.map((i) => (
                  <option key={i.id} value={i.id}>
                    {(i.nombreArchivo || 'CSV') + ` · ${i.procesadas}`}
                  </option>
                ))}
              </select>
            </div>
            <Campo etiqueta={t.bulto} valor={bulto} cambiar={setBulto} />
            <button
              type="button"
              className="boton"
              disabled={!importacionId || Boolean(ocupado)}
              onClick={() => void agregar({ importacionId, bulto: bulto.trim() })}
            >
              {t.agregarImportacion}
            </button>
            <div className="campo" style={{ marginTop: 24 }}>
              <label htmlFor="man-codigos">{t.porCodigo}</label>
              <textarea
                id="man-codigos"
                rows={4}
                value={codigos}
                onChange={(e) => setCodigos(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="boton secundario"
              disabled={!codigos.trim() || Boolean(ocupado)}
              onClick={() =>
                void agregar({
                  codigos: codigos
                    .split(/[\s,;]+/)
                    .map((x) => x.trim())
                    .filter(Boolean)
                    .slice(0, 2000),
                  bulto: bulto.trim(),
                })
              }
            >
              {t.agregarCodigos}
            </button>
          </div>
          <p>
            <button
              type="button"
              className="boton"
              disabled={!m.total || Boolean(ocupado)}
              onClick={() => {
                if (!window.confirm(t.confirmarEnviar(m.nombre, m.total))) return;
                void hacer('enviar', async () => {
                  await crear(`${ruta}/enviar`, {});
                  cargar();
                });
              }}
            >
              {t.enviar(m.nombre)}
            </button>
          </p>
        </>
      )}

      {m.estado === 'en_camino' && (
        <>
          <h2>{t.recibir}</h2>
          <p className="pista">{t.recibirAyuda}</p>
          <form className="flex-form" onSubmit={escanear} data-testid="recibir-manifiesto">
            <div className="campo">
              <label htmlFor="man-escaneo">{t.codigo}</label>
              <input
                id="man-escaneo"
                ref={casilla}
                autoFocus
                autoComplete="off"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
              />
            </div>
          </form>
          {ultimo && (
            <p
              role="status"
              data-testid="ultimo-escaneo"
              className={
                ultimo.resultado === 'recibido'
                  ? 'texto-exito'
                  : ultimo.resultado === 'ya_recibido'
                    ? 'pista'
                    : 'error-general'
              }
            >
              <strong>{t.resultado[ultimo.resultado]}</strong> · {ultimo.codigo}
              {ultimo.paquete
                ? ` · ${ultimo.paquete.codigoSeguimiento} · ${ultimo.paquete.destinatario}`
                : ''}
              {ultimo.paquete?.bulto ? ` · ${ultimo.paquete.bulto}` : ''}
            </p>
          )}
          <p>
            <button
              type="button"
              className="boton secundario"
              disabled={Boolean(ocupado)}
              onClick={() => {
                if (!window.confirm(t.confirmarCerrar(m.nombre, m.faltan))) return;
                void hacer('cerrar', async () => {
                  await crear(`${ruta}/cerrar`, {});
                  cargar();
                });
              }}
            >
              {t.cerrar(m.nombre)}
            </button>
          </p>
        </>
      )}

      {m.estado !== 'abierto' && (
        <>
          <h2>{t.faltan}</h2>
          {ficha.faltan.length === 0 ? (
            <p className="pista">{t.nadaFalta}</p>
          ) : (
            <ul className="super-lista" data-testid="faltan">
              {ficha.faltan.map((p) => (
                <li key={p.codigoEtiqueta}>
                  <code>{p.codigoSeguimiento}</code> · {p.referenciaExterna ?? '—'} ·{' '}
                  {p.destinatario}
                  {p.bulto ? ` · ${p.bulto}` : ''}
                </li>
              ))}
            </ul>
          )}
          {ficha.sobrantes.length > 0 && (
            <>
              <h2>{t.sobrantes}</h2>
              <ul className="super-lista" data-testid="sobrantes">
                {ficha.sobrantes.map((s) => (
                  <li key={s.codigo}>
                    <code>{s.codigo}</code>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
