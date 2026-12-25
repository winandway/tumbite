import { useEffect, useRef, useState } from 'react';
import {
  type Idioma,
  enIdioma,
  formatearMonto,
  nombreTipoComercio,
  skuVisible,
} from '@tumbite/compartido';
import { pedir } from './api';
import { Insignia } from './diseno/Insignia';
import type { Tono } from './diseno/estados';
import { FichaNegocioKyc } from './FichaNegocioKyc';
import { ConexionQrbott } from './ConexionQrbott';
import { AyudaAqui } from './AyudaAqui';

/**
 * C-PERFIL-TIENDA (29 nov 2026, Richard; caso Villa Recarga) — todos los países. El perfil de una
 * tienda en Verificaciones → «Divoox Merchant», con el estándar de Uber Eats Manager y DoorDash
 * Merchant: cabecera (logo, nombre, tipo, zona, dueño y estado), contadores, y pestañas Resumen /
 * Productos / Pedidos / Documentos / Conexiones. Productos tiene buscador, filtros por categoría y
 * estado, foto, precio en dólares y bolívares, existencia y estado. Ficha de estudio:
 * `docs/investigaciones-rea/2026-11-29-perfil-tienda-merchant.md`.
 */
type Perfil = {
  cabecera: {
    id: string;
    nombre: string;
    logo: string;
    tipo: string;
    zona: { id: string; nombre: string } | null;
    pais: string;
    dueno: { nombre: string; telefono: string } | null;
    direccion: string;
    telefono: string;
    abierto: boolean;
    tienda: { id: string; estado: string } | null;
    verificacion: string;
    desde: string;
  };
  contadores: {
    productos: number;
    disponibles: number;
    agotados: number;
    sinFoto: number;
    categorias: number;
    pedidosHoy: number;
    pedidos30: number;
    pedidosEnCurso: number;
    ventas30: number;
  };
  moneda: string;
  tasa: { bsPorUsd: number; fecha: string } | null;
};
type Producto = {
  id: string;
  nombre: string;
  categoria: string;
  imagen: string;
  precio: number | null;
  precioAntes: number | null;
  precioUsd: number | null;
  precioBs: number | null;
  existencias: number | null;
  disponible: boolean;
  sku: string;
  codigoBarras: string;
  marca: string;
  origen: string;
};
type ListaProductos = {
  productos: Producto[];
  categorias: { nombre: string; n: number }[];
  hayMas: boolean;
  pagina: number;
  total: number;
  moneda: string;
};
type Pedido = {
  id: string;
  codigo: string;
  estado: string;
  total: number;
  metodoPago: string;
  creadoEn: string;
  articulos: number;
};
type Pestana = 'resumen' | 'productos' | 'pedidos' | 'documentos' | 'conexiones';
const PESTANAS: Pestana[] = ['resumen', 'productos', 'pedidos', 'documentos', 'conexiones'];
const ESTADOS_FILTRO = ['todos', 'disponible', 'agotado', 'sin_foto'] as const;

