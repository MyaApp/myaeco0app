/**
 * Los 6 perfiles del Prompt Maestro y su capa en la Fusión App MYA (canon v5 §7).
 */
export type PerfilId = 'ceo' | 'jefe' | 'practicas' | 'cliente' | 'flotas' | 'gestoria';
export type Capa = 'direccion' | 'jefe' | 'tecnico' | 'conductor' | 'conductor_flota' | 'oficina';

export type Modulo =
  | 'vehiculos'
  | 'diagnosis'
  | 'plantilla'
  | 'ordenes'
  | 'presupuestos'
  | 'cerrar_reparacion'
  | 'informe_80'
  | 'documentos'
  | 'registro_vin'
  | 'finanzas'
  | 'cap_table'
  | 'meha'
  | 'compliance'
  | 'mis_vehiculos'
  | 'flota'
  | 'codigos_obd'
  | 'lecturas_obd'
  | 'asistente';

export interface Perfil {
  id: PerfilId;
  nombre: string;
  capa: Capa;
  descripcion: string;
  modulos: Modulo[];
  /** Restricción de datos: qué vehículos puede ver. */
  alcanceVehiculos: 'todos' | 'propios' | 'organizacion';
}

export const PERFILES: Record<PerfilId, Perfil> = {
  ceo: {
    id: 'ceo',
    nombre: 'CEO / Administrador',
    capa: 'direccion',
    descripcion: 'Visión completa: taller, finanzas, sociedad y MEHA.',
    modulos: [
      'plantilla', 'vehiculos', 'diagnosis', 'ordenes', 'presupuestos', 'cerrar_reparacion', 'informe_80',
      'documentos', 'registro_vin', 'finanzas', 'cap_table', 'meha', 'compliance', 'codigos_obd', 'lecturas_obd', 'asistente',
    ],
    alcanceVehiculos: 'todos',
  },
  jefe: {
    id: 'jefe',
    nombre: 'Jefe de taller',
    capa: 'jefe',
    descripcion: 'Diagnosis, órdenes, presupuestos y cierre de reparaciones.',
    modulos: [
      'plantilla', 'vehiculos', 'diagnosis', 'ordenes', 'presupuestos', 'cerrar_reparacion', 'informe_80',
      'documentos', 'registro_vin', 'codigos_obd', 'lecturas_obd', 'asistente',
    ],
    alcanceVehiculos: 'todos',
  },
  practicas: {
    id: 'practicas',
    nombre: 'Técnico en prácticas',
    capa: 'tecnico',
    descripcion: 'Recepción, toma de datos y diagnosis guiada (M1–M12). No cierra reparaciones.',
    modulos: ['plantilla', 'vehiculos', 'diagnosis', 'ordenes', 'registro_vin', 'lecturas_obd', 'asistente'],
    alcanceVehiculos: 'todos',
  },
  cliente: {
    id: 'cliente',
    nombre: 'Cliente particular',
    capa: 'conductor',
    descripcion: 'Su vehículo, su salud, presupuestos y avisos de mantenimiento.',
    modulos: ['mis_vehiculos', 'asistente'],
    alcanceVehiculos: 'propios',
  },
  flotas: {
    id: 'flotas',
    nombre: 'Gestor de flotas',
    capa: 'conductor_flota',
    descripcion: 'Estado de la flota de su organización.',
    modulos: ['flota', 'asistente'],
    alcanceVehiculos: 'organizacion',
  },
  gestoria: {
    id: 'gestoria',
    nombre: 'Gestoría / compliance',
    capa: 'oficina',
    descripcion: 'Documentación societaria, plazos y facturación. Sin datos técnicos de clientes.',
    modulos: ['documentos', 'compliance', 'finanzas', 'asistente'],
    alcanceVehiculos: 'organizacion',
  },
};

export function puede(perfil: PerfilId, modulo: Modulo): boolean {
  return PERFILES[perfil]?.modulos.includes(modulo) ?? false;
}

export function esPerfil(valor: unknown): valor is PerfilId {
  return typeof valor === 'string' && valor in PERFILES;
}
