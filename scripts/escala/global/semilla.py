"""Convierte la copia local, nunca una D1 existente, en SQL y verifica otra restauración."""
from pathlib import Path
import json
import sqlite3
import sys

def exigir(condicion, mensaje):
    if not condicion:
        raise ValueError(mensaje)

registro = next(json.loads(l[6:]) for l in Path(sys.argv[1]).read_text().splitlines()
                if l.startswith('F13D1 '))
carpeta = Path(registro['dir'])
origen = sqlite3.connect((carpeta / 'semilla.sqlite').as_uri() + '?mode=ro', uri=True)
def validar(db):
    exigir(db.execute("PRAGMA integrity_check").fetchone()==('ok',), 'integridad')
    exigir(not db.execute("PRAGMA foreign_key_check").fetchall(), 'relaciones')
    exigir(db.execute("SELECT destino,modo FROM f13_aislamiento").fetchall()==[
        ('divoox-preview-f13-global','sintetico')], 'destino')
    exigir(db.execute("SELECT valor FROM config WHERE clave='vista_previa_base'").fetchone()==
           ('divoox-preview-f13-global',), 'marca')
    exigir(db.execute("SELECT id,correo,rol FROM usuarios ORDER BY rowid").fetchall()==[
        (f'carga-arr-{i}',f'carga-arr{i}@carga.invalid','repartidor') for i in range(1,301)],'perfiles')
    for tabla, n in [('sesiones',300),('repartidores',300),('pedidos',0),('operaciones',0)]:
        exigir(db.execute(f'SELECT count(*) FROM {tabla}').fetchone()==(n,),tabla)
validar(origen)
# No se importa la tabla de aislamiento que ya está en D1. Su clave debe coincidir.
marca = """CREATE TABLE f13_aislamiento(id INTEGER PRIMARY KEY CHECK(id=1),
destino TEXT NOT NULL CHECK(destino='divoox-preview-f13-global'),
modo TEXT NOT NULL CHECK(modo='sintetico'));
INSERT INTO f13_aislamiento VALUES(1,'divoox-preview-f13-global','sintetico');"""
sql = ["PRAGMA defer_foreign_keys=ON;",
       "CREATE TABLE f13_importacion (valido INTEGER NOT NULL CHECK(valido=1));",
       """INSERT INTO f13_importacion SELECT COUNT(*) FROM f13_aislamiento WHERE id=1
       AND destino='divoox-preview-f13-global' AND modo='sintetico';"""]
for sentencia in origen.iterdump():
    if sentencia in ('BEGIN TRANSACTION;','COMMIT;') or sentencia.startswith(
        ('CREATE TABLE f13_aislamiento(', 'INSERT INTO "f13_aislamiento"', 'DELETE FROM "sqlite_sequence"', 'INSERT INTO "sqlite_sequence"')):
        continue
    exigir(len(sentencia.encode()) < 100000, 'sentencia excesiva')
    sql.append(sentencia)
sql[3:] = sorted(sql[3:],key=lambda q: 0 if q.startswith('CREATE TABLE') else 1 if q.startswith('INSERT INTO') else 2)
texto = '\n'.join(sql)
def restaurar(m):
    db=sqlite3.connect(':memory:')
    db.executescript('PRAGMA foreign_keys=ON;'+m+'BEGIN;'+texto+'\nCOMMIT;')
    return db
try:
    restaurar(marca.split('INSERT INTO')[0])
except sqlite3.IntegrityError:
    pass
else:
    raise ValueError('se aceptó una marca vacía')
copia=restaurar(marca)
validar(copia)
for nombre, in origen.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"):
    tabla='"'+nombre.replace('"','""')+'"'
    exigir(origen.execute('SELECT * FROM '+tabla).fetchall()==copia.execute('SELECT * FROM '+tabla).fetchall(),nombre)
salida=carpeta/'f13.sql'
salida.write_text(texto)
print('Verificación completa. Semilla sintética',salida,len(texto.encode()),'bytes')
