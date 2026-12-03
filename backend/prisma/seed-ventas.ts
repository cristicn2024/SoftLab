import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import type { PaymentMethod } from '@prisma/client';

/**
 * HU 9.1 · Historial de ventas para probar los reportes financieros.
 * Crea órdenes ya pagadas y entregadas de los últimos 23 meses (hasta ayer),
 * así la gráfica mensual y la comparación con el año anterior tienen datos.
 * Es opcional y se puede correr varias veces: borra lo que creó antes (folio HIST-).
 * No toca las órdenes de hoy, así que no cambia el corte de caja ni las listas de trabajo.
 *
 * Uso: npm run db:seed:ventas
 */
const prisma = new PrismaClient();
const PREFIJO = 'HIST-';
const MESES_ATRAS = 23;
const PRECIOS = [90, 120, 180, 250, 340, 450, 520, 680, 910];

/** Generador pseudoaleatorio con semilla fija para que los datos salgan iguales en cada equipo. */
function crearAzar(semilla: number) {
  let estado = semilla;
  return () => {
    estado = (estado * 1103515245 + 12345) % 2147483648;
    return estado / 2147483648;
  };
}

function elegir<T>(azar: () => number, opciones: T[]): T {
  return opciones[Math.floor(azar() * opciones.length)];
}

function metodoAlAzar(azar: () => number): PaymentMethod {
  const valor = azar();
  if (valor < 0.48) return 'cash';
  if (valor < 0.88) return 'card';
  return 'transfer';
}

async function main() {
  const laboratorio = await prisma.tenant.findFirst({ orderBy: { id: 'asc' } });
  if (!laboratorio) throw new Error('No hay laboratorio. Corre primero npm run db:seed.');

  const [sucursales, cajeros, pacientes] = await Promise.all([
    prisma.branch.findMany({ where: { tenantId: laboratorio.id }, orderBy: { id: 'asc' } }),
    prisma.user.findMany({ where: { tenantId: laboratorio.id, role: { in: ['receptionist', 'admin'] }, passwordHash: { not: '!' } } }),
    prisma.patient.findMany({ where: { tenantId: laboratorio.id }, select: { id: true } }),
  ]);
  if (sucursales.length === 0 || pacientes.length === 0) throw new Error('Faltan sucursales o pacientes. Corre primero npm run db:seed.');

  const borradas = await prisma.order.deleteMany({ where: { tenantId: laboratorio.id, folio: { startsWith: PREFIJO } } });

  const azar = crearAzar(2026);
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const inicio = new Date(hoy.getFullYear(), hoy.getMonth() - MESES_ATRAS, 1);

  let ordenesCreadas = 0;
  let consecutivo = 0;
  for (let dia = new Date(inicio); dia < hoy; dia = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + 1)) {
    if (dia.getDay() === 0) continue;
    // Crece poco a poco mes con mes, como un laboratorio que va ganando clientes.
    const meses = (dia.getFullYear() - inicio.getFullYear()) * 12 + dia.getMonth() - inicio.getMonth();
    for (const sucursal of sucursales) {
      const cajerosSucursal = cajeros.filter((cajero) => cajero.branchId === sucursal.id || cajero.role === 'admin');
      const cantidad = 2 + Math.floor(azar() * 3) + Math.floor(meses / 5);
      for (let i = 0; i < cantidad; i++) {
        consecutivo += 1;
        const creada = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), 8 + Math.floor(azar() * 11), Math.floor(azar() * 60));
        const total = elegir(azar, PRECIOS);
        const cajero = cajerosSucursal.length > 0 ? elegir(azar, cajerosSucursal) : null;
        // Algunas órdenes se pagan en dos partes con métodos distintos; unas pocas quedan con saldo.
        const partes: { method: PaymentMethod; amount: number }[] = [];
        const tipo = azar();
        if (tipo < 0.12) {
          const anticipo = Math.round(total * 0.4);
          partes.push({ method: metodoAlAzar(azar), amount: anticipo }, { method: metodoAlAzar(azar), amount: total - anticipo });
        } else if (tipo < 0.15) {
          partes.push({ method: 'cash', amount: Math.round(total * 0.5) });
        } else {
          partes.push({ method: metodoAlAzar(azar), amount: total });
        }
        const pagado = partes.reduce((suma, parte) => suma + parte.amount, 0);

        await prisma.order.create({
          data: {
            tenantId: laboratorio.id,
            branchId: sucursal.id,
            patientId: elegir(azar, pacientes).id,
            cashierId: cajero?.id ?? null,
            totalAmount: total,
            paidAmount: pagado,
            status: 'completed',
            folio: `${PREFIJO}${String(consecutivo).padStart(6, '0')}`,
            createdAt: creada,
            resultsDeliveredAt: pagado >= total ? creada : null,
            payments: {
              create: partes.map((parte, indice) => ({
                tenantId: laboratorio.id,
                branchId: sucursal.id,
                cashierId: cajero?.id ?? null,
                method: parte.method,
                amount: parte.amount,
                reference: parte.method === 'cash' ? null : `HIST${consecutivo}${indice}`,
                createdBy: cajero?.fullName ?? 'Historial',
                createdAt: new Date(creada.getTime() + indice * 3_600_000),
              })),
            },
          },
        });
        ordenesCreadas += 1;
      }
    }
  }

  console.log(`Historial de ventas listo: ${ordenesCreadas} órdenes pagadas desde ${inicio.toLocaleDateString('es-MX')} hasta ayer.`);
  if (borradas.count > 0) console.log(`Se reemplazaron ${borradas.count} órdenes de historial anteriores.`);
}

main()
  .catch((error) => {
    console.error('No se pudo cargar el historial de ventas:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
