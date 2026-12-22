// Datos de ejemplo de las capturas en chino de Divoox Flex (C-FLEX-DOCS-CHINO). Una empresa de Yiwu
// con sus centros en Yiwu y Shenzhen, productos con nombre en chino y destinatarios con nombres
// comunes. Nada es real: los teléfonos son de relleno (138 0000 xxxx) y los códigos llevan un prefijo
// que el servidor nunca genera (DVX99…, DX-99…, ZH-…).
/* eslint-disable security/detect-object-injection -- datos fijos del propio guion */

const id = (n) => `${String(n).padStart(8, '0')}-2222-4333-8444-555555555555`;
const EMPRESA = id(1);

const PRODUCTOS = [
  '手机壳',
  '蓝牙耳机',
  '数据线',
  '充电宝',
  '智能手表',
  '保温杯',
  '帆布包',
  '台灯',
];
const NOMBRES = ['张伟', '李娜', '王芳', '刘洋', '陈静', '杨帆', '赵磊', '黄丽', '周婷', '吴强'];
const CALLES = [
  '稠州北路 168 号',
  '宾王路 99 号',
  '工人北路 520 号',
  '城中中路 66 号',
  '江滨西路 288 号',
  '丹溪北路 77 号',
  '香山路 15 号',
  '雪峰西路 302 号',
  '商城大道 1 号',
  '福田路 46 号',
];
const ESTADOS_PAQUETE = [
  'entregado',
  'registrado_centro',
  'en_transito',
  'en_transito',
  'registrado_centro',
  'entregado',
  'creado',
  'entregado',
  'cargado',
  'entrega_fallida',
];

const centros = [
  {
    id: id(11),
    nombre: '义乌北苑仓',
    direccion: '浙江省义乌市北苑街道春晗路 1 号',
    pais: 'CN',
    ciudad: '义乌',
    estado: 'activo',
    zonaHoraria: 'Asia/Shanghai',
  },
  {
    id: id(12),
    nombre: '深圳宝安仓',
    direccion: '广东省深圳市宝安区福永街道示例路 88 号',
    pais: 'CN',
    ciudad: '深圳',
    estado: 'activo',
    zonaHoraria: 'Asia/Shanghai',
  },
];

const codigo = (n) => `DVX99${String(48200 + n).padStart(8, '0')}`;
const seguimiento = (n) => `DX-99${48200 + n}`;
const direccion = (n) => `浙江省义乌市${CALLES[n % CALLES.length]}`;

const paquetes = Array.from({ length: 10 }, (_, n) => ({
  id: id(100 + n),
  envioId: id(200 + n),
  codigoSeguimiento: seguimiento(n + 1),
  codigoEtiqueta: codigo(n + 1),
  descripcion: PRODUCTOS[n % PRODUCTOS.length],
  estado: ESTADOS_PAQUETE[n],
  referenciaExterna: `ZH-2026-${String(n + 1).padStart(4, '0')}`,
  destinatarioNombre: NOMBRES[n],
  direccion: direccion(n),
  centroId: centros[0].id,
}));

const ESTADO_ENVIO = {
  entregado: 'entregado',
  en_transito: 'en_proceso',
  registrado_centro: 'en_proceso',
  cargado: 'en_proceso',
  creado: 'creado',
  entrega_fallida: 'fallido',
};
const envios = paquetes.map((p, n) => ({
  id: p.envioId,
  referenciaExterna: p.referenciaExterna,
  destinatarioNombre: p.destinatarioNombre,
  destinatarioTelefono: `+86 138 0000 ${String(1000 + n).slice(-4)}`,
  direccion: p.direccion,
  instrucciones: n === 0 ? '放在门卫室，谢谢' : '',
  estado: ESTADO_ENVIO[p.estado] ?? 'creado',
  creadoEn: `2026-12-2${n < 5 ? 1 : 2} 0${(n % 9) + 1}:15:00`,
  paquetes: 1,
  entregados: p.estado === 'entregado' ? 1 : 0,
  centroId: centros[0].id,
  lat: 29.3 + n * 0.002,
  lng: 120.07 + n * 0.002,
  destinatarioCorreo: '',
  cobro: null,
  entrega: 'domicilio',
}));

