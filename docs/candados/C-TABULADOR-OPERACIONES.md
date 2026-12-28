# C-TABULADOR-OPERACIONES · Precios por operador y ciudad (28 dic 2026)

La sesión del equipo de Operaciones era distinta de la del titular. El enlace de gerencia no permitía a ese equipo actualizar precios. El panel del operador ahora consulta su propio permiso en cada entrada y el servidor lo vuelve a comprobar al leer y al proponer.

- El permiso nace cerrado. En la configuración privada, la clave `tabulador_operaciones:<id del operador>` debe coincidir exactamente con `<id del agente>:<id de la zona>`. Para revocar, vaciar el valor de esa sola clave. Una sesión anterior pierde acceso en la siguiente solicitud. No otorgar cargos ni derechos de administración.
- En `rutas/agentes.ts`, se exige la sesión individual, el operador activo y sin bloqueo, el perfil de la misma zona, el agente y su titular activos, el nombramiento vigente y la ciudad activa. La cabecera no puede reemplazar esa ciudad. La respuesta solo incluye la zona y sus sectores.
- La única escritura admite zona, servicio, lugar y precio. `tabuladorZona.ts` exige una ruta activa inequívoca, con punto válido de la ciudad y sin revisión pendiente. El servidor toma sus coordenadas. Una ruta que desaparece entre lecturas no se vuelve a crear. Se conserva el rango vigente de aplicación automática y la revisión para importes fuera del rango.
- La firma `operaciones:<id del operador>` aparece en la propuesta y en la actualización aplicada. La auditoría usa al titular de la cuenta en la referencia a usuarios. El detalle identifica el rol, al titular y al operador.
- Verificar con `tabuladorOperaciones.test.ts` y `gerentesOperaciones.test.ts`. Antes de la corrección se obtuvo 404 en ambas rutas. La prueba de actualización sin coordenadas inicialmente devolvió «revisar» y una propuesta para una ruta inexistente fue aceptada. Comprobar también que el otro sector no cambia y que la revocación impide leer y escribir.
- Localizar el cambio con `git log --follow -- docs/candados/C-TABULADOR-OPERACIONES.md`. La verificación local no acredita acceso en producción.

Servidor `b5a5b3a0972` y panel `edf64b8b7b1`. Probar también `PreciosZona.test.tsx` y abrir https://divoox.com/es/gerente?vista=precios con la cuenta de Operaciones. Debe mostrar su ciudad, sector, servicio y precio vigente. Una cuenta sin concesión debe ver el aviso de acceso restringido.
