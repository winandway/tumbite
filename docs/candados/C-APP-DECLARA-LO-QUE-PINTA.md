## C-APP-DECLARA-LO-QUE-PINTA · la app dice qué servicios pinta y el servidor responde igual a todo el que declare lo mismo (11 dic 2026, condición del auditor de tiendas) — todos los países · servidor y app de clientes

- **Regla:** el catálogo de servicios (`GET /datos/servicios`) y la campana (`GET /datos/mis-avisos`) aceptan `?pinta=moto,carro`. Con la declaración, el catálogo trae solo esos servicios y la campana no trae pedidos de comida, paquetes ni «próximas aperturas». Sin declaración, todo sigue como siempre. La respuesta depende SOLO de lo declarado: nunca de la cabecera del aparato, de la tienda ni de la cuenta (una cuenta de revisión recibe lo mismo que cualquiera).
- **Dónde:** `apps/servidor/src/loQuePinta.ts` (lee y limpia la declaración), `rutas/servicios.ts`, `rutas/avisos.ts`; en la app, `apps/cliente/src/variante.ts` (`conLoQuePinta`), usada por `inicio/useServicios.ts` e `inicio/useAvisos.ts`.
- **Candado:** `apps/servidor/src/loQuePinta.test.ts`. Rojo comprobado: quitando el filtro del catálogo y el de la campana fallan dos pruebas.
- **Qué NO tocar:** no agregar condiciones por aparato o por cuenta a estas dos rutas (C-REVISOR-SIN-TRATO-ESPECIAL).
