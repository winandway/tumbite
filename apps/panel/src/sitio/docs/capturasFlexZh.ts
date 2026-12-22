import type { Captura } from './guias';
import type { IdGuiaFlexZh } from './guiasFlexZhTextos';

/**
 * C-FLEX-DOCS-CHINO (22 dic 2026, Richard por Gerencia) — todos los países. Las capturas de las guías
 * de Divoox Flex en chino: pantallas REALES del panel de empresas con el panel en chino y ejemplos de
 * China (C-CAPTURAS-POR-IDIOMA). Salen de `node scripts/docs/capturas-flex-chino.mjs` y viven en el
 * almacén (docs/capturas-almacen/, C-CAPTURAS-ALMACEN): Docs las pide en /docs/<nombre>.webp.
 * El texto de cada una describe lo que se ve, sin nombrar ciudades (C-DOCS-SIN-DATOS-REALES).
 */
const c = (nombre: string, alt: string, pie: string): Captura => ({
  src: `/docs/flex-zh-${nombre}-zh.webp`,
  alt,
  pie,
});

const INICIO = c(
  'inicio',
  'Divoox Flex 企业控制台首页：运单、包裹、已送达、待处理、司机、集散中心和团队成员的数字卡片，包裹完成比例图，以及“快速上手”清单',
  '首页一目了然：今日业务数字、送达比例，以及开通流程还差哪几步。',
);
const MENU_CELULAR = c(
  'menu-celular',
  '手机上打开的 Divoox Flex 侧边菜单：日常运营（首页、运单、线路、面单、舱单、分拣、退件、异常）和设置（集散中心、司机、车辆、团队、公司资料）',
  '在手机上点左上角菜单，即可进入与电脑相同的全部功能。',
);
const PERFIL = c(
  'perfil',
  '“公司资料”页面：公司名称、注册名称、税号、注册地址、法定代表人和公司电话，下方是每次派送所需的签收凭证和最近动态',
  '公司资料和签收要求都在这里维护；每次修改都会记入最近动态。',
);
const EQUIPO = c(
  'equipo',
  '“团队与邀请”页面：用邮箱和角色邀请成员，成员列表显示所有者、运营管理员、操作员和财务，下方是待接受的邀请',
  '按角色邀请同事：每个人只看到其角色允许的功能。',
);
const CONDUCTORES = c(
  'conductores',
  '“已绑定司机”页面：填写司机姓名、手机号或邮箱并选择合作类型来邀请司机，下方列出公司自有司机和 Divoox 运力网络的司机',
  '邀请司机后，对方用 Divoox Driver 接受即可开始接单。',
);
const CENTROS = c(
  'centros',
  '“配送集散中心”页面：两个启用中的集散中心及其地址，以及“新增集散中心”按钮',
  '集散中心是司机提货的地点，也是收件人自提的地点。',
);
const ENVIOS = c(
  'envios',
  '“运单”列表：每行显示订单号、收件人、地址、状态（已送达、处理中、已创建、派送失败）、包裹数和创建时间，上方有新建、导入、导出、搜索和状态筛选',
  '所有运单集中在一个列表里，可按单号、姓名或地址搜索，并按状态筛选。',
);
const NUEVO_ENVIO = c(
  'nuevo-envio',
  '“新建运单”表单：外部单号、收件人姓名和电话、派送方式、地址和参照物、收件人邮箱、派送备注、包裹数量、内件描述和始发集散中心',
  '逐笔录入一张运单；派送方式可选送货上门或到集散中心自提。',
);
const ENVIO = c(
  'envio',
  '“运单详情”页面：收件人信息、派送位置卡片（“向收件人请求位置”和“由我在地图上标记”）、包裹及其状态，以及从创建到送达的全程轨迹',
  '运单详情展示派送位置、每个包裹的状态和完整轨迹。',
);
const ENVIO_RETIRO = c(
  'envio-retiro',
  '自提运单的详情：“集散中心自提”卡片显示保管期限、通知收件人包裹已到的按钮，以及凭运单号在柜台交付的步骤',
  '包裹到达集散中心后通知收件人，凭运单号在柜台交付。',
);
const ENVIO_COBRO = c(
  'envio-cobro',
  '带“货到付款”的运单详情：显示待收款金额和状态，下方是派送位置、包裹和全程轨迹',
  '货到付款的金额显示在运单上，司机派送时向收件人收取。',
);
const PAQUETES = c(
  'paquetes',
  '“包裹”表格：运单号、外部单号、收件人、地址和状态，上方有导出、搜索、状态和集散中心筛选，以及“导入 CSV”和“创建包裹”按钮',
  '每个包裹一行，状态随派送实时更新；可勾选多个包裹批量操作。',
);
const PAQUETE = c(
  'paquete',
  '包裹详情：运单号、面单码、收件人和地址，商品照片区域，以及从创建、入库、装车、运输中到已送达的全程轨迹',
  '包裹的每一步都记有时间和操作人。',
);
const IMPORTAR_VISTA = c(
  'importar-vista',
  '导入预览：文件名和“已预览”状态，统计行数、有效行和有误行，列出有误的行及原因和有效行，下方是“确认并导入有效行”按钮和历史导入',
  '导入前先预览：有误的行会单独列出，只导入有效行。',
);
const ETIQUETAS = c(
  'etiquetas',
  '“批次面单”页面：4×6 英寸热敏面单 PDF 按钮、“向收件人请求位置”按钮，以及带条形码、二维码、收件人和地址的面单预览',
  '一次生成整批面单，适用于热敏打印机；同一页可向收件人请求位置。',
);
const MANIFIESTO = c(
  'manifiesto',
  '舱单详情：到达集散中心的货物，共计、已收、缺少和多出的件数，舱单 PDF 和 CSV、本舱单面单，以及从导入记录或运单号添加包裹',
  '舱单记录一整批到货：逐件扫描收货，缺少和多出一目了然。',
);
const CLASIFICAR = c(
  'clasificar',
  '“分拣”页面：扫描或输入包裹单号的输入框，三个按颜色区分的分组，每组下有集包袋、接收进度和“封袋”按钮',
  '逐件扫描，屏幕告诉您放进哪个袋；封袋后自动生成对应线路。',
);
const RUTAS = c(
  'rutas',
  '“线路”列表：每条线路的状态（进行中、已指派、已发布、已完成）、司机、集散中心、送达件数和完成站点，上方有“向 Divoox 司机开放运力班次”选项和筛选',
  '所有线路集中查看：草稿、已指派、进行中和已完成。',
);
const NUEVA_RUTA = c(
  'nueva-ruta',
  '“新建线路”页面：左侧选择批次和包裹，右侧勾选要加入线路的运单',
  '按站点顺序选择运单，创建后即可指派给司机或发布。',
);
const RUTA = c(
  'ruta',
  '线路详情：状态和司机、送达和站点进度条、司机最近位置、道路行驶路线（公里数和预计用时），以及按顺序排列的站点',
  '线路详情显示进度、道路距离和用时，以及每个站点的状态。',
);
const OPERACIONES = c(
  'operaciones',
  '“运营”页面：按日期查看实时线路、本期包裹、送达率、首次派送成功率、准时率和已完结线路的平均用时',
  '运营指标按所选日期计算，帮助您掌握派送质量。',
);
const VEHICULOS = c(
  'vehiculos',
  '“车辆”页面：每位司机的车辆及其载量（最多包裹数、最大载重、最大容积、单件最长边），以及“编辑载量”按钮',
  '填写车辆载量后，线路装不下时系统会提前提醒。',
);
const INTEGRACIONES = c(
  'integraciones',
  '“集成”页面：已连接的企业系统地址、订阅的事件和推送统计，以及“发送测试”“最近推送记录”和新建集成的表单',
  '包裹状态变化时，Divoox 会把带签名的通知推送到贵方系统。',
);
const DEVOLUCIONES = c(
  'devoluciones',
  '“退件”页面：正在退回的包裹、线路、司机、原因和“正在退回途中”状态，以及导出按钮',
  '退回的包裹到达集散中心后，扫描或输入编码确认，退件才算完成。',
);
const INCIDENCIAS = c(
  'incidencias',
  '“异常”页面：未送达包裹的原因、下一步处理、状态、司机和线路，上方有导出和状态筛选',
  '每个未送达的包裹都会生成一条异常，写明原因和下一步。',
);
const BILLETERA = c(
  'billetera',
  '“我的钱包”概览：可用余额、线路预留金额和总余额，“充值余额”按钮、适用费率，以及最近的充值和佣金明细',
  '钱包显示可用余额和每一笔充值与佣金。',
);
const BILLETERA_LOCAL = c(
  'billetera-local',
  '钱包的“本地支付”标签：付款信息、支付方式、付款金额、参考号、付款银行、付款日期和付款凭证照片，以及“提交审核”按钮',
  '线下付款后在这里登记并上传凭证，审核通过即入账。',
);
const CLAVES = c(
  'claves',
  '“集成密钥（API）”页面：新建密钥的名称和权限勾选，以及已创建的密钥、调用次数和最近使用时间',
  '为每个系统单独创建密钥，只授予需要的权限。',
);

