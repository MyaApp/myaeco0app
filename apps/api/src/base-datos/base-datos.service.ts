import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import pg from 'pg';

/**
 * Conexión a PostgreSQL. Si no hay DATABASE_URL, la API arranca igual
 * y los repositorios usan memoria (útil para probar en local sin Docker).
 */
@Injectable()
export class BaseDatosService implements OnModuleDestroy {
  private readonly logger = new Logger('BaseDatos');
  readonly pool: pg.Pool | null;

  constructor() {
    const url = process.env.DATABASE_URL;
    this.pool = url ? new pg.Pool({ connectionString: url }) : null;
    if (!this.pool) {
      this.logger.warn('Sin DATABASE_URL: datos en memoria (se pierden al reiniciar).');
    }
  }

  async onModuleDestroy() {
    await this.pool?.end();
  }
}
