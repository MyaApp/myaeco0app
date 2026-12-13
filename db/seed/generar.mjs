// Genera db/seed/*.sql a partir de los expedientes de datos/casos/*.json
// Uso: node db/seed/generar.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

for (const archivo of readdirSync(join(raiz, 'datos', 'casos')).filter((f) => f.endsWith('.json'))) {
  const c = JSON.parse(readFileSync(join(raiz, 'datos', 'casos', archivo), 'utf8'));
  const v = c.vehiculo;
  const sql = [
    `-- Generado desde datos/casos/${archivo}. No editar a mano.`,
    'BEGIN;',
    `INSERT INTO vehiculos (vin, matricula, marca, modelo, km) VALUES (${q(v.vin)}, ${q(v.matricula)}, ${q(v.marca)}, ${q(v.modelo)}, ${q(v.km)}) ON CONFLICT (vin) DO NOTHING;`,
    `WITH inf AS (INSERT INTO informes_launch (vin, vehiculo_vin, vehiculo_match, origen, momento, equipo, km_informe, unidad_km, fecha) VALUES (${q(v.vin)}, ${q(v.vin)}, 'ok', 'semilla', 'pre', ${q(c.informePre.equipo)}, ${q(v.kmInforme)}, ${q(v.unidadInforme)}, ${q(c.informePre.fecha)}) RETURNING id)`,
    'INSERT INTO dtcs (informe_id, codigo, descripcion, ecu, sistema, sistema_confirmado, estado, estado_literal) VALUES',
    c.dtcs
      .map((d) => `  ((SELECT id FROM inf), ${q(d.codigo)}, ${q(d.descripcion)}, ${q(d.ecu)}, ${q(d.sistema)}, ${d.sistemaConfirmado}, ${q(d.estado)}, ${q(d.estadoLiteral)})`)
      .join(',\n') + ';',
    'COMMIT;',
    '',
  ].join('\n');
  const salida = join(raiz, 'db', 'seed', archivo.replace('.json', '.sql'));
  writeFileSync(salida, sql);
  console.log(`✓ ${salida}`);
}
