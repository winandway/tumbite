"""Ejecutar desde la raíz del repo. Solo archivos temporales y datos ficticios."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import json
from math import ceil
from pathlib import Path
import re
import sqlite3
import statistics
import tempfile
import threading
from time import perf_counter

ROOT = Path.cwd()
VE = (ROOT / "schema.sql").read_text()
CO = ROOT / "scripts/zonas/santa-marta"


def check(ok, detalle):
    if not ok:
        raise RuntimeError(detalle)


def ms(t):
    return round((perf_counter() - t) * 1000, 4)


def conectar(path):
    db = sqlite3.connect(path, timeout=0.25, isolation_level=None)
    db.execute("PRAGMA foreign_keys=ON")
    return db


def ddl(file, esquema):
    src = (ROOT / f"apps/servidor/src/piloto/{file}.ts").read_text()
    sql = re.search(r"export const " + esquema + r" = `([^`]+)`", src)
    check(sql and "${" not in sql.group(1), esquema)
    return sql.group(1).rstrip(";") + ";"


def vista(db):
    check(db.execute("PRAGMA integrity_check").fetchone() == ("ok",), "integridad")
    check(not db.execute("PRAGMA foreign_key_check").fetchall(), "referencias")
    return list(db.iterdump())


def copia(path, sql, semilla, validar):
    with closing(conectar(path)) as db:
        db.executescript(sql)
        db.executescript(semilla)
        original = vista(db)
        db.executescript(sql)
        check(original == vista(db), "segunda ejecución")
        validar(db)
        # La copia y la restauración usan archivos nuevos. Evidencia sintética.
        inicio = perf_counter()
        archivo = path.with_suffix(".sql")
        # El volcado alfabético de SQLite puede insertar ciudades antes de crear regiones.
        # Ordenar DDL de tablas, datos y luego índices y disparadores.
        tablas = [x for x in original if x.startswith("CREATE TABLE")]
        filas = [x for x in original if x.startswith("INSERT INTO")]
        otros = [x for x in original if x.startswith(("CREATE INDEX", "CREATE UNIQUE INDEX", "CREATE TRIGGER"))]
        check(len(original) == len(tablas) + len(filas) + len(otros) + 2, "DDL inesperada")
        archivo.write_text("\n".join([original[0], *tablas, *filas, *otros, original[-1]]))
        t1 = ms(inicio)
        inicio = perf_counter()
        with closing(conectar(path.with_suffix(".restaurada"))) as nueva:
            nueva.executescript(archivo.read_text().replace(
                "BEGIN TRANSACTION;", "BEGIN TRANSACTION; PRAGMA defer_foreign_keys=ON;", 1))
            check(original == vista(nueva), "diferencia tras restaurar")
            validar(nueva)
            t2 = ms(inicio)
            tablas = [x for x, in db.execute(
                "SELECT name FROM sqlite_schema WHERE type='table' AND name LIKE 'piloto_%'")]
            return dict(copia_ms=t1, restauracion_verificada_ms=t2,
                        bytes_sql=archivo.stat().st_size, diferencias=0,
                        filas={t: db.execute(f'SELECT count(*) FROM "{t}"').fetchone()[0]
                               for t in tablas})


def validar_catalogo(db):
    check(db.execute("SELECT count(*),count(base_pruebas) FROM piloto_regiones").fetchone()
          == (33, 1), "enlaces")
    check(db.execute("SELECT divipola,estado,base_pruebas FROM piloto_ciudades "
                     "JOIN piloto_regiones ON region=codigo").fetchall()
          == [("47001", "borrador", "divoox-co-magdalena-pruebas")], "catálogo")


def validar_magdalena(db):
    check(db.execute("SELECT zona,moneda,horario,estado,json_array_length(poligono) "
                     "FROM piloto_cobertura").fetchall()
          == [("CO-MAG-SANTA-MARTA", "COP", "America/Bogota", "borrador", 6)], "cobertura")


def validar_global(db):
    check(db.execute("SELECT identidad,pais,activo,revision FROM piloto_directorio").fetchall()
          == [("sim", "VE", 0, 2)], "revisión")
    check(db.execute("SELECT usado FROM piloto_pases").fetchall() == [(1,)], "pase")


def region(path, zona, n):
    with closing(conectar(path)) as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.executescript(VE)
        db.execute("BEGIN")
        db.execute("INSERT OR IGNORE INTO zonas(id,nombre,pais,lat,lng) VALUES(?,?,'VE',10,-68)",
                   (zona, zona))
        db.executemany("INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,zona_id) "
                       "VALUES(?,?,'Prueba','repartidor','!ensayo',?)",
                       ((str(i), f"{i}@example.invalid", zona) for i in range(n)))
        db.executemany("INSERT INTO repartidores(usuario_id,zona_id,conectado,lat,lng) "
                       "VALUES(?,?,1,10,-68)", ((str(i), zona) for i in range(n)))
        db.executemany("INSERT INTO libro(id,cuenta_id,bolsillo,pais,moneda,monto,concepto) "
                       "VALUES(?,?,'prepago','VE','USD',100,'carga')",
                       ((str(i), str(i)) for i in range(n)))
        db.execute("COMMIT")
        check(not db.execute("PRAGMA foreign_key_check").fetchall(), "siembra")


def medir(path, hilos):
    barrera = threading.Barrier(hilos, timeout=10)

    def hilo(k):
        tiempos, bloqueos = [], 0
        with closing(conectar(path)) as db:
            db.execute("SELECT count(*) FROM sqlite_schema").fetchone()
            barrera.wait()
            for i in range(100):
                usuario = str((k*100+i) % 300)
                inicio = perf_counter()
                try:
                    if i % 5 == 0:
                        actual = db.execute("UPDATE repartidores SET lat=?,ubicacion_en=datetime('now') "
                                            "WHERE usuario_id=?", (10 + i/10000, usuario))
                        check(actual.rowcount == 1, "GPS")
                    elif i % 5 == 1:
                        check(db.execute("SELECT sum(monto) FROM libro WHERE cuenta_id=? "
                                         "AND moneda='USD'", (usuario,)).fetchone() == (100,), "saldo")
                    else:
                        check(db.execute("SELECT lat,lng FROM repartidores WHERE usuario_id=?",
                                         (usuario,)).fetchone(), "posición")
                except sqlite3.OperationalError as exc:
                    if "locked" not in str(exc):
                        raise
                    bloqueos += 1
                else:
                    tiempos.append(ms(inicio))
        return tiempos, bloqueos

    with ThreadPoolExecutor(max_workers=hilos) as pool:
        mediciones = list(pool.map(hilo, range(hilos)))
    lat = sorted(t for tiempos, _ in mediciones for t in tiempos)
    check(lat, "ninguna operación exitosa")
    return dict(hilos=hilos, exitos=len(lat), errores_timeout=sum(e for _, e in mediciones),
                media_ms=round(statistics.mean(lat), 4),
                **{f"p{p}_ms": lat[ceil(len(lat)*p/100)-1] for p in (50, 95, 99)})


def interrupcion(fallo, sana, sql):
    with closing(conectar(fallo)) as a, closing(conectar(fallo)) as b, closing(conectar(sana)) as c:
        a.execute("BEGIN IMMEDIATE")
        b.execute("PRAGMA busy_timeout=30")
        inicio = perf_counter()
        try:
            b.execute(sql)
        except sqlite3.OperationalError as exc:
            check("locked" in str(exc), "causa inesperada")
        else:
            raise RuntimeError("debió vencer la espera")
        demora = ms(inicio)
        check(c.execute("UPDATE repartidores SET lat=11 WHERE usuario_id='0'").rowcount == 1,
              "región sana")
        a.execute("ROLLBACK")
        inicio = perf_counter()
        check(b.execute(sql).rowcount == 1, "reanudación")
        return dict(espera_ms=demora, escritura_independiente=True, escritura_tras_liberar_ms=ms(inicio))


def ejecutar(base):
    car, mer, mag, cat, gl = (base/x for x in ("car", "mer", "mag", "cat", "gl"))
    global_sql = "\n".join(ddl(*par) for par in (
        ("directorio","esquemaDirectorio"), ("canal","esquemaCanal"),
        ("pasaporte","esquemaPasaporte"), ("estado","esquemaEstado")))
    semilla = """
        INSERT INTO piloto_directorio(identidad,pais,usuario) VALUES('sim','VE','sim-1');
        INSERT INTO piloto_pases VALUES('simulado','sim',1,'sim-ref','VE','CO',1,1);
        UPDATE piloto_directorio SET activo=0 WHERE identidad='sim';
    """
    copias = {
        "global_piloto": copia(gl, global_sql, semilla, validar_global),
        "catalogo": copia(cat, (CO/"catalogo.sql").read_text(), "", validar_catalogo),
        "magdalena": copia(mag, (CO/"magdalena.sql").read_text(), "", validar_magdalena),
    }
    region(car, "VE-CAR-VALENCIA", 300)
    region(mer, "VE-MER-ELVIGIA", 1)
    carga = [medir(car, n) for n in (1, 4, 8)]
    cortes = {
        "carabobo_bloqueado_merida_escribe": interrupcion(
            car, mer, "UPDATE repartidores SET lat=12 WHERE usuario_id='0'"),
        "magdalena_bloqueada_carabobo_escribe": interrupcion(
            mag, car, "UPDATE piloto_cobertura SET estado='borrador'"),
    }
    return dict(sqlite=sqlite3.sqlite_version, copias=copias, carga=carga, cortes=cortes)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="divoox-sintetico-") as temp:
        print(json.dumps(ejecutar(Path(temp)), indent=2))
