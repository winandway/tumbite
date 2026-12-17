# Autorizaciones para tocar un módulo congelado

Richard, 15 dic 2026: «ver qué funciona hoy a la perfección… meterle candado, no tocar más. Y para
tocarlo se tiene que decir que va a tener consecuencias».

- La lista de módulos congelados está en `docs/MODULOS-CONGELADOS.json`.
- Riesgo bajo (textos marcados en `bajo` y las guías de Docs): no pide nada.
- Antes que nada contesta el dueño del módulo, en «## Respuesta del dueño»: qué se gana, qué puede
  romperse y si puede esperar a la 1.0 (lo pide la verificación desde los papeles del 18 dic). Si
  puede esperar, va a `docs/DESPUES-DE-LA-1.0.md`. Carta: `docs/DUENOS-DE-MODULO.md`.
- Riesgo medio (la lógica de un módulo): en el mismo cambio, un archivo
  `AAAA-MM-DD-<modulo>.md` (o `AAAA-MM-DD-<modulo>-<apellido>.md` si hay dos el mismo día) copiado de
  `PLANTILLA.md`, y en un commit aparte la revisión del dueño o el suplente del módulo:
  `Revisado-por: <puesto>` y `Cambio: <sha>`.
- Riesgo alto (dinero, migraciones de sus tablas, el propio candado, descongelar): el papel y, en un
  commit aparte, `Aprobado-por: Gerencia` (o Richard) y `Cambio: <sha>`.
- Nadie firma su propio papel (el campo `Autor:`). Un cambio hecho después de firmar pide firma nueva.
- Tocar una dependencia del módulo (librerías, tablas, configuración, permisos) cuenta como tocarlo.
- Emergencias: el commit lleva `[emergencia: motivo]` y pasa siempre; su papel (`Tipo: emergencia`,
  `Commit: <sha>`) llega dentro de 24 horas. Si no llega, se frenan solo los cambios normales de ese
  módulo.
- Hasta el paso a bloqueo (a más tardar el 18 dic 2026) el candado solo avisa.
- Lo revisa `scripts/verify/modulosCongelados.mjs` (candado C-MODULOS-CONGELADOS).
- Los archivos de este directorio no se borran: son el historial de cada vez que se tocó algo estable.
