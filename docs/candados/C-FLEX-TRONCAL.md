## C-FLEX-TRONCAL · Traslado entre centros (troncal) con su manifiesto y recepción en destino (21 dic 2026, importadora de China) — todos los países · servidor y panel

- **Qué faltaba:** la carga llega a un centro y de ahí sale hacia los demás estados; el paquete no cambiaba de centro ni había constancia del traslado.
- **Qué se hizo:** el manifiesto `tipo = 'troncal'` exige centro de salida distinto del de llegada; solo admite paquetes `registrado_centro` cuyo envío está en el centro de salida; al enviarlo deja el evento `traslado_salida` por paquete y, al recibir en destino, `traslado_llegada` y el envío pasa al centro de llegada (`envios.centro_id`). «En traslado» es el manifiesto troncal `en_camino` sin recibir (`enTrasladoSql`), porque el CHECK de estados del paquete no se puede cambiar sin rehacer la tabla.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `flex/manifiestos.test.ts` («troncal: solo lo del centro de salida…»), en rojo quitando la actualización de `centro_id`.
- **Qué NO tocar:** no agregar un estado nuevo al CHECK de `paquetes` sin migración; no permitir troncal sin centro de salida.
