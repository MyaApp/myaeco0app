import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { RecursoTarea } from '@mya/core';
import { PerfilActual, RequiereModulo } from '../comun/perfil.guard.js';
import type { PerfilId } from '@mya/core';
import { RecursosTareaRepositorio } from './recursos-tarea.repositorio.js';

type EntradaRecurso = Pick<RecursoTarea, 'tareaId' | 'tipo' | 'titulo' | 'url'>;
const TIPOS_RECURSO = ['video', 'audio'] as const;
const ID_RECURSO = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Controller('recursos-tarea')
@RequiereModulo('plantilla')
export class RecursosTareaController {
  constructor(private readonly repo: RecursosTareaRepositorio) {}

  @Get()
  listar(@Query('ids') ids: string | undefined) {
    if (!ids || ids.length > 8000) throw new BadRequestException('Indica los identificadores de tarea.');
    const tareaIds = [...new Set(ids.split(',').map((id) => id.trim()))];
    if (
      !tareaIds.length ||
      tareaIds.length > 100 ||
      tareaIds.some((id) => !/^[A-Za-z0-9._:-]{1,80}$/.test(id))
    ) {
      throw new BadRequestException('Los identificadores de tarea no son válidos.');
    }
    return this.repo.listar(tareaIds);
  }

  @Post()
  async crear(@Body() body: Partial<EntradaRecurso>, @PerfilActual() perfil: PerfilId) {
    const creadoPor = this.exigirEditor(perfil);
    return this.repo.crear(this.validar(body), creadoPor);
  }

  @Patch(':id')
  async actualizar(@Param('id') id: string, @Body() body: Partial<EntradaRecurso>, @PerfilActual() perfil: PerfilId) {
    this.exigirEditor(perfil);
    if (!ID_RECURSO.test(id)) throw new BadRequestException('El identificador del recurso no es válido.');
    const actualizado = await this.repo.actualizar(id, this.validar(body));
    if (!actualizado) throw new NotFoundException('No se encontró el recurso multimedia.');
    return actualizado;
  }

  @Delete(':id')
  async eliminar(@Param('id') id: string, @PerfilActual() perfil: PerfilId) {
    this.exigirEditor(perfil);
    if (!ID_RECURSO.test(id)) throw new BadRequestException('El identificador del recurso no es válido.');
    if (!(await this.repo.eliminar(id))) throw new NotFoundException('No se encontró el recurso multimedia.');
    return { eliminado: true };
  }

  private exigirEditor(perfil: PerfilId): 'ceo' | 'jefe' {
    if (perfil !== 'ceo' && perfil !== 'jefe') {
      throw new ForbiddenException('Solo el CEO o el jefe de taller pueden gestionar la biblioteca.');
    }
    return perfil;
  }

  private validar(body: Partial<EntradaRecurso>): EntradaRecurso {
    const tareaId = typeof body?.tareaId === 'string' ? body.tareaId.trim() : '';
    const titulo = typeof body?.titulo === 'string' ? body.titulo.trim() : '';
    const tipo = body?.tipo;
    const url = typeof body?.url === 'string' ? body.url.trim() : '';
    if (!/^[A-Za-z0-9._:-]{1,80}$/.test(tareaId)) {
      throw new BadRequestException('El identificador de tarea no es válido.');
    }
    if (!titulo || titulo.length > 120) throw new BadRequestException('El título debe tener entre 1 y 120 caracteres.');
    if (tipo !== 'video' && tipo !== 'audio') {
      throw new BadRequestException('El tipo debe ser vídeo o audio.');
    }
    if (url.length > 2048) throw new BadRequestException('El enlace supera el máximo de 2048 caracteres.');
    try {
      if (new URL(url).protocol !== 'https:') throw new Error();
    } catch {
      throw new BadRequestException('El enlace debe ser una URL HTTPS válida.');
    }
    return { tareaId, tipo, titulo, url };
  }
}