const lotes = [
  { id: id(301), nombre: '义乌早班 12 月 22 日', estado: 'abierto', paquetes: 48 },
  { id: id(302), nombre: '深圳集装箱 12 月 21 日', estado: 'abierto', paquetes: 120 },
];

const rutas = [
  {
    id: id(401),
    nombre: '稠城线路 A',
    estado: 'en_curso',
    centro: centros[0].nombre,
    conductor: '司机 王师傅',
    bloqueDesde: '2026-12-22 08:00:00',
    creadoEn: '2026-12-22 07:10:00',
    ofertaVenceEn: null,
    paradas: 18,
    paradasResueltas: 11,
    paquetes: 22,
    entregados: 13,
    incidencias: 1,
  },
  {
    id: id(402),
    nombre: '北苑线路 B',
    estado: 'asignada',
    centro: centros[0].nombre,
    conductor: '司机 李师傅',
    bloqueDesde: '2026-12-22 13:00:00',
    creadoEn: '2026-12-22 07:20:00',
    ofertaVenceEn: null,
    paradas: 14,
    paradasResueltas: 0,
    paquetes: 16,
    entregados: 0,
    incidencias: 0,
  },
  {
    id: id(403),
    nombre: '宝安线路 C',
    estado: 'ofrecida',
    centro: centros[1].nombre,
    conductor: null,
    bloqueDesde: '2026-12-22 15:30:00',
    creadoEn: '2026-12-22 08:00:00',
    ofertaVenceEn: '2026-12-22 14:30:00',
    paradas: 20,
    paradasResueltas: 0,
    paquetes: 26,
    entregados: 0,
    incidencias: 0,
  },
  {
    id: id(404),
    nombre: '江东线路 D',
    estado: 'completada',
    centro: centros[0].nombre,
    conductor: '司机 赵师傅',
    bloqueDesde: '2026-12-21 08:00:00',
    creadoEn: '2026-12-21 07:00:00',
    ofertaVenceEn: null,
    paradas: 16,
    paradasResueltas: 16,
    paquetes: 19,
    entregados: 18,
    incidencias: 1,
  },
];

const paradas = paquetes.slice(0, 8).map((p, n) => ({
  id: id(500 + n),
  orden: n + 1,
  estado: n < 5 ? 'entregada' : n === 5 ? 'llegada' : 'pendiente',
  envioId: p.envioId,
  direccion: p.direccion,
  referenciaExterna: p.referenciaExterna,
  destinatarioNombre: p.destinatarioNombre,
  sinCoordenadas: false,
  paquetes: [
    {
      id: p.id,
      codigoSeguimiento: p.codigoSeguimiento,
      estado: n < 5 ? 'entregado' : 'cargado',
      cargado: true,
      excluido: false,
      entregadoAlCentro: false,
    },
  ],
}));

const detalleRuta = {
  ruta: {
    id: rutas[0].id,
    nombre: rutas[0].nombre,
    estado: 'en_curso',
    modalidad: 'asignada',
    ofertaVenceEn: null,
    ofertaVencida: false,
    bloqueDesde: '2026-12-22 08:00:00',
    bloqueHasta: '2026-12-22 12:30:00',
    pagoBloque: null,
    moneda: 'USD',
    iniciadaEn: '2026-12-22 08:05:00',
    cerradaEn: null,
    conductor: { id: id(601), nombre: '司机 王师傅' },
    ubicacion: { lat: 29.31, lng: 120.08, en: '2026-12-22 10:42:00' },
    resumen: null,
    progreso: {
      total: 8,
      cargados: 8,
      entregados: 5,
      fallidos: 0,
      enDevolucion: 0,
      devueltos: 0,
      paradas: 8,
      paradasResueltas: 5,
      excluidos: 0,
    },
    paradas,
  },
  incidencias: [],
  pruebas: [],
};

