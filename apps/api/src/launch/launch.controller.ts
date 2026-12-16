import { BadRequestException, Controller, Get, Headers, NotFoundException, Param, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { RequiereModulo } from '../comun/perfil.guard.js';
import { InformesRepositorio } from './informes.repositorio.js';
import { LaunchService } from './launch.service.js';

@Controller('launch')
export class LaunchController {
  constructor(
    private readonly launch: LaunchService,
    private readonly repo: InformesRepositorio,
  ) {}

  /** Estado de la tarjeta «Launch X-431 → Drive → tu plantilla». */
  @Get('estado')
  @RequiereModulo('plantilla')
  estado() {
    return this.launch.estado();
  }

  /** Botón «Buscar ahora». */
  @Post('buscar')
  @RequiereModulo('plantilla')
  async buscar() {
    const r = await this.launch.buscarEnDrive();
    return { resultados: r.map(({ informe, ...x }) => ({ ...x, id: informe?.id })), estado: this.launch.estado() };
  }

  /** Informes importados más recientes, para la cola y el aviso de «nuevo informe». */
  @Get('informes')
  @RequiereModulo('plantilla')
  recientes(@Query('vin') vin?: string) {
    const v = vin?.trim().toUpperCase();
    return this.repo.recientes(v ? 50 : 20, v || undefined);
  }

  @Get('informes/:id')
  @RequiereModulo('plantilla')
  async uno(@Param('id') id: string) {
    const i = await this.repo.porId(id);
    if (!i) throw new NotFoundException('No existe ese informe.');
    return i;
  }

  /** «Importar Launch» a mano: el cuerpo es el PDF (Content-Type: application/pdf). */
  @Post('importar')
  @RequiereModulo('plantilla')
  async importar(@Req() req: Request, @Headers('x-nombre-archivo') nombre?: string) {
    const cuerpo = req.body;
    if (!Buffer.isBuffer(cuerpo)) throw new BadRequestException('Envía el PDF con Content-Type: application/pdf.');
    const r = await this.launch.importar(cuerpo, decodeURIComponent(nombre ?? 'informe.pdf'), 'manual');
    if (r.estado === 'error') throw new BadRequestException(r.error);
    return { estado: r.estado, id: r.informe?.id, avisos: r.informe?.avisos ?? [] };
  }
}
