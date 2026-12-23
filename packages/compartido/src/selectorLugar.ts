import { useMemo, useState } from 'react';
import {
  aLugarCuenta,
  buscarLugares,
  buscarMunicipios,
  municipiosDelEstado,
  useLugaresCatalogo,
  type CatalogoLugares,
  type LugarCatalogo,
  type ResultadoLugar,
} from './catalogoLugares';
import {
  estadosDelPais,
  PAISES_CON_CATALOGO,
  sinAcentos,
  type EstadoDelPais,
  type LugarCuenta,
  type PaisConCatalogo,
} from './lugarCuenta';
import type { IdiomaFlex } from './idiomasFlex';

/**
 * C-REGISTRO-TODO-EL-PAIS (25 nov 2026) — Venezuela y Estados Unidos.
 *
 * La lógica ÚNICA del selector «Dónde vives» (País → Estado → Ciudad, con buscador directo arriba).
 * La usan las dos piezas que se ven: `SelectorLugar` de las apps (packages/movil) y el de la web
 * (apps/panel). Nada de esto lee las zonas abiertas: es el catálogo completo del país
 * (C-SIN-LISTA-DE-CIUDADES). La persona nunca se queda sin poder seguir: si no encuentra su pueblo,
 * elige su municipio (o condado) y queda en su ciudad principal.
 */

export type PasoSelectorLugar = 'pais' | 'estado' | 'ciudad' | 'municipio';

const ES = {
  etiqueta: 'Dónde vives',
  ayuda: 'La ciudad o el pueblo donde vives.',
  elegir: 'Elige tu ciudad',
  cambiar: 'Cambiar',
  usarUbicacion: 'Usar mi ubicación',
  buscandoUbicacion: 'Buscando tu ciudad…',
  sinUbicacion: 'No pudimos encontrar tu ciudad con tu ubicación. Elige tu ciudad aquí abajo.',
  tituloPais: 'Elige tu país',
  // C-REGISTRO-OTRO-PAIS: quien vive fuera de los países del catálogo se registra igual.
  otroPais: 'Otro país',
  otroPaisAyuda: 'Te ubicamos en tu ciudad con tu ubicación.',
  tituloEstado: 'Elige tu estado',
  tituloCiudad: 'Elige tu ciudad o pueblo',
  tituloMunicipioVE: 'Elige tu municipio',
  tituloMunicipioUS: 'Elige tu condado',
  buscarTodo: 'Escribe tu ciudad',
  buscarEn: (estado: string) => `Busca en ${estado}`,
  buscarMunicipio: 'Busca tu municipio',
  buscarCondado: 'Busca tu condado',
  oEligeEstado: 'O elige tu estado',
  masPobladas: 'Ciudades más grandes',
  noEncuentroVE: '¿No encuentras tu pueblo? Elige tu municipio',
  noEncuentroUS: '¿No encuentras tu pueblo? Elige tu condado',
  quedarasEn: (ciudad: string) => `Quedarás en ${ciudad}, la ciudad principal.`,
  sinResultados: (q: string) =>
    `No encontramos «${q}». Revisa cómo se escribe o elige tu estado y búscalo ahí.`,
  sinResultadosEstado: (q: string) =>
    `No encontramos «${q}» en este estado. Revisa cómo se escribe o elige tu municipio abajo.`,
  cargando: 'Cargando…',
  fallo: 'No pudimos cargar la lista. Revisa tu conexión.',
  reintentar: 'Reintentar',
  volver: 'Volver',
  cerrar: 'Cerrar',
  municipio: 'Municipio',
  condado: 'Condado',
  faltaLugar: 'Elige dónde vives.',
  credito: 'Lugares: GeoNames (CC BY 4.0)',
  // Después de crear la cuenta (C-REGISTRO-TODO-EL-PAIS, punto 5).
  /** C-GERENTE-SOLO-EN-LA-PAGINA: el mensaje amable, con su ciudad; nunca «no hay servicio». */
  primeros: (ciudad: string) => `Eres de los primeros en ${ciudad}.`,
  enEsperaConductor:
    'Tu cuenta quedó creada. En tu ciudad todavía no hay viajes; te avisamos apenas abramos.',
  enEsperaCliente: 'Tu cuenta quedó creada. Te avisamos apenas lleguemos.',
  sigueSubiendo: 'Mientras tanto, puedes subir tus fotos y tus papeles.',
  preguntaTitulo: '¿Dónde vives?',
  preguntaAyuda: 'Elige tu ciudad para terminar tu cuenta. No pierdes nada de lo que ya subiste.',
  ahoraNo: 'Ahora no',
  entendido: 'Entendido',
  guardando: 'Guardando…',
  noSeGuardo: 'No se pudo guardar. Revisa tu conexión e intenta de nuevo.',
  tuCiudad: 'Tu ciudad',
};

