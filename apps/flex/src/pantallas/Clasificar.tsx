import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import {
  type IdiomaFlex,
  almacenNavegador,
  enIdiomaFlex,
  idiomaBase,
  langHtmlFlex,
  nombreColor,
  useBorrador,
} from '@tumbite/compartido';
import { Enlace } from '../../../panel/src/Enlace';
import { crear, pedir } from '../../../panel/src/panel/api';
import { BASE_FLEX, type Contexto, mensajeDe } from './PanelEmpresa';

/**
 * C-FLEX-CLASIFICAR (30 nov 2026, roadmap punto 3) — todos los países. La pantalla «Clasificar» del
 * almacén: el lote que llegó en el camión se reparte en grupos (corredores) y bolsas (tramos seguidos
 * de una ruta), como el «stow» por ruta de Amazon y la etiqueta PAL de UPS. Sin app nueva: con la
 * cámara del celular o una pistola lectora (USB o Bluetooth, escribe el código y Enter).
 * Cada escaneo dice EN GRANDE y EN VOZ ALTA a qué grupo, bolsa y posición va. Al cerrar la bolsa nace
 * su ruta en orden, lista para asignar.
 */

type PaqueteC = {
  paqueteId: string;
  codigoEtiqueta: string;
  destinatario: string;
  direccion: string;
  posicion: number | null;
  recibido: boolean;
  codigoGrande?: string;
};
type Subgrupo = {
  id: string;
  letra: string;
  codigo: string;
  estado: 'abierto' | 'cerrado';
  rutaId: string | null;
  total: number;
  recibidos: number;
  paquetes: PaqueteC[];
};
type Grupo = {
  id: string;
  numero: number;
  codigo: string;
  nombre: string;
  color: string;
  subgrupos: Subgrupo[];
};
type Clasificacion = {
  lote: { id: string; nombre: string };
  clasificado: boolean;
  config: { radioKm: number; porSubgrupo: number; maxPorGrupo: number } | null;
  grupos: Grupo[];
  fueraDeZona: PaqueteC[];
  sinUbicacion: PaqueteC[];
  retiro: PaqueteC[];
  aparte: PaqueteC[];
};
type Lectura = {
  codigoEtiqueta: string;
  destinatario: string;
  yaRecibido: boolean;
  destino: {
    grupo: number;
    color: string;
    letra: string;
    posicion: number;
    codigoGrande: string;
    bolsaCerrada: boolean;
    faltanEnLaBolsa: number;
  } | null;
  frase: { es: string; en: string };
};
type Lote = { id: string; nombre: string; estado: string; paquetes: number };

