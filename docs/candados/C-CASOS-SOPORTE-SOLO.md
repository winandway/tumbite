## C-CASOS-SOPORTE-SOLO · lo informativo se contesta solo; el dinero, la identidad y la seguridad, nunca (30 dic 2026, orden de Richard) — todos los países · servidor, panel y el guion de casos

- **Orden de Richard (30 dic 2026):** «yo quiero que este flujo se automatice».
- **Qué pasaba:** la IA dejaba la respuesta escrita, pero hasta una pregunta de «cómo se hace» esperaba a que una persona tocara «Enviar».
- **Qué se hizo** (`apps/servidor/src/casosSoporte/envioSolo.ts` y `borrador.ts`):
  - Sale sola si el tema es informativo, de «cómo se hace» o no se entiende y solo pregunta UNA cosa, y si no queda ningún motivo para esperar (`motivosParaEsperar`).
  - Nunca sale sola: dinero, identidad, sanciones, precios, seguridad de personas, legal, quien pide una persona, lo urgente y la pérdida de ubicación (no está resuelta). Lo dice el modelo Y lo comprueba el código por las palabras del caso: basta con uno. Tampoco si algo queda de nuestro lado, si promete, si no se sabe de dónde salió, si trae números o cambios sin comprobar, si un archivo no se pudo leer o si escribió otra dirección.
  - Lo que afirma algo pasa por una segunda revisión independiente; si falla o duda, no sale.
  - Lo detenido queda listo en el panel, con su motivo, y el equipo recibe un correo por mensaje. La gerencia ya tiene el acuse que sale al escribir.
  - Topes en código: 3 seguidas por caso (una respuesta del equipo las pone en cero), 60 al día y los 2 US$ al día de la fase 0. Interruptor `casos_envio_solo` en «Lo aprendido»: nace encendido.
  - Cada una queda en la bitácora (`camila:sola`, marca `sola-<nota>`), se mide a 30 días y se corrige desde el caso o con `caso.mjs anotar --corrige si`. La corrección le enseña a la IA en los casos de esa ciudad.
- **Cómo comprobar:** `envioSolo.test.ts`, `borrador.test.ts` y `Casos.test.tsx`. El 30 dic se quitó cada pieza (los temas delicados, la ubicación sin resolver, la promesa, la fuente, los topes, el interruptor, la segunda revisión, la corrección y demás) y cayeron 35 casos en rojo. Con el modelo de verdad y datos neutros, de nueve mensajes salieron solos dos; dinero, identidad, ubicación y una orden escondida en el mensaje quedaron para el equipo. El modelo manda a veces `"true"` entre comillas: por eso se aceptan las dos formas.
- **Límite conocido:** la lista de palabras se equivoca hacia el lado de esperar al equipo. No se suaviza sin mirar casos reales.
- **Qué NO tocar:** no se quita ningún tema delicado de la lista ni la segunda revisión sin orden de Richard. «Sin resolver» se quita solo cuando la ubicación esté medida en producción. No se le da a la IA ninguna herramienta que cambie algo.
