## C-ENVIO-A-NOMBRE-DE · el envío guarda y enseña a nombre de quién está la compra (17 dic 2026, Gerencia por Richard) — todos los países · cliente, servidor y Driver

- **Qué se rompió:** el formulario de Envíos pedía solo quién recibe. Los clientes de Guayana mandan a buscar compras ya pagadas y el conductor llegaba a la tienda sin saber a nombre de quién decir «vengo a buscar la lámpara de María Molina».
- **Causa real:** faltaba el dato (el estándar de DoorDash Drive y Uber Connect pide nombre de quien entrega y de quien recibe).
- **Qué se hizo:** columna `envios_persona.a_nombre_de` (migración en `esquema.ts`), campo opcional `aNombreDe` en `esquemaPaqueteEnvio`, casilla «Compra o paquete a nombre de» en el paso «Tu paquete» (solo Envíos, nombre y apellido), y Driver lo muestra antes de iniciar (`paquete_a_nombre_de`).
- **Cómo comprobar (en ROJO antes del arreglo):** `apps/servidor/src/rutas/envioANombreDe.test.ts` y `packages/compartido/src/envioANombreDe.test.ts`.
- **Qué NO tocar:** que las apps viejas sigan pidiendo sin el campo (es opcional en el servidor); la casilla no va en Carga ni Motocarga. Cambio de app: va al próximo paquete de tiendas.
