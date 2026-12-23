> **A main nadie empuja directo, tampoco las ramas `codex/*`.** La rama verde se entrega a Trenes (sesión de Claude) y entra en el tren. Un empuje directo durante una verificación obliga a repetirla. Regla de Richard del 9 dic 2026 (trenes).

# Tumbite

Marketplace de reparto de comida tipo DoorDash. Arranca en Miami. Empresa: Windoce LLC.
Las reglas globales de Richard aplican; estas se suman.

## Leer antes de trabajar

- `docs/REQUISITOS.md` — documento madre (modelo de dinero, planes, regalos, niveles, fases).
- `docs/PANTALLAS-Y-PLAN.md` — mapa de pantallas y los 10 pasos de la Fase 1.
- `docs/ROADMAP.md` — el orden de las etapas. No se adelanta nada: una etapa no empieza hasta cerrar la anterior.
- `PENDIENTES.md` — la fila; los 👤 dependen de Richard.
- `CANDADOS.md` — lo que funciona y no se toca.
- `VERIFICAR-PAGOS.md` — estado del circuito de pagos. Se lee ANTES de decir nada sobre cobros.
- `docs/CONTRATO-YADOMINIOS.md` — cómo se publica.

## Colores corporativos (dictado por Richard, 10 oct 2026) — SOLO estos

- Rojo escarlata, dominante: `#FF3008` (el oficial del kit aprobado; `#EB1700` solo como tono más oscuro de apoyo).
- Blanco `#FFFFFF`.
- Gris oscuro Cod Gray `#191919` (textos, cabeceras oscuras, botón secundario fuerte).
- PROHIBIDO el morado y cualquier otro color de marca. Grises neutros solo para bordes y textos suaves.
- Estilo de referencia: Uber Eats (titular grande, buscador de dirección con pin, comida grande a la derecha), con PIZZAS, no hamburguesas.
- Tipografías del manual: Poppins (titulares y botones) y Montserrat (textos).

## Color del dinero en Driver

La función del color prevalece sobre la paleta de marca. Ganancias disponibles, retiros y pagos de Divoox al usuario se muestran en verde. Usa texto blanco sobre verde para el total positivo. No apliques rojo de marca a dinero a favor. El traspaso irreversible a Saldo para viajes es neutro y requiere advertencia. Una deuda no se muestra como ganancia. Ver [candado de la billetera](docs/candados/C-BILLETERA-DRIVER-VIAJES.md).

## Kit de marca oficial

- Carpeta `logo-imagenes-banner-marketing/` (solo en esta computadora, fuera de git por peso). Lo aprobado está en `Tumbite_Kit_Final_Aprobado_v1/` (logo, mascota, variantes, manuales). Leer su `LEEME_PRIMERO.txt` antes de usar nada.
- Reglas del manual: no deformar, rotar, recolorear ni quitar partes de la mascota; margen libre del tamaño de un ojo; usar PNG (el SVG experimental fue RECHAZADO, no usarlo).
- Las versiones para la web (WebP livianos) están en `apps/panel/public/marca/`. Los íconos de las apps se arman con la mascota completa sobre escarlata (cliente), gris oscuro (repartidor) y blanco (restaurante).

## Estructura

- `apps/cliente`, `apps/repartidor`, `apps/restaurante` — tres apps Expo (un solo código compartido). Se instalan dependencias con `npx expo install` dentro de cada app.
- `apps/panel` — paneles web (Vite + React).
- `apps/servidor` — servidor Hono; se empaqueta como `_worker.js`. Rutas bajo `/datos`, NUNCA `/api`.
- `packages/compartido` — marca, idiomas, dinero (siempre en centavos enteros).

## Publicación

- Cuenta de YaDominios Cloud y del dominio tumbite.com: tumbite.com@gmail.com (de Richard). No hace falta ninguna API ni credencial para publicar: el sitio se conecta en el panel con el repo y la rama.
- El sitio sirve la landing pública en «/» y los paneles en «/panel».

- Servidor + panel: YaDominios Cloud, sitio conectado a la rama `yapanel-build` (la llena el Action `publicar`).
- YaDominios Cloud no tiene Durable Objects ni cron: el seguimiento en vivo empieza con consultas cada pocos segundos; si hace falta tiempo real con Durable Objects, esa pieza va directo a Cloudflare (regla de Richard).
- Apps: EAS Build → TestFlight y Google Play, cuenta de Windoce LLC.

