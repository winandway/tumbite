import { zonaPorUbicacionDelRegistro } from './cuentaPais';
import { type ZonaDeLugar, leerLugarDeFuera, zonaSegunRol } from './lugarEspera';
import type { LugarCuenta } from '@tumbite/compartido';

type Cf = { latitude?: unknown; longitude?: unknown } | undefined;

/**
 * La zona con que nace una cuenta, decidida por el SERVIDOR: la invitación que espera al conductor, el
 * lugar que dijo la persona (validado con el territorio) o la ubicación de la red. Nunca una cabecera
 * del teléfono. La usan el registro y la entrada de las celdas (C-BASE-POR-ESTADO: con esta zona se
 * elige la base del estado donde nace la cuenta), para que las dos decidan lo mismo.
 */
export async function zonaDelRegistro(
  db: D1Database,
  d: { rol: string; lugar: LugarCuenta | null; invitacion: { zonaId: string } | null },
  cf: Cf,
  produccion: boolean,
): Promise<{ zonaId: string | null; zonaLugar: ZonaDeLugar | null }> {
  const zonaLugar = d.lugar ? await zonaSegunRol(db, d.rol, d.lugar, produccion) : null;
  return { zonaId: await elegir(), zonaLugar };
  async function elegir(): Promise<string | null> {
    if (d.rol === 'repartidor')
      return (
        d.invitacion?.zonaId ??
        (d.lugar
          ? (zonaLugar?.id ?? null)
          : // C-SIN-ZONA-VISIBLE: sin invitación, la ciudad de la ubicación del registro (solo si cae
            // en una zona). Si no, «sin zona»: nunca una ciudad por defecto.
            await zonaPorUbicacionDelRegistro(db, cf))
      );
    // C-SIN-CIUDAD-NO-EXISTE: el cliente y el negocio también nacen con la zona de su ciudad (la de su
    // lugar; sin lugar, la de la ubicación del registro).
    return zonaLugar?.id ?? (d.lugar ? null : await zonaPorUbicacionDelRegistro(db, cf));
  }
}

/** La zona de un registro a partir del cuerpo crudo (la entrada de las celdas, antes de la app). */
export async function zonaDelCuerpoDeRegistro(
  db: D1Database,
  cuerpo: unknown,
  cf: Cf,
  produccion: boolean,
): Promise<string | null> {
  const c = (typeof cuerpo === 'object' && cuerpo !== null ? cuerpo : {}) as Record<
    string,
    unknown
  >;
  const rol = typeof c.rol === 'string' ? c.rol : 'cliente';
  const lugar = leerLugarDeFuera(c.lugar);
  // Sin la invitación de línea (C-MODELO-GERENTE-ZONA: las líneas con jefe están apagadas); el
  // registro la sigue mirando dentro de la base elegida.
  return (await zonaDelRegistro(db, { rol, lugar, invitacion: null }, cf, produccion)).zonaId;
}
