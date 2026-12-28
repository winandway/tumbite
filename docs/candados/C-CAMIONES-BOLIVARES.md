## C-CAMIONES-BOLIVARES · al pagar el camión sale el monto en bolívares (28 dic 2026, Richard: «ahí no sale el monto en bolívares en BCB que yo voy a pagar») — Venezuela, también con el cliente fuera del país · servidor y app del cliente

- **Qué se rompió:** la pantalla de pago decía «el equivalente en bolívares a la tasa oficial del día» y no daba el número. La sección Camiones nunca usaba la tasa.
- **Qué se hizo:** el servidor manda `enMano` con lo que le toca pagar ahora al cliente (todo, o la mitad), en `/camiones/contratos/vivo`. La pantalla lo muestra con `MontoEnMano`, la pieza de los viajes: bolívares en grande, la tasa con su fecha y «Copiar monto en bolívares».
- **La tasa es la de los viajes** (`tasaParaFijar`), la vigente al mirar. Sin tasa vigente lo dice en palabras y no da ningún número.
- **Solo muestra:** no cambia el precio en dólares, la comisión ni ningún saldo.
- **Cómo comprobar:** `npx vitest run apps/servidor/src/camiones/cuandoPaga.test.ts apps/cliente/src/camiones/datosDelServidor.test.ts`. ROJO visto quitando el dato del servidor, quitando la pieza de la pantalla y enseñando el monto de otro pago.
- **Qué NO tocar:** ni cálculo propio ni otra lectura de tasa; no enseñar los bolívares si su monto en dólares no es el que la pantalla pide pagar.
- **Límites:** la tasa no se guarda con el flete: si paga otro día, sale la de ese día. El camionero todavía ve solo dólares en Driver.
