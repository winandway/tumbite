# Autorización: billetera · fase-referencia-obligatoria-23dic (commits 1b1276a2a5 y 3defd9a159)

Módulo: billetera
Tipo: normal
Autor: sesión «Driver señal» (rama fase-referencia-obligatoria-23dic, sobre fase-referencia-unica-retiros-23dic)
Ordenó: Gerencia
Cita: «Referencia obligatoria: SÍ, donde el Gerente paga por pago móvil en Venezuela. Todo pago móvil trae número y los pagos hechos hasta hoy lo llevan. Exígela en el servidor y en la pantalla, con un mínimo de 4 dígitos y el texto «Escribe el número de referencia del comprobante.», y ajusta la guía… Va en commit aparte, con su papel, y no retrasa lo firmado.»
Commit: 3defd9a159

## Qué se cambia

En Venezuela, `pagarRetiroPagoMovil` no marca pagado un retiro si la referencia no tiene al menos 4 dígitos. Se cuentan solo los dígitos: espacios, puntos, guiones y letras no suman. La respuesta es 422, con el campo `referencia` y el código `referencia_falta`. En español dice «Escribe el número de referencia del comprobante.»; en inglés, «Enter the reference number from the receipt.». La comprobación va antes de la sentencia que paga, así que el retiro sigue por pagar.

Puros ceros («0000», «0000-0000») no valen: la referencia limpia, sin los ceros de delante, quedaría vacía y se saltaría la comprobación de repetida. Lo vio el suplente del dueño y va en el segundo commit, con su prueba en ROJO.

La regla vive en una sola pieza, `packages/compartido/src/referenciaPagoMovil.ts`, y la usan el servidor y el panel. En los demás países la referencia sigue opcional.

Fuera del módulo congelado, el commit también cambia:

- el panel del Gerente: la etiqueta sin «(opcional)», y el aviso al tocar «Marcar como pagado» sin el número, con la casilla marcada y sin enviar nada;
- la guía de Docs en español y sus dos capturas;
- las pruebas que pagaban sin referencia, que ahora la escriben;
- el candado C-REFERENCIA-OBLIGATORIA.

Lo del módulo congelado:

```diff
diff --git a/apps/servidor/src/retirosPagoMovil.ts b/apps/servidor/src/retirosPagoMovil.ts
index 8b448b6b94..6fd5d5fc98 100644
--- a/apps/servidor/src/retirosPagoMovil.ts
+++ b/apps/servidor/src/retirosPagoMovil.ts
@@ -1,4 +1,9 @@
-import { bancoVenezuela, equivalenteLocal } from '@tumbite/compartido';
+import {
+  bancoVenezuela,
+  equivalenteLocal,
+  exigeReferenciaPagoMovil,
+  referenciaPagoMovilCompleta,
+} from '@tumbite/compartido';
 import { nuevoId } from './cripto';
 import type { Env } from './env';
 import {
@@ -431,6 +436,14 @@ export async function pagarRetiroPagoMovil(
   const conFondo = f.pais === 'VE' && enBs != null;
   // Tabuladores o saltos de línea pegados se guardan como espacios: la base los limpia igual.
   const referencia = p.referencia.replace(/\s+/g, ' ').trim().slice(0, 40);
+  // C-REFERENCIA-OBLIGATORIA: en Venezuela todo pago móvil trae su número; sin él no se marca pagado.
+  if (exigeReferenciaPagoMovil(f.pais) && !referenciaPagoMovilCompleta(referencia))
+    throw new ErrorDatos(
+      'Escribe el número de referencia del comprobante.',
+      'referencia',
+      422,
+      'referencia_falta',
+    );
   const limpia = referenciaLimpia(referencia);
   const repetida = `?11 <> '' AND EXISTS (SELECT 1 FROM retiros_pago_movil o
       WHERE o.agente_id = ?1 AND o.estado = 'pagado' AND o.id <> ?6
```

## Por qué

Un retiro pagado sin referencia no deja con qué cruzarlo contra el banco, y se salta la comprobación de referencia repetida (C-REFERENCIA-UNICA-RETIRO). Todo pago móvil trae su número. La prueba lo muestra en ROJO con el código de antes: un pago sin referencia, o con «123», se marcaba pagado.

## Riesgo y consecuencias

No cambia montos ni toca el libro, los disparadores o el esquema. Lo que ya está pagado no se toca.

Si saliera mal, pueden pasar dos cosas:

- Un Gerente que escribe la referencia con menos de 4 dígitos no puede marcar el pago. La pantalla le dice qué falta.
- Si un banco diera referencias de menos de 4 dígitos, ese Gerente quedaría frenado. Lo resuelve el equipo, o se baja el mínimo en la pieza única.

## Cómo se vuelve atrás

Se revierten los commits 3defd9a159 y 1b1276a2a5, en ese orden, y se publica por el tren. Tarda minutos. No hay datos que limpiar.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: en Venezuela ningún retiro queda marcado pagado sin un número que se pueda cruzar contra el banco, y ya no se puede saltar la comprobación de repetida dejando la referencia en blanco o en puros ceros.
Qué puede romper: un Gerente cuyo comprobante traiga menos de cuatro dígitos no puede marcar el pago hasta que el equipo lo resuelva, y la regla exige que haya un número, no que sea el verdadero, así que la captura se sigue revisando.
¿Puede esperar a la 1.0?: No, porque es dinero de los conductores: un pago sin referencia se salta la comprobación que evita que una sola transferencia pague dos retiros.
