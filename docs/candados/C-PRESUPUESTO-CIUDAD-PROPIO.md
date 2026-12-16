## C-PRESUPUESTO-CIUDAD-PROPIO · el regalo de arranque de una ciudad gasta solo su bolsa, y nadie cobra los 5 $ dos veces (7 dic 2026, canario de regalos en rojo) — Venezuela y países con regalo

- **Qué se rompió.** En producción, el conductor de prueba de Guayana no recibió su regalo: el presupuesto de la ciudad figuraba agotado.
- **Causa real.** La cuenta de «lo dado» sumaba todo `regalo_nuevo` de la ciudad, también el «para todas las cuentas» (C-REGALO-TODAS) y el de campaña. Además, quien recibió los 5 $ como cliente y se hizo conductor con la misma cuenta podía recibirlos otra vez.
- **Qué se hizo.** `saldoConductores.ts`: el presupuesto, el tope del día, el apagado automático y el panel cuentan solo los motivos de la regla de arranque (incluido el dado a mano). `cobroComoCliente` frena el segundo cobro en la regla de ciudad, en «para todas» y en la carga a mano. No se subió ningún presupuesto.
- **Cómo comprobar.** `apps/servidor/src/regaloPresupuestoCiudad.test.ts`; en vivo, el canario de regalos del día en verde.
- **Qué NO tocar.** Un regalo nuevo de conductor lleva su propia bolsa: no se agrega su motivo a `DE_LA_CIUDAD`.
