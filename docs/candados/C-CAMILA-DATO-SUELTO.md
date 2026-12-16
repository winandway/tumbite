## C-CAMILA-DATO-SUELTO · Un número o un dato suelto se entiende (1 dic 2026, Richard por Gerencia) — todos los países

- **Qué pasó.** Camila le mandó por correo a un Gerente de Zona de El Vigía que confirmara su correo. Él contestó por WhatsApp solo con su número. Como no había dado el permiso de IA, Camila respondió «una persona de nuestro equipo te responderá», y nadie lo atendió.
- **Qué se hizo.** `apps/servidor/src/camila/datoSuelto.ts`. Si alguien con cuenta le escribe a Camila solo un teléfono, un correo o un código (con, a lo sumo, unas palabras de relleno), Camila lo entiende SIN IA. Va antes del corte del permiso de IA, así que nada sale al proveedor, y vale en todos los canales:
  - busca SU cuenta, nunca la de otra persona;
  - le dice si ese es su número o su correo; de uno ajeno solo dice los últimos cuatro números del suyo;
  - le dice en qué van su correo, su celular y sus papeles;
  - le reenvía el correo de confirmación, una vez cada 10 minutos;
  - le explica cómo confirmar el celular en la app;
  - ante un código suelto, le pide no compartirlo.
    Sin cuenta en la conversación no hace nada aquí: no se revela si un dato tiene cuenta.
- **Candado.** `apps/servidor/src/camila/datoSuelto.test.ts`. Rojo comprobado: con la llamada apagada en `cerebro.ts`, fallan 3 de 5.
- **Qué NO tocar.** No mover esta pieza después del corte del permiso de IA. No revelar datos de otra cuenta. No quitar el freno de 10 minutos del reenvío.