const EN: typeof ES = {
  etiqueta: 'Where you live',
  ayuda: 'The city or town where you live.',
  elegir: 'Choose your city',
  cambiar: 'Change',
  usarUbicacion: 'Use my location',
  buscandoUbicacion: 'Finding your city…',
  sinUbicacion: 'We couldn’t find your city from your location. Choose your city below.',
  tituloPais: 'Choose your country',
  otroPais: 'Another country',
  otroPaisAyuda: 'We’ll place you in your city using your location.',
  tituloEstado: 'Choose your state',
  tituloCiudad: 'Choose your city or town',
  tituloMunicipioVE: 'Choose your municipality',
  tituloMunicipioUS: 'Choose your county',
  buscarTodo: 'Type your city',
  buscarEn: (estado: string) => `Search in ${estado}`,
  buscarMunicipio: 'Search your municipality',
  buscarCondado: 'Search your county',
  oEligeEstado: 'Or choose your state',
  masPobladas: 'Largest cities',
  noEncuentroVE: 'Can’t find your town? Choose your municipality',
  noEncuentroUS: 'Can’t find your town? Choose your county',
  quedarasEn: (ciudad: string) => `You’ll be set to ${ciudad}, its main city.`,
  sinResultados: (q: string) =>
    `We couldn’t find “${q}.” Check the spelling or choose your state and search there.`,
  sinResultadosEstado: (q: string) =>
    `We couldn’t find “${q}” in this state. Check the spelling or choose your county below.`,
  cargando: 'Loading…',
  fallo: 'We couldn’t load the list. Check your connection.',
  reintentar: 'Try again',
  volver: 'Back',
  cerrar: 'Close',
  municipio: 'Municipality',
  condado: 'County',
  faltaLugar: 'Choose where you live.',
  credito: 'Places: GeoNames (CC BY 4.0)',
  primeros: (ciudad: string) => `You’re one of the first in ${ciudad}.`,
  enEsperaConductor:
    'Your account was created. There are no trips in your city yet; we’ll let you know as soon as we open.',
  enEsperaCliente: 'Your account was created. We’ll let you know as soon as we arrive.',
  sigueSubiendo: 'In the meantime, you can upload your photos and documents.',
  preguntaTitulo: 'Where do you live?',
  preguntaAyuda: 'Choose your city to finish your account. Nothing you already uploaded is lost.',
  ahoraNo: 'Not now',
  entendido: 'Got it',
  guardando: 'Saving…',
  noSeGuardo: 'It couldn’t be saved. Check your connection and try again.',
  tuCiudad: 'Your city',
};

/** C-FLEX-IDIOMA-CHINO: el chino, para el acceso del panel de empresas de Divoox Flex. */
const ZH: typeof ES = {
  etiqueta: '所在城市',
  ayuda: '您所在的城市或城镇。',
  elegir: '选择城市',
  cambiar: '更改',
  usarUbicacion: '使用我的位置',
  buscandoUbicacion: '正在定位您的城市…',
  sinUbicacion: '无法根据您的位置找到所在城市，请在下方选择。',
  tituloPais: '选择国家/地区',
  otroPais: '其他国家/地区',
  otroPaisAyuda: '我们将根据您的位置确定所在城市。',
  tituloEstado: '选择州/省',
  tituloCiudad: '选择城市或城镇',
  tituloMunicipioVE: '选择市镇',
  tituloMunicipioUS: '选择县',
  buscarTodo: '输入城市名称',
  buscarEn: (estado: string) => `在 ${estado} 中搜索`,
  buscarMunicipio: '搜索市镇',
  buscarCondado: '搜索县',
  oEligeEstado: '或选择州/省',
  masPobladas: '主要城市',
  noEncuentroVE: '找不到您的城镇？请选择所在市镇',
  noEncuentroUS: '找不到您的城镇？请选择所在县',
  quedarasEn: (ciudad: string) => `将为您设置为主要城市 ${ciudad}。`,
  sinResultados: (q: string) => `未找到“${q}”。请检查拼写，或先选择州/省再搜索。`,
  sinResultadosEstado: (q: string) =>
    `该州/省内未找到“${q}”。请检查拼写，或在下方选择所在县/市镇。`,
  cargando: '加载中…',
  fallo: '列表加载失败，请检查网络连接。',
  reintentar: '重试',
  volver: '返回',
  cerrar: '关闭',
  municipio: '市镇',
  condado: '县',
  faltaLugar: '请选择您所在的城市。',
  credito: '地点数据：GeoNames（CC BY 4.0）',
  primeros: (ciudad: string) => `您是${ciudad}的首批用户之一。`,
  enEsperaConductor: '您的账户已创建。您所在的城市暂未开通行程服务，开通后我们会第一时间通知您。',
  enEsperaCliente: '您的账户已创建。我们一到您的城市就会通知您。',
  sigueSubiendo: '在此期间，您可以先上传照片和证件。',
  preguntaTitulo: '您在哪个城市？',
  preguntaAyuda: '选择所在城市即可完成账户设置，已上传的内容不会丢失。',
  ahoraNo: '暂不',
  entendido: '知道了',
  guardando: '保存中…',
  noSeGuardo: '保存失败，请检查网络连接后重试。',
  tuCiudad: '您的城市',
};

export const textosSelectorLugar = (idioma: IdiomaFlex) =>
  idioma === 'zh' ? ZH : idioma === 'en' ? EN : ES;

