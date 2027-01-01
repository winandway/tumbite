## C-SEGURO-NO-FRENA-MOTO · Aprobar la moto no depende del seguro, y el plazo cerrado sin vehículo vuelve al registrarla (31 dic 2026, conductor real de Guayana trabado en fin de año) — Venezuela y países con plazo que no piden el seguro para empezar; Perú y EE. UU. sin cambios

- **Qué se rompió.** Un conductor con la identidad, el registro, el frente y la placa de su moto aprobados no podía trabajar: «Aprobar» respondía «Primero aprueba el registro y el seguro vigentes del vehículo». Richard: «yo no sé qué tiene que ver el seguro con la placa».
- **Causa real.** Se registró sin vehículo. La vuelta diaria del plazo, a los quince días, solo le vio Comida (que casi no pide papeles) y cerró su plazo como «completo», aunque su fecha seguía por delante. Al registrar después su moto ya no tenía plazo, y sin plazo la base exigía el seguro para aprobarla.
- **Qué se hizo.**
  - `reabrirPlazoConVehiculo` (`plazoPapeles.ts`): al registrar un vehículo con motor, el plazo «completo» que no ha vencido vuelve a «en plazo» con su MISMA fecha. También corre al aprobarlo a mano y cada hora antes de `vehiculosApruebanSolos`, que destraba solo a los que ya estaban así.
  - `plazoCumplido` (`rutas/verificacionConductor.ts`): con una moto o un carro (aprobado o no) y ninguno con sus dos papeles aprobados, el plazo no se da por cumplido.
  - `seguroVaAparte`: donde el país tiene plazo y no pide el seguro para empezar, ni aprobar ni enviar el vehículo miran la póliza, tampoco con el plazo vencido. El disparador `vehiculos_aprobar_exige_documentos` dice lo mismo (`schema.sql` y `esquemaPlazo.ts`); las bases con el viejo lo cambian una vez al arrancar.
  - `exigirPapelesAprobados` (`rutas/servicios.ts`): el error nombra solo el papel que falta.
- **Candado.** `apps/servidor/src/rutas/seguroNoFrenaMoto.test.ts` (siete pruebas; seis en ROJO sin el arreglo). La de aprobar a mano salió de producción el mismo día: aprobada antes de la vuelta del reloj, el plazo seguía cerrado y el reparto no lo tomaba y `seguroEnPlazo.test.ts` al día.
- **Cómo comprobar.** En producción no debe quedar ningún vehículo con motor `en_revision` de Venezuela con identidad, frente, placa y registro aprobados después de una vuelta del reloj.
- **Qué NO tocar.**
  - El reparto (`conductores_elegibles`) sigue pidiendo registro y seguro aprobados al vencer el plazo: aprobar la moto no es dejar trabajar sin póliza para siempre.
  - Reabrir el plazo nunca cambia su fecha ni revive uno vencido.
  - El registro se sigue exigiendo para aprobar fuera del plazo.

## Tercera corrección (31 dic 2026): aprobado y sin ningún servicio encendido — todos los países

- **Qué pasaba:** al aprobar el vehículo se encienden sus servicios, pero una sola vez y solo si en ese
  momento la persona ya los podía activar. Con el plazo cerrado (o sin su cara o su documento) no se
  encendía ninguno, y nadie lo reintentaba. Al conectarse, `encenderTodosAlConectar` (C-CONECTAR-TODO)
  ya los enciende: esto es un respaldo para quien sigue desconectado, no la causa de que alguien conectado
  no reciba viajes.
- **Qué se hizo:** `encenderAprobadosSinServicios`, dentro de `vehiculosApruebanSolos` (cada hora, de a
  25, al azar), lo reintenta con la misma regla de Driver.
- **Qué NO tocar:** solo mira a quien no tiene NINGUNA fila en `preferencias_servicio`. Quien apagó un
  servicio tiene la suya con `activa = 0` y no se toca. No manda avisos ni da regalos.
- **Cómo comprobar:** `seguroNoFrenaMoto.test.ts`, bloque «los servicios que no se encendieron».
