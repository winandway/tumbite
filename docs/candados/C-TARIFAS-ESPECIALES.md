## C-TARIFAS-ESPECIALES · 22 dic 2026

El tabulador no tenía vigencia temporal. El cálculo de 5aa4aa2ae8 usa el precio diurno y redondea el incremento a centavos antes del cargo por servicio. Una orden por país crea filas para sus zonas activas en una sola sentencia condicional. El intervalo incluye el inicio y excluye el fin. Nunca sumar demanda, madrugada o noche al aumento, modificar el tabulador, ni recalcular viajes aceptados al cancelar. La hora de una reserva determina la tarifa. Si cambia la orden antes de pedir, se exige nueva cotización. El canario comprueba la tabla. Probar con tarifasEspeciales.test.ts, TarifasEspeciales.test.tsx y tabuladorVigiaCircuito.test.ts. El caso de El Vigía falló con 403 antes de implementar y pasó con el aumento temporal y su cancelación.

## Control de programación · 22 dic 2026

La primera integración permitía crear aumentos con solo tener el rol. Tres pruebas fallaron antes del cambio, incluidas dos solicitudes que devolvían 201 en lugar de 403. El servidor verifica el rol y exige además el valor explícito 1 en TARIFAS_ESPECIALES_NACIONAL para administración o TARIFAS_ESPECIALES_ZONA para gerentes. Son independientes y nacen apagados. La segunda habilitación alcanza a todos los gerentes activos dentro de sus zonas. No habilitar sin autorización comercial y pruebas de pagos. El panel solo permite programar con puedeProgramar verdadero. Historial, simulación y cancelación autorizada se mantienen. Deshabilitar nuevas altas no cancela tarifas vigentes ni modifica viajes aceptados.

Verificar con tarifasEspeciales.test.ts, TarifasEspeciales.test.tsx y tabuladorVigiaCircuito.test.ts. Localizar el cambio por el primer commit con TARIFAS_ESPECIALES_NACIONAL en apps/servidor/src/env.ts.
