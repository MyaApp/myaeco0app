import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ActivacionController } from './activacion/activacion.controller.js';
import { ActivacionService } from './activacion/activacion.service.js';
import { CodigosRepositorio } from './activacion/codigos.repositorio.js';
import { CuentaController } from './cuenta/cuenta.controller.js';
import { CuentaService } from './cuenta/cuenta.service.js';
import { LecturasController } from './obd/lecturas.controller.js';
import { LecturasRepositorio } from './obd/lecturas.repositorio.js';
import { AsistenteController } from './asistente/asistente.controller.js';
import { AsistenteService } from './asistente/asistente.service.js';
import { BaseDatosService } from './base-datos/base-datos.service.js';
import { DriveService } from './launch/drive.service.js';
import { InformesRepositorio } from './launch/informes.repositorio.js';
import { LaunchController } from './launch/launch.controller.js';
import { LaunchService } from './launch/launch.service.js';
import { OrdenesController } from './ordenes/ordenes.controller.js';
import { OrdenesRepositorio } from './ordenes/ordenes.repositorio.js';
import { PerfilGuard } from './comun/perfil.guard.js';
import { PerfilesController } from './perfiles/perfiles.controller.js';
import { PresupuestosController } from './presupuestos/presupuestos.controller.js';
import { SesionController } from './sesion/sesion.controller.js';
import { SesionService } from './sesion/sesion.service.js';
import { UsuariosRepositorio } from './sesion/usuarios.repositorio.js';
import { SaludController } from './salud/salud.controller.js';
import { VehiculosController } from './vehiculos/vehiculos.controller.js';
import { VehiculosRepositorio } from './vehiculos/vehiculos.repositorio.js';

@Module({
  controllers: [PerfilesController, SesionController, SaludController, PresupuestosController, VehiculosController, LaunchController, AsistenteController, OrdenesController, ActivacionController, LecturasController, CuentaController],
  providers: [
    BaseDatosService,
    UsuariosRepositorio,
    SesionService,
    VehiculosRepositorio,
    OrdenesRepositorio,
    DriveService,
    InformesRepositorio,
    LaunchService,
    AsistenteService,
    CodigosRepositorio,
    ActivacionService,
    LecturasRepositorio,
    CuentaService,
    { provide: APP_GUARD, useClass: PerfilGuard },
  ],
})
export class AppModule {}
