## C-CAMIONES-CUANDO-PAGA · el acuerdo dice cuándo se paga el flete (26 dic 2026, Richard: «Sí, que lo diga») — Venezuela, también con el cliente fuera del país · servidor, app del cliente, Driver y panel

- **Qué se hizo:** el conductor escoge en el acuerdo «Al cargar», «Mitad y mitad» o «Al entregar» (si no toca nada, al entregar). El cliente lo ve con su monto antes de aceptar. Los datos de pago le salen en ese momento.
- **Cuándo es «al cargar»:** cuando el conductor marca que recogió la carga. Nunca al contratar.
- **Desde que se contrata se explica (27 dic, Richard en su mudanza: «debería haber un botón acá»):** mientras no toca pagar, «Tu camión» lleva una tarjeta con cuánto, qué día, cómo y qué falta para que salga «Ya pagué» (`LoQueVasAPagar`). El botón de pagar antes de cargar NO existe: lo decide Richard.
- **Montos:** salen siempre del precio con `partesDePago` (`packages/compartido/src/camiones.ts`), en centavos enteros, y suman el total exacto. No se guardan aparte, para que nunca se contradigan.
- **Mitad y mitad:** dos pagos y dos confirmaciones. «Ya pagué» dice CUÁL pago fue (`parte`), y el segundo no se confirma con el primero en el aire.
- **Si pagó y la carga no llega:** ninguno de los dos cancela, no se cierra solo, y tres días después de su fecha se les pregunta a los dos y le llega un correo al equipo, con lo pagado a la vista en «Camiones por ciudad».
- **Cómo comprobar:** `apps/servidor/src/camiones/cuandoPaga.test.ts`, más las pruebas de Driver, de la app del cliente y de `CamionesZonas.test.tsx`.
- **Qué NO tocar:** (1) Divoox no cobra ni guarda ese dinero: ningún texto promete devolución ni garantía; (2) la comisión se aparta y se cobra igual que antes, no depende de cuándo se paga; (3) no confirmar un pago nunca traba «Salí de viaje» ni «Entregué»; (4) cambiar el momento con el flete contratado pide otro acuerdo.
- **Sin medir:** un pago de verdad entre dos personas.
