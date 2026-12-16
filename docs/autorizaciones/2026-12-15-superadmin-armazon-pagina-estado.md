# Autorización: superadmin-armazon · fase-pagina-estado (commits 058db40cd5 y 9861726f5d)

Módulo: superadmin-armazon
Tipo: normal
Aprobó: Gerencia (por orden de Richard, 15 dic 2026)
Cita: «cada rama que ya está en camino y toca módulos congelados (la página de estado toca la web; el registro fuera de zona toca la web y el superadmin) necesita su papel en docs/autorizaciones citando a Richard»
Rama: fase-pagina-estado (commits 058db40cd5 y 9861726f5d)

## Qué se cambia

Se suma «Estado público» al menú del superadmin, en Operación, con su ícono (menus.ts: ICONOS_MENU y ORDEN_MENU_ADMIN). Solo agrega una entrada; no mueve las demás.

## Por qué

Durante un incidente el equipo actualiza la página de estado varias veces por hora: por la regla del menú por uso va en Operación.

## Riesgo y consecuencias

Si la entrada queda mal ordenada, el menú del día cambia de lugar para el equipo. Las pruebas del menú por uso (menuPorUso.test.ts) y el candado visual lo vigilan.

## Cómo se vuelve atrás

Se revierte el commit 9861726f5d (y el 058db40cd5 si se quita la página) y se publica por el tren.
