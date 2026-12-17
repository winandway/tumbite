# Cómo colorean el día las páginas de estado de los grandes (17 dic 2026)

**Referencia:** githubstatus.com y cloudflarestatus.com (Atlassian Statuspage). **Método:** REA como visitante, sin cuentas (capturas, DOM y red de la página de historial y de la portada) más las rutas públicas `/api/v2/incidents.json` de cada página. Paquete (1,6 MB, guardado fuera del repo en `~/Documents/Entregas/Divoox/pagina-estado/evidencia-rea/` porque trae la llave pública de reCAPTCHA de una página de terceros y el escáner de secretos la marca): `evidencia-rea-2026-12-17-color-barras-estado.json` (huella sha256 `ad0fc9f289d2f188…`).

## Hallazgos

- [REA] Las dos páginas pintan los incidentes con clases por IMPACTO: `impact-none`, `impact-minor`, `impact-major`, `impact-critical`. El color no sale de sumar minutos.
- [OBS] Reparto de impactos en los últimos 50 incidentes publicados: Cloudflare 48 minor, 1 major, 1 none. GitHub 30 minor, 8 major, 11 critical, 1 none. El rojo/crítico es lo menos frecuente; lo normal es amarillo.
- [DOC] Statuspage: el impacto lo declara una persona del equipo al abrir el incidente. [INF] Por eso no publican un umbral automático de minutos.
- [NV] Si el color exacto del día en sus barras de 90 días usa los minutos de «major outage» de cada componente: no se pudo ver en la captura estática.

## Decisión para Divoox

Nuestro impacto lo calcula una máquina, así que hace falta un umbral que haga de «confirmado»: rojo solo con un servicio central (app, Driver, Merchant, despacho, pagos, web, base) con 30 minutos o más de interrupción confirmada en el día (tres mediciones seguidas), medida o de un incidente «mayor». Todo lo demás con algo que contar, amarillo. Los 30 minutos son decisión nuestra, no de Statuspage. Candado C-ESTADO-BARRA-SOSTENIDA.

## Pruebas de aceptación

21 minutos de caída (17 dic) → amarillo; 241 minutos de lentitud (16 dic) → amarillo; 30 minutos en un servicio central → rojo; GPS con 90 minutos → amarillo; incidente mayor de 20 minutos → amarillo y de 45 → rojo.
