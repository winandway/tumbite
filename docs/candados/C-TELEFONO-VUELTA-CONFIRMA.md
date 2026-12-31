## C-TELEFONO-VUELTA-CONFIRMA · quien vuelve después de 14 días sí puede confirmar su celular (31 dic 2026, conductora de Puerto Ordaz) — todos los países · servidor

- **Qué se rompió:** el conductor que volvía tras 14 días escribía el código correcto, tocaba «Confirmar» y la pantalla se quedaba igual, sin ningún mensaje. No podía conectarse nunca.
- **Causa real:** el atajo de C-CELULAR-REINTENTO (3 dic) preguntaba si el celular se había confirmado ALGUNA vez. Quien vuelve ya lo confirmó al registrarse: la ruta contestaba que sí sin mirar el código ni renovar la fecha, y la puerta (que pide una confirmación de menos de 14 días) seguía cerrada. La prueba de C-TELEFONO-VUELTA usaba una cuenta que nunca lo había confirmado, por eso no lo vio.
- **Qué se hizo:** `celularYaConfirmado` (telefonoVuelta.ts) solo da por buena una confirmación de menos de `DIAS_SIN_CONECTAR` días, el mismo plazo de `puertaTelefono`. No hace falta actualizar la app.
- **Cómo se comprueba:** `rutas/telefonoVuelta.test.ts` › «quien ya lo confirmó al registrarse hace semanas también puede volver» (en rojo antes: un código equivocado respondía 200).
- **Qué NO tocar:** los dos plazos van juntos. Si cambia el de la puerta, cambia el del atajo (misma constante).