export const TEXTOS_CLASIFICAR = {
  es: {
    titulo: 'Clasificar',
    intro:
      'Reparte el lote que llegó en el camión en grupos y bolsas. Escanea cada paquete: la pantalla te dice en grande a qué bolsa va. Al cerrar una bolsa nace su ruta en orden.',
    elegir: 'Elige el lote',
    sinLotes: 'Todavía no tienes lotes. Créalos en «Nueva ruta» con los paquetes que llegaron.',
    paquetes: (n: number) => `${n} paquetes`,
    radio: 'Radio desde el centro (km)',
    porBolsa: 'Paradas por bolsa',
    maxGrupo: 'Paquetes como máximo por grupo',
    clasificar: 'Clasificar lote',
    reclasificar: 'Volver a clasificar',
    escanear: 'Escanea o escribe el código del paquete',
    camara: 'Usar la cámara',
    apagarCamara: 'Apagar la cámara',
    sinCamara:
      'Este navegador no deja leer códigos con la cámara. Usa la pistola o escribe el código.',
    voz: 'Decir en voz alta',
    grupo: 'Grupo',
    bolsa: 'Bolsa',
    numero: 'Número',
    yaRecibido: 'Ya estaba recibido',
    bolsaCerrada: 'Esa bolsa ya está cerrada: apártalo.',
    faltan: (n: number) =>
      n === 0 ? 'Bolsa completa: ya puedes cerrarla.' : `Faltan ${n} en esta bolsa.`,
    recibidos: (a: number, b: number) => `${a} de ${b} recibidos`,
    cerrar: 'Cerrar bolsa',
    cerrarSin: 'Cerrar sin los que faltan',
    cerrada: 'Cerrada',
    verRuta: 'Ver la ruta y asignar',
    rutaLista: (n: number) => `Ruta creada con ${n} paradas, en este orden:`,
    imprimir: 'Imprimir etiquetas de clasificación',
    fuera: 'Fuera de zona',
    sinUbicacion: 'Sin ubicación',
    retiro: 'Se retiran en el punto',
    aparte: 'Apartados',
    apartaIntro: 'No van en ninguna bolsa: revísalos a mano.',
    lote: 'Lote',
    mover: 'Mover a bolsa…',
    confirmarRehacer:
      'Al volver a clasificar cambian los códigos: las etiquetas de clasificación ya impresas dejan de valer. ¿Seguir?',
    confirmarSin: (n: number) =>
      `Faltan ${n} paquetes. Quedarán apartados y la ruta llevará solo lo recibido. ¿Cerrar la bolsa?`,
    color: (c: string) => nombreColor(c, 'es'),
  },
  en: {
    titulo: 'Sort',
    intro:
      'Split the lot that came in on the truck into groups and bags. Scan each package: the screen tells you in big letters which bag it goes in. Closing a bag creates its route, in order.',
    elegir: 'Choose the lot',
    sinLotes: 'You don’t have lots yet. Create them in “New route” with the packages that arrived.',
    paquetes: (n: number) => `${n} packages`,
    radio: 'Radius from the hub (km)',
    porBolsa: 'Stops per bag',
    maxGrupo: 'Max packages per group',
    clasificar: 'Sort lot',
    reclasificar: 'Sort again',
    escanear: 'Scan or type the package code',
    camara: 'Use the camera',
    apagarCamara: 'Turn off the camera',
    sinCamara:
      'This browser can’t read codes with the camera. Use the scanner gun or type the code.',
    voz: 'Say it out loud',
    grupo: 'Group',
    bolsa: 'Bag',
    numero: 'Number',
    yaRecibido: 'Already received',
    bolsaCerrada: 'That bag is already closed: set it aside.',
    faltan: (n: number) =>
      n === 0 ? 'Bag complete: you can close it.' : `${n} missing in this bag.`,
    recibidos: (a: number, b: number) => `${a} of ${b} received`,
    cerrar: 'Close bag',
    cerrarSin: 'Close without the missing ones',
    cerrada: 'Closed',
    verRuta: 'See the route and assign',
    rutaLista: (n: number) => `Route created with ${n} stops, in this order:`,
    imprimir: 'Print sort labels',
    fuera: 'Out of zone',
    sinUbicacion: 'No location',
    retiro: 'Pickup at the point',
    aparte: 'Set aside',
    apartaIntro: 'They don’t go in any bag: check them by hand.',
    lote: 'Lot',
    mover: 'Move to bag…',
    confirmarRehacer:
      'Sorting again changes the codes: sort labels you already printed will no longer be valid. Continue?',
    confirmarSin: (n: number) =>
      `${n} packages are missing. They will be set aside and the route will carry only what was received. Close the bag?`,
    color: (c: string) => nombreColor(c, 'en'),
  },
  zh: {
    titulo: '分拣',
    intro:
      '将卡车运到的批次分拣到各个分组和集包袋。逐件扫描包裹，屏幕会以大字显示应放入哪个集包袋。封袋后将按顺序自动生成对应线路。',
    elegir: '选择批次',
    sinLotes: '暂无批次。请在“新建线路”中用已到货的包裹创建批次。',
    paquetes: (n: number) => `${n} 个包裹`,
    radio: '距集散中心半径（公里）',
    porBolsa: '每袋站点数',
    maxGrupo: '每组最多包裹数',
    clasificar: '分拣批次',
    reclasificar: '重新分拣',
    escanear: '扫描或输入包裹单号',
    camara: '使用摄像头',
    apagarCamara: '关闭摄像头',
    sinCamara: '当前浏览器不支持用摄像头识别条码，请使用扫码枪或手动输入单号。',
    voz: '语音播报',
    grupo: '分组',
    bolsa: '集包袋',
    numero: '序号',
    yaRecibido: '此前已接收',
    bolsaCerrada: '该集包袋已封袋，请将包裹单独放置。',
    faltan: (n: number) => (n === 0 ? '集包袋已齐，可以封袋。' : `该集包袋还差 ${n} 件。`),
    recibidos: (a: number, b: number) => `已接收 ${a} / ${b}`,
    cerrar: '封袋',
    cerrarSin: '不等缺件，直接封袋',
    cerrada: '已封袋',
    verRuta: '查看线路并指派',
    rutaLista: (n: number) => `线路已生成，共 ${n} 个站点，顺序如下：`,
    imprimir: '打印分拣标签',
    fuera: '超出服务范围',
    sinUbicacion: '缺少位置',
    retiro: '自提点取件',
    aparte: '单独放置',
    apartaIntro: '以下包裹不进入任何集包袋，请人工核查。',
    lote: '批次',
    mover: '移至集包袋…',
    confirmarRehacer: '重新分拣会更改分拣码，已打印的分拣标签将失效。是否继续？',
    confirmarSin: (n: number) =>
      `还差 ${n} 个包裹。缺件将单独放置，线路只包含已接收的包裹。确定封袋吗？`,
    color: (c: string) => colorEnChino(c),
  },
};

