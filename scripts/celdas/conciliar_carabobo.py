"""Solo lectura local. Entrada JSON [carabobo, casos_carabobo], sin identificadores."""
import json
import sys

INDICADORES = ("conductor", "sesion_vigente", "visita_registrada", "traslado_previo", "operacion_abierta")
CAMPOS = {"residente", "zona", "sin_zona", "zona_no_catalogada", "residencia_declarada", *INDICADORES}


def exigir(condicion):
    if not condicion:
        raise ValueError("Lecturas incongruentes o incompletas. Repetir ambas sin asignar cuentas.")


def conciliar(total, detalle):
    filas = detalle["casos_de_esta_lectura"]
    exigir(all(type(v) is int and v >= 0 for v in total.values()))
    exigir(type(detalle["cantidad"]) is int and
           len(filas) == detalle["cantidad"] == total["excepciones_no_prueba"] <= 100)
    exigir(total["residentes"] == total["coincidencias"] + total["residentes_sin_zona"]
           + total["otra_zona_o_desconocida"])
    exigir(total["por_zona"] == total["coincidencias"] + total["zona_sin_residencia_coincidente"])
    grupos = {}
    for i, fila in enumerate(filas, 1):
        exigir(type(fila["caso"]) is int and fila["caso"] == i)
        exigir(set(fila) - {"caso", "revision"} == CAMPOS)
        exigir(all(type(fila[k]) is int and fila[k] in (0, 1) for k in CAMPOS))
        exigir(fila["residente"] != fila["zona"])
        exigir(fila["zona"] + fila["sin_zona"] + fila["zona_no_catalogada"] <= 1)
        if fila["residente"]:
            exigir(fila["residencia_declarada"])
            grupo = "sin_zona" if fila["sin_zona"] else "otra_zona"
        else:
            grupo = "otra_residencia" if fila["residencia_declarada"] else "sin_residencia"
        cuenta = grupos.setdefault(grupo, dict.fromkeys(("cantidad", *INDICADORES), 0))
        cuenta["cantidad"] += 1
        for campo in INDICADORES:
            cuenta[campo] += fila[campo]
    for nombre, limite in (("sin_zona", "residentes_sin_zona"), ("otra_zona", "otra_zona_o_desconocida")):
        exigir(grupos.get(nombre, {}).get("cantidad", 0) <= total[limite])
    exigir(sum(grupos.get(k, {}).get("cantidad", 0) for k in ("otra_residencia", "sin_residencia"))
           <= total["zona_sin_residencia_coincidente"])
    return {"retener": len(filas), **grupos}


if __name__ == "__main__":
    resultado = conciliar(*json.load(sys.stdin))
    print(json.dumps(resultado))
    sys.exit(2 if resultado["retener"] else 0)
