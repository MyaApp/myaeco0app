import { BadRequestException, Body, Controller, Get, Post } from '@nestjs/common';
import { RequiereModulo } from '../comun/perfil.guard.js';
import { AsistenteService, type ContextoPregunta } from './asistente.service.js';

@Controller('asistente')
export class AsistenteController {
  constructor(private readonly asistente: AsistenteService) {}

  @Get('estado')
  @RequiereModulo('asistente')
  estado() {
    return { iaConfigurada: this.asistente.iaConfigurada };
  }

  @Post('preguntar')
  @RequiereModulo('asistente')
  preguntar(@Body() body: { texto?: string; contexto?: ContextoPregunta }) {
    const texto = body?.texto?.trim();
    if (!texto) throw new BadRequestException('Falta la pregunta.');
    if (texto.length > 1000) throw new BadRequestException('La pregunta es demasiado larga.');
    return this.asistente.preguntar(texto, body.contexto ?? {});
  }
}
