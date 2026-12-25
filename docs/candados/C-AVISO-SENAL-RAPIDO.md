# C-AVISO-SENAL-RAPIDO — el aviso «tu teléfono dejó de enviar tu ubicación» sale a los 4 minutos

- **Alcance:** todos los países · servidor (no necesita versión de tienda).
- **Por qué (24 dic 2026):** el aviso salía a los 10 minutos. Con el despertar silencioso apagado (C-DESPERTAR-NO-APAGA), es lo único que recupera a un conductor con el rastreo muerto. Datos de producción de hoy: 25 de 61 conectados con ubicación atrasada, 18 de ellos más de 10 minutos.
- **Qué se hizo:** `MINUTOS_AVISO_SIN_SENAL = 4` en `apps/servidor/src/conectadosReales.ts`. Sigue siendo un aviso por corte y como mucho uno por hora (C-SENAL-NO-DESCONECTA y C-AVISO-SIN-CONTRADECIR no cambian). No se desconecta a nadie antes de las dos horas (decisión de Richard, 24 dic: «solo marcar sin señal»).
- **Cambia un candado anterior:** el caso de Jefferson (9 dic) pedía que 7 minutos sin ubicación no avisaran. Ahora el margen sin aviso es de menos de 4 minutos.
- **Cómo comprobar:** `npx vitest run apps/servidor/src/conectadosReales.test.ts`.
- **Qué NO tocar:** no bajarlo de 4 (el latido en espera es de 2 minutos) ni quitar el tope de uno por hora.