const T = {
  es: {
    pestanas: {
      resumen: 'Resumen',
      productos: 'Productos',
      pedidos: 'Pedidos',
      documentos: 'Documentos',
      conexiones: 'Conexiones',
    } as Record<Pestana, string>,
    tienda: {
      aprobado: 'Tienda aprobada',
      pendiente: 'Tienda por aprobar',
      pausado: 'Tienda pausada',
      rechazado: 'Tienda rechazada',
    } as Record<string, string>,
    sinTienda: 'Todavía no llena su tienda',
    verificacion: {
      aprobado: 'Verificación aprobada',
      pendiente: 'Verificación por revisar',
      rechazado: 'Verificación rechazada',
      sin_enviar: 'Verificación sin enviar',
    } as Record<string, string>,
    abierta: 'Abierta',
    cerrada: 'Cerrada',
    sinZona: 'Sin zona',
    dueno: 'Dueño',
    desde: 'En Divoox desde',
    contadores: {
      productos: 'Productos',
      disponibles: 'Disponibles',
      agotados: 'Agotados',
      sinFoto: 'Sin foto',
      pedidosHoy: 'Pedidos hoy',
      pedidos30: 'Pedidos en 30 días',
    },
    ventas30: 'Ventas entregadas en 30 días',
    tasa: (t: string, f: string) => `Tasa del día: ${t} Bs por dólar (${f})`,
    sinTasa: 'Sin tasa del día: los bolívares se muestran cuando el Banco Central la publique.',
    buscar: 'Buscar por nombre, marca, código o SKU',
    todas: 'Todas',
    estados: {
      todos: 'Todos los estados',
      disponible: 'Disponibles',
      agotado: 'Agotados',
      sin_foto: 'Sin foto',
    } as Record<string, string>,
    columnas: {
      foto: 'Foto',
      producto: 'Producto',
      categoria: 'Categoría',
      usd: 'Precio USD',
      bs: 'Precio Bs',
      precio: 'Precio',
      existencia: 'Existencia',
      estado: 'Estado',
    },
    disponible: 'Disponible',
    agotado: 'Agotado',
    sinLimite: 'Sin control',
    deQrbott: 'De QRBott',
    sinProductos: 'Esta tienda todavía no tiene productos.',
    sinProductosAyuda:
      'El negocio los carga desde la app Divoox Merchant (con foto, código de barras o una planilla de Excel) o conectando su QRBott en la pestaña Conexiones.',
    nadaConFiltro: 'Ningún producto coincide con la búsqueda.',
    verMas: 'Ver más productos',
    cargando: 'Cargando…',
    error: 'No pudimos cargar el perfil de la tienda.',
    reintentar: 'Reintentar',
    pedidosColumnas: {
      codigo: 'Pedido',
      fecha: 'Fecha',
      articulos: 'Artículos',
      total: 'Total',
      estado: 'Estado',
    },
    estadoPedido: {
      pago_pendiente: 'Esperando el pago',
      pagado: 'Nuevo',
      aceptado: 'En preparación',
      listo: 'Listo para recoger',
      en_camino: 'En camino',
      entregado: 'Entregado',
      cancelado: 'Cancelado',
    } as Record<string, string>,
    sinPedidos: 'Esta tienda todavía no recibe pedidos.',
    verMasPedidos: 'Ver más pedidos',
    datos: 'Datos de la tienda',
    direccion: 'Dirección',
    telefono: 'Teléfono',
    sinDato: 'Sin escribir',
    productosDe: (n: number) => `${n} productos`,
  },
  en: {
    pestanas: {
      resumen: 'Overview',
      productos: 'Products',
      pedidos: 'Orders',
      documentos: 'Documents',
      conexiones: 'Connections',
    } as Record<Pestana, string>,
    tienda: {
      aprobado: 'Store approved',
      pendiente: 'Store to approve',
      pausado: 'Store paused',
      rechazado: 'Store rejected',
    } as Record<string, string>,
    sinTienda: 'Store not filled in yet',
    verificacion: {
      aprobado: 'Verification approved',
      pendiente: 'Verification to review',
      rechazado: 'Verification rejected',
      sin_enviar: 'Verification not sent',
    } as Record<string, string>,
    abierta: 'Open',
    cerrada: 'Closed',
    sinZona: 'No area',
    dueno: 'Owner',
    desde: 'On Divoox since',
    contadores: {
      productos: 'Products',
      disponibles: 'Available',
      agotados: 'Out of stock',
      sinFoto: 'No photo',
      pedidosHoy: 'Orders today',
      pedidos30: 'Orders in 30 days',
    },
    ventas30: 'Delivered sales in 30 days',
    tasa: (t: string, f: string) => `Today’s rate: ${t} Bs per dollar (${f})`,
    sinTasa: 'No rate today: bolívares show once the Central Bank publishes it.',
    buscar: 'Search by name, brand, barcode or SKU',
    todas: 'All',
    estados: {
      todos: 'All statuses',
      disponible: 'Available',
      agotado: 'Out of stock',
      sin_foto: 'No photo',
    } as Record<string, string>,
    columnas: {
      foto: 'Photo',
      producto: 'Product',
      categoria: 'Category',
      usd: 'Price USD',
      bs: 'Price Bs',
      precio: 'Price',
      existencia: 'Stock',
      estado: 'Status',
    },
    disponible: 'Available',
    agotado: 'Out of stock',
    sinLimite: 'Not tracked',
    deQrbott: 'From QRBott',
    sinProductos: 'This store has no products yet.',
    sinProductosAyuda:
      'The business adds them from the Divoox Merchant app (with a photo, a barcode or an Excel sheet) or by connecting its QRBott in the Connections tab.',
    nadaConFiltro: 'No product matches the search.',
    verMas: 'See more products',
    cargando: 'Loading…',
    error: 'We couldn’t load the store profile.',
    reintentar: 'Try again',
    pedidosColumnas: {
      codigo: 'Order',
      fecha: 'Date',
      articulos: 'Items',
      total: 'Total',
      estado: 'Status',
    },
    estadoPedido: {
      pago_pendiente: 'Awaiting payment',
      pagado: 'New',
      aceptado: 'Preparing',
      listo: 'Ready for pickup',
      en_camino: 'On the way',
      entregado: 'Delivered',
      cancelado: 'Canceled',
    } as Record<string, string>,
    sinPedidos: 'This store hasn’t received orders yet.',
    verMasPedidos: 'See more orders',
    datos: 'Store details',
    direccion: 'Address',
    telefono: 'Phone',
    sinDato: 'Not written',
    productosDe: (n: number) => `${n} products`,
  },
};
type TT = (typeof T)['es'];
const palabra = (tabla: Record<string, string>, clave: string) =>
  new Map(Object.entries(tabla)).get(clave) ?? clave;
