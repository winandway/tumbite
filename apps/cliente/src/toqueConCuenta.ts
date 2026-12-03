import { useCallback, useEffect, useRef } from 'react';
import { router } from 'expo-router';
import { useSesion } from '@tumbite/movil';

/**
 * C-TOQUE-MIENTRAS-CARGA (2 dic 2026, la vuelta 10 de 20 del recorrido de Comida) — todos los países.
 * Lo que solo puede hacer una cuenta (guardar en favoritos, armar un pedido en grupo) se tocaba antes de
 * que la sesión guardada terminara de confirmarse: con `usuario` todavía vacío, la app mandaba a «Entrar»
 * a alguien que SÍ tenía la sesión abierta, y el toque se perdía. Pasa a cualquiera con la red lenta.
 *
 * Ahora hay tres casos:
 * - con cuenta: se hace al instante;
 * - mientras la sesión todavía carga: el toque se guarda y se hace apenas llega la cuenta;
 * - sin cuenta de verdad: se va a «Entrar», como siempre (C-MIRAR-SIN-CUENTA).
 * La acción que se pasa NO vuelve a mirar `usuario`: ese cuidado vive aquí, en un solo lugar.
 */
export function decidirConCuenta(o: { conCuenta: boolean; cargando: boolean }) {
  return o.conCuenta ? 'ahora' : o.cargando ? 'esperar' : 'entrar';
}

export function useConCuenta() {
  const { usuario, cargando } = useSesion();
  const pendiente = useRef<(() => void) | null>(null);
  useEffect(() => {
    const accion = pendiente.current;
    if (!accion) return;
    const que = decidirConCuenta({ conCuenta: Boolean(usuario), cargando });
    if (que === 'esperar') return;
    pendiente.current = null;
    if (que === 'ahora') accion();
    else router.push('/sign-in');
  }, [usuario, cargando]);
  return useCallback(
    (accion: () => void) => {
      const que = decidirConCuenta({ conCuenta: Boolean(usuario), cargando });
      if (que === 'ahora') accion();
      else if (que === 'esperar') pendiente.current = accion;
      else router.push('/sign-in');
    },
    [usuario, cargando],
  );
}
