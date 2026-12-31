## C-CIUDAD-EN-PRUEBA-PILOTO · Al abrir una ciudad, el conductor sabe que es una prueba piloto con pocos clientes (30 dic 2026, Richard) — todos los países · servidor

- **Qué se rompió:** al abrir una ciudad, el aviso le decía al conductor «abrimos Divoox en tu ciudad… empieza a recibir viajes». Prometía trabajo donde casi no hay clientes.
- **Causa real:** el texto se escribió para una apertura completa. Las ciudades se abren primero para probar la app, la ubicación y el sistema, con la publicidad detenida.
- **Qué se hizo:** un solo texto (`estadoCiudadConductor`, en `apps/servidor/src/lugarEspera.ts`) para el chat, el aviso al celular, el correo de su cuenta y el de la lista de espera. Dice que es una prueba piloto, que hay muy pocos clientes, que sí puede conectarse y trabajar, que no se garantiza trabajo y que la publicidad espera a que el Gerente de Zona y el Gerente de Operaciones abran la ciudad por completo.
- **Ciudades abiertas por completo** (`ZONAS_ABIERTAS_DEL_TODO`, hoy Valencia y Guacara): el aviso dice que Divoox ya funciona ahí, sin prometer cuántas carreras. Al abrir otra al 100 %, se agrega a esa lista.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/ciudadPruebaPiloto.test.ts`.
- **Qué NO tocar:** la primera frase lleva «prueba piloto» y «muy pocos clientes»: el aviso del celular corta el resto. No volver a prometer carreras en este aviso.
