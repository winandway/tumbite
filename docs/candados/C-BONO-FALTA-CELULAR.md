## C-BONO-FALTA-CELULAR · el bono que espera el celular se dice, y Soporte reenvía el código (2 dic 2026, Richard por Gerencia) — todos los países

- **Qué pasaba.** Nueve clientes reales tenían el saldo en cero porque no habían confirmado su celular, y el panel solo decía «Bono de bienvenida: 5 USD pendiente». Soporte no tenía cómo ayudarlos sin confirmarles el número a mano.
- **Qué se hizo.**
  - Junto al saldo, en la ficha y en la lista de clientes nuevos: «Bono de 5 USD pendiente: falta confirmar su celular» (`partesBono`, compartido).
  - Botón de Soporte «Reenviarle el código de confirmación por WhatsApp» (`ReenviarCodigoCelular.tsx`) sobre `POST /datos/admin/usuarios/:id/telefono/codigo` (permiso `clientes.corregir_correo`). Usa `mandarCodigo` con sus topes de siempre (WhatsApp y SMS de respaldo). SOLO manda el código: no confirma el número ni regala nada; el bono llega solo cuando la persona escribe el código. Queda en `auditoria_admin` (`reenviar_codigo_celular`).
  - En el tablero de Clientes: «Sin celular confirmado: N» (últimos 30 días) que deja la lista solo con esos (`sinCelular=1`).
- **Candados.** `rutas/bonoFaltaCelular.test.ts` y `BonoFaltaCelular.test.tsx` (rojo comprobado sin el arreglo); captura de referencia de Clientes.
- **Qué NO tocar.** El botón nunca confirma el celular ni da el bono: eso es solo de la persona, con su código.
