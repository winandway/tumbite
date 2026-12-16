## C-FICHA-SIN-CONTRADICCION: el estado de la ficha sale de la regla del reparto y dice qué falta (21 nov 2026, ficha del primer líder de El Vigía) — todos los países

- **Qué estaba mal:** arriba decía «Conectado, todavía no recibe viajes (nada aprobado ni plazo abierto)» y abajo «Papeles en plazo»; y «Independiente» (el contrato) se leía como si no tuviera línea.
- **Qué se hizo:** `queLeFaltaParaViajes` (`rutas/superadmin.ts`) usa `conductores_elegibles` y, si no recibe, devuelve el primer paso que falta en el orden de esa regla (vehículo, vehículo aprobado, servicio encendido, papeles del servicio, conectarse, servicio abierto en la ciudad). La ficha lo dice en una línea; muestra «Líder de <línea>» o «En la línea <línea>», y el contrato aparte («Contrato: Independiente»).
- **Cómo se comprueba:** `cuentaDelPais.test.ts`, la ficha del líder invitado: `falta: 'sin_vehiculo'` y `linea: { rol: 'lider' }`.
