## C-ENLACE-ENCUENTRA-SU-ESTADO · un enlace sin sesión se busca en la base que tenga su fila (1 ene 2027, antes de mudar Carabobo) — todos los países · servidor

- **Qué se rompió:** Con el estado encendido, el recibo, el viaje compartido, el contrato por firmar y el ticket decían «no existe». No llegó a producción: los estados siguen apagados.
- **Causa real:** Sin sesión la petición entra por la central y la fila vive en el estado.
- **Qué se hizo:** `enlacesPublicos.ts`: lista de enlaces; si la base que atiende no tiene la fila, se pregunta a las demás. Lo mismo para las llaves de punto de venta y de empresa.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `enlacesPublicos.test.ts`; también recorre todas las rutas y se pone rojo con una nueva sin declarar.
- **Qué NO tocar:** Una ruta que escribe antes de contestar 404 no entra en la lista.
