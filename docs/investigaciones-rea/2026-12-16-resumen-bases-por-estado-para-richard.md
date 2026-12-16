# Bases por estado: el resumen

**Fecha:** 16 de diciembre de 2026.
**Para:** Richard.
**Qué es:** cómo queda Divoox con una base de datos por estado, para que una caída tumbe un estado y no el país.

## La idea

Cada estado con movimiento tiene su propia base de datos: Bolívar, Mérida, Carabobo y Aragua. Los demás estados se quedan
en la base central hasta que abran con volumen; ese día reciben la suya. En la central queda lo que es de todo el país:
quién es quién, el equipo, Camila y la configuración.

Si se cae la base de Bolívar, se cae Bolívar. Mérida, Carabobo y Aragua siguen trabajando.

Es el mismo plan de la respuesta técnica: los mismos topes por base y la fase cero, que corre en paralelo. Solo cambia que
las celdas son estados.

## Qué pasa en cada caso

- **Si se cae un estado:** ese estado ve un aviso amable de mantenimiento. Los demás no se enteran.
- **Si se cae la central:** quien ya tenía la app abierta sigue pidiendo y trabajando. No se puede entrar de nuevo ni
  registrarse hasta que vuelva.
- **Un viaje de Valencia a Maracay:** vive en Carabobo, donde empezó. El conductor recoge en su estado y puede dejar al
  pasajero en otro. Las ofertas de otro estado no le llegan.
- **Alguien de Carabobo de visita en Maracay:** por ahora no puede pedir allí sin cambiar su ciudad. El modo visitante se
  construye después.
- **Un conductor que se muda de estado:** su cuenta se muda con todo su dinero, sin viaje abierto. Vuelve a entrar una vez.
- **Una cuenta nueva:** nace en la base de su estado. Lo decide el servidor con la ciudad que la persona eligió, nunca el
  teléfono.

## Lo que ya está hecho

El programa está listo y probado, apagado:

- cada cuenta nueva en su estado;
- la mudanza de un estado, que se verifica saldo por saldo y se puede deshacer;
- el reloj, el respaldo y la salud de cada estado por separado;
- un interruptor por estado en Configuración, que pausa un estado en segundos sin publicar nada.

## Lo que no hace

No protege de un error del programa: todos los estados usan el mismo. Por eso cada estado se enciende por separado, y
cada uno tiene su interruptor.

## El orden

1. **Tú creas las cuatro bases,** primero en el sitio de pruebas.
2. **Pruebas:** se encienden los cuatro estados, se recorre todo y se prueba la vuelta atrás.
3. **Producción, Bolívar primero.** Es el de más movimiento: doscientos treinta y tres viajes y pedidos en la última semana.
   Se enciende de madrugada y se vigila media hora.
4. **Después Mérida, Carabobo y Aragua,** uno por vez, con el mismo cuidado.

Antes de cada estado, Gerencia da el sí.

**Qué dispara el primer estado:** las bases creadas, la prueba en verde y el sí de Gerencia. No espera a que nada se llene.
Es por estabilidad.

**La vuelta atrás:** el interruptor pausa el estado al instante. Si hace falta más, todo se copia de regreso a la central y se
comprueba saldo por saldo.

## El costo

Los dos sitios ya están en el plan más alto de YaDominios. Partir no multiplica el gasto: es el mismo trabajo, repartido.

## Lo único que es tuyo

Crear cuatro bases en el panel de YaDominios Cloud. Primero en el sitio de pruebas, después en el de producción. Los nombres
exactos te los da Gerencia.
