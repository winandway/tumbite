# Chino mandarín en el panel de empresas: el armazón y la campana aceptan un tercer idioma

Módulo: superadmin-armazon
Tipo: normal
Autor: sesión Flex China (Claude)
Ordenó: Richard, por Gerencia
Cita: Gerencia, por orden de Richard, pidió un tercer idioma en el panel de empresas de Divoox Flex para la importadora de China, con la opción «中文 (简体) - ZH» en el selector, y todo texto visible en chino, también el de las piezas compartidas que se ven dentro (la cabecera, el menú y la campana); el resto del sitio, idéntico.
Commit: ccd501578a

## Qué se cambia

- `armazon/Armazon.tsx`: la sesión acepta el idioma chino y una marca `conChino`. Con ella (solo la pone el panel de empresas), la cabecera ofrece los tres idiomas; sin ella, las dos opciones de siempre. Los textos de la cabecera y del menú tienen su versión en chino.
- `armazon/Campana.tsx` y `armazon/avisosCampana.ts`: la campana y sus avisos tienen su versión en chino. Lo que solo sabe español e inglés (números, ayuda «?») recibe inglés.
- Dependencias: `SelectorIdioma.tsx` acepta una lista de opciones (sin lista, se ve y se porta igual); `VersionPublicada.tsx` y `panel/textos.ts` suman su chino. En `textos.ts` las llaves que no se ven en Flex quedan en inglés dentro del chino.

## Por qué

El panel de empresas usa el mismo armazón que el superadmin. Sin este cambio, con el panel en chino la cabecera, el menú y la campana saldrían en español.

## Riesgo y consecuencias

Bajo para el superadmin: nunca pone `conChino`, su idioma sigue siendo español o inglés y todos los textos de español e inglés quedan iguales. El tipo del idioma solo se ensancha. Las pruebas del armazón, la campana, el menú por uso y la tarjeta por caso pasan, y las del selector comprueban que sin opciones sigue con dos idiomas.

## Cómo se vuelve atrás

Revertir el commit por el tren, en unos minutos. El panel de empresas vuelve a dos idiomas.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: El panel de empresas de Flex entra, navega y avisa en chino mandarín (armazón, campana, buscador, cuenta) con selector de tres idiomas. Revisé el diff de ccd501578a: el selector solo ofrece tres idiomas si el panel de empresas enciende conChino; sin eso, el armazón del superadmin pasa idiomaBase y se ve idéntico (mismos textos, orden, etiquetas y menús). Pasaron las pruebas del selector, del armazón, de la campana, de los avisos, de Acceso y de la tarjeta por caso.
Qué puede romper: Casi nada: el tipo del idioma solo se ensancha y los textos en español e inglés no cambian. El único riesgo es que alguien encienda conChino fuera de Flex; el candado C-FLEX-IDIOMA-CHINO y las pruebas lo vigilan.
¿Puede esperar a la 1.0?: No. Es el requisito del primer cliente de Divoox Flex (importadora de China), no toca la 1.0 del resto y se queda dentro de apps/flex.
