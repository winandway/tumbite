import { useRef, useState } from 'react';
import {
  ETAPAS_INTERNACIONALES,
  type EtapaInternacional,
  NOMBRES_ETAPAS,
  NOMBRES_ETAPAS_ZH,
  almacenNavegador,
  enIdiomaFlex,
  leerCsv,
  useBorrador,
} from '@tumbite/compartido';
import { api, crear } from '../../../panel/src/panel/api';
import { BotonCamara } from '../../../panel/src/panel/camara';
import { BASE_FLEX, type Contexto, mensajeDe } from './PanelEmpresa';

/**
 * C-FLEX-ETAPAS-INTERNACIONALES (21 dic 2026) — todos los países. La empresa marca las etapas
 * internacionales de sus paquetes («recibido en el país de origen», «en tránsito internacional», «en
 * aduana», «salió de aduana», «llegó al país de destino») para todo un manifiesto o una importación,
 * o con un CSV; y sube la foto del producto. Quien recibe el paquete lo ve en la app Divoox.
 */

export const TEXTOS_ETAPAS = {
  es: {
    titulo: 'Etapas internacionales',
    ayuda:
      'Marca por dónde va la carga. Quien recibe cada paquete lo ve en la app Divoox. Cada etapa se anota una sola vez por paquete.',
    etapa: 'Etapa',
    fecha: 'Fecha (opcional)',
    ciudad: 'Ciudad (opcional)',
    marcar: 'Marcar la etapa a todos los paquetes',
    marcando: 'Marcando…',
    listo: (n: number, ya: number) =>
      `Listo: ${n.toLocaleString('es')} ${n === 1 ? 'paquete marcado' : 'paquetes marcados'}${ya ? `; ${ya.toLocaleString('es')} ya la tenían` : ''}.`,
    csvTitulo: 'Etapas y fotos del producto por CSV',
    csvAyuda:
      'Columnas: codigo (seguimiento, etiqueta o tu referencia), etapa, fecha, ciudad y foto_url (un enlace https a la foto del producto). Etapas: origen_recibido, transito_internacional, aduana_entrada, aduana_liberado y llegada_pais.',
    elegirCsv: 'Elegir el CSV',
    procesando: (a: number, b: number) =>
      `Procesando… ${a.toLocaleString('es')} de ${b.toLocaleString('es')} filas`,
    csvListo: (marcados: number, fotos: number, fallas: number) =>
      `Listo: ${marcados.toLocaleString('es')} etapas marcadas y ${fotos.toLocaleString('es')} ${fotos === 1 ? 'foto guardada' : 'fotos guardadas'}${fallas ? `. ${fallas.toLocaleString('es')} ${fallas === 1 ? 'fila no se pudo' : 'filas no se pudieron'} guardar: revisa el código y la etapa` : ''}.`,
    sinFilas: 'El CSV no tiene filas con código y etapa o foto.',
    foto: 'Foto del producto',
    subirFoto: 'Subir la foto del producto',
    subiendo: 'Subiendo…',
    fotoLista: 'Foto guardada. Quien recibe el paquete la ve en la app Divoox.',
  },
  en: {
    titulo: 'International stages',
    ayuda:
      'Mark where the shipment is. Each package’s recipient sees it in the Divoox app. Each stage is recorded only once per package.',
    etapa: 'Stage',
    fecha: 'Date (optional)',
    ciudad: 'City (optional)',
    marcar: 'Mark the stage on every package',
    marcando: 'Marking…',
    listo: (n: number, ya: number) =>
      `Done: ${n.toLocaleString('en')} ${n === 1 ? 'package marked' : 'packages marked'}${ya ? `; ${ya.toLocaleString('en')} already had it` : ''}.`,
    csvTitulo: 'Stages and product photos by CSV',
    csvAyuda:
      'Columns: codigo (tracking, label or your reference), etapa, fecha, ciudad and foto_url (an https link to the product photo). Stages: origen_recibido, transito_internacional, aduana_entrada, aduana_liberado and llegada_pais.',
    elegirCsv: 'Choose the CSV',
    procesando: (a: number, b: number) =>
      `Processing… ${a.toLocaleString('en')} of ${b.toLocaleString('en')} rows`,
    csvListo: (marcados: number, fotos: number, fallas: number) =>
      `Done: ${marcados.toLocaleString('en')} stages marked and ${fotos.toLocaleString('en')} ${fotos === 1 ? 'photo saved' : 'photos saved'}${fallas ? `. ${fallas.toLocaleString('en')} ${fallas === 1 ? 'row couldn’t' : 'rows couldn’t'} be saved: check the code and the stage` : ''}.`,
    sinFilas: 'The CSV has no rows with a code and a stage or photo.',
    foto: 'Product photo',
    subirFoto: 'Upload the product photo',
    subiendo: 'Uploading…',
    fotoLista: 'Photo saved. The recipient sees it in the Divoox app.',
  },
  zh: {
    titulo: '国际物流节点',
    ayuda:
      '标记货物当前所处的物流节点，每个包裹的收件人都能在 Divoox App 中看到。每个节点在同一包裹上只记录一次。',
    etapa: '物流节点',
    fecha: '日期（选填）',
    ciudad: '城市（选填）',
    marcar: '为全部包裹标记该节点',
    marcando: '标记中…',
    listo: (n: number, ya: number) =>
      `已完成：标记 ${n.toLocaleString('zh-CN')} 个包裹${ya ? `；${ya.toLocaleString('zh-CN')} 个包裹此前已有该节点` : ''}。`,
    csvTitulo: '通过 CSV 批量标记节点和商品照片',
    csvAyuda:
      '列名：codigo（运单号、面单号或您的参考号）、etapa、fecha、ciudad 和 foto_url（商品照片的 https 链接）。节点代码：origen_recibido、transito_internacional、aduana_entrada、aduana_liberado 和 llegada_pais。',
    elegirCsv: '选择 CSV 文件',
    procesando: (a: number, b: number) =>
      `处理中… 第 ${a.toLocaleString('zh-CN')} 行，共 ${b.toLocaleString('zh-CN')} 行`,
    csvListo: (marcados: number, fotos: number, fallas: number) =>
      `已完成：标记 ${marcados.toLocaleString('zh-CN')} 个节点，保存 ${fotos.toLocaleString('zh-CN')} 张照片${fallas ? `。${fallas.toLocaleString('zh-CN')} 行未能保存，请检查运单号和节点代码` : ''}。`,
    sinFilas: '该 CSV 中没有同时包含运单号和节点（或照片）的行。',
    foto: '商品照片',
    subirFoto: '上传商品照片',
    subiendo: '上传中…',
    fotoLista: '照片已保存，收件人可在 Divoox App 中查看。',
  },
};
const T = TEXTOS_ETAPAS;

