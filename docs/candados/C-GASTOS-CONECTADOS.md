## C-GASTOS-CONECTADOS · «Gastos» lee solo lo que se debe a cada proveedor, y lo que no se sabe nunca se muestra como cero (1 ene 2027, Richard: cobros sorpresa) — todos los países · servidor, panel y ayuda interna

- **Qué se rompió:** los cobros de los proveedores llegaban por sorpresa a la tarjeta. «Gastos» solo calculaba los envíos; lo demás se anotaba a mano o no estaba.
- **Qué se hizo:** un conector de SOLO LECTURA por proveedor (`gastosConectores.ts`), la estimación de mapas con nuestros contadores y la tarifa oficial (`gastosMapas.ts`), y una sola pieza que junta todo (`gastosControl.ts`): total del mes, tarjeta, tope, próximo cobro y último pago. Va dentro de `GET /datos/admin/gastos`. El reloj guarda UNA fila por hora (`config.gastos_lecturas`), solo en la central. Cada API y las propuestas de ahorro: `docs/GASTOS-CONECTADOS.md`.
- **Reglas que cuidan las pruebas:**
  - sin llave o con 401 o 403: «falta permiso» y `mesUsd: null`; el total nombra a quien falta;
  - otra moneda no se suma como dólares; una cuenta de Cloudflare que no contesta no deja una suma a medias;
  - la estimación se dice como estimación, y pasar de ella a lo real no cuenta como gasto de hoy;
  - en un prepago el gasto es lo que baja el saldo (una recarga no es gasto);
  - de una tarjeta, solo los últimos cuatro o «PayPal»: el servidor rechaza el número entero en cualquier casilla;
  - un fijo sin monto dice «Falta» y no suma; lo de una sola vez va aparte; un plan conectado y anotado a mano se cuenta una sola vez;
  - anuncios de Meta: se muestra lo CONSUMIDO en el mes y la pantalla lo dice; lo por cobrar va aparte y nunca se suma; un mes sin anuncios es cero, no un error;
  - el tope se cambia en su celda, partiendo de lo guardado en ese momento (no pisa otro cambio);
  - Google Cloud: con la llave puesta y sin primer dato dice «esperando» (con la tabla ya anotada, que no exista sí es un fallo); el mes en curso dice «Parcial» con los días que trae; los créditos se suman dentro de cada renglón, nunca abriéndolos en el FROM; la consulta no corre si leería más de 100 MB;
  - abrir la pantalla no escribe en la base;
  - «Límites que nos pusimos» (Richard: «a veces nos olvidamos de eso») sale de UNA lista, `gastosLimites.ts`, con su texto en los dos idiomas: los nuestros se leen de su constante, su variable o sus ajustes, nunca se copia el número; los de Google van anotados a mano con la fecha de la última comprobación (`GOOGLE_COMPROBADO`); el aviso de gasto de Google dice que avisa y no corta; lo usado hoy solo sale con contador propio y un fallo de lectura nunca es cero; si cada estado lleva su cuenta, se muestra la del que más va. Un límite nuevo que toque dinero entra en esa lista en el mismo cambio.
- **Pruebas (cada una vista en ROJO):** `gastosConectores.test.ts`, `gastosAvisos.test.ts`, `GastosControl.test.tsx`, `gastosLimites.test.ts`, `GastosLimites.test.tsx`.
- **Diseño:** el que aprobó Richard el 1 ene 2027 (total, atención, tabla con barra, próximos cobros, avisos).
- **Qué NO tocar:** nunca un botón que cambie un límite en «Límites que nos pusimos». nunca un conector que pague, recargue o cambie algo. Nunca el texto de error del proveedor en la respuesta (puede traer el número de la cuenta). Nunca montos reales, tarjetas ni números de cuenta en el código: el repositorio es público.
