## C-FLEX-COLA · La cola sin conexión de Flex no duplica ni da por hecho lo no confirmado

- Qué: `crearColaFlex` (`packages/compartido/src/flex.ts`): orden de captura, se detiene sin red, lo rechazado queda en «error» visible hasta descartarlo, un solo sincronizador a la vez; cada acción viaja con su id como `Idempotency-Key` y sus fotos con `<id>:foto`. En la app, «N acciones guardadas esperan señal».
- Candado: `packages/compartido/src/flex.test.ts` («la cola sin conexión sincroniza en orden…»).