const TONO_TIENDA: Record<string, Tono> = {
  aprobado: 'hecho',
  pendiente: 'pendiente',
  pausado: 'apagado',
  rechazado: 'problema',
};
const TONO_PEDIDO: Record<string, Tono> = {
  entregado: 'hecho',
  cancelado: 'apagado',
  pago_pendiente: 'pendiente',
};
const iniciales = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase() ?? '')
    .join('');

/**
 * C-PERFIL-TIENDA: una foto que no carga (la de otro sistema que ya no existe, p. ej. la que manda
 * QRBott) deja las iniciales, nunca el cuadro roto del navegador.
 */
function FotoProducto({
  imagen,
  nombre,
  sinFoto,
}: {
  imagen: string;
  nombre: string;
  sinFoto: string | undefined;
}) {
  const [rota, setRota] = useState(false);
  if (imagen && !rota)
    return (
      <img
        className="perfil-tienda-foto"
        src={imagen}
        alt={nombre}
        loading="lazy"
        onError={() => setRota(true)}
      />
    );
  return (
    <span className="perfil-tienda-foto vacia" aria-label={sinFoto}>
      {iniciales(nombre)}
    </span>
  );
}

function LogoTienda({ logo, nombre }: { logo: string | null | undefined; nombre: string }) {
  const [roto, setRoto] = useState(false);
  return logo && !roto ? (
    <img loading="lazy" decoding="async" src={logo} alt={nombre} onError={() => setRoto(true)} />
  ) : (
    <span>{iniciales(nombre)}</span>
  );
}

