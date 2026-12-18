/**
 * Reglas MYA Core 1.4 · canon MYA v5 (02/12/2026).
 * Única fuente de verdad de tarifas, salud, verificación y seguridad eléctrica.
 * Si un documento dice otra cosa, manda este archivo (y hay que avisar de la diferencia).
 * Gobierno aplicado: Prompts maestros MYA v2.1 (16/12/2026), ver docs/agentes/.
 */
export const REGLAS = {
  "version": "MYA Core 1.4 · canon v5 (02/12/2026)",
  "moneda": {
    "codigo": "EUR",
    "iva": 0.21,
    "margen_piezas": 0.3,
    "redondeo": "half-up al céntimo"
  },
  "mano_de_obra": {
    "tarifa_vigente_eur_h": 45,
    "tarifas_no_vigentes_eur_h": [
      55,
      70
    ],
    "nota": "45 €/h sin IVA según el cartel legal del taller (RD 1457/1986). 55 €/h documentada pero no aplicable hasta que figure en el cartel."
  },
  /**
   * pricingConfig (v2.1): las cifras de arriba solo dan un presupuesto vinculante cuando
   * esta configuración está aprobada (estado «aprobada», con fecha de efecto y quién la aprueba).
   * Mientras tanto todo presupuesto sale como estimación orientativa y la OT no se aprueba.
   */
  "tarifas_config": {
    "version": "core-1.4",
    "estado": "aprobada" as "pendiente_aprobacion" | "aprobada",
    "fecha_efecto": "2026-12-16" as string | null,
    "aprobada_por": "Dirección (CEO)" as string | null,
    "fuente": "Cartel legal del taller (45 €/h) · margen de piezas e IVA de MYA Core 1.4",
    "redondeo": "ROUND_HALF_UP al céntimo por línea"
  },
  /** RD 1457/1986, art. 14: validez mínima del presupuesto escrito y plazo para avisar de averías ocultas. */
  "presupuesto_legal": {
    "validez_minima_dias_habiles": 12,
    "aviso_averia_oculta_max_horas": 48
  },
  "gamas": {
    "eco": {
      "nombre": "Eco-Friendly",
      "descripcion": "Reacondicionado, solo piezas no críticas"
    },
    "standard": {
      "nombre": "Standard",
      "descripcion": "OEM / Bosch, Hella, Beru…"
    },
    "premium": {
      "nombre": "Premium",
      "descripcion": "Original con garantía ampliada"
    }
  },
  "sistemas_criticos_sin_eco": [
    "Frenos",
    "Dirección",
    "Airbag",
    "Inmovilizador"
  ],
  "advertencias_transparentes": [
    "Al desmontar pueden aparecer trabajos adicionales no visibles en la diagnosis.",
    "Cualquier adicional se avisa con foto y precio antes de hacerlo; no se ejecuta sin tu aprobación."
  ],
  "salud": {
    "modelo": "MYA-HS v1",
    /**
     * v2.1: la fórmula no está validada frente a expedientes reales. Hasta que dirección la apruebe
     * y la versione, el Score de Salud es null («formula_not_validated») y no se muestran bandas.
     */
    "formula": {
      "estado": "no_validada" as "no_validada" | "aprobada",
      "aprobada_por": null as string | null,
      "fecha_aprobacion": null as string | null
    },
    "base": 100,
    "minimo": 5,
    "pesos": {
      "seguridad": 15,
      "motor": 10,
      "otro": 5
    },
    "factor_estado": {
      "activo": 1,
      "intermitente": 0.5,
      "historico": 0
    },
    "max_codigos_por_subsistema": 3,
    "tope_no_arranca": 39,
    "tope_fallo_seguridad_activo": 69,
    "semaforo": {
      "verde_desde": 70,
      "ambar_desde": 40
    },
    "objetivo_tras_reparar": 85
  },
  "jerarquia_sistemas": [
    "Inmovilizador",
    "Turbo",
    "Escape",
    "Combustible",
    "Inyección",
    "Encendido",
    "Admisión",
    "Refrigeración",
    "Batería",
    "Frenos",
    "Airbag",
    "Dirección",
    "Transmisión",
    "Carrocería",
    "Red CAN"
  ],
  "categoria_por_sistema": {
    "Frenos": "seguridad",
    "Airbag": "seguridad",
    "Dirección": "seguridad",
    "Turbo": "motor",
    "Escape": "motor",
    "Combustible": "motor",
    "Inyección": "motor",
    "Encendido": "motor",
    "Admisión": "motor",
    "Refrigeración": "motor"
  },
  "verificacion": {
    "fotos_obligatorias": 6,
    "requiere_informe_launch_pre": true,
    "requiere_informe_launch_post": true
  },
  /**
   * Valores de referencia ORIENTATIVOS (v2.1): no son límites universales. La puerta de tensión
   * compara con la especificación del fabricante para ese vehículo (tecnología, temperatura, estrategia de carga).
   * Sin especificación registrada, la tarea que programa o codifica queda bloqueada.
   */
  "seguridad_electrica": {
    "referencia": "orientativa",
    "reposo_min_v": 12.5,
    "reposo_max_v": 13.5,
    "marcha_max_v": 14.8,
    "sobretension_regulador_v": 18
  },
  "ordenes": {
    "prefijo_codigo": "OT",
    "digitos_secuencia": 4,
    "estados": [
      "abierta",
      "presupuestada",
      "aprobada",
      "en_curso",
      "cerrada"
    ],
    /** Qué cambios de estado se permiten y qué módulo del perfil hace falta para cada uno. */
    "transiciones": {
      "abierta": [{ "a": "presupuestada", "modulo": "presupuestos" }],
      "presupuestada": [
        { "a": "aprobada", "modulo": "presupuestos" },
        { "a": "abierta", "modulo": "presupuestos" }
      ],
      "aprobada": [{ "a": "en_curso", "modulo": "ordenes" }],
      "en_curso": [{ "a": "cerrada", "modulo": "cerrar_reparacion" }],
      "cerrada": []
    },
    /** Un presupuesto con piezas «a consultar» no se da por aprobado: hay que cerrar precios antes. */
    "aprobar_con_total_provisional": false,
    /** Las tareas solo se empiezan con la orden en curso (el cliente ya aprobó). */
    "tareas_solo_en_curso": true
  },
  /** Bloque de gobierno compartido · Prompts maestros MYA v2.1. */
  "gobierno": {
    "version_sobre": "mya-agent-envelope/1.0",
    "estados_expediente": ["draft", "pending", "validated", "approved", "in_progress", "verified", "closed"],
    "estados_excepcion": ["blocked", "rejected", "needs_review", "partial"],
    "certeza": ["confirmed", "measured", "reported", "inferred", "pending", "blocked"],
    /** Finalidades que se consienten por separado; ninguna implica otra. */
    "consentimientos": ["alta_vehiculo", "compartir_con_taller", "recordatorios", "marketing"],
    /** Campos que puede llevar cada traspaso. Todo lo demás se queda fuera del sobre. */
    "traspasos": {
      "b2c>tech": {
        "consentimiento": "compartir_con_taller",
        "campos": ["identidad", "sintomas", "evidencias", "kilometraje", "safetyFlags"]
      },
      "tech>manager": {
        "consentimiento": null,
        "campos": ["identidad", "lecturas", "pruebas", "hipotesis", "causasConfirmadas", "mediciones", "alcanceTecnico"]
      },
      "manager>office": {
        "consentimiento": null,
        "campos": ["estadoComercial", "importeAceptadoCent", "proximaFechaConfirmada", "permisosComunicacion"]
      }
    }
  },
  /**
   * Alta de clientes con el OBD-II MYA (17/12/2026). Cada caja lleva un código MYA-XXXX-XXXX
   * y su QR; la base de datos solo guarda su SHA-256 y los 4 últimos caracteres.
   * El alfabeto no tiene 0, O, 1, I, L ni U para que no se confundan al teclearlo.
   */
  "activacion": {
    "prefijo": "MYA",
    "alfabeto": "23456789ABCDEFGHJKMNPQRSTVWXYZ",
    "longitud": 8,
    "lote_maximo": 500,
    "estados": ["libre", "vendido", "activado", "anulado"],
    /** Solo estos estados se pueden activar; un código activado o anulado ya no sirve. */
    "activables": ["libre", "vendido"],
    /** Intentos fallidos con códigos por IP antes de esperar (las cuentas nuevas no tienen otro freno). */
    "intentos_max": 10,
    "ventana_minutos": 15
  },
  /**
   * Borrado de la cuenta por el propio usuario (18/12/2026; lo exige Google Play y el RGPD art. 17).
   * Solo las cuentas de cliente: las del personal y las de flotas las gestiona Dirección.
   * Se borran la cuenta y sus lecturas del OBD; la caja que activó queda anulada (no se puede reutilizar)
   * y sin datos de la persona. Órdenes, informes y facturas del taller se conservan por obligación legal.
   */
  "cuentas": {
    "borrado_propio": ["cliente"],
    "estado_codigo_tras_borrar": "anulado"
  }
} as const;

export type Reglas = typeof REGLAS;
