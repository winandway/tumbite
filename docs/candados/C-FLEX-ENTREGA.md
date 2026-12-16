## C-FLEX-ENTREGA · Sin las pruebas exigidas no hay entrega

- Qué: `configEntrega(empresa, envío)` + `pruebasFaltantes` (`packages/compartido/src/flex.ts`): foto, PIN, firma; «sin contacto» reemplaza PIN y firma pero exige foto. Fotos y firmas van al almacén privado (`flex/<empresa>/<ruta>/<parada>/…`), en la base solo la referencia (`flex_pruebas`); se sirven solo a la empresa dueña con `cache-control: private, no-store`. El PIN se genera una vez, se guarda hash con sal (`flex_pines`) y se verifica en el servidor (5 intentos). La prueba tiene que ser de ESA parada, ruta y conductor.
- Candado: `flexRutas.test.ts` («sin la foto exigida no se entrega», «PIN…», «firma… sin contacto»). Visto en pantalla el 27 oct 2026: «El servidor no aceptó esta acción: Para entregar falta: la foto.»
