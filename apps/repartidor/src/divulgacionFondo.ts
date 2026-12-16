/**
 * C-RASTREO-NO-SE-APAGA: puente entre el servicio de ubicación (que no es una pantalla) y la pantalla
 * propia de la divulgación de Google Play (`piezas/DivulgacionFondo.tsx`, montada en la raíz).
 * Sin la pantalla montada la respuesta es «no»: nunca se pide el permiso de fondo sin divulgación.
 */
export type ModoDivulgacion = 'pedir' | 'ajustes';
type Pedido = { modo: ModoDivulgacion; responder: (acepto: boolean) => void };

let mostrar: ((p: Pedido) => void) | null = null;
let abierta = false;
const oyentes = new Set<(abierta: boolean) => void>();

function fijarAbierta(v: boolean) {
  abierta = v;
  for (const f of oyentes) f(v);
}

export function montarDivulgacion(f: (p: Pedido) => void) {
  mostrar = f;
  return () => {
    if (mostrar === f) mostrar = null;
  };
}

export function pedirDivulgacion(modo: ModoDivulgacion): Promise<boolean> {
  const f = mostrar;
  if (!f) return Promise.resolve(false);
  fijarAbierta(true);
  return new Promise<boolean>((listo) =>
    f({
      modo,
      responder: (acepto) => {
        fijarAbierta(false);
        listo(acepto);
      },
    }),
  );
}

/** Mientras la divulgación está a la vista, ninguna otra hoja se pone encima (la de batería espera). */
export function divulgacionAbierta() {
  return abierta;
}
export function alCambiarDivulgacion(f: (abierta: boolean) => void) {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}
