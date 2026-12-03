// HU 7.4 CA2 · Instala los triggers que impiden modificar o borrar la bitácora de auditoría.
// `prisma db push` no crea triggers, por eso este script corre después (npm run db:preparar y db:reset).
// Se usa mysql2 y no Prisma porque CREATE TRIGGER no se admite como sentencia preparada.
import 'dotenv/config';
import { createConnection } from 'mysql2/promise';
import { protegerBitacora } from '../src/modules/auditoria/infra/bitacora-triggers';

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Falta DATABASE_URL.');

  const conexion = await createConnection(url);
  try {
    await protegerBitacora((sql) => conexion.query(sql));
    console.log('Bitácora de auditoría protegida: UPDATE y DELETE sobre audit_logs quedan bloqueados.');
  } finally {
    await conexion.end();
  }
}

main().catch((error) => {
  console.error('No se pudieron instalar los triggers de la bitácora de auditoría:', error);
  process.exitCode = 1;
});
