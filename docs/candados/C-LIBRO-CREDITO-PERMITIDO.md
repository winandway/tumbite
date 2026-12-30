## C-LIBRO-CREDITO-PERMITIDO (29 dic 2026) — todos los países · servidor

- **Qué se rompió:** el canario de producción estuvo en rojo desde el 28 dic por la pieza «libro». Un conductor usó el crédito que Divoox le da para la comisión y su prepago quedó bajo cero, dentro de su límite.
- **Causa real:** la pieza contaba como error CUALQUIER prepago negativo. El crédito (C-CREDITO-CONDUCTOR) deja el saldo bajo cero a propósito, y la alarma nunca se enteró. Con el canario siempre en rojo, un fallo de verdad no se distingue.
- **Qué se hizo:** `apps/servidor/src/deudaPermitida.ts` dice hasta dónde puede estar bajo cero cada cuenta (límite de su ciudad o tope de su flota, en su país y moneda). La usan los dos caminos: `saludLibro` y la conciliación del reloj (`finanzas/reloj.ts`).
- **Qué sigue siendo error:** un centavo más allá del límite, el fondo de punto o lo reservado en negativo, otra moneda u otro país, una cuenta que no es de conductor y quien nunca tuvo saldo.
- **Límite conocido:** los frenos (retiro pendiente, señal grave, regalo en revisión, pausa del corte) no vuelven roja una deuda ya tomada con permiso. Esos casos tienen su propia vigilancia.
- **Punto ciego aceptado (dictamen del tesorero):** la regla mira cuánto está el saldo bajo cero, no por qué. Un cobro doble o un débito mal hecho a un conductor que quede dentro de su límite no pone la alarma en rojo. Mejora posterior: permitir el negativo solo hasta lo que sumen sus comisiones y reservas.
- **Puede volver a rojo con deuda legítima:** si el conductor sale de la flota, cambia de país o su ciudad baja el límite después de tomada la deuda.
- **Cómo comprobar:** `npx vitest run apps/servidor/src/libroCreditoSalud.test.ts`. Visto en rojo con el código anterior: cuatro casos fallan.
- **Qué NO tocar:** `deudaPermitida.ts` es solo para la alarma. No se usa para decidir si alguien puede trabajar ni para cobrar; eso es `sqlLimiteCredito`. Si cambia la cuenta del crédito allá, se cambia aquí.
