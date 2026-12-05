import { Controller, Get } from '@nestjs/common';
import { PERFILES, REGLAS } from '@mya/core';

@Controller()
export class PerfilesController {
  @Get('estado')
  estado() {
    return { ok: true, app: 'Fusión App MYA', reglas: REGLAS.version };
  }

  @Get('perfiles')
  perfiles() {
    return Object.values(PERFILES);
  }
}