const etiqueta = (n) => ({
  paqueteId: id(700 + n),
  codigoEtiqueta: codigo(20 + n),
  codigoSeguimiento: seguimiento(20 + n),
  qr: `dvx:${codigo(20 + n)}`,
  pieza: 1,
  total: 1,
  destinatarioNombre: NOMBRES[n % NOMBRES.length],
  direccion: direccion(n),
  referencias: '',
  instrucciones: '',
  referenciaExterna: `ZH-2026-${String(20 + n).padStart(4, '0')}`,
  codigoPlus: '',
  descripcion: PRODUCTOS[n % PRODUCTOS.length],
  pesoG: 450,
  largoCm: 20,
  anchoCm: 15,
  altoCm: 8,
  ruta: { id: rutas[0].id, nombre: rutas[0].nombre, parada: n + 1, paradas: 18 },
  cobro: null,
  centro: centros[0].nombre,
  empresa: '义乌远洋商贸',
});

const importacion = {
  id: id(801),
  estado: 'terminada',
  nombreArchivo: '深圳集装箱-12月21日.xlsx',
  total: 1200,
  validas: 1200,
  procesadas: 1200,
  creadoEn: '2026-12-21 10:00:00',
};

const manifiesto = (estado = 'abierto', recibidos = 0) => ({
  id: id(901),
  tipo: 'origen',
  nombre: '深圳集装箱 12 月 21 日',
  centroOrigenId: null,
  centroDestinoId: centros[0].id,
  centroOrigen: null,
  centroDestino: centros[0].nombre,
  referenciaCarga: 'ZHCU9900001',
  transportista: '',
  bultos: 40,
  estado,
  enviadoEn: null,
  recibidoEn: null,
  creadoEn: '2026-12-21 10:00:00',
  total: 1200,
  recibidos,
  faltan: 1200 - recibidos,
  sobrantes: 0,
});

const EVENTOS = [
  {
    id: 5,
    tipo: 'entregado',
    actor: '司机 王师傅',
    actorTipo: 'conductor',
    creadoEn: '2026-12-22 02:41:00',
    metadatos: null,
  },
  {
    id: 4,
    tipo: 'en_transito',
    actor: '司机 王师傅',
    actorTipo: 'conductor',
    creadoEn: '2026-12-22 00:12:00',
    metadatos: null,
  },
  {
    id: 3,
    tipo: 'cargado',
    actor: '司机 王师傅',
    actorTipo: 'conductor',
    creadoEn: '2026-12-22 00:03:00',
    metadatos: null,
  },
  {
    id: 2,
    tipo: 'registrado_centro',
    actor: '孙仓管',
    actorTipo: 'usuario',
    creadoEn: '2026-12-21 23:15:00',
    metadatos: null,
  },
  {
    id: 1,
    tipo: 'creado',
    actor: '陈经理',
    actorTipo: 'usuario',
    creadoEn: '2026-12-21 09:15:00',
    metadatos: null,
  },
];

const COLORES = ['#F20D20', '#1565C0', '#2E7D32'];
const pc = (n, pos, recibido) => ({
  paqueteId: id(1700 + n),
  codigoEtiqueta: codigo(60 + n),
  destinatario: NOMBRES[n % NOMBRES.length],
  direccion: direccion(n),
  posicion: pos,
  recibido,
  codigoGrande: undefined,
});
const CLASIFICACION = {
  lote: { id: lotes[0].id, nombre: lotes[0].nombre },
  clasificado: true,
  config: { radioKm: 25, porSubgrupo: 20, maxPorGrupo: 120 },
  grupos: [1, 2, 3].map((g) => ({
    id: id(1800 + g),
    numero: g,
    codigo: `G${g}`,
    nombre: `${g} 组`,
    color: COLORES[g - 1],
    subgrupos: ['A', 'B'].map((letra, k) => ({
      id: id(1900 + g * 10 + k),
      letra,
      codigo: `${g}${letra}`,
      estado: g === 1 && k === 0 ? 'cerrado' : 'abierto',
      rutaId: g === 1 && k === 0 ? rutas[0].id : null,
      total: 8,
      recibidos: g === 1 && k === 0 ? 8 : 5 - k,
      paquetes: Array.from({ length: 3 }, (_, i) => pc(g * 10 + k * 3 + i, i + 1, i < 2)),
    })),
  })),
  fueraDeZona: [],
  sinUbicacion: [],
  retiro: [],
  aparte: [],
};

