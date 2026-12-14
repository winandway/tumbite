import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { invitacionDeCookies, invitacionDelReferrer } from '@tumbite/compartido';
import { URL_SERVIDOR } from './servidor';
import { referrerDeInstalacion } from './medicionMeta';

/**
 * C-ENLACE-INVITA-SOLO (14 dic 2026) — todos los países · Divoox y Driver (app y web). La invitación que
 * llegó sola: en Android, la que trae Google Play desde el enlace (Install Referrer); en la web, la que
 * dejó divoox.com/join/<código>; o el código del enlace con que se abrió la app. Solo sirve para decir «Te invitó …» en «Crear cuenta»: el servidor la
 * aplica por su cuenta al crearla, sin que nadie escriba el código.
 */
export type InvitacionGuardada = { codigo: string; nombre: string };

async function codigoGuardado(): Promise<string | null> {
  if (Platform.OS === 'web')
    return typeof document === 'undefined' ? null : invitacionDeCookies(document.cookie);
  return invitacionDelReferrer(await referrerDeInstalacion());
}

const comoNombre = (n: string) =>
  n
    .toLocaleLowerCase('es')
    .replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase('es'));

export function useInvitacionGuardada(
  activa: boolean,
  /** El código del enlace con que se abrió la app (divoox.com/join/<código>), si lo hay. */
  delEnlace?: string | null,
): InvitacionGuardada | null {
  const [inv, setInv] = useState<InvitacionGuardada | null>(null);
  useEffect(() => {
    if (!activa) return;
    let vivo = true;
    void (async () => {
      try {
        const codigo = delEnlace ?? (await codigoGuardado());
        if (!codigo) return;
        const r = await fetch(
          `${URL_SERVIDOR}/datos/publico/invitacion/${encodeURIComponent(codigo)}`,
        );
        if (!r.ok) return;
        const d = (await r.json()) as { invitacion: { nombre?: string } | null };
        if (vivo && d.invitacion?.nombre)
          setInv({ codigo, nombre: comoNombre(d.invitacion.nombre) });
      } catch {
        // Sin red: la cuenta se crea igual y el servidor aplica la invitación por su cuenta.
      }
    })();
    return () => {
      vivo = false;
    };
  }, [activa, delEnlace]);
  return inv;
}
