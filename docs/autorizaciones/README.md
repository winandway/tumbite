# Autorizaciones para tocar un módulo congelado

Richard, 15 dic 2026: «ver qué funciona hoy a la perfección… meterle candado, no tocar más. Y para
tocarlo se tiene que decir que va a tener consecuencias».

- La lista de módulos congelados está en `docs/MODULOS-CONGELADOS.json`.
- Tocar una de sus rutas pide, en el mismo cambio, un archivo `AAAA-MM-DD-<modulo>.md (o AAAA-MM-DD-<modulo>-<apellido>.md si hay dos el mismo día)` copiado de
  `PLANTILLA.md`: qué se cambia, por qué, riesgo y consecuencias, cómo se vuelve atrás, quién aprobó
  (Richard o Gerencia) y su cita.
- Quitar un módulo o una ruta de la lista también pide su autorización. Agregar uno no.
- Emergencias: el commit lleva `[emergencia: motivo]` y pasa; su autorización (`Tipo: emergencia`,
  `Commit: <sha>`) tiene que llegar dentro de 24 horas o toda verificación de la nube se pone en rojo.
- Lo revisa `scripts/verify/modulosCongelados.mjs` (candado C-MODULOS-CONGELADOS).
- Los archivos de este directorio no se borran: son el historial de cada vez que se tocó algo estable.