## Base de datos: cuidado con los cambios de tablas

- `schema.sql` corre en CADA publicación y solo con `CREATE ... IF NOT EXISTS`. Agregar una columna a una tabla que YA existe en producción NO se aplica solo (en SQLite `ALTER TABLE ADD COLUMN` no es idempotente y rompería la publicación).
- Hasta el primer lanzamiento las tablas nacen completas. Después de lanzar, cada columna nueva se hace con una migración aparte (ruta de admin o la API de consultas de YaDominios con el token del panel), anotada en `CANDADOS.md`.

## Perímetro

- Carpeta: solo `/Users/windocellc/tumbite`.
- GitHub: repositorio `tumbite` de la cuenta conectada en `gh`.
- YaDominios Cloud: solo el sitio `tumbite`.
- Stripe: solo la cuenta de Windoce LLC (modo de prueba hasta probar el circuito completo).
- Nada más existe para la IA en este proyecto.

## LISTA DE ENTREGA: `npm run pre-entrega` ANTES de avisar «lista» a Trenes (REGLA, Richard por Gerencia, 15 dic 2026)

> Motivo: en un día, 9 de unas 16 ramas llegaron a la fila única con un error evitable y se perdieron unas 14 horas (1,3 h solo por una columna que faltaba en la lista de esquema). Richard: «se va a repetir mañana y pasado, y si cambio la sesión se repite». Por eso la lista vive en código, no en la memoria de ninguna sesión.

- Toda rama que se mande a Trenes pasa antes `npm run pre-entrega -- --area=<prefijos de tu tarea>` y **pega su salida en el aviso**. Si algo sale ❌, se arregla ANTES de avisar, no después.
- Qué hace solo: (a) comprueba que la rama incluye el último `origin/main` (si main se movió, se rebasa y se repiten las pruebas: cada rechazo por main movido cuesta 30 min); (b) cruza `schema.sql`, la lista `COLUMNAS` de `apps/servidor/src/esquema.ts` y el canario (`esquemaColumnas.ts`) y falla si una columna nueva de una tabla que ya existe en main no tiene su migración; (c) corre los textos en español e inglés y las pruebas ligadas a lo que tocaste (y el candado visual de datos fijos si tocaste el sitio); (d) lista los archivos que tocaste fuera del área declarada.
- Una columna nueva en una tabla que YA existe se escribe A MANO en `COLUMNAS` de `esquema.ts`, además de `schema.sql`; regenerar `esquemaColumnas.ts` (`node scripts/generar-columnas.mjs`) NO basta. La prueba `esquemaCruce.test.ts` lo exige en la compuerta aunque nadie corra el comando (C-PRE-ENTREGA).
- Si tocaste la conexión del conductor, las apps o el flujo del pedido, revisa también `e2e/recorrido` (los recorridos de punta a punta; 15 dic 2026 la palanca de la foto los dejó en rojo) y repite el comando con `--e2e-revisado`.
- El commit no toca archivos fuera de la tarea.

## Compuertas

`npm run verify` = typecheck + lint + pruebas con cobertura + build + audit. El pre-push lo exige.
La auditoría de seguridad cubre servidor, panel y compartido; los avisos de las herramientas de compilación de Expo están anotados en `CANDADOS.md` (deuda vigilada).

## Verificar el acceso antes de compartir

Antes de enviar o preparar para reenvío un enlace o mensaje sobre una función, comprobar en producción que la cuenta destinataria puede usarla en su zona y con su cargo real. Una página que carga o una prueba simulada no demuestra el acceso de esa persona. Si falta evidencia, informar el bloqueo a Richard sin entregar enlaces ni mensajes para reenviar. Fleet Partner y Gerente de Zona son cargos distintos.

## Control de App Review para Divoox

Antes de cada envío iOS, cambio de ficha, respuesta, video o apelación, convoca a `verificador-apple` y después a `auditor-tiendas`. Sigue ~/Divoox-privado/tiendas/CONTROL-APPLE.md (privado, fuera del repositorio; nunca se sube). Si el especialista aún no aparece, asigna su perfil de [.codex/agents/verificador-apple.toml](.codex/agents/verificador-apple.toml) a un agente de solo lectura. Exige ambos dictámenes APTO para la acción exacta y autorización de Richard. Un cambio de evidencia exige revisar de nuevo. No modifiques cuentas con un hilo abierto.
