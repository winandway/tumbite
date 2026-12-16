## C-PAQUETE-EN-VERIFY · Un paquete que no se puede publicar sale en rojo en la rama, no después de main (12 dic 2026, plan CI/CD) — todos los países · GitHub Actions

- **Qué pasó.** El 12 dic el octavo tren (be1908859d) pasó su verify, llegó a main, main verificó en verde y `publicar` lo rechazó: el paquete pesaba 112,4 MB con tope de 112 y las páginas prearmadas 30,1 MB con tope de 30 (C-PAQUETE-TOPE, C-PAQUETE-DIETA). Producción se quedó sin publicar con main en verde.
- **Causa real.** La revisión del paquete (`scripts/empaquetar.sh` → `scripts/verificar-paquete.mjs`) solo corría en `publicar` y en la vista previa de la rama, que el tren no exige. `verify` compilaba pero no armaba ningún paquete.
- **Qué se hizo.** El trabajo `compilar` de la compuerta (`.github/workflows/compuerta.yml`), que ya compilaba, ahora además arma y revisa los dos paquetes (pruebas y producción) con el mismo guion, las mismas variables públicas y los mismos topes que `publicar`. No publica nada. La vista previa ya no repite el paquete de producción.
- **Cómo comprobar.** `scripts/verify/cicd.test.mjs` («C-PAQUETE-EN-VERIFY»). En ROJO si se quita uno de los dos paquetes.
- **Qué NO tocar.** No subir los topes para pasar: se adelgaza el paquete. No quitar las variables `VITE_*` y `EXPO_PUBLIC_*` del trabajo (el peso dejaría de ser el de la publicación).
