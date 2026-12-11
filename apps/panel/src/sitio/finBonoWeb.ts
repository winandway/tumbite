import { useEffect, useState } from 'react';

/**
 * C-PROMOCIONES-PANEL (C-FIN-BONO-12DIC): la fecha de fin del regalo de bienvenida de los clientes que
 * Richard fija en el panel. La web la lee del servidor (`/datos/publico`) para anunciar el regalo solo
 * mientras sigue: la misma fecha con que el servidor corta la entrega, nunca una constante.
 * `undefined` mientras carga (se usa la de fábrica); `null` = sin corte.
 */
let enCamino: Promise<string | null | undefined> | null = null;

export function leerFinBono(): Promise<string | null | undefined> {
  enCamino ??= fetch('/datos/publico')
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { bonoBienvenida?: { fin: string | null } | null } | null) =>
      d?.bonoBienvenida ? d.bonoBienvenida.fin : undefined,
    )
    .catch(() => undefined);
  return enCamino;
}

export function useFinBono(): string | null | undefined {
  const [fin, setFin] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    void leerFinBono().then((f) => {
      if (vivo) setFin(f);
    });
    return () => {
      vivo = false;
    };
  }, []);
  return fin;
}
