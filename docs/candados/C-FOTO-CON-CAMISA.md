## C-FOTO-CON-CAMISA · la foto de la cara, que ve el pasajero, no se acepta sin camisa (13 dic 2026, orden de Richard por Gerencia) — todos los países · servidor, panel, Driver y Docs

- **Qué pasaba.** Los conductores se tomaban la foto de perfil sin camisa y nada lo advertía: ni antes de la cámara, ni la lectura, ni el panel.
- **Qué se hizo.**
  - Lectura (`verificacionIa.ts`): la MISMA lectura de la cara devuelve `torsoDescubierto` y `confianzaTorso`. `sinCamisaDe`: `si` (70 o más) pone la foto en rojo; `duda` en amarillo (la ve una persona). El aviso amable es `avisoSinCamisa`.
  - Subida del asistente: la respuesta trae `ia.repetir`; «Usar de todos modos» (`/insistir`) devuelve 409 con el mismo mensaje, también desde un Driver viejo. El robot nunca aprueba una cara roja ni amarilla.
  - Cambio de foto de perfil (`rutas/cambioFoto.ts`): se lee antes de guardarla; sin camisa da 422 con el mensaje amable; con duda queda marcada en la lista del equipo (`posibleSinCamisa`).
  - Fotos ya aprobadas (`fotoCamisa.ts`, tarea horaria `camisa_aprobadas`, de a 25): se leen una vez. A quien salió sin camisa se le pide cambiarla con un aviso amable, una sola vez, SIN bloqueo. Queda «pendiente de cambio» en la tabla `fotos_camisa` hasta que cambie su foto de perfil.
  - Panel: la ficha (cara) y la lista de cambios de foto dicen «Sin camisa» o «Posible sin camisa».
  - Driver: antes de la cámara de la cara (asistente y «Tomar una foto nueva»), la pantalla «Así te verán tus pasajeros» (maqueta aprobada por Richard), con la foto de ejemplo (persona que no existe) y cuatro reglas. Sin camisa solo queda «Repetir».
  - Docs: la guía de la foto de la cara, en los dos idiomas, con la foto de ejemplo.
- **Cómo comprobar.** `npx vitest run apps/servidor/src/fotoCamisa.test.ts apps/repartidor/src/papeles/textosFotoPasajeros.test.ts`. Vista en ROJO el 13 dic: sin la regla fallan las cuatro pruebas del servidor.
- **Qué NO tocar.** Nunca bloquear ni quitar el trabajo a un aprobado por la foto: solo se le pide cambiarla. Nunca rechazar «sin camisa» por duda: con duda decide una persona.