type Fuente = { importacionId: string } | { manifiestoId: string } | { loteId: string };

/** Marcar una etapa a todo un manifiesto, una importación o un lote. */
export function MarcarEtapa({ ctx, fuente }: { ctx: Contexto; fuente: Fuente }) {
  const t = enIdiomaFlex(T, ctx.idioma);
  const id = Object.values(fuente)[0] as string;
  const b = useBorrador({
    formulario: `flex-etapa-${ctx.empresa.id}-${id}`,
    inicial: { etapa: 'origen_recibido', fecha: '', ciudad: '' },
    almacen: almacenNavegador,
  });
  const [trabajando, setTrabajando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  if (!ctx.permisos.includes('paquetes.eventos')) return null;
  const v = b.valores;
  async function marcar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setAviso('');
    setTrabajando(true);
    try {
      const r = await crear<{ marcados: number; yaEstaban: number }>(
        `${BASE_FLEX}/empresas/${ctx.empresa.id}/etapas`,
        {
          ...fuente,
          etapa: v.etapa,
          ...(v.fecha ? { fecha: v.fecha } : {}),
          ...(v.ciudad.trim() ? { ciudad: v.ciudad.trim() } : {}),
        },
      );
      setAviso(t.listo(r.marcados, r.yaEstaban));
      b.limpiar();
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setTrabajando(false);
    }
  }
  return (
    <form
      onSubmit={marcar}
      noValidate
      className="flex-form"
      data-testid="marcar-etapa"
      aria-label={t.titulo}
    >
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      <div className="flex-inline">
        <div className="campo">
          <label htmlFor={`etapa-${id}`}>{t.etapa}</label>
          <select
            id={`etapa-${id}`}
            value={v.etapa}
            onChange={(e) => b.cambiar('etapa', e.target.value)}
          >
            {Object.entries(
              enIdiomaFlex({ ...NOMBRES_ETAPAS, zh: NOMBRES_ETAPAS_ZH }, ctx.idioma),
            ).map(([k, nombre]) => (
              <option key={k} value={k}>
                {nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor={`etapa-fecha-${id}`}>{t.fecha}</label>
          <input
            id={`etapa-fecha-${id}`}
            type="date"
            value={v.fecha}
            onChange={(e) => b.cambiar('fecha', e.target.value)}
          />
        </div>
        <div className="campo">
          <label htmlFor={`etapa-ciudad-${id}`}>{t.ciudad}</label>
          <input
            id={`etapa-ciudad-${id}`}
            value={v.ciudad}
            maxLength={80}
            onChange={(e) => b.cambiar('ciudad', e.target.value)}
          />
        </div>
      </div>
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
      {aviso && (
        <p className="texto-exito" role="status">
          {aviso}
        </p>
      )}
      <div className="flex-acciones">
        <button type="submit" className="boton" disabled={trabajando}>
          {trabajando ? t.marcando : t.marcar}
        </button>
      </div>
    </form>
  );
}

const ALIAS: Record<string, 'codigo' | 'etapa' | 'fecha' | 'ciudad' | 'foto'> = {
  codigo: 'codigo',
  code: 'codigo',
  tracking: 'codigo',
  seguimiento: 'codigo',
  referencia: 'codigo',
  reference: 'codigo',
  etapa: 'etapa',
  stage: 'etapa',
  fecha: 'fecha',
  date: 'fecha',
  ciudad: 'ciudad',
  city: 'ciudad',
  foto_url: 'foto',
  photo_url: 'foto',
  foto: 'foto',
  photo: 'foto',
};

export type FilaEtapa = {
  codigo: string;
  etapa: EtapaInternacional | null;
  fecha: string;
  ciudad: string;
  foto: string;
};

/** Las filas del CSV de etapas y fotos (la primera fila son los nombres de las columnas). */
export function filasEtapasCsv(texto: string): FilaEtapa[] {
  const [cabeza, ...resto] = leerCsv(texto);
  if (!cabeza) return [];
  const col = cabeza.map((c) => ALIAS[c.trim().toLowerCase()] ?? null);
  const de = (fila: string[], k: string) => (fila[col.indexOf(k as never)] ?? '').trim();
  return resto
    .map((f) => {
      const etapa = de(f, 'etapa').toLowerCase();
      return {
        codigo: de(f, 'codigo'),
        etapa: (ETAPAS_INTERNACIONALES as readonly string[]).includes(etapa)
          ? (etapa as EtapaInternacional)
          : null,
        fecha: de(f, 'fecha'),
        ciudad: de(f, 'ciudad'),
        foto: de(f, 'foto'),
      };
    })
    .filter((f) => f.codigo && (f.etapa || f.foto));
}

/** Etapas y fotos del producto con un CSV (de a 2.000 códigos y de a 20 fotos por llamada). */
export function EtapasPorCsv({ ctx }: { ctx: Contexto }) {
  const t = enIdiomaFlex(T, ctx.idioma);
  const archivo = useRef<HTMLInputElement>(null);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  if (!ctx.permisos.includes('paquetes.eventos')) return null;
  async function procesar(f: File) {
    setError('');
    setAviso('');
    const filas = filasEtapasCsv(await f.text());
    if (!filas.length) {
      setError(t.sinFilas);
      return;
    }
    setTrabajando(true);
    let hechas = 0;
    let marcados = 0;
    let fotos = 0;
    let fallas = 0;
    try {
      const grupos = new Map<string, FilaEtapa[]>();
      for (const x of filas.filter((x) => x.etapa)) {
        const k = `${x.etapa}|${x.fecha}|${x.ciudad}`;
        grupos.set(k, [...(grupos.get(k) ?? []), x]);
      }
      for (const lista of grupos.values()) {
        for (let i = 0; i < lista.length; i += 2000) {
          const trozo = lista.slice(i, i + 2000);
          const p = trozo[0]!;
          try {
            const r = await crear<{ marcados: number; noEncontrados: string[] }>(
              `${BASE_FLEX}/empresas/${ctx.empresa.id}/etapas`,
              {
                etapa: p.etapa,
                codigos: trozo.map((x) => x.codigo),
                ...(p.fecha ? { fecha: p.fecha } : {}),
                ...(p.ciudad ? { ciudad: p.ciudad } : {}),
              },
            );
            marcados += r.marcados;
            fallas += r.noEncontrados.length;
          } catch {
            fallas += trozo.length;
          }
          hechas += trozo.length;
          setAviso(t.procesando(hechas, filas.length));
        }
      }
      const conFoto = filas.filter((x) => x.foto);
      for (let i = 0; i < conFoto.length; i += 20) {
        const trozo = conFoto.slice(i, i + 20);
        try {
          const r = await crear<{ resultados: { ok: boolean }[] }>(
            `${BASE_FLEX}/empresas/${ctx.empresa.id}/fotos-producto/enlaces`,
            { filas: trozo.map((x) => ({ codigo: x.codigo, url: x.foto })) },
          );
          fotos += r.resultados.filter((x) => x.ok).length;
          fallas += r.resultados.filter((x) => !x.ok).length;
        } catch {
          fallas += trozo.length;
        }
      }
      setAviso(t.csvListo(marcados, fotos, fallas));
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setTrabajando(false);
      if (archivo.current) archivo.current.value = '';
    }
  }
  return (
    <section className="flex-form" data-testid="etapas-csv" aria-label={t.csvTitulo}>
      <h2>{t.csvTitulo}</h2>
      <p className="pista">{t.csvAyuda}</p>
      <input
        ref={archivo}
        type="file"
        accept=".csv,text/csv"
        hidden
        aria-label={t.elegirCsv}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void procesar(f);
        }}
      />
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
      {aviso && (
        <p className="texto-exito" role="status">
          {aviso}
        </p>
      )}
      <div className="flex-acciones">
        <button
          type="button"
          className="boton secundario"
          disabled={trabajando}
          onClick={() => archivo.current?.click()}
        >
          {t.elegirCsv}
        </button>
      </div>
    </section>
  );
}

/** La foto del producto de un paquete (la ve quien lo recibe en la app Divoox). */
export function FotoProducto({
  ctx,
  paqueteId,
  alSubir,
}: {
  ctx: Contexto;
  paqueteId: string;
  alSubir?: () => void;
}) {
  const t = enIdiomaFlex(T, ctx.idioma);
  const archivo = useRef<HTMLInputElement>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  if (!ctx.permisos.includes('envios.crear')) return null;
  async function subir(f: File) {
    setError('');
    setAviso('');
    setTrabajando(true);
    try {
      await api.subirArchivo(
        f,
        `${BASE_FLEX}/empresas/${ctx.empresa.id}/paquetes/${paqueteId}/foto-producto`,
        { 'idempotency-key': crypto.randomUUID() },
      );
      setAviso(t.fotoLista);
      alSubir?.();
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setTrabajando(false);
      if (archivo.current) archivo.current.value = '';
    }
  }
  return (
    <div className="flex-form" data-testid="foto-producto">
      <h2>{t.foto}</h2>
      <input
        ref={archivo}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        aria-label={t.subirFoto}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void subir(f);
        }}
      />
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
      {aviso && (
        <p className="texto-exito" role="status">
          {aviso}
        </p>
      )}
      <div className="flex-acciones">
        <button
          type="button"
          className="boton secundario"
          disabled={trabajando}
          onClick={() => archivo.current?.click()}
        >
          {trabajando ? t.subiendo : t.subirFoto}
        </button>
        <BotonCamara
          idioma={ctx.idioma}
          deshabilitado={trabajando}
          alTomar={(f) => void subir(f)}
          alFallar={setError}
        />
      </div>
    </div>
  );
}
