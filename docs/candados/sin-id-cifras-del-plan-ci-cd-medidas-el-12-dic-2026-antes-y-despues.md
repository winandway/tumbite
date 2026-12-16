## Cifras del plan CI/CD, medidas el 12 dic 2026 (antes y después)

- **Guardar un commit (candado del commit, fila de la Mac):** 769 s el primero (casi todo esperando turno); 14 s con la fila libre.
- **Empujar una rama con el candado viejo (`npm run verify` en la fila de la Mac):** 1.854 s (31 min, 22 de ellos esperando turno) y 1.580 s (26 min).
- **Empujar con el candado ligero nuevo:** 35 s (tipos 31 s, secretos menos de 1 s), en carril propio, sin esperar a nadie.
- **Verify completo en la nube de una rama (sin usar la Mac):** 16 min 25 s (corrida 48941348081), 14 min 13 s y 15 min 11 s (dos ramas de ensayo subidas con un segundo de diferencia, las dos a la vez, ninguna canceló a la otra). Antes: 15 min 41 s el mejor caso de main y una mediana de 32 min en los PR de la semana.
- **Tres verify seguidos sobre la misma rama tipo main (`cola/…`, tres commits en seis segundos):** los tres corrieron a la vez y terminaron; con el grupo viejo, el tercero habría cancelado al segundo.
- **Commit ya verificado al llegar al destino:** 58 s (antes, otro verify completo de 16 a 37 min).
- **Candado visual:** de 12 min 19 s a 8 min 43 s. **Peso del paquete:** el del octavo tren se vio en el minuto 4 del verify de la rama (antes, después de 45 min, al publicar).
- **Tope de la nube.** La cuenta gratuita de GitHub da 20 máquinas a la vez (documentación «Actions limits»; Pro, 40) y un verify completo usa 18: dos o más a la vez se reparten las máquinas y tardan más (con cuatro a la vez, de 18 a 27 min cada uno). La espera pasa de la Mac a la nube, pero la Mac queda libre.
