import { IDS_GUIAS_FLEX_ZH, SECCION_FLEX } from '../../docsEnChino';
import type { Captura, SeccionDocs } from './guias';
import { type IdGuiaFlexZh, TEXTOS_GUIAS_FLEX_ZH } from './guiasFlexZhTextos';
import { CAPTURAS_FLEX_ZH } from './capturasFlexZh';

/**
 * C-FLEX-DOCS-CHINO (22 dic 2026, Richard por Gerencia) — todos los países. Docs en chino mandarín
 * simplificado: SOLO la sección de Divoox Flex, para la importadora de China que es el primer cliente
 * de Flex. El tipo global `Idioma` no cambia: esta es una capa aparte, que Docs usa cuando la dirección
 * empieza por /zh/docs (C-FLEX-IDIOMA-CHINO).
 *
 * - El texto de cada guía vive en guiasFlexZhTextos.ts y sus capturas (REALES, del panel de empresas
 *   en chino, con ejemplos de Shenzhen y Yiwu) en capturasFlexZh.ts (C-CAPTURAS-POR-IDIOMA).
 * - Mismos ids que en inglés y español: /zh/docs/business/flex-api.
 */
export type { IdGuiaFlexZh };

const guia = (id: IdGuiaFlexZh) => ({
  id,
  // eslint-disable-next-line security/detect-object-injection -- id de la lista cerrada IDS_GUIAS_FLEX_ZH
  ...TEXTOS_GUIAS_FLEX_ZH[id],
  // eslint-disable-next-line security/detect-object-injection -- id de la lista cerrada IDS_GUIAS_FLEX_ZH
  capturas: CAPTURAS_FLEX_ZH[id] satisfies Captura[],
});

/** Docs en chino: una sola sección, la de Divoox Flex, con todas sus guías públicas. */
export const DOCS_ZH: SeccionDocs[] = [
  {
    id: SECCION_FLEX,
    titulo: 'Divoox Flex 企业物流',
    icono: 'resumen',
    guias: IDS_GUIAS_FLEX_ZH.map(guia),
  },
];

/** Los textos de Docs en chino (los mismos campos que TEXTOS_DOCS). */
export const TEXTOS_DOCS_ZH = {
  titulo: 'Divoox Flex 帮助中心',
  subtitulo:
    '面向企业的 Divoox Flex 操作指南：创建运单、打印面单、指派线路、追踪每一次派送，以及管理钱包与 API。',
  buscar: '搜索帮助中心',
  atajo: '⌘K',
  sinResultados: '未找到相关内容，请换一个关键词。',
  sugerencias: '匹配的结果',
  volver: '← 帮助中心',
  pasos: '操作步骤',
  comoFunciona: '功能说明',
  anterior: '上一篇',
  siguiente: '下一篇',
  enEstaSeccion: '本栏目',
  menu: '帮助中心栏目',
  menuBoton: '帮助中心菜单',
  migas: '当前位置',
  relacionadas: '相关指南',
  comoHago: '常见问题',
  comoHagoInvita: '有疑问？请查看“常见问题”',
  comoHagoResumen: '最常见的问题，每个问题都附有分步指南和真实截图。',
  responde: '本指南解答',
  noExiste: '该页面不存在或已更名。请在上方搜索，或从菜单中选择。',
};

/** Los textos del buscador en chino (los mismos campos que los de Docs.tsx). */
export const TEXTOS_BUSCADOR_ZH = {
  aproximado: '没有完全匹配的内容，以下是最接近的结果：',
  nada: (q: string) => `未找到与“${q}”相关的内容`,
  nadaAyuda: '请换一个关键词或减少关键词。常用搜索：',
  nadaComoHago: '查看最常见的问题',
  nadaSoporte: '联系客服，我们会尽快回复',
  noExisteTitulo: '未找到该页面',
  quizas: '您是否在找',
  irADocs: '返回帮助中心首页',
  resultados: (n: number) => `${n} 条结果`,
};

/** Lo que se ofrece cuando una búsqueda en chino no encuentra nada (cada una SÍ encuentra). */
export const BUSQUEDAS_SUGERIDAS_ZH: readonly string[] = ['面单', '线路', '钱包', '运单号', 'API'];
