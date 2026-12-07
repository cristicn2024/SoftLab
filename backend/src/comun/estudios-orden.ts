import type { Prisma } from '@prisma/client';

const testInclude = {
  parameters: { include: { ranges: true }, orderBy: { sortOrder: 'asc' as const } },
} satisfies Prisma.TestCatalogInclude;

export const clinicalItemInclude = {
  test: { include: testInclude },
  profile: { include: { tests: { include: { test: { include: testInclude } } } } },
  testResults: { include: { parameter: true }, orderBy: { id: 'asc' as const } },
} satisfies Prisma.OrderItemInclude;

type ClinicalItem = Prisma.OrderItemGetPayload<{ include: typeof clinicalItemInclude }>;

/** Un perfil conserva su precio y su item; cada parámetro se captura en ese mismo item. */
export function studiesForItem(item: ClinicalItem) {
  if (item.test) return [item.test];
  return item.profile?.tests.map((entry) => entry.test) ?? [];
}

export function hasCompleteResults(item: ClinicalItem): boolean {
  const studies = studiesForItem(item);
  if (studies.length === 0) return false;
  return studies.every((study) => {
    if (study.parameters.length === 0) {
      return item.testId !== null && item.testResults.some((r) => r.resultValue?.trim());
    }
    return study.parameters.every((parameter) =>
      item.testResults.some((r) => r.parameterId === parameter.id && r.resultValue?.trim()),
    );
  });
}
