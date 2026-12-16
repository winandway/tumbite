## C-AVISO-IA-ROBOT · El aviso de IA y la política dicen la verdad sobre el robot de identidad (1 dic 2026, Gerencia por orden de Richard; dictamen del auditor de tiendas del 30 nov) — todos los países · Driver, web, Docs y Camila

- **Qué estaba mal.** Desde que el robot de identidad (C-ROBOT-IDENTIDAD) aprueba solo lo que sale todo en verde, ya no era verdad lo que decían el aviso «Cómo revisamos tus documentos» de Driver, su ajuste en el perfil, Docs («Tu foto de la cara», «Comercios y repartidores verificados») y la política de privacidad: «la decisión siempre la toma una persona» y «no una máquina».
- **Qué dice ahora.** Si todo cuadra, una revisión automática puede aprobar la verificación sin una persona. Nunca rechaza una máquina: lo que no cuadra lo revisa una persona de nuestro equipo. Las fotos de los restaurantes las sigue revisando una persona. Es el texto del dictamen: el primer borrador («Una revisión automática comprueba…») salió NO APTO, porque no decía que una máquina puede aprobar.
- **Permiso al día.**
  - `VERSION_AVISO_IA` vive en `apps/servidor/src/avisoIaVersion.ts` y pasa a `aviso-2026-12-01`.
  - `avisoIaPendiente`: quien contestó una versión anterior lo vuelve a ver una vez, también si dijo «Sí». Su permiso se dio con un texto que ya no es el de hoy (dictamen: Apple 5.1.1 y 5.1.2, divulgación destacada de Google). Se muestra al entrar, nunca en medio de un pedido o un viaje.
  - El robot solo aprueba a quien dio el permiso con el aviso de HOY (`marcados` en `robotIdentidad.ts`).
- **Pruebas.**
  - `avisoIaTextos.test.ts`: ningún archivo promete que siempre decide una persona, y el aviso y la política dicen que puede aprobar.
  - `avisoIaUnico.test.ts` («quien contestó un aviso anterior lo vuelve a ver UNA vez»).
  - `robotIdentidad.test.ts` («no aprueba a quien dio el permiso con el aviso viejo o no lo dio»).
  - Rojo comprobado: tres fallos sin el cambio.
- **Qué NO tocar.** No cambiar una palabra del aviso sin dictamen nuevo y sin subir `VERSION_AVISO_IA`. No volver a prometer que siempre decide una persona mientras el robot esté encendido.
