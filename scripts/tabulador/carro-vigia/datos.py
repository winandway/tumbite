# Hojas llenadas por los conductores (14 dic 2026). hoy = precio impreso (parte del conductor, sin comisión).
# dia/noche = lo que escribieron (None = en blanco). km = distancia por calles desde el centro (docs/TABULADOR-EL-VIGIA.md).
VIAS = {
 "Carreras cortas": [
  ("23 de Enero",3.0,3.50,2.50,3.00),("Av. 15",1.0,3.50,2.50,3.00),("Buenos Aires (Asodega)",4.1,4.00,2.70,3.20),
  ("Campo Alegre",3.1,3.50,2.70,3.20),("Cementerio Onia",5.9,5.00,4.10,5.00),("Centro",0.7,3.50,2.70,3.20),
  ("Colinas de Buenos Aires",4.9,4.50,3.50,4.20),("El Bosque",2.4,3.50,2.50,3.20),("La Motoza",2.1,3.50,3.20,4.20),
  ("La Pedregosa (Redoma)",4.7,4.50,2.50,3.20),("La Pedregosa ULA",7.9,5.00,4.10,5.00),("La Playita",1.9,3.50,2.60,3.10),
  ("La Páez",2.9,3.50,2.60,3.20),("Las Primicias",5.1,4.00,3.00,3.20),("Paraíso",3.6,3.50,2.80,3.20)],
 "Vía El Zulia": [
  ("Alcabala Vera Agua",11.6,10.00,7.30,10.00),("Caracolí",19.6,16.00,16.00,19.00),("Casigua El Cubo",144.5,76.50,None,None),
  ("Cañito",8.6,8.50,None,None),("Caño Frío",3.6,5.50,None,None),("El Guayabo",125.6,60.50,None,None),
  ("El Taparo",3.0,3.50,None,None),("El Ubito",37.1,17.50,None,None),("Encontrado",97.0,64.50,None,None),
  ("KM 35",38.2,17.00,17.00,20.00),("Los Pozones",6.3,6.00,4.00,7.20),("Moralito",29.6,21.00,21.00,25.00),
  ("Parque Chama",5.6,4.50,3.00,4.10),("Parque Chama II",6.3,5.00,3.50,5.00),("Pedeca",2.6,3.50,3.50,None),
  ("Santa Bárbara",53.6,41.00,33.00,40.00),("Santa Cruz Zulia",75.5,39.00,39.50,45.00)],
 "Vía Mérida": [
  ("Alcabala La Victoria",26.3,19.00,None,None),("Apartadero",133.4,71.00,None,None),("Bailadores",70.6,36.50,None,None),
  ("Ejido",61.8,37.00,None,None),("El Anís",29.1,20.50,None,None),("La Lagunillas",45.1,26.00,None,None),
  ("La Providencia",22.0,14.50,None,None),("La Vega I",6.0,3.50,2.70,None),("La Vega II",5.1,4.00,2.80,None),
  ("Mesa Bolívar",23.0,15.00,None,None),("Mesa de las Palmas",35.9,20.00,None,None),("Mérida",71.2,43.00,41.00,65.00),
  ("Palmita",13.3,9.50,8.30,10.30),("Peaje Vía Mérida",5.4,5.50,3.00,4.00),("Santa Cruz",45.1,21.00,None,None),
  ("Tabay",91.1,51.50,None,None),("Tovar",56.1,28.50,26.00,29.10)],
 "Vía Panamericana": [
  ("4 Esquinas",32.4,20.50,None,None),("Alta Vista",7.3,4.50,3.00,4.20),("Aroa I",6.5,4.50,3.00,4.20),
  ("Aroa II",7.1,3.50,None,None),("Blanca Universidad",6.5,4.50,2.70,4.50),("Caja Seca",99.3,68.50,None,None),
  ("El Chivo",None,31.00,None,None),("Guayabones",21.9,15.00,16.00,22.00),("Las Delicias",6.8,5.00,3.80,4.50),
  ("Los Naranjos",19.3,12.00,14.00,18.00),("Los Robles",7.9,5.00,None,None),("Mucujepe",11.5,8.00,8.00,10.10),
  ("Prado Hermoso",6.6,3.50,2.60,3.20),("Redoma de la Blanca",4.7,4.00,3.00,3.90),("Santa Elena",36.4,25.00,None,None),
  ("Tucaní",65.3,45.50,None,None),("Villa los Ángeles",7.8,4.50,2.70,4.00)],
 "Vía Táchira": [
  ("Aguas Clara",124.1,72.00,None,None),("Carlos Andrés",10.1,9.00,5.00,8.00),("Caño Tigre",30.5,17.00,None,None),
  ("Coloncito",68.5,47.00,None,None),("Culebria",21.6,14.00,None,None),("El Puerto",103.5,66.50,None,None),
  ("KM 12",13.0,10.00,None,None),("KM 15",20.1,12.00,None,None),("KM 9",9.8,8.00,None,None),
  ("La Fría",90.6,64.00,None,None),("La Tendida",31.2,20.00,None,None),("Los Giros",49.4,18.50,None,None),
  ("Peaje Zea",22.2,15.00,None,None),("Puente de Onia",6.6,6.00,None,None),("San Cristóbal",166.0,90.50,None,None),
  ("San Juan de Colón",118.4,74.00,None,None),("Zea",42.4,25.50,None,None)],
}
