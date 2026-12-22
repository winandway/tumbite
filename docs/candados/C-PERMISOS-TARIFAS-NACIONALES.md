# Permisos de tarifas especiales nacionales

El 22 de diciembre de 2026, en 6ae299fb1a, fallaron dos pruebas de permisosRutas.test.ts. El historial compartía el permiso viajes.configurar con 24 cambios. La traducción de Soporte también habría autorizado altas y cancelaciones nacionales.

El historial exige viajes.ver en el mapa. Las altas y las cancelaciones exigen viajes.tarifas_especiales. Las tres operaciones comprueban además ese permiso específico y el alcance total dentro del servidor. Entre perfiles heredados solo Total obtiene el permiso nacional. Una sesión antigua con permisos guardados puede necesitar iniciar sesión de nuevo. No se modificaron asignaciones.

Comprobar permisosRutas.test.ts, permisosInternos.test.ts, perfilesInternos.test.ts, tarifasEspeciales.test.ts y tabuladorVigiaCircuito.test.ts. Mantener las habilitaciones comerciales apagadas y la comprobación de zona independiente. El primer commit que contiene este archivo identifica la corrección con `git log --diff-filter=A -- docs/candados/C-PERMISOS-TARIFAS-NACIONALES.md`.
