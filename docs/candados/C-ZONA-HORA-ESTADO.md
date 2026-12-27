## C-ZONA-HORA-ESTADO · una ciudad de Estados Unidos nace con la hora de su estado (26 dic 2026, Gerencia) — Estados Unidos; la corrección en la tarjeta, todos los países · servidor, panel y compartido

- **Fecha:** 26 dic 2026 · **Lo vio:** Gerencia, en producción: Huntsville, Alabama, se abrió sola con la hora
  de Nueva York y va con hora central.
- **Causa real:** la hora de una ciudad nueva salía de su país, y Estados Unidos tiene una sola de fábrica.
- **Qué se hizo:** una sola tabla estado → zona horaria, `packages/compartido/src/horaPorEstado.ts`
  (`horaDeCiudadNueva`). La usan las cuatro puertas donde nace una ciudad: Zonas, abrir un servicio de
  viajes, abrir Comida (las tres por `prepararCiudad`) y la que se abre sola (`zonasAutomaticas.ts`).
- **De dónde sale el estado:** de la región escrita; si no hay, del código de tres partes. La que se abre sola
  tiene código corto: su estado es el que eligieron sus conductores al registrarse (`usuarios.lugar_estado`),
  y su punto, el promedio de sus coordenadas. Sin estado, la franja aproximada de la longitud.
- **Estados con dos horas:** se elige por el punto de la ciudad con recuadros sencillos, no con el mapa
  oficial. Pegado a la línea puede fallar, y por eso la tarjeta pide confirmarla. No hay en el proyecto otra
  fuente de zona horaria por punto, y no se sumó ningún servicio de pago ni dependencia.
- **Dos ciudades con el mismo nombre (Estados Unidos, 26 dic 2026):** la que se abre sola agrupaba por nombre y
  país: Springfield de Illinois y de Massachusetts quedaban en una, con el punto en el medio y la hora de
  cualquiera. Ahora agrupa y busca también por estado; la segunda lleva su estado en el código
  (US-MA-SPRINGFIELD). Una ciudad guardada sin estado recibe a quien la eligió al
  registrarse si su centro cae en ese estado, aunque el equipo lo haya movido; donde los recuadros de dos
  estados se cruzan, además tiene que estar a menos de 150 km. Sin estado del conductor, vale el radio de
  cobertura de la ciudad. Los demás países siguen por nombre. Las que ya se hubieran juntado no se separan solas.
- **Corregir una que ya existe:** en su tarjeta de Zonas, «Corregir hora o cobertura» manda solo lo escrito
  (hora, radio o punto). Solo vale una zona horaria real de la lista IANA; el servidor lo exige en las tres
  puertas. La tarjeta avisa cuando la hora guardada no es la de su estado.
- **Cómo comprobar:** `packages/compartido/src/horaPorEstado.test.ts` (los 50 estados y 30 ciudades),
  `apps/servidor/src/zonaGuardarSinPisar.test.ts` (el caso exacto de Huntsville, con la fila entera),
  `apps/servidor/src/zonasAutomaticas.test.ts` y `apps/panel/src/panel/HoraCobertura.test.tsx`. En pantalla,
  `scripts/recorrido/capturas-hora-zona.mjs`.
- **Qué NO tocar:** no volver a usar `zonaDeFabrica(...).zonaHoraria` para crear una ciudad. No recalcular la
  hora de una ciudad que ya existe: solo la cambia una persona.
- **No cubierto:** las ciudades creadas antes no se corrigen solas; Huntsville la corrige Gerencia desde el
  panel. En otros países con varias horas (México, por ejemplo) sigue la de fábrica del país.
