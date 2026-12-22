# Divoox Flex: empresas de terceros y manifiestos en el menú (C-FLEX-ALTA-POR-EQUIPO, C-FLEX-MANIFIESTO)

Módulo: superadmin-armazon
Tipo: normal
Autor: sesión Flex China (Claude)
Ordenó: Richard
Cita: «si hay algo que no esté listo para crear ese perfil, de inmediato comienza a crearlo… para mañana tenemos que entregarle una cuenta a una empresa que se llama Somos China»
Commit: 281201a37d

## Qué se cambia

Solo el menú del armazón (`apps/panel/src/panel/armazon/menus.ts`). Entra «Empresas Flex» en el grupo de personas del superadmin, en su lugar de `ORDEN_MENU_ADMIN`, con su ícono de bodega, y el ícono de portapapeles para «Manifiestos» del panel de la empresa. No cambia el orden de nada que ya estaba ni ningún permiso.

## Por qué

Richard ordenó el 21 de diciembre entregar al día siguiente la cuenta de una importadora que imprime en China las etiquetas Divoox y manda la carga a Venezuela. Hasta hoy solo el propio dueño podía crear su empresa: el equipo no tenía dónde crearla para un tercero, y la empresa no tenía dónde armar el manifiesto del contenedor para su agente de carga.

## Riesgo y consecuencias

Si el menú quedara mal, una pantalla del superadmin podría no verse o salir en otro grupo. El candado del menú por uso (`C-MENU-POR-USO`) y las pruebas del armazón pasan; la pantalla nueva tiene sus pruebas en `flex/InvitacionDueno.test.tsx` y `enlacesSuperadmin.test.tsx`. No toca dinero ni datos de nadie.

## Cómo se vuelve atrás

Revertir el commit por el tren (unos minutos). Las rutas del servidor siguen y nadie pierde datos: solo desaparece la entrada del menú.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: El equipo puede crear la cuenta de la importadora desde el menú del superadmin y la empresa arma sus manifiestos; sin esto la entrega de mañana no se puede hacer.
Qué puede romper: Solo un ícono y un lugar en el menú de personas; si fallara, la entrada saldría sin ícono o en otro grupo, sin tocar permisos, datos ni dinero. Revisé el diff (siete líneas) y las pruebas de enlaces del superadmin pasan.
¿Puede esperar a la 1.0?: No: es la entrega ordenada por Richard para mañana y el cambio es mínimo.