/** C-FLEX-IDIOMA-CHINO: el nombre de cada color de grupo en chino (mismos colores de compartido). */
const COLORES_ZH = new Map<string, string>([
  ['#F20D20', '红色'],
  ['#1565C0', '蓝色'],
  ['#2E7D32', '绿色'],
  ['#EF6C00', '橙色'],
  ['#F9A825', '黄色'],
  ['#101010', '黑色'],
  ['#00838F', '青色'],
  ['#6D4C41', '棕色'],
]);
function colorEnChino(c: string): string {
  return COLORES_ZH.get(c) ?? '';
}

/**
 * Lo que se dice y se muestra al leer un paquete. El servidor trae la frase en español e inglés;
 * en chino se arma aquí con el destino (grupo, color, bolsa y número). Sin destino (fuera de zona,
 * apartado), el servidor solo trae es/en: en chino se dice en inglés.
 */
function fraseDeLectura(r: Lectura, idioma: IdiomaFlex): { texto: string; voz: IdiomaFlex } {
  if (idioma === 'zh' && r.destino) {
    const color = colorEnChino(r.destino.color);
    return {
      texto: `第 ${r.destino.grupo} 组${color ? `，${color}` : ''}。${r.destino.letra} 袋。${r.destino.posicion} 号。`,
      voz: 'zh',
    };
  }
  return { texto: enIdiomaFlex({ ...r.frase, zh: r.frase.en }, idioma), voz: idiomaBase(idioma) };
}

/** Texto blanco o negro según el color del grupo (el amarillo lleva negro). */
const T = TEXTOS_CLASIFICAR;
const textosDe = (i: IdiomaFlex) => enIdiomaFlex(T, i);

const textoSobre = (fondo: string) => (fondo === '#F9A825' ? '#101010' : '#FFFFFF');

function decir(texto: string, idioma: IdiomaFlex) {
  try {
    const s = window.speechSynthesis;
    if (!s) return;
    s.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = enIdiomaFlex({ es: 'es-419', en: 'en-US', zh: 'zh-CN' }, idioma);
    u.rate = 1.05;
    s.speak(u);
  } catch {
    // Sin voz en este navegador: la pantalla igual lo muestra en grande.
  }
}

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