/** «Michigan (MI)» en EE. UU.; «Zulia» en Venezuela. */
export function estadoEscrito(pais: PaisConCatalogo, e: EstadoDelPais): string {
  return pais === 'US' ? `${e.nombre} (${e.codigo})` : e.nombre;
}

/** Los países que se pueden elegir, con el sugerido primero. */
export function paisesParaElegir(sugerido?: string | null): PaisConCatalogo[] {
  const s = String(sugerido ?? '').toUpperCase();
  return [...PAISES_CON_CATALOGO].sort((a, b) => Number(b === s) - Number(a === s));
}

/** Los estados que coinciden con lo escrito (por nombre o por código). */
export function buscarEstados(pais: PaisConCatalogo, consulta: string): readonly EstadoDelPais[] {
  const q = sinAcentos(consulta);
  const todos = estadosDelPais(pais);
  if (!q) return todos;
  return todos.filter((e) => {
    const n = sinAcentos(e.nombre);
    return n.startsWith(q) || n.includes(` ${q}`) || e.codigo.toLowerCase() === q;
  });
}

/**
 * C-LUGARES-ALIAS (27 nov 2026): los estados bajo «O elige tu estado». Nunca una lista vacía: si lo
 * escrito no es un estado («Puerto Or»), salen todos (`coinciden: false`).
 */
export function estadosParaMostrar(
  pais: PaisConCatalogo,
  consulta: string,
): { estados: readonly EstadoDelPais[]; coinciden: boolean } {
  const filtrados = buscarEstados(pais, consulta);
  return filtrados.length
    ? { estados: filtrados, coinciden: true }
    : { estados: estadosDelPais(pais), coinciden: false };
}

/**
 * El estado del selector. `alElegir` recibe el lugar listo para mandar al servidor (contrato de
 * lugarCuenta.ts). Arranca en el país sugerido (o en elegir país si no hay uno con catálogo).
 */
export function useSelectorLugar(op: {
  catalogo: CatalogoLugares;
  paisSugerido?: string | null;
  inicial?: LugarCuenta | null;
  alElegir: (l: LugarCuenta) => void;
}) {
  const sugerido = paisesParaElegir(op.inicial?.pais ?? op.paisSugerido)[0] ?? 'US';
  const conSugerido =
    Boolean(op.inicial) ||
    PAISES_CON_CATALOGO.includes(String(op.paisSugerido ?? '').toUpperCase() as PaisConCatalogo);
  const [pais, setPais] = useState<PaisConCatalogo | null>(conSugerido ? sugerido : null);
  const [estado, setEstado] = useState<string | null>(null);
  const [paso, setPaso] = useState<PasoSelectorLugar>(conSugerido ? 'estado' : 'pais');
  const [consulta, setConsulta] = useState('');
  const fuente = useLugaresCatalogo(
    op.catalogo,
    pais,
    paso === 'ciudad' || paso === 'municipio' ? estado : null,
  );
  const resultados: ResultadoLugar[] = useMemo(() => {
    if (paso === 'pais' || paso === 'municipio') return [];
    if (paso === 'estado' && !consulta.trim()) return [];
    return buscarLugares(fuente.lugares, consulta, paso === 'estado' ? 12 : 60);
  }, [fuente.lugares, consulta, paso]);
  const municipios: LugarCatalogo[] = useMemo(
    () =>
      paso === 'municipio' ? buscarMunicipios(municipiosDelEstado(fuente.lugares), consulta) : [],
    [fuente.lugares, consulta, paso],
  );
  // C-LUGARES-ALIAS (27 nov 2026): «O elige tu estado» nunca queda vacío. Si lo escrito no es un estado
  // («Puerto Or»), se muestran todos para que la persona siga por su estado.
  const lista = pais && paso === 'estado' ? estadosParaMostrar(pais, consulta) : null;
  const estados = lista?.estados ?? [];
  const estadosCoinciden = lista?.coinciden ?? false;

  return {
    paso,
    pais,
    estado,
    consulta,
    resultados,
    municipios,
    estados,
    estadosCoinciden,
    cargando: fuente.cargando,
    fallo: fuente.fallo,
    reintentar: fuente.reintentar,
    cambiarConsulta: setConsulta,
    elegirPais(p: PaisConCatalogo) {
      setPais(p);
      setEstado(null);
      setConsulta('');
      setPaso('estado');
    },
    elegirEstado(codigo: string) {
      setEstado(codigo);
      setConsulta('');
      setPaso('ciudad');
    },
    verMunicipios() {
      setConsulta('');
      setPaso('municipio');
    },
    elegir(l: LugarCatalogo) {
      op.alElegir(aLugarCuenta(l));
    },
    /** Un paso atrás; false si ya estaba en el primero (quien lo usa cierra la ventana). */
    volver(): boolean {
      setConsulta('');
      if (paso === 'municipio') setPaso('ciudad');
      else if (paso === 'ciudad') setPaso('estado');
      else if (paso === 'estado') setPaso('pais');
      else return false;
      return true;
    },
  };
}
export type SelectorLugarEstado = ReturnType<typeof useSelectorLugar>;
