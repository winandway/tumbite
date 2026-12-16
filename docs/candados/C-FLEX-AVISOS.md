## C-FLEX-AVISOS · Cada aviso al celular sale una sola vez y sin datos personales

- Qué: `flex/avisosFlex.ts`. Se reserva la clave en `flex_avisos` ANTES de mandar; si ya existía, no se manda. Textos es/en según la cuenta; solo el nombre de la ruta y cuántas paradas. `despues()` usa `waitUntil` (en pruebas espera en línea); un fallo nunca deshace la operación. La app abre «Mi ruta» con `useToqueAviso` (`packages/movil/src/avisos.ts`).
- Candado: `flexFase3.test.ts` («conductor y empresa reciben cada aviso una vez…»), comprobado en rojo quitando la comprobación de la clave.
