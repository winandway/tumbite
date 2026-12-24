import unittest
from conciliar_carabobo import conciliar


class Pruebas(unittest.TestCase):
    def setUp(self):
        self.total = dict(residentes=2, por_zona=2, coincidencias=1,
                          residentes_sin_zona=1, otra_zona_o_desconocida=0,
                          zona_sin_residencia_coincidente=1, excepciones_no_prueba=2)
        base = dict(caso=1, residente=1, zona=0, sin_zona=1, zona_no_catalogada=0,
                    residencia_declarada=1, conductor=0, visita_registrada=0,
                    traslado_previo=0, sesion_vigente=1, operacion_abierta=0)
        otro = dict(base, caso=2, residente=0, zona=1, sin_zona=0,
                    residencia_declarada=0, conductor=1, sesion_vigente=0)
        self.filas = [base, otro]

    def ejecutar(self):
        return conciliar(self.total, dict(cantidad=2, casos_de_esta_lectura=self.filas))

    def test_separa_sin_asignar(self):
        r = self.ejecutar()
        self.assertEqual(r['sin_zona']['sesion_vigente'], 1)
        self.assertEqual(r['sin_residencia']['conductor'], 1)
        self.assertEqual(r['retener'], 2)

    def test_inconsistencias(self):
        for cambio in [dict(caso=1), dict(zona=0), dict(sesion_vigente=None),
                       dict(sin_zona=1), dict(identidad='prohibido')]:
            original = self.filas[1]
            self.filas[1] = dict(original, **cambio)
            with self.assertRaises(ValueError):
                self.ejecutar()
            self.filas[1] = original

    def test_incompleto(self):
        self.filas.pop()
        with self.assertRaises(ValueError):
            self.ejecutar()

    def test_otra_residencia_no_se_sobrescribe(self):
        self.filas[1].update(residencia_declarada=1, operacion_abierta=1)
        self.assertEqual(self.ejecutar()['otra_residencia']['operacion_abierta'], 1)

    def test_descuadre(self):
        self.total['por_zona'] += 1
        with self.assertRaises(ValueError):
            self.ejecutar()
