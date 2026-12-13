/**
 * Aplica los scripts SQL de `db/init` en orden alfabético (necesita DATABASE_URL):
 *   node apps/api/dist/aplicar-esquema.js [carpeta]
 * En Render se ejecuta como preDeployCommand antes de cada despliegue.
 * Los scripts son idempotentes (CREATE … IF NOT EXISTS / ADD COLUMN IF NOT EXISTS),
 * así que se pueden repetir sin tocar los datos.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import pg from 'pg';

async function principal() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('Falta DATABASE_URL: no hay base de datos a la que aplicar el esquema.');
    process.exit(1);
  }
  const carpeta = resolve(process.argv[2] ?? process.env.ESQUEMA_DIR ?? 'db/init');
  const scripts = (await readdir(carpeta)).filter((f) => f.endsWith('.sql')).sort();
  if (scripts.length === 0) {
    console.error(`No hay scripts .sql en ${carpeta}.`);
    process.exit(1);
  }

  const cliente = new pg.Client({ connectionString: url });
  await cliente.connect();
  try {
    for (const script of scripts) {
      const sql = await readFile(join(carpeta, script), 'utf8');
      await cliente.query('BEGIN');
      try {
        await cliente.query(sql);
        await cliente.query('COMMIT');
        console.log(`Esquema aplicado: ${script}`);
      } catch (e) {
        await cliente.query('ROLLBACK');
        throw new Error(`${script}: ${(e as Error).message}`);
      }
    }
  } finally {
    await cliente.end();
  }
}

principal().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
