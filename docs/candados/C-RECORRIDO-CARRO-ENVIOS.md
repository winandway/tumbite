## C-RECORRIDO-CARRO-ENVIOS (30 oct 2026) — todos los países

- `e2e/recorrido/envios.spec.ts`: un envío de punta a punta en las apps web (PIN visible para el cliente, «Cancelar el envío», foto del paquete en el Driver, «Llevando el paquete a…» y entrega con el PIN). `e2e/recorrido/carro.spec.ts`: un viaje en Carro (el Driver pide el código y no el casco).
- En el sitio local (que no cuenta como sitio de pruebas) los dos encienden su servicio en la base con `servicios_implementados`, igual que las pruebas del servidor.
- Lo destapó el recorrido: Envíos decía «Llevando a Paula» y «Cancelar el viaje»; arreglado con textos propios y rojo comprobado. Capturas en `docs/capturas/envio-*.png` y `carro-driver-codigo-es.png` (para Docs cuando se enciendan).
