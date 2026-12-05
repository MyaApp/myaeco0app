import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { BaseDatosService } from './base-datos/base-datos.service.js';
import { PerfilGuard } from './comun/perfil.guard.js';
import { PerfilesController } from './perfiles/perfiles.controller.js';
import { PresupuestosController } from './presupuestos/presupuestos.controller.js';
import { SaludController } from './salud/salud.controller.js';
import { VehiculosController } from './vehiculos/vehiculos.controller.js';
import { VehiculosRepositorio } from './vehiculos/vehiculos.repositorio.js';

@Module({
  controllers: [PerfilesController, SaludController, PresupuestosController, VehiculosController],
  providers: [BaseDatosService, VehiculosRepositorio, { provide: APP_GUARD, useClass: PerfilGuard }],
})
export class AppModule {}