const KPIS = {
  periodo: { desde: '2026-12-16', hasta: '2026-12-22' },
  ahora: { enCurso: 4, ofertasAbiertas: 1, porSalir: 2 },
  paquetes: { total: 1286, entregados: 1104, fallidos: 21, devueltos: 6 },
  tasas: { entregaPct: 96.4, primerIntentoPct: 93.1, aTiempoPct: 95.2, entregasConVentana: 860 },
  incidenciasPorMotivo: [
    { motivo: 'ausente', cantidad: 12 },
    { motivo: 'direccion_incorrecta', cantidad: 6 },
    { motivo: 'rechazada', cantidad: 3 },
  ],
  rutasCerradas: { cantidad: 34, duracionMediaMin: 236, paradasPorRuta: 17.5, conductores: 9 },
  integraciones: { pendientes: 0, fallidas: 0 },
};

const VEHICULOS = [
  {
    id: id(2001),
    tipo: 'carro',
    descripcion: '白色厢式货车',
    placa: 'ZZ 9900',
    conductorId: id(601),
    conductor: '司机 王师傅',
    capacidad: { maxPaquetes: 180, maxPesoKg: 900, maxVolumenLitros: 6000, maxLadoCm: 150 },
  },
  {
    id: id(2002),
    tipo: 'carro',
    descripcion: '银色轿车',
    placa: 'ZZ 9901',
    conductorId: id(602),
    conductor: '司机 李师傅',
    capacidad: { maxPaquetes: 60, maxPesoKg: 250, maxVolumenLitros: 900, maxLadoCm: 80 },
  },
  {
    id: id(2003),
    tipo: 'moto',
    descripcion: '红色摩托车',
    placa: 'ZZ 9902',
    conductorId: id(603),
    conductor: '司机 赵师傅',
    capacidad: null,
  },
];

const BILLETERA = {
  saldo: { disponible: 186450, reservado: 12400, deuda: 0, total: 198850, moneda: 'USD' },
  alertaSaldoBajo: false,
  suspendida: false,
  recargas: {
    activas: true,
    minimo: 2000,
    maximo: 500000,
    sugeridos: [10000, 50000, 100000],
    automaticaPermitida: true,
    pendientes: 0,
  },
  tarifa: { modalidad: 'prepago', regla: { tipo: 'por_paquete', monto: 132 }, descuentoPb: 0 },
  config: {
    alertaSaldo: 20000,
    avisosCorreo: true,
    recargaAutomatica: { activa: false, umbral: null, monto: null },
    metodoGuardado: null,
  },
  clavePublica: '',
};

// Un envío para retirar en el punto y otro con cobro contra entrega (C-FLEX-RETIRO, C-FLEX-COBRO).
envios[1] = {
  ...envios[1],
  estado: 'en_proceso',
  entregados: 0,
  entrega: 'punto',
  centroId: centros[0].id,
  retiroVence: '2026-12-29 18:00:00',
  puntoEncuentro: '',
};
envios[2] = {
  ...envios[2],
  cobro: {
    monto: 4590,
    moneda: 'USD',
    estado: 'pendiente',
    metodo: null,
    montoRecibido: null,
    monedaRecibida: null,
    referencia: null,
    cobradoEn: null,
    liquidadoEn: null,
  },
};

export const DATOS = {
  empresa: {
    id: EMPRESA,
    nombre: '义乌远洋商贸',
    razonSocial: '义乌远洋商贸有限公司',
    pais: 'US',
    moneda: 'USD',
    estado: 'activa',
    numeroFiscal: '99-0000000',
    direccionFiscal: '浙江省义乌市北苑街道春晗路 1 号',
    representante: '陈经理',
    telefono: '+86 138 0000 0000',
  },
  centros,
  paquetes,
  envio: envios[0],
  envios,
  lotes,
  rutas,
  importacion,
  manifiesto: manifiesto(),
};

const PERMISOS = [
  'empresa.ver',
  'empresa.editar',
  'centros.gestionar',
  'miembros.gestionar',
  'conductores.gestionar',
  'envios.ver',
  'envios.crear',
  'lotes.gestionar',
  'importar',
  'integraciones.gestionar',
  'finanzas.ver',
  'finanzas.gestionar',
  'claves.gestionar',
];

