## C-PUBLICAR-REVISA-ANTES · los dos paquetes se revisan antes de publicar nada (12 dic 2026) — todos los países · flujo «publicar»

- **Qué pasaba:** el paquete de producción se armaba después de publicar en pruebas y de esperar su semáforo. Si no pasaba la revisión (peso, direcciones cruzadas), pruebas ya servía una versión que producción nunca iba a tener.
- **Qué se hizo:** en `.github/workflows/publicar.yml` el paso «Paquete de PRODUCCIÓN» va justo después del de pruebas y antes de publicar. Cada paquete sigue saliendo desde cero en su carpeta (C-ENTORNOS-SEPARADOS). No se pudo ensayar sin publicar de verdad: los dos paquetes ya se arman en ese mismo orden en el verify (C-PAQUETE-EN-VERIFY), que sí corrió en verde.
- **Medido (tres publicaciones del 12 dic):** de 14 a 22 minutos; lo nuestro son unos 4 minutos y medio (bajar, instalar, compilar y dos paquetes). El resto es esperar a que la plataforma sirva la versión: de 3 a 6 minutos en pruebas y de 3 a 11 en producción. Eso no se acorta desde el flujo.
- **Prueba (vista en rojo):** `scripts/verify/cicd.test.mjs`, describe C-PUBLICAR-REVISA-ANTES.
