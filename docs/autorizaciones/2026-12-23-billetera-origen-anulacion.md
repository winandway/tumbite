# Autorización: billetera · fase-origen-anulacion-23dic (commit ebcc2356be)

Módulo: billetera
Tipo: normal
Autor: sesión «Driver señal» (rama fase-origen-anulacion-23dic)
Ordenó: Gerencia
Cita: «que rutas/dinero.ts exponga origen «anulacion_cancelacion» para esa referencia, igual que ya hace con saldo_a_ganancias. No cambies montos, asientos ni la disponibilidad para retirar.»
Commit: ebcc2356be

## Qué se cambia

Es una sola línea en la lista de orígenes de la billetera (GET /datos/billetera). El movimiento con referencia «deuda-viaje:<id>:anulada» sale con origen «anulacion_cancelacion»:

```diff
                    WHEN m.referencia LIKE 'deuda-viaje:%:cobrador' THEN 'cancelacion_cobrada'
+                   -- C-ORIGEN-ANULACION: el equipo anuló ese cargo y le devolvió el descuento.
+                   WHEN m.referencia LIKE 'deuda-viaje:%:anulada' THEN 'anulacion_cancelacion'
```

El mismo commit agrega una prueba y el candado C-ORIGEN-ANULACION.

## Por qué

Al anular a mano un cargo por cancelación, la devolución al conductor llegaba a la app sin origen. Driver la sumaba como un cobro nuevo: con 1400 ganados mostraba 1550. Con el origen, la app de Astra la nombra como devolución. La prueba lo muestra en ROJO con el código de antes.

## Riesgo y consecuencias

Solo cambia una etiqueta en la respuesta. No toca movimientos, el libro, los montos ni lo que se puede retirar. Las apps viejas no conocen ese origen y lo siguen leyendo por su concepto, como hoy. Si saliera mal, lo peor sería una etiqueta equivocada en esa línea del historial.

## Cómo se vuelve atrás

Se revierte el commit ebcc2356be y se publica por el tren. Tarda minutos y no deja datos que limpiar.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la devolución de un cargo por cancelación anulado llega con su nombre, para que la app pueda dejar de sumarla como ganancia; el número no cambia hasta que la app use ese dato.
Qué puede romper: no toca montos ni lo retirable, y una app que no conoce el origen nuevo sigue leyendo la línea por su concepto, así que lo peor es una etiqueta equivocada en el historial.
¿Puede esperar a la 1.0?: No, porque el conductor puede ver como ganado un dinero que solo se le devolvió y sin este dato la app no tiene cómo distinguirlo.
