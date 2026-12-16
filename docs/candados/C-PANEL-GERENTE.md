## C-PANEL-GERENTE · el panel del Gerente de Zona muestra su equipo en vivo (7 dic 2026, Richard) — todos los países

- **Qué es.** «En vivo» en el inicio de `/es/gerente` y `/manager` (conectados ahora, en carrera, listos, total) y la pestaña con su equipo, filtros, WhatsApp y llamar. Ruta `GET /datos/agent/team`.
- **Pieza única.** Lee `equipoDelLider` (la misma vista de «Mi equipo» en Driver). Solo lee, se refresca cada 30 s con la pestaña a la vista. Sin documentos ni saldos. Solo el Gerente activo de la zona del vendedor (`gerentes_zona`); un vendedor sin cargo no ve equipo.
- **Cómo comprobar.** `apps/servidor/src/panelGerente.test.ts` y `apps/panel/src/agente/Equipo.test.tsx`.
- **Qué NO tocar.** No calcular «conectado» aparte: es `recibiendo` de la barra de activación.
