## C-ENVIO-A-NOMBRE-DE · el envío guarda y enseña a nombre de quién está la compra (17 dic 2026, Gerencia por Richard) — todos los países · cliente, servidor y Driver

- **Qué se rompió:** el formulario de Envíos pedía solo quién recibe. Los clientes de Guayana mandan a buscar compras ya pagadas y el conductor llegaba a la tienda sin saber a nombre de quién decir «vengo a buscar la lámpara de María Molina».
- **Causa real:** faltaba el dato (el estándar de DoorDash Drive y Uber Connect pide nombre de quien entrega y de quien recibe).
- **Qué se hizo:** columna `envios_persona.a_nombre_de` (migración en `esquema.ts`), campo opcional `aNombreDe` en `esquemaPaqueteEnvio`, casilla «Compra o paquete a nombre de» en el paso «Tu paquete» (solo Envíos, nombre y apellido), y Driver lo muestra antes de iniciar (`paquete_a_nombre_de`).
- **Cómo comprobar (en ROJO antes del arreglo):** `apps/servidor/src/rutas/envioANombreDe.test.ts` y `packages/compartido/src/envioANombreDe.test.ts`.
- **Qué NO tocar:** que las apps viejas sigan pidiendo sin el campo (es opcional en el servidor); la casilla no va en Carga ni Motocarga. Cambio de app: va al próximo paquete de tiendas.

## C-ENVIO-PIN-SIN-VENCER (17 dic 2026, Richard) — todos los países · servidor y app cliente

- **Regla de Richard:** quien recibe puede no ser el dueño. Si el dueño no está, otra persona recibe el paquete y el dueño le pasa el PIN por WhatsApp. El PIN NO vence: queda fijo hasta que se entrega. Al entregar, el PIN se destruye; si alguien lo vuelve a usar, se le dice que el paquete ya fue entregado, con fecha y hora.
- **Qué hay:** el PIN no depende del celular de quien lo dice (sirve a quien lo tenga) y no tiene vencimiento por tiempo (solo 5 intentos errados). Al entregar, `entregado_en` lo apaga: el servidor deja de mostrarlo y manda `entregadoEn`; la app cliente enseña «Entregado el …». La app cliente tiene «Compartir el PIN» (hoja de compartir, WhatsApp); el SMS a quien recibe y los textos dicen que se puede pasar.
- **Qué NO tocar:** no ponerle vencimiento al PIN; no atarlo al celular de quien recibe. Falta (no pedido aún): historial completo de la entrega en la página pública del enlace.

**Borrar cuenta (17 dic 2026, auditor de tiendas):** `a_nombre_de` es un dato personal y se vacía con el resto del envío en `borrarCuenta.ts` (prueba: `borradoServicios.test.ts`, en rojo antes del arreglo). El PIN de entrega (`pin_entrega`) es un código de cuatro cifras sin datos de persona: no se borra. Cada columna nueva con nombre o teléfono de una persona entra a la limpieza de `borrarCuenta.ts` en el mismo cambio.
