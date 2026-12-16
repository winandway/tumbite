## C-PANEL-CELULAR — el panel del superadmin se ve bien a 375 px en todas sus pantallas (30 nov 2026, orden de Richard por Gerencia: él revisa y aprueba documentos desde el teléfono) — todos los países

- **Qué se rompió:**
  - En Verificaciones, el buscador del selector de ciudad abría una caja enorme.
  - Las tarjetas partían el nombre en dos líneas, el código en tres y el correo en tres.
  - En la ficha, el correo enmascarado se cortaba.
  - En Pedidos en curso la página se salía 213 px a lo ancho.
- **Causas reales:**
  1. Reglas de buscador demasiado amplias (`.kyc-busqueda input[type=search]`, `.pd-contenido .super-busqueda input`) le daban una base flexible de 220–260 px a CUALQUIER casilla de adentro. En la ventanita del selector, que va en columna, esa base se volvía altura.
  2. La tarjeta de Verificaciones es una rejilla de tres columnas. Con la casilla para elegir hay un elemento más: la casilla tomaba la columna de la foto, y el texto caía en la de 48 px.
  3. El texto oculto para lector de pantalla (`.solo-lector`), en posición absoluta sin anclar, se escapaba de la fila deslizable de pestañas y estiraba la página.
  4. `overflow-wrap: anywhere` en los datos protegidos y en la lista de datos (`.super-dl`) cortaba en cualquier letra apenas faltaba espacio. Además, la lista de dos columnas dejaba el dato en 140 px.
- **Qué se hizo:**
  - Las reglas de buscador tocan solo sus casillas directas (`>`). La casilla del selector tiene altura fija de una línea, y en celular la ventanita ocupa el ancho del selector.
  - La tarjeta con casilla tiene su columna propia de 24 px.
  - `.solo-lector` va anclado arriba a la izquierda.
  - Los datos se cortan solo si son más largos que el renglón entero. En celular, la lista de datos va en pila.
  - Arreglo de raíz en `.pd-contenido`: `overflow-wrap: break-word`, imágenes con tope de ancho y `min-width: 0` en las cajas comunes.
  - Las pestañas de Pedidos no pasan del ancho.
- **Prueba (rojo comprobado con la versión de producción: 17 fallas, entre ellas «el buscador mide 220 px», «palabra cortada US-MIA-000010», «orders: la página se sale 213 px» y «zones: se sale 486 px»):** `e2e/recorrido/panelCelular.spec.ts`. Abre las 37 pantallas del menú del superadmin, la ficha de una verificación y el selector abierto, a 375 px. Falla si la página se sale a lo ancho, si una palabra queda cortada entre renglones (cortar después de un guion vale) o si un texto queda con menos de seis letras por renglón. Las tablas pueden deslizarse dentro de su caja. También abre el selector de ESTADO con País en «Todos» y cuatro estados en la lista, a 375 y a 700 px (el caso que vio Richard en el panel de escritorio angosto): falla si su buscador mide más de una línea. Rojo comprobado con los estilos viejos: «a 700 px el buscador de Estado mide 260 px de alto». Con `CAPTURAS=<carpeta>` guarda la captura de cada pantalla.
- **Qué NO tocar:**
  - No volver a escribir reglas del tipo «toda casilla dentro de la barra» sin el `>`.
  - No usar `overflow-wrap: anywhere` en nombres, correos ni códigos.
  - No dejar un elemento en posición absoluta sin anclar dentro de una fila deslizable.
  - Una pantalla nueva del superadmin se agrega a `PANTALLAS_SUPERADMIN`.
