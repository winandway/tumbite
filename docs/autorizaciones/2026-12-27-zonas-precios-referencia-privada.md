# Autorización: la referencia privada en «zonas-precios» (C-REFERENCIA-PRIVADA)

Módulo: zonas-precios
Tipo: normal
Autor: sesión de la fila de main (tren)
Ordenó: Gerencia
Cita: «Antes de aceptar, el conductor ve la dirección sin la referencia; al aceptar, completa. […] ALCANCE: también Comida.» (Gerencia, 27 dic 2026)
Commit: 2f950138052

## Qué se cambia

«Populares» deja de mostrar la referencia que alguien escribió para llegar a su casa (`rutas/lugares.ts`). No toca precios, tarifas, zonas ni el punto del mapa.

## Por qué

Antes de aceptar, cualquier conductor que recibía la oferta podía leer cómo entrar a una casa («portón negro», un código) y, en la oferta de viaje, el nombre de un menor o de otra persona. Se vio leyendo el código el 27 dic 2026. No se midió en producción cuántas ofertas llevan referencia: esa cuenta la hace Gerencia.

## Riesgo y consecuencias

Si saliera mal, una dirección popular se vería cortada. Queda un hueco de un día como máximo en listas ya guardadas, que dice el dueño abajo.

## Cómo se vuelve atrás

Revertir el cambio C-REFERENCIA-PRIVADA y publicar. No hay migraciones ni datos que deshacer: solo cambia lo que se muestra. Tarda lo que tarda una publicación.

## Respuesta del dueño

Quién contesta: el investigador, dueño de «zonas-precios». Leí el código. No corrí pruebas ni REA, y no miré producción.
Veredicto: SÍ, con un hueco anotado que no frena el cambio.
Qué gana: «Populares» recién calculada corta la referencia antes de partir la dirección (`apps/servidor/src/rutas/lugares.ts:425`). Ni el título ni el detalle la enseñan, aunque lleve comas. La lista ya guardada se limpia al salir, en título y detalle (`lugares.ts:519-520`), sin escribir en la base. No toca precios, tarifas, zonas ni el punto del mapa.
Qué puede romper: no veo ninguna rotura. Hueco en la lista ya guardada (`lugares.ts:516-521`): no queda limpia si la dirección no tenía coma antes de la referencia y la referencia sí la tenía, como «Calle 3 · Ref.: portón negro, casa azul». Dura como mucho un día desde que se calculó la lista. En el diff revisado no hay prueba de la lista ya guardada. Límite: si alguien escribe «portón negro» dentro de la propia dirección, esto no lo detecta.
¿Puede esperar a la 1.0? No. Es una fuga de privacidad en una lista que ven otras personas y puede incluir cómo entrar a una casa. El arreglo es pequeño y solo afecta el texto que se muestra. El hueco de la lista guardada se cierra solo y no justifica retenerlo.
