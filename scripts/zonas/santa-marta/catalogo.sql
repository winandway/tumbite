-- Exclusivo del ensayo nacional. Los códigos DIVIPOLA conservan los ceros iniciales.
CREATE TABLE IF NOT EXISTS piloto_regiones (
  codigo TEXT PRIMARY KEY CHECK(length(codigo)=2), nombre TEXT NOT NULL UNIQUE,
  tipo TEXT NOT NULL DEFAULT 'departamento' CHECK(tipo IN ('departamento','distrito')),
  base_pruebas TEXT UNIQUE
);
INSERT INTO piloto_regiones(codigo,nombre,tipo,base_pruebas) VALUES
('05','Antioquia','departamento',NULL),
('08','Atlántico','departamento',NULL),
('11','Bogotá D. C.','distrito',NULL),
('13','Bolívar','departamento',NULL),
('15','Boyacá','departamento',NULL),
('17','Caldas','departamento',NULL),
('18','Caquetá','departamento',NULL),
('19','Cauca','departamento',NULL),
('20','Cesar','departamento',NULL),
('23','Córdoba','departamento',NULL),
('25','Cundinamarca','departamento',NULL),
('27','Chocó','departamento',NULL),
('41','Huila','departamento',NULL),
('44','La Guajira','departamento',NULL),
('47','Magdalena','departamento','divoox-co-magdalena-pruebas'),
('50','Meta','departamento',NULL),
('52','Nariño','departamento',NULL),
('54','Norte de Santander','departamento',NULL),
('63','Quindío','departamento',NULL),
('66','Risaralda','departamento',NULL),
('68','Santander','departamento',NULL),
('70','Sucre','departamento',NULL),
('73','Tolima','departamento',NULL),
('76','Valle del Cauca','departamento',NULL),
('81','Arauca','departamento',NULL),
('85','Casanare','departamento',NULL),
('86','Putumayo','departamento',NULL),
('88','Archipiélago de San Andrés, Providencia y Santa Catalina','departamento',NULL),
('91','Amazonas','departamento',NULL),
('94','Guainía','departamento',NULL),
('95','Guaviare','departamento',NULL),
('97','Vaupés','departamento',NULL),
('99','Vichada','departamento',NULL)
ON CONFLICT(codigo) DO NOTHING;
CREATE TABLE IF NOT EXISTS piloto_ciudades (
  divipola TEXT PRIMARY KEY CHECK(length(divipola)=5),
  region TEXT NOT NULL REFERENCES piloto_regiones(codigo),
  nombre TEXT NOT NULL, zona TEXT UNIQUE NOT NULL,
  estado TEXT NOT NULL CHECK(estado='borrador'), CHECK(substr(divipola,1,2)=region)
);
INSERT INTO piloto_ciudades VALUES ('47001','47','Santa Marta','CO-MAG-SANTA-MARTA','borrador')
ON CONFLICT(divipola) DO NOTHING;
