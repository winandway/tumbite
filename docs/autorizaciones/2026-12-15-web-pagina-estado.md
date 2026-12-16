# Autorización: web · fase-pagina-estado (commits 058db40cd5 y 9861726f5d)

Módulo: web
Tipo: normal
Autor: sesión «Página pública de estado de Divoox» (rama fase-pagina-estado)
Redactó: sesión «versión estable», por encargo de Gerencia
Ordenó: Richard (por Gerencia, 15 dic 2026)
Cita: «Necesitamos una página web que se llame ejemplo divoox.com/salud… mostrar en qué estado estamos… Como las grandes, necesitamos publicar eso urgente»
Rama: fase-pagina-estado (commits 058db40cd5 y 9861726f5d)

## Qué se cambia

Se agrega la página pública de estado (divoox.com/status y /es/status: Estado.tsx, estado.css y su prueba) y un enlace «Estado del sistema» en el pie de la web (Pie.tsx y su prueba). No cambia ninguna otra página.

## Por qué

Los grandes publican el estado de su plataforma. Con la base saturada del 15 de diciembre, el público no tenía dónde ver si Divoox estaba fallando o si era su conexión.

## Riesgo y consecuencias

Si la página falla, solo se ve rota la dirección /status; el resto de la web no depende de ella. El enlace del pie aparece en todas las páginas: si el texto se parte o tapa algo, se nota en toda la web. El candado visual de la nube compara el pie con su referencia.

## Cómo se vuelve atrás

Se revierten los dos commits de fase-pagina-estado y se publica por el tren; en minutos el pie vuelve a ser el de antes y /status deja de existir.