export const CAPTURAS_FLEX_ZH: Record<IdGuiaFlexZh, Captura[]> = {
  'flex-recipient-location': [ENVIO, ETIQUETAS],
  'flex-cash-on-delivery': [ENVIO_COBRO, RUTA],
  'flex-pickup-point': [NUEVO_ENVIO, ENVIO_RETIRO, CENTROS],
  'flex-tracking': [ENVIOS, PAQUETE, ENVIO],
  'flex-routes': [NUEVA_RUTA, RUTAS, RUTA, DEVOLUCIONES],
  'flex-ship-from-china': [IMPORTAR_VISTA, MANIFIESTO, ETIQUETAS, CLASIFICAR],
  'flex-open-blocks': [RUTAS, RUTA],
  'flex-sorting': [MANIFIESTO, CLASIFICAR, RUTA],
  'flex-operations': [OPERACIONES, VEHICULOS, INTEGRACIONES, INCIDENCIAS],
  'flex-wallet': [BILLETERA, BILLETERA_LOCAL],
  'flex-panel-tour': [INICIO, MENU_CELULAR, PERFIL],
  'flex-getting-started': [INICIO, CENTROS, CONDUCTORES, NUEVO_ENVIO, ETIQUETAS],
  'flex-company-and-team': [PERFIL, EQUIPO, CENTROS, CONDUCTORES],
  'flex-import-and-labels': [NUEVO_ENVIO, IMPORTAR_VISTA, ETIQUETAS],
  'flex-api': [CLAVES, INTEGRACIONES],
  'flex-export-spreadsheet': [PAQUETES, ENVIOS, INCIDENCIAS],
  'flex-wallet-local-topup': [BILLETERA_LOCAL, BILLETERA],
  'flex-import-excel': [IMPORTAR_VISTA, ENVIOS],
  'flex-route-distance-and-navigation': [RUTA, RUTAS],
  'flex-tracking-page': [PAQUETE, ENVIO],
};

/** Las capturas en chino que existen (para el barrido de Docs). */
export const NOMBRES_CAPTURAS_FLEX_ZH = [
  ...new Set(Object.values(CAPTURAS_FLEX_ZH).flatMap((l) => l.map((x) => x.src))),
];
