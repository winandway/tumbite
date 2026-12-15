# Próxima función: canal de WhatsApp de zona (anotada, sin construir)

Pedido de Richard por Gerencia, 15 dic 2026. **No se construye todavía.** Se anota aquí para que no se pierda.

## Qué es

Además del grupo de WhatsApp de la zona, un **canal de WhatsApp** (de difusión: la gente lo sigue y lee, no escribe). Sirve para novedades y actualizaciones de la zona.

## Qué debe poder hacer

- Cada Gerente de Zona y cada Gerente de Operaciones registra el enlace del canal de WhatsApp de su zona desde su panel.
- Se puede **cambiar**, **editar** y **quitar**.
- Las apps (conductores, clientes, comercios, según público) muestran un botón **«Seguir el canal»** que abre ese enlace. Sin canal cargado, no se muestra nada.

## Piezas parecidas que ya existen (para copiar el patrón, no inventar)

- `zona_grupo_whatsapp` y `zona_grupos_publico` (`schema.sql`): el enlace del grupo por zona y por público, con quién lo cargó y cuándo.
- `apps/servidor/src/grupoZona.ts`: `grupoDeZona`, `sentenciaGrupoZona`, `leerEnlaceGrupo`.
- `apps/panel/src/panel/DatosEquipoGerente.tsx`: la pantalla donde hoy se cargan los grupos.
- Validación del enlace: `normalizarGrupoWhatsapp` (los canales usan `whatsapp.com/channel/…`, no `chat.whatsapp.com`).

## Antes de construir

- Decidir con Gerencia si el canal es uno por zona o uno por público (conductores, clientes, comercios), como los grupos.
- Decidir quién puede cargarlo: el Gerente de Zona y los de Operaciones (pedido) o solo el de Zona.
- Función de punta a punta: servidor, panel, apps, Docs ES/EN con capturas, prueba en rojo y candado.
