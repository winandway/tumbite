## C-ESTADO-MIEMBRO y C-CLIENTES-GERENTE-OFICIAL · «Mi equipo» con el estado de cada miembro y los clientes del Gerente oficial (2 dic 2026, Richard por Gerencia) — todos los países · servidor, Driver (celular y web) y Docs

- **Qué se pidió:** Yusbaldo (EQUIPOYBH, VE-BOL-GUAYANA) preguntó dónde ve lo que le falta a su gente. Comprobado en producción, solo leyendo: es el Gerente de su equipo (10 miembros) y el servidor ya le manda la vista de Gerente, pero entra con Driver 0.1.82 (29 nov), anterior a las luces y fichas. Con Driver 0.1.86 (publicada el 1 dic) ya las ve. Además se pidió que el cliente nuevo sin código de una ciudad con Gerente oficial quede bajo ese Gerente, sin tocar ganancias.
- **Qué se hizo:**
  - Driver: arriba tres cifras (listos, con pendientes, conectados). Una sola lista con primero los pendientes y, dentro de cada grupo, primero los conectados (`ordenEquipo`). Cada persona con chulito verde o X roja, su bombillo y «Desconectado · hace X» (`haceCuanto`). Al tocarla se abre su ficha: la ficha única de `fichasDe`, su número, Llamar y WhatsApp. Registrados, trabajando y directos pasan a la línea de resumen.
  - Servidor: `vistoEn` de cada miembro se LEE de `repartidores.ubicacion_en`, sin escrituras nuevas.
  - Tabla `clientes_de_gerente`: el cliente sin código (sin `team_code` ni fila en `referidos`) se anota al registrarse, al elegir su ciudad (`aplicarLugar`) y cuando su ciudad abre (`pasarUna`). Es un solo `INSERT … SELECT` que no escribe nada si no aplica. Nunca entra a `miembros_equipo` y no da ganancias.
  - El Gerente oficial ve «Clientes de tu ciudad» con el nombre, si confirmó su celular y si hizo su primer viaje. Sin dinero ni contacto, y la pantalla no promete ganancias.
  - El vínculo se borra con la cuenta del cliente o del Gerente.
- **Pruebas en rojo (comprobadas):**
  - `clientesGerente.test.ts`: anotado al registrarse, la última conexión del miembro y el borrado con la cuenta.
  - `equipoDelLider.test.ts`: el orden, «hace X» y la sección sin dinero.
  - Otro Gerente de la misma ciudad no ve ni el celular de los miembros ni los clientes.
- **Candado visual:** `driver-mi-equipo-gente` (con la ficha abierta) y `driver-mi-equipo-clientes`, con datos neutros. La persona desconectada va sin hora para que la captura no cambie con el reloj.
- **Qué NO tocar:**
  - No meter clientes en `miembros_equipo`: rompe «Registrados» y la comisión del equipo.
  - No mostrar el celular, el correo ni el dinero de los clientes.
  - No escribir nada para medir la conexión: se lee `ubicacion_en`.
  - Las pantallas de alta del conductor no se tocaron.