/** Lector con la cámara: el detector del navegador si existe; si no, QR con jsQR. */
function Camara({ alLeer, idioma }: { alLeer: (codigo: string) => void; idioma: IdiomaFlex }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  // Sin cámara en el navegador (o fuera de https): se usa la pistola o se escribe el código.
  const soportada = typeof navigator !== 'undefined' && !!navigator.mediaDevices;
  const ultimo = useRef<{ codigo: string; en: number }>({ codigo: '', en: 0 });
  useEffect(() => {
    let flujo: MediaStream | null = null;
    let vivo = true;
    let marco = 0;
    const lienzo = document.createElement('canvas');
    const Clase = (window as unknown as { BarcodeDetector?: new (o: unknown) => Detector })
      .BarcodeDetector;
    const detector = Clase
      ? new Clase({ formats: ['qr_code', 'code_128', 'code_39', 'ean_13'] })
      : null;
    const leido = (codigo: string) => {
      const ahora = Date.now();
      // El mismo código delante de la cámara no se cuenta dos veces seguidas.
      if (codigo === ultimo.current.codigo && ahora - ultimo.current.en < 2500) return;
      ultimo.current = { codigo, en: ahora };
      alLeer(codigo);
    };
    const mirar = async () => {
      if (!vivo || !video.current) return;
      const v = video.current;
      if (v.readyState >= 2) {
        try {
          if (detector) {
            const r = await detector.detect(v);
            if (r[0]?.rawValue) leido(r[0].rawValue);
          } else {
            lienzo.width = v.videoWidth;
            lienzo.height = v.videoHeight;
            const ctx = lienzo.getContext('2d', { willReadFrequently: true });
            if (ctx && lienzo.width) {
              ctx.drawImage(v, 0, 0);
              const img = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
              const qr = jsQR(img.data, img.width, img.height);
              if (qr?.data) leido(qr.data);
            }
          }
        } catch {
          // Un cuadro que no se pudo leer: se sigue con el siguiente.
        }
      }
      marco = window.setTimeout(() => void mirar(), 250);
    };
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((s) => {
        flujo = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
        void mirar();
      })
      .catch(() => setError(textosDe(idioma).sinCamara));
    return () => {
      vivo = false;
      window.clearTimeout(marco);
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, [alLeer, idioma]);
  return error || !soportada ? (
    <p className="error-general" role="alert">
      {error || textosDe(idioma).sinCamara}
    </p>
  ) : (
    <video
      ref={video}
      muted
      playsInline
      data-testid="clasificar-camara"
      style={{ width: '100%', maxWidth: 420, borderRadius: 12, border: '1px solid #2a2a2a' }}
    />
  );
}

export function Clasificar({ ctx, loteId }: { ctx: Contexto; loteId?: string }) {
  const { empresa, idioma, raiz } = ctx;
  const t = textosDe(idioma);
  const [lotes, setLotes] = useState<Lote[] | null>(null);
  const [c, setC] = useState<Clasificacion | null>(null);
  const [error, setError] = useState('');
  const [codigo, setCodigo] = useState('');
  const [lectura, setLectura] = useState<Lectura | null>(null);
  const [errorLectura, setErrorLectura] = useState('');
  const [camara, setCamara] = useState(false);
  const [voz, setVoz] = useState(true);
  const [ruta, setRuta] = useState<{
    rutaId: string;
    paradas: { orden: number; destinatario: string; direccion: string }[];
  } | null>(null);
  // C-BORRADOR-TODOS: el radio y los tamaños elegidos no se pierden al salir o recargar.
  const b = useBorrador({
    formulario: `flex-clasificar-${loteId ?? 'lotes'}`,
    inicial: { radioKm: '32', porSubgrupo: '20', maxPorGrupo: '100' },
    almacen: almacenNavegador,
  });
  const opciones = b.valores;
  const [ocupado, setOcupado] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const puede = ctx.permisos.includes('lotes.gestionar');

  const cargar = useCallback(() => {
    if (!loteId) {
      pedir<{ lotes: Lote[] }>('GET', `${BASE_FLEX}/empresas/${empresa.id}/lotes`)
        .then((r) => setLotes(r.lotes))
        .catch((x: unknown) => setError(mensajeDe(x)));
      return;
    }
    pedir<Clasificacion>('GET', `${BASE_FLEX}/empresas/${empresa.id}/lotes/${loteId}/clasificacion`)
      .then(setC)
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [empresa.id, loteId]);
  useEffect(cargar, [cargar]);

  async function clasificar() {
    // Rehacer cambia los códigos: las etiquetas de clasificación ya impresas dejan de valer.
    if (c?.clasificado && !window.confirm(t.confirmarRehacer)) return;
    setOcupado(true);
    setError('');
    try {
      const r = await crear<Clasificacion>(
        `${BASE_FLEX}/empresas/${empresa.id}/lotes/${loteId}/clasificar`,
        {
          radioKm: Number(opciones.radioKm) || 32,
          porSubgrupo: Number(opciones.porSubgrupo) || 20,
          maxPorGrupo: Number(opciones.maxPorGrupo) || 100,
        },
      );
      setC(r);
      // Lo usado queda como lo guardado: no es un borrador pendiente.
      b.cargarBase({ ...opciones });
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setOcupado(false);
    }
  }

  const recibir = useCallback(
    async (texto: string) => {
      const limpio = texto.trim();
      if (!limpio || !loteId) return;
      setErrorLectura('');
      try {
        const r = await crear<Lectura>(
          `${BASE_FLEX}/empresas/${empresa.id}/lotes/${loteId}/recibir`,
          { codigo: limpio },
        );
        setLectura(r);
        if (voz) {
          const f = fraseDeLectura(r, idioma);
          decir(f.texto, f.voz);
        }
        cargar();
      } catch (x) {
        const m = mensajeDe(x);
        setLectura(null);
        setErrorLectura(m);
        // El error viene del servidor (en chino llega en inglés): se dice en su idioma.
        if (voz) decir(m, idiomaBase(idioma));
      }
    },
    [empresa.id, loteId, voz, idioma, cargar],
  );

  async function cerrar(s: Subgrupo, sinLosFaltantes = false) {
    if (sinLosFaltantes && !window.confirm(t.confirmarSin(s.total - s.recibidos))) return;
    setError('');
    try {
      const r = await crear<{
        rutaId: string;
        paradas: { orden: number; destinatario: string; direccion: string }[];
      }>(`${BASE_FLEX}/empresas/${empresa.id}/subgrupos/${s.id}/cerrar`, { sinLosFaltantes });
      setRuta(r);
      cargar();
    } catch (x) {
      setError(mensajeDe(x));
    }
  }

  async function mover(p: PaqueteC, subgrupoId: string) {
    if (!subgrupoId) return;
    setError('');
    try {
      setC(
        await crear<Clasificacion>(
          `${BASE_FLEX}/empresas/${empresa.id}/lotes/${loteId}/paquetes/${p.paqueteId}/mover`,
          { subgrupoId },
        ),
      );
    } catch (x) {
      setError(mensajeDe(x));
    }
  }

  async function imprimir() {
    if (!c) return;
    const ventana = window.open('', '_blank');
    if (!ventana) return;
    const filas: string[] = [];
    for (const g of c.grupos)
      for (const s of g.subgrupos)
        for (const p of s.paquetes) {
          const qr = await QRCode.toDataURL(p.codigoEtiqueta, { margin: 1, width: 180 });
          const tinta = textoSobre(g.color);
          filas.push(`<div class="et">
  <div class="cab" style="background:${g.color};color:${tinta}"><span class="grande">${p.codigoGrande ?? ''}</span><span>${t.color(g.color)}</span></div>
  <div class="cuerpo"><div><div class="niv">${t.lote}: <b>${escapar(c.lote.nombre)}</b></div><div class="niv">${t.grupo}: <b>${g.numero}${g.nombre ? ` · ${escapar(g.nombre)}` : ''}</b></div><div class="niv">${t.bolsa}: <b>${s.letra}</b> · ${t.numero}: <b>${p.posicion}</b></div><div class="dest">${escapar(p.destinatario)}</div><div class="dir">${escapar(p.direccion)}</div><div class="cod">${escapar(p.codigoEtiqueta)}</div></div><img src="${qr}" alt=""></div>
</div>`);
        }
    ventana.document.write(
      `<!doctype html><html lang="${langHtmlFlex(idioma)}"><head><meta charset="utf-8"><title>${t.imprimir}</title><style>
body{font-family:Montserrat,Arial,sans-serif;margin:0;color:#101010}
.et{width:4in;height:3in;box-sizing:border-box;border:1px solid #2a2a2a;margin:0 0 .2in;page-break-inside:avoid;break-inside:avoid;display:flex;flex-direction:column}
.cab{display:flex;justify-content:space-between;align-items:center;padding:6px 10px;font-weight:700;font-size:14px}
.grande{font-family:Poppins,Arial,sans-serif;font-size:44px;line-height:1;letter-spacing:1px}
.cuerpo{display:flex;justify-content:space-between;gap:8px;padding:8px 10px;flex:1}
.niv{font-size:13px}.dest{font-size:14px;font-weight:700;margin-top:4px}.dir{font-size:12px}.cod{font-size:11px;color:#666B73;margin-top:4px}
img{width:1.3in;height:1.3in}
@page{size:4in 3in;margin:0}@media print{.et{margin:0;border:0}}
</style></head><body>${filas.join('')}<script>window.onload=function(){window.print()}</scr` +
        `ipt></body></html>`,
    );
    ventana.document.close();
  }

  if (!loteId)
    return (
      <section className="super" aria-labelledby="clasificar-titulo">
        <h2 id="clasificar-titulo">{t.titulo}</h2>
        <p className="pista">{t.intro}</p>
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
        <h3>{t.elegir}</h3>
        {lotes === null ? null : lotes.length === 0 ? (
          <p className="pista">{t.sinLotes}</p>
        ) : (
          <ul className="super-lista" data-testid="clasificar-lotes">
            {lotes.map((l) => (
              <li key={l.id}>
                <Enlace a={`${raiz}/sort/${l.id}`} className="enlace">
                  {l.nombre}
                </Enlace>{' '}
                <span className="pista">{t.paquetes(l.paquetes)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    );

  const apartados: [string, PaqueteC[]][] = c
    ? [
        [t.fuera, c.fueraDeZona],
        [t.sinUbicacion, c.sinUbicacion],
        [t.retiro, c.retiro],
        [t.aparte, c.aparte],
      ]
    : [];
  const hayCerradas = !!c?.grupos.some((g) => g.subgrupos.some((s) => s.estado === 'cerrado'));

  return (
    <section className="super" aria-labelledby="clasificar-titulo">
      <h2 id="clasificar-titulo">
        {t.titulo} · {c?.lote.nombre ?? ''}
      </h2>
      <p className="pista">{t.intro}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}

      {puede && !hayCerradas ? (
        <form
          className="flex-form flex-inline"
          onSubmit={(e) => {
            e.preventDefault();
            void clasificar();
          }}
        >
          <label className="campo">
            {t.radio}
            <input
              inputMode="decimal"
              value={opciones.radioKm}
              onChange={(e) => b.cambiar('radioKm', e.target.value)}
            />
          </label>
          <label className="campo">
            {t.porBolsa}
            <input
              inputMode="numeric"
              value={opciones.porSubgrupo}
              onChange={(e) => b.cambiar('porSubgrupo', e.target.value)}
            />
          </label>
          <label className="campo">
            {t.maxGrupo}
            <input
              inputMode="numeric"
              value={opciones.maxPorGrupo}
              onChange={(e) => b.cambiar('maxPorGrupo', e.target.value)}
            />
          </label>
          <button type="submit" className="boton" disabled={ocupado} data-testid="clasificar-lote">
            {c?.clasificado ? t.reclasificar : t.clasificar}
          </button>
        </form>
      ) : null}

      {c?.clasificado ? (
        <>
          <div className="fila-botones">
            <button type="button" className="boton secundario" onClick={() => setCamara(!camara)}>
              {camara ? t.apagarCamara : t.camara}
            </button>
            <label className="flex-check">
              <input type="checkbox" checked={voz} onChange={(e) => setVoz(e.target.checked)} />{' '}
              {t.voz}
            </label>
            <button type="button" className="boton secundario" onClick={() => void imprimir()}>
              {t.imprimir}
            </button>
          </div>
          {puede ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void recibir(codigo);
                setCodigo('');
                entrada.current?.focus();
              }}
            >
              <label className="campo">
                {t.escanear}
                <input
                  ref={entrada}
                  autoFocus
                  autoComplete="off"
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  data-testid="clasificar-codigo"
                  style={{ fontSize: 22, padding: '12px 14px' }}
                />
              </label>
            </form>
          ) : null}
          {camara ? <Camara alLeer={(x) => void recibir(x)} idioma={idioma} /> : null}

          {errorLectura ? (
            <div
              role="alert"
              data-testid="clasificar-error"
              style={{
                border: '2px solid #F20D20',
                borderRadius: 12,
                padding: 16,
                margin: '12px 0',
                fontSize: 22,
                fontWeight: 700,
                color: '#C20A1A',
              }}
            >
              {errorLectura}
            </div>
          ) : null}
          {lectura ? (
            <div
              aria-live="assertive"
              data-testid="clasificar-destino"
              style={{ margin: '12px 0' }}
            >
              {lectura.destino ? (
                <div
                  style={{
                    background: lectura.destino.color,
                    color: textoSobre(lectura.destino.color),
                    borderRadius: 16,
                    padding: '18px 20px',
                  }}
                >
                  <div
                    style={{
                      fontFamily: 'Poppins, sans-serif',
                      fontSize: 'clamp(56px, 14vw, 120px)',
                      fontWeight: 700,
                      lineHeight: 1,
                    }}
                  >
                    {lectura.destino.codigoGrande}
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 700, marginTop: 8 }}>
                    {t.grupo} {lectura.destino.grupo} ({t.color(lectura.destino.color)}) · {t.bolsa}{' '}
                    {lectura.destino.letra} · {t.numero} {lectura.destino.posicion}
                  </div>
                  <div style={{ fontSize: 16, marginTop: 4 }}>
                    {lectura.destinatario}
                    {lectura.yaRecibido ? ` · ${t.yaRecibido}` : ''}
                  </div>
                  <div style={{ fontSize: 16, marginTop: 4 }}>
                    {lectura.destino.bolsaCerrada
                      ? t.bolsaCerrada
                      : t.faltan(lectura.destino.faltanEnLaBolsa)}
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    border: '2px solid #2a2a2a',
                    borderRadius: 16,
                    padding: 18,
                    fontSize: 26,
                    fontWeight: 700,
                  }}
                >
                  {fraseDeLectura(lectura, idioma).texto}
                  <div style={{ fontSize: 16, fontWeight: 400 }}>{lectura.destinatario}</div>
                </div>
              )}
            </div>
          ) : null}

          {ruta ? (
            <div className="super-tarjeta" data-testid="clasificar-ruta">
              <p>{t.rutaLista(ruta.paradas.length)}</p>
              <ol>
                {ruta.paradas.map((p) => (
                  <li key={p.orden}>
                    {p.destinatario} · <span className="pista">{p.direccion}</span>
                  </li>
                ))}
              </ol>
              <Enlace a={`${raiz}/operativas/${ruta.rutaId}`} className="boton">
                {t.verRuta}
              </Enlace>
            </div>
          ) : null}

          <div className="super-tarjetas" data-testid="clasificar-grupos">
            {c.grupos.map((g) => (
              <div key={g.id} className="super-tarjeta">
                <h3 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span
                    aria-hidden
                    style={{
                      background: g.color,
                      color: textoSobre(g.color),
                      borderRadius: 8,
                      padding: '2px 10px',
                      fontFamily: 'Poppins, sans-serif',
                    }}
                  >
                    {g.codigo}
                  </span>
                  <span style={{ minWidth: 0 }}>
                    {g.nombre || `${t.grupo} ${g.numero}`}
                    <span
                      className="pista"
                      style={{ display: 'block', fontSize: 13, fontWeight: 400 }}
                    >
                      {t.color(g.color)}
                    </span>
                  </span>
                </h3>
                <ul className="super-lista">
                  {g.subgrupos.map((s) => (
                    <li key={s.id}>
                      <b>{s.codigo}</b> · {t.recibidos(s.recibidos, s.total)}
                      <div
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={s.total}
                        aria-valuenow={s.recibidos}
                        style={{
                          height: 6,
                          background: '#E3E3E3',
                          borderRadius: 3,
                          margin: '4px 0',
                        }}
                      >
                        <div
                          style={{
                            width: `${s.total ? (100 * s.recibidos) / s.total : 0}%`,
                            height: '100%',
                            background: '#2E7D32',
                            borderRadius: 3,
                          }}
                        />
                      </div>
                      {s.estado === 'cerrado' && s.rutaId ? (
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-start',
                            gap: 6,
                          }}
                        >
                          <span className="insignia insignia-aprobado">{t.cerrada}</span>
                          <Enlace a={`${raiz}/operativas/${s.rutaId}`} className="enlace">
                            {t.verRuta}
                          </Enlace>
                        </div>
                      ) : puede ? (
                        <div className="fila-botones">
                          <button
                            type="button"
                            className="boton"
                            disabled={s.recibidos < s.total}
                            onClick={() => void cerrar(s)}
                          >
                            {t.cerrar}
                          </button>
                          {s.recibidos > 0 && s.recibidos < s.total ? (
                            <button
                              type="button"
                              className="boton secundario"
                              onClick={() => void cerrar(s, true)}
                            >
                              {t.cerrarSin}
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                      {s.estado !== 'cerrado' && s.recibidos < s.total ? (
                        <p className="pista">{t.faltan(s.total - s.recibidos)}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {apartados.some(([, l]) => l.length) ? (
            <div className="super-tarjeta">
              <p className="pista">{t.apartaIntro}</p>
              {apartados
                .filter(([, l]) => l.length)
                .map(([titulo, l]) => (
                  <div key={titulo}>
                    <h4>
                      {titulo} ({l.length})
                    </h4>
                    <ul className="super-lista">
                      {l.map((p) => (
                        <li key={p.paqueteId}>
                          {p.codigoEtiqueta} · {p.destinatario} ·{' '}
                          <span className="pista">{p.direccion}</span>
                          {puede && titulo !== t.retiro ? (
                            <select
                              aria-label={`${t.mover} ${p.codigoEtiqueta}`}
                              value=""
                              onChange={(e) => void mover(p, e.target.value)}
                              style={{ marginLeft: 8 }}
                            >
                              <option value="">{t.mover}</option>
                              {c?.grupos.flatMap((g) =>
                                g.subgrupos
                                  .filter((b) => b.estado === 'abierto')
                                  .map((b) => (
                                    <option key={b.id} value={b.id}>
                                      {b.codigo}
                                      {g.nombre ? ` · ${g.nombre}` : ''}
                                    </option>
                                  )),
                              )}
                            </select>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function escapar(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
