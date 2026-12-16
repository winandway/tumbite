## C-PLAZO-SIN-TITULO y C-VEHICULO-APRUEBA-SOLO · Con cédula, frente y placa aprobados, trabaja; el título y el seguro se piden dentro del plazo (30 nov 2026, EMERGENCIA, caso Amable VE-TUC-000006) — todos los países con plazo (hoy Venezuela, 30 días)

- **Qué se rompió.** Amable tenía la cédula y las fotos del frente y de la placa aprobadas, pero la ficha decía «Todavía no puede trabajar. Le falta: aprobar su vehículo». El botón «Aprobar» respondía «Primero aprueba el registro y el seguro vigentes del vehículo».
- **Causa real.** El disparador `vehiculos_aprobar_exige_documentos` exigía el título dentro del plazo, salvo en «ciudades piloto», y no había ninguna marcada. Sin la moto aprobada, nada la dejaba en uso ni encendía sus servicios, así que el reparto no lo tomaba. Victor sí trabajaba porque su moto se había dejado en uso a mano.
- **Qué se hizo.**
  - **Para aprobar.** Dentro del plazo vigente, `papelesParaAprobar` (en `plazoPapeles.ts`) ya no pide el título. El seguro solo se pide si su país lo exige para empezar (Perú). El disparador dice lo mismo: el registro no frena si hay `plazo_papeles pr` vigente, tanto en `schema.sql` como en `esquemaPlazo.ts`. `rehacerAprobarVehiculo` cambia una sola vez el disparador viejo.
  - **Para enviar.** Enviar a revisión sin las dos fotos sigue con la regla de antes (`papelesParaEnviar`).
  - **Aprobación automática.** `aprobarVehiculoSiCumple` (en `rutas/servicios.ts`) aprueba solo el vehículo con la cédula aprobada, sus fotos APROBADAS y los papeles de su plazo. Usa la misma `decidirVehiculo` del botón, así que la moto queda en uso, con sus servicios encendidos y el aviso de cuenta activa. Corre al aprobar una foto del vehículo, al aprobar la cédula (`aprobarVehiculosDe`) y cada hora en el reloj (`vehiculos_aprueban_solos`, de a 25).
  - **Ajuste a mano en producción, con auditoría.** Amable quedó con su moto en uso y con moto y envíos encendidos. Se encendieron los servicios que faltaban a otros cuatro conductores: moto a VE-ELV-000011 y VE-TUC-000003, envíos a VE-TUC-000008 y VE-ELV-000013.
- **Candado.** `apps/servidor/src/rutas/plazoSinTitulo.test.ts`, con el caso de Amable. El rojo se comprobó sin el arreglo: fallaron cinco de seis. Las pruebas comprueban cuatro cosas:
  - el botón «Aprobar» funciona sin título en el plazo y da 409 con el plazo vencido;
  - aprobar el frente y la placa con la cédula aprobada aprueba la moto sola y la deja en uso;
  - el robot del reloj la aprueba cuando llega la cédula;
  - el disparador nuevo queda puesto.
- **Cómo comprobar.** En producción, simular la vista `conductores_elegibles` sin la condición `conectado` para el conductor: tiene que salir con moto y envíos.
- **Qué NO tocar.**
  - Al vencer el plazo, el título y el seguro se exigen otra vez: la vista y el disparador los piden.
  - Nunca contar como suficientes las fotos PENDIENTES para la aprobación automática.
  - No dejar en uso un vehículo en revisión sin fotos aprobadas: rompe «la barra dice lo mismo que el reparto» (`activacion.test.ts`).
