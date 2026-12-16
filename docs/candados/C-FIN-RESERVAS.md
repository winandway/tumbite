## C-FIN-RESERVAS / C-FIN-COMISION · Se aparta antes de salir; cada paquete se cobra una vez

- Qué: `finanzas/cobrosRuta.ts`. `reservarCobroRuta` (lote atómico que solo entra si alcanza; índice único de una reserva abierta por ruta), `sentenciasCobroEntrega` dentro del lote de la entrega (referencia `comision_flex_paquete:<paquete>`), `ajustarCobroAlSalir`, `cerrarCobroRuta`, `liberarCobroRuta` (lo liberado paga primero la deuda), `recuperarCobrosHuerfanos` en el reloj.
- Candados: `finanzas.test.ts` (ejemplo de 50 / 40 × 0,25, entrega repetida, saldo insuficiente, dos rutas a la vez, liberaciones), comprobados en rojo quitando el control de saldo y con la referencia por paquete al azar.
