## C-CAMIONES-BANNER-EN-SU-PAIS · el banner «Contrata camiones» sale solo donde hay Camiones (27 dic 2026, orden de Gerencia) — todos los países

- **Qué se rompió:** nada; se corrigió a quién le sale. El banner del inicio le salía a toda persona, también en Miami, Novi o Ica, donde no hay camiones.
- **Causa real:** `GET /datos/servicios` mandaba `banner` con solo mirar el interruptor del panel.
- **Qué se hizo:** `banner` es verdadero si el interruptor está encendido Y la zona de la persona es de un país de `PAISES_CAMIONES`. Sin zona, sin banner. El cuadro «Camiones» sigue saliendo a todos: quien está fuera puede contratar para allá.
- **Cómo comprobar (vista en ROJO antes del arreglo):** bloque C-CAMIONES-BANNER-EN-SU-PAIS de `apps/servidor/src/camiones/camiones.test.ts`: Valencia lo ve; Novi, Ica y un punto sin zona no; con el interruptor apagado, nadie. Da dos vueltas seguidas y exige `private, max-age=60`, para que lo guardado de una ciudad no le salga a otra.
- **Qué NO tocar:** no pasar esa respuesta a una caché pública ni decidir el banner en el teléfono.
