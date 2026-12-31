import {
  TOPE_POR_PERSONA_ANUNCIO,
  conteoTrasCerrarlo,
  conteoTrasVerlo,
  guardarConteoAnuncio,
  leerConteoAnuncio,
  puedeSalirHoy,
  type EstadoBurbujaCorte,
} from '@tumbite/compartido';

/**
 * C-BURBUJA-DRIVER (31 dic 2026, autorizado por Richard) — todos los países · Driver Android. La tarjeta
 * que pide «Mostrar sobre otras apps» SOLO a quien el servidor puso en el grupo de la burbuja y no lo ha
 * dado. No frena nada; como mucho dos veces en total, nunca dos días seguidos, y si la cierra o toca el
 * botón no vuelve (C-ANUNCIOS-CON-TOPE). El conteo va en su celular, y una salida solo se gasta cuando la
 * tarjeta estuvo de verdad a la vista: con la hoja cerrada o más abajo de la pantalla no cuenta.
 */
export const LLAVE_TARJETA_BURBUJA = 'divoox:tarjeta-burbuja';

export type AlmacenTarjeta = {
  leer: (k: string) => string | null | Promise<string | null>;
  guardar: (k: string, v: string) => void | Promise<void>;
};

/** Lo que tapan la cabecera y la barra de abajo. */
const BORDE = 96;

/** ¿Se ve de verdad? Más de la mitad de la tarjeta dentro de la pantalla. */
export function estaALaVista(c: { y: number; alto: number; altoVentana: number }): boolean {
  if (!(c.alto > 0)) return false;
  const visto = Math.min(c.y + c.alto, c.altoVentana - BORDE) - Math.max(c.y, BORDE);
  return visto > c.alto / 2;
}

export function crearTarjetaBurbuja(almacen: AlmacenTarjeta) {
  /** El día en que está a la vista: moverse por Driver ese día no gasta la segunda vez. */
  let aLaVista: string | null = null;
  let cerrada = false;
  /** Se comprueba una vez que el celular deja anotar, sin gastar nada. */
  let anota = false;
  const leer = async () => leerConteoAnuncio(await almacen.leer(LLAVE_TARJETA_BURBUJA));
  return {
    /** ¿Se pinta ahora? Si el celular no puede anotar que la vio, no sale: nunca de más. */
    async toca(estado: EstadoBurbujaCorte | null, hoy: string): Promise<boolean> {
      if (estado !== 'sin_permiso' || cerrada) return false;
      if (aLaVista === hoy) return true;
      try {
        const c = await leer();
        if (!puedeSalirHoy(c, TOPE_POR_PERSONA_ANUNCIO, hoy)) return false;
        if (!anota) await almacen.guardar(LLAVE_TARJETA_BURBUJA, guardarConteoAnuncio(c));
        anota = true;
        return !cerrada;
      } catch (e) {
        console.warn('burbuja: no se pudo anotar la tarjeta, no sale', e);
        return false;
      }
    },
    /** La persona la tiene delante: gasta una de las dos. Devuelve si puede seguir pintada. */
    async vista(hoy: string): Promise<boolean> {
      if (cerrada) return false;
      if (aLaVista === hoy) return true;
      try {
        await almacen.guardar(
          LLAVE_TARJETA_BURBUJA,
          guardarConteoAnuncio(conteoTrasVerlo(await leer(), hoy).conteo),
        );
        aLaVista = hoy;
        return !cerrada;
      } catch (e) {
        console.warn('burbuja: no se pudo anotar que se vio, se quita', e);
        cerrada = true;
        return false;
      }
    },
    /** La X o el botón: no vuelve más. */
    async cerrar(): Promise<void> {
      cerrada = true;
      try {
        await almacen.guardar(
          LLAVE_TARJETA_BURBUJA,
          guardarConteoAnuncio(conteoTrasCerrarlo(await leer())),
        );
      } catch (e) {
        console.warn('burbuja: no se pudo anotar el cierre', e);
      }
    },
  };
}

export type TextosBurbuja = { titulo: string; texto: string; activar: string; cerrar: string };

const ES: TextosBurbuja = {
  titulo: 'Vuelve a Driver con un toque',
  texto:
    'Mientras usas otra app, un círculo de Divoox queda en la pantalla para volver a Driver. En la lista de Android, busca Divoox Driver y activa «Mostrar sobre otras apps».',
  activar: 'Activar',
  cerrar: 'Cerrar',
};

const EN: TextosBurbuja = {
  titulo: 'Get back to Driver in one tap',
  texto:
    'While you use another app, a Divoox circle stays on the screen so you can return to Driver. In the Android list, find Divoox Driver and turn on “Display over other apps”.',
  activar: 'Turn on',
  cerrar: 'Close',
};

export const textosBurbuja = (idioma: string): TextosBurbuja => (idioma === 'en' ? EN : ES);
