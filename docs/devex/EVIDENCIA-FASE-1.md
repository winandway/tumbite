# Fase 1 sin cuello de botella — antes y después (16 dic 2026)

Sesión DevEx, por orden de Gerencia. Rama `fase-devex-sin-cuello`. Cifras medidas en esta Mac y en un
laboratorio (clon compartido del repositorio real), salvo donde se dice otra cosa.

## a) Ganchos centrales (C-GANCHOS-CENTRALES)

|                                         | Antes (115 copias vivas)                                          | Después                                                    |
| --------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------- |
| Commit                                  | 44 con pruebas en la fila de la máquina, 64 ligero, 7 sin ganchos | todos: formato y secretos de lo preparado                  |
| Ruta de ganchos                         | 53 relativa, 60 a la carpeta principal (otra rama), 2 a tumbite   | una absoluta en la carpeta común, desde origin/main        |
| Commit de una rama vieja                | la compuerta de su rama, en fila                                  | 1,3 a 2,3 s (tres ramas viejas reales)                     |
| `npm install` (husky)                   | pisaba la ruta de todas                                           | el siguiente gancho la repara; `prepare` ya no corre husky |
| Primer empuje de una copia sin paquetes | fallaba con paquetes de otra rama                                 | instala sola (19 s) y corre el pre-push ligero (92 s)      |

## c) Un archivo por candado y por novedad

|                                                          | Antes                                                    | Después                                    |
| -------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------ |
| CANDADOS.md                                              | 2,9 MB, 12.507 líneas, lo tocaban el 75 % de los commits | índice generado de 267 KB; 1.314 archivos  |
| Líneas perdidas en la migración                          | —                                                        | 0 (reconstrucción idéntica, byte a byte)   |
| Tren de cinco ramas con candado y novedad                | 4 de 5 uniones chocaban                                  | 0 choques, 2 s                             |
| Rama vieja que escribe arriba del CANDADOS.md de siempre | choque a mano                                            | se une sola y su candado pasa a su archivo |

## b) La Mac (C-ESTADO-MAC, C-COPIAS-LIMPIEZA-EN-SECO)

- Semáforo al empezar cada sesión: 26 sesiones de Claude abiertas (tope inicial 6), 130 procesos MCP,
  intercambio 8,4 de 10 GB → amarillo.
- Copias: 122 en total; 32 se podrían limpiar (17 con paquetes propios, unos 24 GB). No se borró nada.

## d) Instalación propia (C-INSTALACION-PROPIA)

- Antes: 63 de 116 copias sin paquetes propios. Copias en uso el último día: 30, de ellas 1 sin
  instalación propia (la del tren del 15 dic).
- Instalar una copia con la caché compartida: 15 s.

## e) Vista previa en verde

- Lupa de Docs: la captura del paquete respondía 404 en la vista previa (C-VISTA-PREVIA-CAPTURAS).
- «salud: 503»: tres guiones exigían el sitio entero en verde y caían mudos por una pieza ajena
  (C-GUIONES-SALUD-PROPIA). Ninguna prueba se borró ni se saltó.

## g) Medición (C-MEDICION-DEVEX)

Del último día, con la medición nueva (sin eventos de la Mac todavía, que empiezan con los ganchos
centrales): de main a publicado, p50 11,2 min; de publicado a versión confirmada en divoox.com, p50 4,7
min. El tramo «verify verde a main» se rehízo para no contar el verify de la propia main.
