## C-SALUD-ENSAYO-INTERNACIONAL · Global y Colombia · 22 de diciembre de 2026

El piloto devolvía 204 aun sin una base necesaria porque la entrada compartida comprobaba la ruta y el entorno antes de leer los datos. Cada Worker valida ahora el destino al responder salud. Global exige la versión y las estructuras de sesión y revocación. Colombia comprueba el catálogo, Magdalena y la cobertura en borrador. Los fallos dan 503. Conservar los rechazos previos y la separación de servicios. No convertir una prueba de salud en autorización para abrir tráfico.

Los dos pares de pruebas fallaron antes de corregirlo. Ver [Global](../ENSAYO-GLOBAL-22DIC.md) y [Colombia](../ENSAYO-CO-22DIC.md) para reproducir. El commit se localiza con git log --diff-filter=A -- docs/candados/C-SALUD-ENSAYO-INTERNACIONAL.md. Publicado exclusivamente en los dos servicios de ensayo desde 14bce7fbf5. Ver el [segundo corte de gerencia](../GERENCIA-EXPANSION-22DIC.md) para identificar las versiones.

Para reproducir el recorrido entre dos módulos compilados con bases temporales, ejecutar en la copia del piloto lo siguiente.

```bash
cd /Users/windocellc/Divoox/.worktrees/expansion-tres-22dic && node scripts/celdas/probar-intercambio-local.mjs
```

Debe responder 204 en ambas comprobaciones de salud y en el intercambio, 403 en repetición y revocación y 503 en las dos averías simuladas. Esta ejecución usa permisos de prueba dentro de la memoria local. Los servidores remotos y sus secretos no intervienen.