export function PerfilTienda({
  id,
  base,
  idioma,
  alCambiar,
}: {
  id: string;
  base: string;
  idioma: Idioma;
  alCambiar?: () => void;
}) {
  const t = enIdioma(T, idioma);
  const lengua = idioma === 'en' ? 'en' : 'es';
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [error, setError] = useState('');
  const [vuelta, setVuelta] = useState(0);
  const [pestana, setPestana] = useState<Pestana>('resumen');
  useEffect(() => {
    let vivo = true;
    pedir<Perfil>('GET', `/datos/admin/kyc/negocio/${id}/perfil`)
      .then((r) => {
        if (!vivo) return;
        if (!r?.cabecera || !r.contadores) throw new Error(t.error);
        setPerfil(r);
        setError('');
      })
      .catch(() => vivo && setError(t.error));
    return () => {
      vivo = false;
    };
  }, [id, vuelta, t.error]);
  const recargar = () => {
    setVuelta((v) => v + 1);
    alCambiar?.();
  };
  if (error)
    return (
      <p className="error-general" role="alert">
        {error}{' '}
        <button type="button" className="enlace" onClick={() => setVuelta((v) => v + 1)}>
          {t.reintentar}
        </button>
      </p>
    );
  if (!perfil) return <p role="status">{t.cargando}</p>;
  const c = perfil.cabecera;
  const n = perfil.contadores;
  const fmt = (x: number) => new Intl.NumberFormat(lengua).format(x);
  return (
    <section className="perfil-tienda" data-testid="perfil-tienda">
      <header className="perfil-tienda-cabecera">
        <div className="perfil-tienda-logo" aria-hidden={c.logo ? undefined : true}>
          <LogoTienda logo={c.logo} nombre={c.nombre} />
        </div>
        <div className="perfil-tienda-identidad">
          <div className="perfil-tienda-titulo">
            <h2 data-testid="perfil-nombre">{c.nombre}</h2>
            <AyudaAqui guia="store-profile-qrbott" idioma={idioma} />
          </div>
          <p className="perfil-tienda-linea">
            <span>{nombreTipoComercio(c.tipo, idioma)}</span>
            <span aria-hidden="true">·</span>
            <span>{c.zona ? c.zona.nombre : t.sinZona}</span>
            {c.dueno ? (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {t.dueno}: {c.dueno.nombre}
                </span>
              </>
            ) : null}
          </p>
          <p className="perfil-tienda-insignias">
            {c.tienda ? (
              <Insignia tono={TONO_TIENDA[c.tienda.estado] ?? 'pendiente'}>
                {palabra(t.tienda, c.tienda.estado)}
              </Insignia>
            ) : (
              <Insignia tono="pendiente">{t.sinTienda}</Insignia>
            )}
            <Insignia tono={c.verificacion === 'aprobado' ? 'hecho' : 'pendiente'}>
              {palabra(t.verificacion, c.verificacion)}
            </Insignia>
            {c.tienda ? (
              <Insignia tono={c.abierto ? 'hecho' : 'apagado'}>
                {c.abierto ? t.abierta : t.cerrada}
              </Insignia>
            ) : null}
          </p>
        </div>
      </header>

      <ul className="perfil-tienda-contadores" data-testid="perfil-contadores">
        {(
          [
            ['productos', n.productos],
            ['disponibles', n.disponibles],
            ['agotados', n.agotados],
            ['sinFoto', n.sinFoto],
            ['pedidosHoy', n.pedidosHoy],
            ['pedidos30', n.pedidos30],
          ] as const
        ).map(([k, v]) => (
          <li key={k}>
            <strong>{fmt(v)}</strong>
            <span>{palabra(t.contadores, k)}</span>
          </li>
        ))}
      </ul>

      <div className="perfil-tienda-pestanas" role="tablist" aria-label={c.nombre}>
        {PESTANAS.map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            id={`pestana-${p}`}
            aria-selected={pestana === p}
            aria-controls={`panel-${p}`}
            className={pestana === p ? 'activa' : undefined}
            onClick={() => setPestana(p)}
          >
            {palabra(t.pestanas, p)}
            {p === 'productos' && n.productos ? (
              <span className="perfil-tienda-cuenta">{fmt(n.productos)}</span>
            ) : null}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`panel-${pestana}`}
        aria-labelledby={`pestana-${pestana}`}
        className="perfil-tienda-panel"
      >
        {pestana === 'resumen' ? (
          <>
            <div className="perfil-tienda-datos">
              <h3>{t.datos}</h3>
              <dl>
                <dt>{t.direccion}</dt>
                <dd>{c.direccion || <span className="suave">{t.sinDato}</span>}</dd>
                <dt>{t.telefono}</dt>
                <dd>{c.telefono || <span className="suave">{t.sinDato}</span>}</dd>
                <dt>{t.ventas30}</dt>
                <dd>{formatearMonto(n.ventas30, perfil.moneda, lengua)}</dd>
                <dt>{t.desde}</dt>
                <dd>{c.desde.slice(0, 10)}</dd>
              </dl>
            </div>
            <FichaNegocioKyc
              id={id}
              base={base}
              idioma={idioma}
              alCambiar={recargar}
              vista="resumen"
            />
          </>
        ) : null}
        {pestana === 'productos' ? (
          <ProductosTienda id={id} t={t} lengua={lengua} perfil={perfil} />
        ) : null}
        {pestana === 'pedidos' ? (
          <PedidosTienda id={id} t={t} lengua={lengua} moneda={perfil.moneda} />
        ) : null}
        {pestana === 'documentos' ? (
          <FichaNegocioKyc
            id={id}
            base={base}
            idioma={idioma}
            alCambiar={recargar}
            vista="documentos"
          />
        ) : null}
        {pestana === 'conexiones' ? (
          <ConexionQrbott id={id} idioma={idioma} alSincronizar={recargar} />
        ) : null}
      </div>
    </section>
  );
}

