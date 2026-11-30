// HU 7.4 CA2 · Triggers de MySQL que rechazan cualquier UPDATE o DELETE sobre audit_logs,
// venga de la API, de un script o de alguien conectado directo a la base.
export const TRIGGERS_BITACORA = ['audit_logs_sin_update', 'audit_logs_sin_delete'] as const;

const MENSAJE_UPDATE = 'La bitacora de auditoria es inviolable: no se permite modificar registros.';
const MENSAJE_DELETE = 'La bitacora de auditoria es inviolable: no se permite borrar registros.';

export const SENTENCIAS_BITACORA: readonly string[] = [
  'DROP TRIGGER IF EXISTS `audit_logs_sin_update`',
  `CREATE TRIGGER \`audit_logs_sin_update\` BEFORE UPDATE ON \`audit_logs\` FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '${MENSAJE_UPDATE}'`,
  'DROP TRIGGER IF EXISTS `audit_logs_sin_delete`',
  `CREATE TRIGGER \`audit_logs_sin_delete\` BEFORE DELETE ON \`audit_logs\` FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '${MENSAJE_DELETE}'`,
];

/** `ejecutar` debe usar el protocolo de texto de MySQL: CREATE TRIGGER no se admite como sentencia preparada. */
export async function protegerBitacora(ejecutar: (sql: string) => Promise<unknown>): Promise<void> {
  for (const sentencia of SENTENCIAS_BITACORA) {
    await ejecutar(sentencia);
  }
}
