import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AsistenteController } from './asistente/asistente.controller.js';
import { AsistenteService } from './asistente/asistente.service.js';
import { BaseDatosService } from './base-datos/base-datos.service.js';
import { DriveService } from './launch/drive.service.js';
import { InformesRepositorio } from './launch/informes.repositorio.js';
import { LaunchController } from './launch/launch.controller.js';
import { LaunchService } from './launch/launch.service.js';
import { OrdenesController } from './ordenes/ordenes.controller.js';
import { OrdenesRepositorio } from './ordenes/ordenes.repositorio.js';
import { RecursosTareaController } from './ordenes/recursos-tarea.controller.js';
import { RecursosTareaRepositorio } from './ordenes/recursos-tarea.repositorio.js';
import { PerfilGuard } from './comun/perfil.guard.js';
import { PerfilesController } from './perfiles/perfiles.controller.js';
import { PresupuestosController } from './presupuestos/presupuestos.controller.js';
import { SaludController } from './salud/salud.controller.js';
import { VehiculosController } from './vehiculos/vehiculos.controller.js';
import { VehiculosRepositorio } from './vehiculos/vehiculos.repositorio.js';

@Module({
  controllers: [PerfilesController, SaludController, PresupuestosController, VehiculosController, LaunchController, AsistenteController, OrdenesController, RecursosTareaController],
  providers: [
    BaseDatosService,
    VehiculosRepositorio,
    OrdenesRepositorio,
    RecursosTareaRepositorio,
    DriveService,
    InformesRepositorio,
    LaunchService,
    AsistenteService,
    { provide: APP_GUARD, useClass: PerfilGuard },
  ],
})
export class AppModule {}
