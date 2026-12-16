# Auditoría de secretos del historial del repositorio — 16 dic 2026

Fase 0 de la contrapropuesta de Gerencia al plan CI/CD. Hecha por la sesión DevEx, **solo lectura**: no se
rotó ni se cambió nada. Este documento no copia ningún valor.

## Cómo se hizo

- Herramienta: gitleaks 8.30.1 con la configuración del repositorio (`.gitleaks.toml`).
- Alcance: el historial completo de todas las ramas (`--log-opts=--all`): 5.329 commits, unos 24,9 GB
  recorridos, 18 minutos y 51 segundos.
- Además: búsqueda en el historial de archivos que nunca deben entrar (`.env`, `.p8`, `.pem`,
  `credentials*`, llaves de cuentas de servicio).

## Resultado

**Ningún secreto expuesto.** 1.543 hallazgos, todos explicados:

- 1.538 «gcp-api-key»: una sola llave, la del mapa de Google para el NAVEGADOR (la misma que guarda
  `~/.config/tumbite/google-maps-web-key`). Aparece dentro de los paquetes compilados de la web y de las
  apps (1.219 en la rama de publicación, 162 y 157 en los paquetes de Expo). Una llave del mapa para el
  navegador es pública por diseño: va dentro de cada página que muestra un mapa.
- 5 «generic-api-key» en dos pruebas del servidor (`lugaresInicio.test.ts` y `reloj.test.ts`): textos de
  ejemplo, no llaves.
- Nunca entró al historial un `.env`, un `.p8`, un `.pem` ni un archivo de credenciales (solo
  `.env.example` y la ficha pública de Google Play).

## Lo único que queda para Gerencia o Richard (no se tocó)

- Comprobar en la consola de Google Cloud que la llave del mapa para el navegador tiene la restricción
  por sitio (HTTP referrer: divoox.com, staging.tumbite.com y las direcciones de las apps) y sus topes
  diarios. Si la tiene, no hay nada que rotar.
