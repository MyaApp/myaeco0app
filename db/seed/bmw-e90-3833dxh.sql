-- Generado desde datos/casos/bmw-e90-3833dxh.json. No editar a mano.
BEGIN;
INSERT INTO vehiculos (vin, matricula, marca, modelo, km) VALUES ('WBAVC31010VC43719', '3833 DXH', 'BMW', 'Serie 3 Berlina (E90) 320d', 443706) ON CONFLICT (vin) DO NOTHING;
WITH inf AS (INSERT INTO informes_launch (vin, vehiculo_vin, vehiculo_match, origen, momento, equipo, km_informe, unidad_km, fecha) VALUES ('WBAVC31010VC43719', 'WBAVC31010VC43719', 'ok', 'semilla', 'pre', 'Launch X-431 PRO (V51.66 / App V7.00.009)', 275707, 'millas', '2026-05-18T20:32:22') RETURNING id)
INSERT INTO dtcs (informe_id, codigo, descripcion, ecu, sistema, sistema_confirmado, estado, estado_literal) VALUES
  ((SELECT id FROM inf), '5DF7', 'Sobretensión: regulador del alternador por encima de 18 V en marcha', 'DSC', 'Batería', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), '4203', 'Mando de incandescencia (módulo Beru)', NULL, 'Encendido', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), '4212', 'Bujía de incandescencia cilindro 1', NULL, 'Encendido', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), '4222', 'Bujía de incandescencia cilindro 2', NULL, 'Encendido', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), '4A27', 'Sensor inteligente de la batería (IBS), comunicación', 'DDE', 'Batería', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), '93B2', 'Borne pirotécnico BST en batería', 'SRS', 'Airbag', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), '93FB', 'Falta mensaje de velocidad del DSC', 'SRS', 'Red CAN', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), '9CB6', 'Rotura de bobina regulación de alcance de luces', 'FRM', 'Carrocería', false, 'activo', 'Corriente'),
  ((SELECT id FROM inf), '9CBC', 'Defecto de cortocircuito 1 (etapa de potencia bloqueada)', 'FRM', 'Carrocería', false, 'activo', 'Corriente'),
  ((SELECT id FROM inf), '9309', 'Luz de carretera derecha', 'FRM', 'Carrocería', false, 'activo', 'Corriente'),
  ((SELECT id FROM inf), '930A', 'Luz de cruce izquierda', 'FRM', 'Carrocería', false, 'activo', 'Corriente'),
  ((SELECT id FROM inf), '930D', 'Luz de delimitación lateral derecha', 'FRM', 'Carrocería', false, 'activo', 'Corriente'),
  ((SELECT id FROM inf), '931B', 'Piloto trasero 2 izquierdo', 'FRM', 'Carrocería', false, 'activo', 'Corriente'),
  ((SELECT id FROM inf), '931C', 'Piloto trasero 2 derecho', 'FRM', 'Carrocería', false, 'activo', 'Corriente'),
  ((SELECT id FROM inf), '931D', 'Luz de matrícula', 'FRM', 'Carrocería', false, 'activo', 'Corriente'),
  ((SELECT id FROM inf), '9CBB', 'Cortocircuito 2', 'FRM', 'Carrocería', false, 'historico', 'Historia'),
  ((SELECT id FROM inf), '9CCD', 'Descarga de batería', 'FRM', 'Batería', false, 'historico', 'Historia'),
  ((SELECT id FROM inf), '9CCE', 'Descarga de batería', 'FRM', 'Batería', false, 'historico', 'Historia'),
  ((SELECT id FROM inf), '930B', '[PENDIENTE] descripción no recogida en el informe', 'FRM', 'Carrocería', false, 'historico', 'Historia'),
  ((SELECT id FROM inf), '930C', '[PENDIENTE] descripción no recogida en el informe', 'FRM', 'Carrocería', false, 'historico', 'Historia'),
  ((SELECT id FROM inf), '9312', '[PENDIENTE] descripción no recogida en el informe', 'FRM', 'Carrocería', false, 'historico', 'Historia'),
  ((SELECT id FROM inf), '9313', '[PENDIENTE] descripción no recogida en el informe', 'FRM', 'Carrocería', false, 'historico', 'Historia'),
  ((SELECT id FROM inf), '9316', '[PENDIENTE] descripción no recogida en el informe', 'FRM', 'Carrocería', false, 'historico', 'Historia'),
  ((SELECT id FROM inf), '9317', '[PENDIENTE] descripción no recogida en el informe', 'FRM', 'Carrocería', false, 'historico', 'Historia'),
  ((SELECT id FROM inf), 'A0BE', 'Salida borne 15 nº 1', 'CAS', 'Carrocería', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), 'A0BF', 'Salida borne 15 nº 2', 'CAS', 'Carrocería', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), 'A0C0', 'Salida borne 15 nº 3', 'CAS', 'Carrocería', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), 'A6CF', 'Sensor AUC (calidad de aire)', NULL, 'Carrocería', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), '49A2', 'Sensor de temperatura exterior', NULL, 'Carrocería', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), 'A6D1', 'Bomba adicional de agua (circuito de calefacción)', NULL, 'Refrigeración', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), '6293', 'Bomba de combustible: consumo de corriente elevado', 'EKPS', 'Combustible', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), 'E72D', 'Válvula del compresor de A/C', 'IHKA', 'Carrocería', false, 'sin_estado', NULL),
  ((SELECT id FROM inf), 'A12B', 'Sensor de lluvia y luz (RLSS)', NULL, 'Carrocería', false, 'sin_estado', NULL);
COMMIT;