/** La respuesta de ejemplo de cada pedido, o undefined si el guion no la conoce (se avisa). */
export function responder(metodo, ruta, q) {
  if (ruta === '/datos/cuentas/yo')
    return {
      usuario: {
        id: id(1001),
        nombre: '陈经理',
        correo: 'ops@example.com',
        rol: 'cliente',
        idioma: 'en',
        telefono: '+8613800000000',
        telefonoVerificado: true,
      },
    };
  if (ruta === '/datos/cuentas/telefono') return { puerta: null };
  if (ruta === '/datos/mi-franquicia') return { ruta: null };
  const base = `/datos/v1/flex/empresas/${EMPRESA}`;
  if (ruta === '/datos/v1/flex/empresas') return { empresas: [{ ...DATOS.empresa, rol: 'dueno' }] };
  if (!ruta.startsWith(base)) return undefined;
  const r = ruta.slice(base.length);
  if (r === '' && metodo === 'GET')
    return {
      empresa: DATOS.empresa,
      rol: 'dueno',
      permisos: PERMISOS,
      resumen: {
        envios: 1240,
        paquetes: 1286,
        entregados: 1104,
        pendientes: 182,
        conductores: 9,
        centros: 2,
        miembros: 4,
        rutas: 38,
        importaciones: 3,
      },
    };
  if (r === '/campana') return { avisos: [] };
  if (r === '/centros') return { centros };
  if (r === '/miembros')
    return {
      miembros: [
        {
          usuarioId: id(1001),
          nombre: '陈经理',
          correo: 'ops@example.com',
          rol: 'dueno',
          estado: 'activo',
        },
        {
          usuarioId: id(1002),
          nombre: '林调度',
          correo: 'dispatch@example.com',
          rol: 'operaciones',
          estado: 'activo',
        },
        {
          usuarioId: id(1003),
          nombre: '孙仓管',
          correo: 'hub@example.com',
          rol: 'operador',
          estado: 'activo',
        },
        {
          usuarioId: id(1004),
          nombre: '何财务',
          correo: 'finance@example.com',
          rol: 'finanzas',
          estado: 'activo',
        },
      ],
      invitaciones: [
        {
          id: id(1101),
          correo: 'support@example.com',
          rol: 'operador',
          estado: 'pendiente',
          expiraEn: '2026-12-29 10:00:00',
        },
      ],
    };
  if (r === '/conductores')
    return {
      conductores: [
        { usuarioId: id(601), nombre: '司机 王师傅', vinculo: 'propio', estado: 'activo' },
        { usuarioId: id(602), nombre: '司机 李师傅', vinculo: 'propio', estado: 'activo' },
        { usuarioId: id(603), nombre: '司机 赵师傅', vinculo: 'red', estado: 'activo' },
      ],
    };
  if (r === '/conductores/invitaciones')
    return {
      invitaciones: [
        {
          id: id(1201),
          nombre: '司机 周师傅',
          contacto: '+86 138 0000 1234',
          vinculo: 'propio',
          venceEn: '2026-12-29 10:00:00',
        },
      ],
    };
  if (r.startsWith('/envios') && /^\/envios\/[0-9a-f-]{36}$/.test(r)) {
    const e = envios.find((x) => r.endsWith(x.id)) ?? envios[0];
    const p = paquetes.find((x) => x.envioId === e.id) ?? paquetes[0];
    return {
      envio: {
        ...e,
        paquetes: [p],
        ubicacion: 'confirmada',
        ubicacionConfirmadaEn: '2026-12-21 18:02:00',
      },
      // Lo que aún no pasó no sale en la trazabilidad de un envío en curso.
      eventos: (e.estado === 'entregado'
        ? (x) => x
        : (x) =>
            x.filter(
              (v) =>
                v.tipo !== 'entregado' &&
                (e.entrega !== 'punto' || ['creado', 'asignado'].includes(v.tipo)),
            ))([
        {
          id: 5,
          tipo: 'entregado',
          actor: '司机 王师傅',
          actorTipo: 'conductor',
          creadoEn: '2026-12-22 10:41:00',
          metadatos: null,
        },
        {
          id: 4,
          tipo: 'en_transito',
          actor: '司机 王师傅',
          actorTipo: 'conductor',
          creadoEn: '2026-12-22 08:12:00',
          metadatos: null,
        },
        {
          id: 3,
          tipo: 'cargado',
          actor: '司机 王师傅',
          actorTipo: 'conductor',
          creadoEn: '2026-12-22 08:03:00',
          metadatos: null,
        },
        {
          id: 2,
          tipo: 'asignado',
          actor: '林调度',
          actorTipo: 'usuario',
          creadoEn: '2026-12-22 07:15:00',
          metadatos: null,
        },
        {
          id: 1,
          tipo: 'creado',
          actor: '陈经理',
          actorTipo: 'usuario',
          creadoEn: '2026-12-21 09:15:00',
          metadatos: null,
        },
      ]),
    };
  }
  if (r.startsWith('/envios')) return { envios, hayMas: false };
  if (/^\/paquetes\/[0-9a-f-]{36}$/.test(r)) {
    const p = paquetes.find((x) => r.endsWith(x.id)) ?? paquetes[0];
    const e = envios.find((x) => x.id === p.envioId) ?? envios[0];
    return { paquete: p, envio: e, eventos: EVENTOS };
  }
  if (r.startsWith('/paquetes')) return { paquetes, hayMas: false };
  if (r === '/importaciones') return { importaciones: [importacion] };
  if (r === '/importaciones/previsualizar')
    return {
      importacion: {
        id: id(802),
        estado: 'previsualizada',
        nombreArchivo: '义乌早班-12月22日.xlsx',
        total: 48,
        validas: 47,
        procesadas: 0,
      },
      errores: [{ fila: 31, error: '缺少收件地址' }],
      vista: paquetes.slice(0, 6).map((p, n) => ({
        fila: n + 2,
        datos: {
          referenciaExterna: p.referenciaExterna,
          destinatarioNombre: p.destinatarioNombre,
          direccion: p.direccion,
          paquetes: [{}],
        },
        error: null,
      })),
    };
  if (r === '/etiquetas-lote')
    return {
      etiquetas: Array.from({ length: 6 }, (_, n) => etiqueta(n)),
      siguiente: null,
      total: 1200,
    };
  if (r === '/ubicacion-lote/ajuste') return { automatico: false, deFabrica: false };
  if (r === '/manifiestos') return { manifiestos: [manifiesto()] };
  if (r === `/manifiestos/${DATOS.manifiesto.id}`)
    return { manifiesto: manifiesto(), faltan: [], sobrantes: [] };
  if (r === '/lotes') return { lotes };
  if (r === '/rutas') return { rutas: [] };
  if (r.startsWith('/rutas-operativas')) return { rutas };
  if (r === `/rutas/${rutas[0].id}/detalle`) return detalleRuta;
  if (r === '/config-entrega') return { config: { foto: true, firma: false, pin: true } };
  if (r === '/auditoria')
    return {
      eventos: [
        {
          id: 4,
          actor: '林调度',
          accion: 'ruta.asignar',
          objeto: '稠城线路 A',
          creadoEn: '2026-12-22 07:15:00',
        },
        {
          id: 3,
          actor: '孙仓管',
          accion: 'lote.clasificar',
          objeto: '义乌早班 12 月 22 日',
          creadoEn: '2026-12-22 06:40:00',
        },
        {
          id: 2,
          actor: '陈经理',
          accion: 'empresa.editar',
          objeto: '义乌远洋商贸',
          creadoEn: '2026-12-21 18:02:00',
        },
        {
          id: 1,
          actor: '陈经理',
          accion: 'empresa.crear',
          objeto: '义乌远洋商贸',
          creadoEn: '2026-12-01 09:00:00',
        },
      ],
    };
  if (r === '/bloques-abiertos/ajuste') return { encendido: true };
  if (r === `/rutas/${rutas[0].id}/bloque-abierto`) return { bloque: null };
  if (r === `/rutas/${rutas[0].id}/calles`)
    return {
      calles: { fuente: 'estimada', metros: 38400, segundos: 9000 },
      horas: paradas.map((p, n) => ({
        paradaId: p.id,
        llegada: `2026-12-22T0${Math.floor((n * 25) / 60)}:${String((n * 25) % 60).padStart(2, '0')}:00Z`,
      })),
    };
  if (r.startsWith('/envios/') && r.endsWith('/retiro')) return { retiro: null };
  if (r === '/billetera/recargas-locales')
    return {
      config: {
        activas: true,
        minimo: 2000,
        maximo: 500000,
        metodos: ['transferencia', 'zelle'],
        instrucciones: '请转账至 Divoox 客服提供的公司账户，并上传付款凭证。',
        moneda: 'USD',
      },
      recargas: [],
    };
  if (r === `/lotes/${lotes[0].id}/clasificacion`) return CLASIFICACION;
  if (r.startsWith('/operaciones')) return KPIS;
  if (r === '/vehiculos') return { vehiculos: VEHICULOS };
  if (r === '/integraciones')
    return {
      integraciones: [
        {
          id: id(1401),
          url: 'https://erp.example.com/divoox/events',
          eventos: ['paquete.entregado', 'paquete.entrega_fallida'],
          descripcion: '企业 ERP 系统',
          secretoPrefijo: 'whsec_99ab',
          estado: 'activo',
          fallosSeguidos: 0,
          ultimoExitoEn: '2026-12-22 10:41:00',
          motivo: '',
          cola: { pendientes: 0, entregados: 18240, fallidos: 0 },
        },
      ],
      eventosDisponibles: ['paquete.entregado', 'paquete.entrega_fallida', 'paquete.en_transito'],
      activadas: true,
    };
  if (r === '/devoluciones')
    return {
      devoluciones: [
        {
          paqueteId: paquetes[9].id,
          codigoSeguimiento: paquetes[9].codigoSeguimiento,
          codigoEtiqueta: paquetes[9].codigoEtiqueta,
          ruta: '江东线路 D',
          conductor: '司机 赵师傅',
          referenciaExterna: paquetes[9].referenciaExterna,
          motivo: 'ausente',
          proximaAccion: 'devolver',
          entregadoAlCentro: false,
        },
      ],
    };
  if (r.startsWith('/incidencias'))
    return {
      incidencias: [
        {
          id: id(1501),
          codigoSeguimiento: paquetes[9].codigoSeguimiento,
          motivo: 'ausente',
          observaciones: '收件人电话无人接听',
          proximaAccion: 'reintentar',
          estado: 'abierta',
          reintentoAutorizado: false,
          pruebaId: null,
          creadoEn: '2026-12-22 11:20:00',
          rutaId: rutas[0].id,
          ruta: rutas[0].nombre,
          conductor: '司机 王师傅',
        },
      ],
    };
  if (r === '/billetera') return BILLETERA;
  if (r.startsWith('/billetera/movimientos'))
    return {
      movimientos: [
        {
          id: id(1601),
          bolsillo: 'prepago',
          monto: 50000,
          tipo: 'recarga',
          creadoEn: '2026-12-20 09:00:00',
        },
        {
          id: id(1602),
          bolsillo: 'prepago',
          monto: -132,
          tipo: 'comision',
          creadoEn: '2026-12-22 10:41:00',
        },
        {
          id: id(1603),
          bolsillo: 'prepago',
          monto: -132,
          tipo: 'comision',
          creadoEn: '2026-12-22 10:12:00',
        },
      ],
    };
  if (r === '/claves')
    return {
      claves: [
        {
          id: id(1301),
          nombre: '仓储系统 WMS',
          prefijo: 'dvxk_9a1f',
          permisos: ['envios.crear', 'envios.ver'],
          estado: 'activa',
          usos: 18240,
          ultimoUsoEn: '2026-12-22 10:40:00',
        },
        {
          id: id(1302),
          nombre: '商城订单同步',
          prefijo: 'dvxk_7c2e',
          permisos: ['envios.crear'],
          estado: 'activa',
          usos: 5321,
          ultimoUsoEn: '2026-12-22 09:58:00',
        },
      ],
    };
  if (q && metodo === 'GET') return undefined;
  return undefined;
}
