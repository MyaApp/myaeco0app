import type { Modulo } from '@mya/core';

/** Qué muestra cada módulo en el panel y si ya tiene pantalla. */
export const MODULOS: Record<Modulo, { titulo: string; descripcion: string; ruta?: string }> = {
  vehiculos: { titulo: 'Vehículos', descripcion: 'Expedientes con diagnosis, plan de taller y componentes a comprobar.', ruta: '/vehiculos' },
  plantilla: {
    titulo: 'Mi cola · plantilla',
    descripcion: 'Coches asignados, ruta por sistemas, medidas EN RANGO / FUERA frente a la especificación y Plan MYA.',
    ruta: '/tecnico',
  },
  diagnosis: {
    titulo: 'Diagnosis y salud',
    descripcion: 'DTC del informe Launch → avisos de seguridad y prioridad de revisión (Score de Salud N/D hasta validar la fórmula).',
    ruta: '/herramientas/salud',
  },
  ordenes: { titulo: 'Órdenes de trabajo', descripcion: 'Estado, tareas del plan de taller, puertas y cierre de cada OT.', ruta: '/ordenes' },
  presupuestos: {
    titulo: 'Presupuestos',
    descripcion: '45 €/h, piezas a coste + 30 %, IVA 21 % y advertencias transparentes.',
    ruta: '/herramientas/presupuesto',
  },
  cerrar_reparacion: { titulo: 'Cierre y verificación', descripcion: 'Launch antes y después + 6 fotos obligatorias.' },
  informe_80: { titulo: 'Informe de 80 vehículos', descripcion: 'Informe único con los 165 informes Launch.' },
  documentos: { titulo: 'Documentos', descripcion: 'Los 8 documentos editables de la empresa.' },
  registro_vin: { titulo: 'Registro VIN', descripcion: 'Alta de vehículos con validación del VIN.' },
  finanzas: { titulo: 'Finanzas', descripcion: 'Facturación, cobros y previsión.' },
  cap_table: { titulo: 'Sociedad', descripcion: 'Participaciones, plan de trabajadores y plazos.' },
  meha: { titulo: 'MEHA (privado)', descripcion: 'I+D confidencial hasta el depósito de la patente.' },
  compliance: { titulo: 'Compliance', descripcion: 'Plazos legales, subvenciones y DEHú.' },
  mis_vehiculos: { titulo: 'Mis vehículos', descripcion: 'Salud, presupuestos y avisos de mantenimiento.' },
  flota: { titulo: 'Mi flota', descripcion: 'Estado de los vehículos de tu organización.' },
  codigos_obd: {
    titulo: 'Códigos OBD MYA',
    descripcion: 'Lotes de códigos para las cajas del OBD, venta, anulación y quién lo ha activado.',
    ruta: '/taller/codigos',
  },
  lecturas_obd: {
    titulo: 'Lecturas del OBD MYA',
    descripcion: 'Lo que envían los clientes y el taller desde la MyaApp: semáforo, códigos de avería y medidas.',
    ruta: '/taller/lecturas',
  },
  asistente: { titulo: 'MYAasistente', descripcion: 'Pregunta por voz o texto en cualquier momento.' },
};
