## C-CAMIONES-DISENO-APROBADO · las pantallas de Camiones son las de la demostración que aprobó Richard (26 dic 2026, Richard por Gerencia) — Venezuela, visible desde cualquier país · app del cliente y Driver

- **La orden de Richard:** «quiero que metas como regla allí que no se rompa el diseño que yo aprobé. Ojo
  con eso. Los botoncitos que palpitan. O sea, como me lo mostraste en el HTML, así lo quiero. Sin romper
  ese diseño. Excepto las imágenes originales, donde tienen que salir las imágenes originales del
  camión… De resto, todo me gustó el diseño, cómo está la forma.»
- **Qué pasaba:** la app funcionaba, pero tenía otros textos, otro orden y otras piezas que la
  demostración: la ciudad se elegía en una hoja aparte, «Aceptar precio» iba en verde y con el monto, el
  flete vivía dentro de una tarjeta, la ganancia tenía la comisión fuera, y faltaban el pie de la lista y
  la hoja de «Carga nueva en…».
- **La regla:** cada pantalla de Camiones lleva la estructura, el orden, los textos y las piezas de su
  pantalla de la demostración. La única diferencia libre es la foto real del camión donde había un
  dibujo. Lo que no se puede igual se queda en `fuera` con su motivo y el dato que falta; no se inventa.
- **Qué se hizo:** `docs/disenos/camiones-demo/referencia.json` guarda los textos y las piezas sacados de
  la demostración, y las pantallas de `apps/cliente/src/camiones/` y `apps/repartidor/src/camiones/` se
  ajustaron a ella. El paso de ahora de la franja verde late con el ritmo de la demostración
  (`BarraQueLate`) y queda quieto con «reducir movimiento».
- **Añadido por orden de Richard del 26 dic:** «Cuánto pesa, más o menos (kg)», opcional, debajo de «Qué
  llevas»; con peso, el aviso va solo a los camiones que pueden con la carga.
- **Cómo comprobar (visto en ROJO):** `npx vitest run apps/cliente/src/camiones apps/repartidor/src/camiones`.
  Con «Aceptar precio» cambiado a «Aceptar», con «Ganas» cambiado a «Tu ganancia» y sin la franja en la
  tarjeta del inicio, fallan tres casos de `disenoAprobado.test.ts`; al restaurar, pasan todos.
- **Qué NO tocar:** la referencia para que una prueba pase (se corrige la app; solo cambia si Richard
  aprueba otro diseño, o al quitar algo de `fuera` porque la app ya lo muestra); el orden de las piezas;
  los textos; el rojo de «Aceptar precio» y el verde de «Enviar mi precio» y «Ya recogí la carga». No se
  agregan pantallas, casillas ni botones de aceptar.
- **Qué falta medir:** nada de esto se ha visto todavía en un teléfono ni en la vista previa. La prueba
  compara textos, orden y piezas leyendo el código; tamaños, colores y espacios se miran en las capturas
  de `scripts/recorrido/capturas-camiones.mjs`.