function ProductosTienda({
  id,
  t,
  lengua,
  perfil,
}: {
  id: string;
  t: TT;
  lengua: 'es' | 'en';
  perfil: Perfil;
}) {
  const [q, setQ] = useState('');
  const [buscado, setBuscado] = useState('');
  const [categoria, setCategoria] = useState('');
  const [estado, setEstado] = useState<(typeof ESTADOS_FILTRO)[number]>('todos');
  const [lista, setLista] = useState<ListaProductos | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    clearTimeout(espera.current);
    espera.current = setTimeout(() => setBuscado(q.trim()), 250);
    return () => clearTimeout(espera.current);
  }, [q]);
  const url = (pagina: number) => {
    const p = new URLSearchParams({ pagina: String(pagina) });
    if (buscado) p.set('q', buscado);
    if (categoria) p.set('categoria', categoria);
    if (estado !== 'todos') p.set('estado', estado);
    return `/datos/admin/kyc/negocio/${id}/productos?${p}`;
  };
  const primera = url(1);
  useEffect(() => {
    let vivo = true;
    pedir<ListaProductos>('GET', primera)
      .then((r) => {
        if (!vivo) return;
        if (!Array.isArray(r?.productos)) throw new Error(t.error);
        setLista(r);
        setError('');
      })
      .catch(() => vivo && setError(t.error));
    return () => {
      vivo = false;
    };
  }, [primera, t.error]);
  const verMas = (pagina: number) => {
    setCargando(true);
    pedir<ListaProductos>('GET', url(pagina))
      .then((r) => {
        if (!Array.isArray(r?.productos)) throw new Error(t.error);
        setLista((antes) =>
          antes ? { ...r, productos: [...antes.productos, ...r.productos] } : r,
        );
      })
      .catch(() => setError(t.error))
      .finally(() => setCargando(false));
  };
  const venezuela = perfil.cabecera.pais === 'VE';
  // El bolívar se escribe «Bs.», como en las apps de Venezuela (igual que textoLocal).
  const dinero = (x: number | null, moneda: string) =>
    x == null
      ? '—'
      : moneda === 'VES'
        ? `Bs. ${new Intl.NumberFormat(lengua === 'en' ? 'en-US' : 'es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(x / 100)}`
        : formatearMonto(x, moneda, lengua);
  const sinNada = lista && lista.total === 0 && !buscado && !categoria && estado === 'todos';
  if (error)
    return (
      <p className="error-general" role="alert">
        {error}
      </p>
    );
  if (sinNada)
    return (
      <div className="perfil-tienda-vacio" data-testid="productos-vacio">
        <p>
          <strong>{t.sinProductos}</strong>
        </p>
        <p className="suave">{t.sinProductosAyuda}</p>
      </div>
    );
  return (
    <div className="perfil-tienda-productos" data-testid="perfil-productos">
      <div className="perfil-tienda-filtros">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t.buscar}
          aria-label={t.buscar}
          data-testid="productos-buscar"
        />
        <select
          value={estado}
          onChange={(e) => setEstado(e.target.value as (typeof ESTADOS_FILTRO)[number])}
          aria-label={t.columnas.estado}
          data-testid="productos-estado"
        >
          {ESTADOS_FILTRO.map((x) => (
            <option key={x} value={x}>
              {palabra(t.estados, x)}
            </option>
          ))}
        </select>
      </div>
      {lista?.categorias.length ? (
        <div className="perfil-tienda-categorias" role="group" aria-label={t.columnas.categoria}>
          {[{ nombre: '', n: lista.total }, ...lista.categorias].map((x) => (
            <button
              key={x.nombre || 'todas'}
              type="button"
              aria-pressed={categoria === x.nombre}
              className={categoria === x.nombre ? 'activa' : undefined}
              onClick={() => setCategoria(x.nombre)}
            >
              {x.nombre || t.todas} <span className="suave">{x.n}</span>
            </button>
          ))}
        </div>
      ) : null}
      {venezuela ? (
        <p className="suave perfil-tienda-tasa">
          {perfil.tasa
            ? t.tasa(
                new Intl.NumberFormat(lengua, { maximumFractionDigits: 2 }).format(
                  perfil.tasa.bsPorUsd,
                ),
                perfil.tasa.fecha,
              )
            : t.sinTasa}
        </p>
      ) : null}
      {lista && !lista.productos.length ? <p className="suave">{t.nadaConFiltro}</p> : null}
      {lista?.productos.length ? (
        <table className="perfil-tienda-tabla" data-testid="productos-tabla">
          <thead>
            <tr>
              <th scope="col">{t.columnas.foto}</th>
              <th scope="col">{t.columnas.producto}</th>
              <th scope="col">{t.columnas.categoria}</th>
              {venezuela ? (
                <>
                  <th scope="col">{t.columnas.usd}</th>
                  <th scope="col">{t.columnas.bs}</th>
                </>
              ) : (
                <th scope="col">{t.columnas.precio}</th>
              )}
              <th scope="col">{t.columnas.existencia}</th>
              <th scope="col">{t.columnas.estado}</th>
            </tr>
          </thead>
          <tbody>
            {lista.productos.map((p) => (
              <tr key={p.id} data-testid={`producto-${p.id}`}>
                <td data-titulo={t.columnas.foto}>
                  <FotoProducto imagen={p.imagen} nombre={p.nombre} sinFoto={t.estados.sin_foto} />
                </td>
                <td data-titulo={t.columnas.producto}>
                  <strong>{p.nombre}</strong>
                  {p.marca || p.sku ? (
                    <small className="suave">
                      {[p.marca, p.codigoBarras || skuVisible(p.sku)].filter(Boolean).join(' · ')}
                    </small>
                  ) : null}
                  {p.origen === 'qrbott' ? <Insignia tono="apagado">{t.deQrbott}</Insignia> : null}
                </td>
                <td data-titulo={t.columnas.categoria}>{p.categoria}</td>
                {venezuela ? (
                  <>
                    <td data-titulo={t.columnas.usd}>{dinero(p.precioUsd, 'USD')}</td>
                    <td data-titulo={t.columnas.bs}>{dinero(p.precioBs, 'VES')}</td>
                  </>
                ) : (
                  <td data-titulo={t.columnas.precio}>{dinero(p.precio, lista.moneda)}</td>
                )}
                <td data-titulo={t.columnas.existencia}>
                  {p.existencias == null ? (
                    <span className="suave">{t.sinLimite}</span>
                  ) : (
                    new Intl.NumberFormat(lengua).format(p.existencias)
                  )}
                </td>
                <td data-titulo={t.columnas.estado}>
                  <Insignia tono={p.disponible ? 'hecho' : 'apagado'}>
                    {p.disponible ? t.disponible : t.agotado}
                  </Insignia>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {lista?.hayMas ? (
        <button
          type="button"
          className="boton secundario chico"
          disabled={cargando}
          onClick={() => verMas(lista.pagina + 1)}
        >
          {t.verMas}
        </button>
      ) : null}
      {!lista ? <p role="status">{t.cargando}</p> : null}
    </div>
  );
}

function PedidosTienda({
  id,
  t,
  lengua,
  moneda,
}: {
  id: string;
  t: TT;
  lengua: 'es' | 'en';
  moneda: string;
}) {
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [pagina, setPagina] = useState(1);
  const [hayMas, setHayMas] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<{ pedidos: Pedido[]; hayMas: boolean }>(
      'GET',
      `/datos/admin/kyc/negocio/${id}/pedidos?pagina=${pagina}`,
    )
      .then((r) => {
        if (!vivo) return;
        if (!Array.isArray(r?.pedidos)) throw new Error(t.error);
        setPedidos((antes) => (pagina > 1 && antes ? [...antes, ...r.pedidos] : r.pedidos));
        setHayMas(Boolean(r.hayMas));
      })
      .catch(() => vivo && setError(t.error));
    return () => {
      vivo = false;
    };
  }, [id, pagina, t.error]);
  if (error)
    return (
      <p className="error-general" role="alert">
        {error}
      </p>
    );
  if (!pedidos) return <p role="status">{t.cargando}</p>;
  if (!pedidos.length)
    return (
      <div className="perfil-tienda-vacio" data-testid="pedidos-vacio">
        <p>
          <strong>{t.sinPedidos}</strong>
        </p>
      </div>
    );
  return (
    <>
      <table className="perfil-tienda-tabla" data-testid="pedidos-tabla">
        <thead>
          <tr>
            <th scope="col">{t.pedidosColumnas.codigo}</th>
            <th scope="col">{t.pedidosColumnas.fecha}</th>
            <th scope="col">{t.pedidosColumnas.articulos}</th>
            <th scope="col">{t.pedidosColumnas.total}</th>
            <th scope="col">{t.pedidosColumnas.estado}</th>
          </tr>
        </thead>
        <tbody>
          {pedidos.map((p) => (
            <tr key={p.id}>
              <td data-titulo={t.pedidosColumnas.codigo}>
                <strong>#{p.codigo}</strong>
              </td>
              <td data-titulo={t.pedidosColumnas.fecha}>{p.creadoEn.slice(0, 16)}</td>
              <td data-titulo={t.pedidosColumnas.articulos}>{p.articulos}</td>
              <td data-titulo={t.pedidosColumnas.total}>
                {formatearMonto(p.total, moneda, lengua)}
              </td>
              <td data-titulo={t.pedidosColumnas.estado}>
                <Insignia tono={TONO_PEDIDO[p.estado] ?? 'pendiente'}>
                  {palabra(t.estadoPedido, p.estado)}
                </Insignia>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {hayMas ? (
        <button
          type="button"
          className="boton secundario chico"
          onClick={() => setPagina((x) => x + 1)}
        >
          {t.verMasPedidos}
        </button>
      ) : null}
    </>
  );
}
