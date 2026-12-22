## C-PANEL-GERENTE · el panel del Gerente de Zona muestra su equipo en vivo (7 dic 2026, Richard) — todos los países

- **Qué es.** «En vivo» en el inicio de `/es/gerente` y `/manager` (conectados ahora, en carrera, listos, total) y la pestaña con su equipo, filtros, WhatsApp y llamar. Ruta `GET /datos/agent/team`.
- **Pieza única.** Lee `equipoDelLider` (la misma vista de «Mi equipo» en Driver). Solo lee, se refresca cada 30 s con la pestaña a la vista. Sin documentos ni saldos. Solo el Gerente activo de la zona del vendedor (`gerentes_zona`); un vendedor sin cargo no ve equipo.
- **Cómo comprobar.** `apps/servidor/src/panelGerente.test.ts` y `apps/panel/src/agente/Equipo.test.tsx`.
- **Qué NO tocar.** No calcular «conectado» aparte: es `recibiendo` de la barra de activación.

## Seguimiento por zona · 22 de diciembre de 2026

«En vivo» mostraba los diagnósticos de administración y seguía pidiendo atención después de escribir por WhatsApp. El enlace solo abre el chat. No acredita el envío ni permite importar conversaciones anteriores.

Pendientes → Ya lo contacté → Contactados → al desaparecer todos los motivos → Resueltos (7 días).

El servidor agrupa por conductor de la zona seleccionada y comprueba la zona actual. Cada registro en contactos_seguimiento_zona pertenece a un incidente abierto de cuentas_trabadas. La lista de incidentes debe coincidir al guardar. Una incidencia nueva vuelve a requerir atención. Se conserva la primera firma al repetir la solicitud. No cerrar viajes, silenciar alertas automáticas ni modificar cuentas por marcar el contacto.

La vista del gerente recibe motivos y acciones, sin referencias de viaje, diagnóstico de entrega ni versión del dispositivo. Operaciones ve el tipo asignado en la lista, los contadores, la tarea de verificación y el historial. No hereda las otras ciudades, la cartera de deudores ni los importes del equipo del gerente. Los permisos explícitos de soporte y registros mantienen su alcance propio. La copia de la vista se separa por sesión y zona. No sustituir las proyecciones del servidor por ocultar columnas en el navegador.

Comprobar con esperaConTope.test.ts, panelGerente.test.ts, gerentesOperaciones.test.ts, Equipo.test.tsx e HistorialDesconexiones.test.tsx. El flujo fallaba antes por falta del estado y del botón. El cambio principal quedó en 6f5d7ad3c8. Al eliminar la cuenta se limpian sus contactos antes de los incidentes. Verificar con borradoEsquema.test.ts.
