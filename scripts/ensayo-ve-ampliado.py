"""Prueba local en un archivo temporal del repositorio, sin acceso a servicios."""
from pathlib import Path
import subprocess
import tempfile
import os
import argparse
import json

root = Path(__file__).resolve().parents[1]
datos = """
INSERT INTO empresas(id,nombre,pais,moneda,dueno_id) VALUES('e','Sim','VE','USD','sim-restaurante')
INSERT INTO empresa_centros(id,empresa_id,nombre,direccion,pais,ciudad) VALUES('c','e','Sim','A','VE','Sim')
INSERT INTO envios(id,empresa_id,centro_id,destinatario_nombre,direccion) VALUES('s','e','c','Sim','A')
INSERT INTO paquetes(id,envio_id,empresa_id,codigo_seguimiento,codigo_etiqueta) VALUES('p','s','e','sim','sim')
INSERT INTO rutas_flex(id,empresa_id,centro_id) VALUES('r','e','c')
INSERT INTO camila_mensajes(id,persona_id,canal,autor,texto) VALUES('m','sim-cliente','whatsapp','persona','sim')
INSERT INTO soporte_medios_wa VALUES('m','image','sim')
INSERT INTO reportes_no_abordo(operacion_id,cliente_id,conductor_id) VALUES('sim-viaje','sim-cliente','sim-repartidor')
INSERT INTO empresa_invitaciones_dueno(id,empresa_id,correo,token_hash,expira_en,emisor_id) VALUES('i','e','sim@example.invalid','sim','2000-01-01','sim-restaurante')
INSERT INTO comercio_permiso_ia(restaurante_id,acepto,usuario_id) VALUES('sim-comercio',0,'sim-restaurante')
INSERT INTO voz_viaje_conductor(conductor_id,activa) VALUES('sim-repartidor',0)
INSERT INTO abordajes_confirmados(operacion_id,cliente_id,conductor_id) VALUES('sim-viaje','sim-cliente','sim-repartidor')
INSERT INTO flex_mensajes(envio_id,ruta_id,de_usuario_id,de_rol,texto) VALUES('s','r','sim-repartidor','conductor','sim')
INSERT INTO flex_mensajes_vistos(envio_id,usuario_id) VALUES('s','sim-repartidor')
INSERT INTO codigo_viaje_cliente(usuario_id,modo) VALUES('sim-cliente','noche')
INSERT INTO flex_manifiestos(id,empresa_id,tipo,centro_destino_id,nombre,creado_por) VALUES('f','e','origen','c','Sim','sim-restaurante')
INSERT INTO flex_manifiesto_paquetes(manifiesto_id,paquete_id,empresa_id) VALUES('f','p','e')
INSERT INTO flex_llamadas(id,envio_id,ruta_id,de_usuario_id,de_rol,estado) VALUES('l','s','r','sim-repartidor','conductor','cerrada')
INSERT INTO intentos_codigo_viaje(operacion_id,conductor_id,escrito,codigo_vigente) VALUES('sim-viaje','sim-repartidor','0000','0001')
INSERT INTO flex_bloques_abiertos(ruta_id,empresa_id,centro_id) VALUES('r','e','c')
INSERT INTO flex_manifiesto_sobrantes(manifiesto_id,codigo) VALUES('f','sim')
INSERT INTO cuentas_trabadas(id,conductor_id,motivo,desde) VALUES('t','sim-repartidor','viaje_trabado','2000-01-01')
INSERT INTO contactos_seguimiento_zona(incidente_id,zona_id,agente_id) VALUES('t','VE-CAR-VALENCIA','sim')
INSERT INTO verificacion_segunda_mirada(conductor_id,cara_id,doc_id) VALUES('sim-repartidor','sim','sim')
INSERT INTO version_usuario(usuario_id,app,plataforma,version) VALUES('sim-cliente','cliente','android','0.0.0')
INSERT INTO tarifas_especiales(id,zona,pais,nacional,porcentaje,inicio,fin,autor,creada,cancelada) VALUES('sim','VE-CAR-VALENCIA','VE',0,1,1,2,'sim',1,1)
""".strip().splitlines()
tablas = [s.split()[2].split('(')[0] for s in datos]
archivo = 'apps/servidor/src/caraboboSintetico.test.ts'
base = (root / archivo).read_text()
base = base.replace('  ];\n  for (const sql of datos)', '  ...'+json.dumps(datos)+',\n  ];\n  for (const sql of datos)')
base = base.replace('const tablas = [','const tablas = [...'+json.dumps(tablas[:-1])+',')
base = base.replace("  await completar('ida', 'plan');", """
  const tarifa = await leer(central,'tarifas_especiales');
  expect(tarifa).toHaveLength(1);
  for(const t of """+json.dumps(tablas[:-1])+""") expect(inicio.get(t),t).toHaveLength(1);
  const previo = crearAlmacenPruebas().bucket;
  const diaAnterior = new Date().toISOString().slice(0,10);
  const respaldo = await respaldarBase(central, previo);
  const restauracion = crearBasePruebas();
  await asegurarEsquema(restauracion,null,'DB');
  await restaurarDesdeRespaldo(restauracion,previo,diaAnterior);
  await revisar(restauracion,false);
  expect(await leer(restauracion,'tarifas_especiales')).toEqual(tarifa);
  console.log('Restauración previa',respaldo);
  await completar('ida', 'plan');""")
base = base.replace('  await revisar(celda, true);',"""  expect(await leer(central,'tarifas_especiales')).toEqual(tarifa);
  await revisar(celda, true);""")
parser = argparse.ArgumentParser()
parser.add_argument('--revision', help='Reproduce el ensayo histórico sobre una revisión (p. ej. 293793d149)')
parser.add_argument('--sin-correccion', action='store_true', help='Solo con --revision: omite el parche')
args = parser.parse_args()
if not args.revision:
    # Árbol de trabajo vigente: la corrección del motor ya está integrada. Se escribe un archivo de
    # prueba temporal junto al original y se borra al terminar.
    temporal = root / 'apps/servidor/src/caraboboAmpliado.tmp.test.ts'
    temporal.write_text(base)
    try:
        subprocess.run(['node_modules/.bin/vitest', 'run', str(temporal.relative_to(root))], cwd=root, check=True)
    finally:
        temporal.unlink()
    raise SystemExit(0)
revision = args.revision
with tempfile.TemporaryDirectory() as d:
    tmp = Path(d)
    with tempfile.TemporaryFile() as tar:
        subprocess.run(['git','archive',revision,'apps/servidor','apps/panel/public/lugares/VE','packages/compartido','tsconfig.base.json','vitest.config.mts','vitest.setup.ts','package.json','schema.sql'],cwd=root,check=True,stdout=tar)
        tar.seek(0)
        subprocess.run(['tar','-xf','-'],cwd=tmp,stdin=tar,check=True)
    if not args.sin_correccion:
        subprocess.run(['git','apply',str(root/'scripts/ensayo-ve-mudanza.patch')],cwd=tmp,check=True)
    (tmp / 'node_modules').symlink_to(root / 'node_modules')
    (tmp / archivo).write_text(base)
    subprocess.run(['node_modules/.bin/vitest','run',archivo],cwd=tmp,check=True,env={'PATH':os.environ['PATH'],'HOME':d})
