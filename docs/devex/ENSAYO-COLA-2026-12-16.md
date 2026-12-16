# Ensayo de la cola propia · 16 dic 2026

Fase 2 de la contrapropuesta de Gerencia (sección «Día 3 a 5»). Destinos de ensayo `cola-ensayo/d16` (con la regla
`main-solo-verde` copiada encima) y `cola-ensayo/d16b` (sin regla). Ramas `claude/ensayo-cola/*`, PR 68 a 80.
Todo se borró al terminar. Criterio de salida: **ningún candidato malo entra y ninguno entra dos veces. Cumplido.**

| Caso               | Qué se hizo                                                            | Resultado                                                                                                                              |
| ------------------ | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Dos compatibles    | compat-1 y compat-2 en el mismo tren                                   | Entraron juntas en una candidata verificada (43fa63632e)                                                                               |
| Dos en conflicto   | choque-1 y choque-2 cambian el mismo archivo                           | Entró choque-1; choque-2 salió con «cola-conflicto» y su aviso                                                                         |
| Fallo real         | suma-a y suma-b, verdes solas, rompen una prueba juntas                | El tren salió rojo; cada una volvió sola; suma-a entró. suma-b salió con «cola-rojo»                                                   |
| SHA viejo          | una rama en rojo sobre un main viejo, y otra verde sobre un main viejo | La roja nunca se tomó; la verde se unió sobre la punta y se volvió a verificar antes de entrar                                         |
| Empuje nuevo       | dos empujes a suma-a mientras estaba en la cola                        | La cola solo toma versiones verdes. Entró la verificada (4604f72ae3); la nueva (a34c29283c) siguió en la cola y entró después, una vez |
| Reinicio a mitad   | se canceló la vuelta con la candidata verificándose y se relanzó       | El destino no se movió; la nueva vuelta entró una sola vez. Quedaba la candidata vieja: arreglado                                      |
| Duplicado          | dos PR con el mismo commit                                             | Entró una sola vez; GitHub cerró los dos PR como unidos                                                                                |
| Cambio de workflow | una rama que toca `.github/workflows`                                  | Salió con «cola-a-mano»: la integra Trenes                                                                                             |

## Hallazgos y arreglos (PR 81, candado C-COLA-ENSAYO-16DIC)

1. **La regla y la cola.** Con la regla puesta, un commit sin verify rebota y uno verificado por empuje de rama entra
   (así trabaja Trenes). La candidata de la cola, verificada por un verify lanzado a mano, **rebota**: ese verde no
   cuenta para la regla (comprobado dos veces, la segunda en una prueba controlada). La salida limpia es que la cola
   suba su candidata con la llave de la cuenta del equipo de IA, para que su verify corra como empuje normal. **Nunca
   se pone la marca de verde a mano**: es saltarse la regla.
2. El rechazo de la regla se reportaba como «el destino se movió» y la cola se relanzaba: ahora se distingue y no se relanza.
3. Una rama con un empuje nuevo se daba por integrada aunque su versión nueva no entró: ahora sigue en la cola.
4. Una vuelta cortada dejaba su candidata en origin: ahora la vuelta siguiente la borra.
5. Una prueba de pantalla inestable (`serviciosConectados`, en español) sacó de la cola a una rama buena. No dejó entrar
   nada malo, pero la retrasa.
6. Las vigilancias seguidas de varias sesiones tocaron el tope de consultas de GitHub a las 05:38 UTC: ninguna vigilancia
   más seguida que cada 90 segundos.

## Qué falta para el canario en main

La llave de la cuenta del equipo de IA (guía para Richard en Entregas/Divoox/cuello-de-botella). Hasta entonces Trenes
sigue de integrador y la cola queda ensayada y lista. Nunca dos integradores a la vez.
