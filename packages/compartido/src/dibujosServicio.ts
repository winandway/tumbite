/**
 * C-DIBUJO-DEL-SERVIDOR (14 dic 2026, orden de Richard por Gerencia) — todos los países.
 *
 * Qué pasaba: Driver 0.1.101 y anteriores no traían el dibujo de Motocarro ni de Motocarga, y su
 * tarjeta caía a la caja de Envíos. Los conductores creían que les tocaba subir esas fotos. Con cada
 * servicio nuevo iba a volver a pasar, hasta que la gente actualizara la app.
 *
 * Arreglo: el servidor manda, con cada servicio, la dirección de su dibujo en el almacén. Es el MISMO
 * archivo que ya trae la app (aquí está su ruta en el repositorio; el guion
 * scripts/marca/subir-dibujos-servicio.mjs lo sube tal cual). La app usa primero el del servidor; si no
 * viene o no carga, el suyo; y si no tiene ninguno, un vehículo genérico (nunca la caja de Envíos ni la
 * comida). Así un servicio nuevo sale con su dibujo sin esperar a la tienda.
 */

/** Las apps que dibujan servicios (cada una con sus archivos de siempre). */
export type AppDibujos = 'driver' | 'cliente';

/** La dirección pública donde el servidor entrega los dibujos (del almacén `servicio-dibujo/`). */
export const RUTA_DIBUJOS_SERVICIO = '/datos/servicios/dibujo/';

/** El prefijo de los dibujos en el almacén. */
export const PREFIJO_ALMACEN_DIBUJOS = 'servicio-dibujo/';

/**
 * Cada servicio, con el archivo que ya trae la app (ruta en el repositorio). Un servicio nuevo se
 * agrega aquí y se sube con el guion: las apps ya publicadas lo dibujan solas.
 */
export const DIBUJOS_SERVICIO: Readonly<Record<AppDibujos, Readonly<Record<string, string>>>> = {
  driver: {
    comida: 'apps/repartidor/assets/servicios/comida.webp',
    moto: 'apps/repartidor/assets/servicios/moto.webp',
    carro: 'apps/repartidor/assets/servicios/carro.webp',
    envios: 'apps/repartidor/assets/servicios/envios.webp',
    flex: 'apps/repartidor/assets/servicios/flex.webp',
    carga: 'apps/repartidor/assets/carga/carga-mudanza.png',
    motocarga: 'apps/repartidor/assets/carga/carga-motocarga.png',
    motocarro: 'apps/repartidor/assets/driver/flota-motocarro.webp',
  },
  cliente: {
    comida: 'apps/cliente/assets/inicio/servicio-comida.webp',
    mercado: 'apps/cliente/assets/inicio-nuevo/mercado.webp',
    farmacia: 'apps/cliente/assets/inicio-nuevo/farmacia.webp',
    licores: 'apps/cliente/assets/inicio-nuevo/licores.webp',
    carro: 'apps/cliente/assets/inicio-nuevo/carro.webp',
    moto: 'apps/cliente/assets/inicio-nuevo/moto.webp',
    envios: 'apps/cliente/assets/inicio-nuevo/envios.webp',
    flex: 'apps/cliente/assets/inicio-nuevo/flex.webp',
    motocarro: 'apps/cliente/assets/inicio-nuevo/flota-motocarro.webp',
    agua: 'apps/cliente/assets/inicio/servicio-agua.webp',
    carga: 'apps/cliente/assets/inicio-nuevo/carga-mudanza.png',
    motocarga: 'apps/cliente/assets/inicio-nuevo/carga-motocarga.png',
  },
};

/** «driver-motocarro.webp»: el nombre del archivo en el almacén y en la dirección pública. */
export function archivoDibujoServicio(app: AppDibujos, servicioId: string): string | null {
  const lista = app === 'driver' ? DIBUJOS_SERVICIO.driver : DIBUJOS_SERVICIO.cliente;
  const ruta = new Map<string, string>(Object.entries(lista)).get(servicioId);
  if (!ruta) return null;
  const ext = ruta.endsWith('.png') ? 'png' : 'webp';
  return `${app}-${servicioId}.${ext}`;
}

/** La dirección (relativa al servidor) del dibujo de un servicio, o null si no tiene. */
export function dibujoServicio(app: AppDibujos, servicioId: string): string | null {
  const archivo = archivoDibujoServicio(app, servicioId);
  return archivo ? `${RUTA_DIBUJOS_SERVICIO}${archivo}` : null;
}

/** Lo que el servidor acepta como nombre de dibujo (evita leer otra cosa del almacén). */
export const ARCHIVO_DIBUJO_VALIDO = /^(driver|cliente)-[a-z0-9_]{1,40}\.(webp|png)$/;

/**
 * La dirección completa para la app. `base` es la del servidor (vacía en la web: misma casa). Solo
 * acepta direcciones de la ruta de dibujos: nada de lo que llegue se usa como dirección libre.
 */
export function urlDibujoServicio(base: string, dibujo: string | null | undefined): string | null {
  if (!dibujo || !dibujo.startsWith(RUTA_DIBUJOS_SERVICIO)) return null;
  if (!ARCHIVO_DIBUJO_VALIDO.test(dibujo.slice(RUTA_DIBUJOS_SERVICIO.length))) return null;
  return `${base.replace(/\/+$/, '')}${dibujo}`;
}
