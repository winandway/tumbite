## C-VUELTA-VERIFICA (31 oct 2026) — todos los países

- **Qué es:** como DoorDash al volver a la app (capturas de Richard), si el repartidor lleva 14 días o más sin conectarse (su última ubicación), la foto de control se pide SIEMPRE antes de conectarse, aparte de la del azar semanal. Evita que otra persona use una cuenta que estaba quieta (alquiler o robo de cuenta).
- **Sin bucle:** si ya tomó una foto de control en esos 14 días, no se le vuelve a pedir.
- **Dónde:** `apps/servidor/src/rutas/operacion.ts` (`DIAS_PARA_VERIFICAR_AL_VOLVER`). Prueba en `kyc.test.ts` (comprobada en rojo).
