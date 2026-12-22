## C-BONO-PASA-A-CONDUCTOR · los 5 $ que recibió como cliente pasan a su saldo de conductor si siguen intactos (7 dic 2026, Richard: «ya intentamos cargarle esos $5 de bono y no se puede») — Venezuela y países con regalo

- **Qué se rompió.** Un conductor de Guayana aprobado mostraba «Bono de bienvenida: 5 USD pendiente» con saldo en cero. Ni el reloj, ni «Dar regalo de arranque», ni la carga a mano con el motivo «Regalo de arranque» le daban el bono.
- **Causa real.** Se registró primero como cliente y al confirmar su celular recibió 5 $ en su Saldo Divoox de cliente. Después se hizo conductor con la misma cuenta. El candado C-PRESUPUESTO-CIUDAD-PROPIO (`cobroComoCliente`) frenaba el bono de conductor por haber cobrado como cliente, aunque esos 5 $ seguían sin usar en un saldo que un conductor no usa. El panel no lo sabía y decía «pendiente» para siempre. Le pasaba a todo cliente que se hacía conductor desde el 7 dic (otro caso: Jean Piero Malavé).
- **Qué se hizo.** `cobroComoCliente` frena solo si el regalo de cliente ya se usó o venció. Si sigue intacto, el bono de conductor entra y, en el MISMO lote, el regalo de cliente se cierra (`sentenciasPasarBonoCliente` en `saldoLotes.ts`: movimiento «ajuste» y consumo «cierre»). Vale para los tres caminos: el regalo de la ciudad (solo o por el equipo), «para todas las cuentas» y la carga a mano. El panel muestra «recibido como cliente» cuando ya lo usó.
- **Cómo comprobar.** `apps/servidor/src/regaloPresupuestoCiudad.test.ts` (C-BONO-PASA-A-CONDUCTOR, en rojo sin el arreglo).
- **Qué NO tocar.** No volver a frenar el bono por el regalo de cliente intacto. No dar el bono de conductor sin cerrar el de cliente en el mismo lote: serían 10 $.

### 22 dic 2026 · Traslado íntegro en todas las ciudades

Al cambiar de pasajero a conductor se cerraba el regalo intacto aunque el bono de destino fuera menor. El registro del pasajero decía «Ajuste del equipo». El 22 de diciembre se revisaron 36 traslados y se compensaron los dos deficitarios con un dólar de prepago cada uno. No se retira un bono mayor.

En saldoLotes.ts se exige el asiento real de la misma cuenta y moneda. El mismo lote transaccional escribe solo la diferencia positiva del cierre recién creado, con referencia única diferencia-bienvenida por carga. La diferencia ya concedida al pasajero conserva carácter promocional y se incluye al calcular el vencimiento del bono de conductor, la ficha y los avisos. Nunca cambiar el historial anterior ni descontar la diferencia del dinero propio.

Prueba en regaloPresupuestoCiudad.test.ts. Antes devolvía 100 en vez de 500 centavos. Ahora entrega 500, al repetir entrega cero y al vencer descuenta una sola vez. Revisar también saldoLotes, flotaRegimen y regaloConductorVence. El commit está en el registro de emergencia de billetera del 22 de diciembre.

La corrección e94d86aa73 y la prueba e3ef2cb74a se comprueban juntas en bonoConductorCandado.test.ts. Si la zona ofrece 1 USD, una cuenta sin regalo previo recibe 1 USD. Con 5 USD intactos de pasajero se registra 1 USD de la zona y 4 USD de diferencia. El total visible de conductor queda en 5 USD y el saldo de pasajero en cero.
