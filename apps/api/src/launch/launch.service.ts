import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { parsearInformeLaunch } from '@mya/core';
import { DriveService } from './drive.service.js';
import { InformesRepositorio, type InformeGuardado, type Match } from './informes.repositorio.js';

const ejecutar = promisify(execFile);
const MAX_BYTES = 20 * 1024 * 1024;
const CADA_MS = 5 * 60 * 1000;

export interface ResultadoImportacion {
  estado: 'importado' | 'repetido' | 'error';
  nombreArchivo: string;
  informe?: InformeGuardado;
  error?: string;
}

/**
 * Launch X-431 → Drive del taller → plantilla del técnico.
 * Revisa Drive cada 5 minutos; «Buscar ahora» lo fuerza. También admite subir el PDF a mano.
 */
@Injectable()
export class LaunchService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Launch');
  private reloj: NodeJS.Timeout | null = null;
  private buscando: Promise<ResultadoImportacion[]> | null = null;
  private readonly almacen = process.env.ALMACEN_INFORMES_DIR ?? join(process.cwd(), 'almacen', 'launch');
  ultimoError: string | null = null;
  siguienteRevision: string | null = null;

  constructor(
    private readonly drive: DriveService,
    private readonly repo: InformesRepositorio,
  ) {}

  onModuleInit() {
    if (!this.drive.configurado) return;
    const tic = () => {
      this.siguienteRevision = new Date(Date.now() + CADA_MS).toISOString();
      this.buscarEnDrive().catch(() => undefined);
    };
    this.reloj = setInterval(tic, CADA_MS);
    setTimeout(tic, 2_000);
  }

  onModuleDestroy() {
    if (this.reloj) clearInterval(this.reloj);
  }

  estado() {
    return {
      driveConfigurado: this.drive.configurado,
      ultimaRevision: this.repo.revisionDrive,
      siguienteRevision: this.siguienteRevision,
      ultimoError: this.ultimoError,
      cadaMinutos: CADA_MS / 60_000,
    };
  }

  /** Revisa la carpeta de Drive. Si ya hay una búsqueda en marcha, espera a esa. */
  buscarEnDrive(): Promise<ResultadoImportacion[]> {
    if (!this.drive.configurado) throw new BadRequestException('Google Drive no está conectado: avisa al jefe de taller.');
    this.buscando ??= (async () => {
      const resultados: ResultadoImportacion[] = [];
      try {
        const inicio = new Date().toISOString();
        const archivos = await this.drive.listarPdfs(this.repo.revisionDrive);
        for (const a of archivos) {
          try {
            const bytes = await this.drive.descargar(a.id);
            resultados.push(await this.importar(bytes, a.name, 'drive', a.id));
          } catch (e) {
            resultados.push({ estado: 'error', nombreArchivo: a.name, error: (e as Error).message });
          }
        }
        this.repo.revisionDrive = inicio;
        this.ultimoError = null;
      } catch (e) {
        this.ultimoError = (e as Error).message;
        this.logger.error(this.ultimoError);
        throw e;
      } finally {
        this.buscando = null;
      }
      const nuevos = resultados.filter((r) => r.estado === 'importado').length;
      if (nuevos) this.logger.log(`${nuevos} informe(s) Launch nuevo(s) desde Drive.`);
      return resultados;
    })();
    return this.buscando;
  }

  /** Importa un PDF: comprueba que es un PDF, guarda el original con su SHA-256, lo lee y lo une al vehículo. */
  async importar(bytes: Buffer, nombreArchivo: string, origen: 'drive' | 'manual', driveFileId?: string): Promise<ResultadoImportacion> {
    const nombre = nombreArchivo.replace(/[^\p{L}\p{N} ._()-]/gu, '_').slice(0, 200) || 'informe.pdf';
    if (bytes.length === 0 || bytes.length > MAX_BYTES) return { estado: 'error', nombreArchivo: nombre, error: 'El archivo está vacío o pasa de 20 MB.' };
    if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') return { estado: 'error', nombreArchivo: nombre, error: 'No es un PDF (la cabecera no es %PDF).' };

    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (await this.repo.existe(sha256, driveFileId)) return { estado: 'repetido', nombreArchivo: nombre };

    await mkdir(this.almacen, { recursive: true });
    await writeFile(join(this.almacen, `${sha256}.pdf`), bytes, { flag: 'wx' }).catch((e) => {
      if (e.code !== 'EEXIST') throw e;
    });

    const texto = await this.extraerTexto(bytes);
    const informe = parsearInformeLaunch(texto, nombre);
    const avisos = [...informe.avisos];

    let vehiculoMatch: Match = 'pendiente';
    if (informe.vin && informe.vinValido && informe.procedencia.vin !== 'ambiguous') {
      const v = await this.repo.vehiculo(informe.vin);
      if (!v) vehiculoMatch = 'nuevo';
      else if (v.matricula && informe.matricula && v.matricula.replace(/\s/g, '') !== informe.matricula.replace(/\s/g, '')) {
        avisos.push(`La matrícula del informe (${informe.matricula}) no coincide con la del expediente (${v.matricula}). No se une hasta revisarlo.`);
      } else vehiculoMatch = 'ok';
    }

    const guardado = await this.repo.guardar({ ...informe, avisos, sha256, nombreArchivo: nombre, origen, driveFileId: driveFileId ?? null, vehiculoMatch });
    return { estado: 'importado', nombreArchivo: nombre, informe: guardado };
  }

  private async extraerTexto(bytes: Buffer): Promise<string> {
    const tmp = join(tmpdir(), `mya-launch-${randomUUID()}.pdf`);
    await writeFile(tmp, bytes);
    try {
      const { stdout } = await ejecutar('pdftotext', ['-layout', '-enc', 'UTF-8', tmp, '-'], { timeout: 30_000, maxBuffer: 20 * 1024 * 1024 });
      return stdout;
    } catch (e) {
      const err = e as NodeJS.ErrnoException;
      if (err.code === 'ENOENT') throw new Error('Falta pdftotext en el servidor (instala poppler-utils).');
      throw new Error('No se pudo leer el texto del PDF. Se guarda el original; pide al técnico otra exportación.');
    } finally {
      await rm(tmp, { force: true });
    }
  }
}
