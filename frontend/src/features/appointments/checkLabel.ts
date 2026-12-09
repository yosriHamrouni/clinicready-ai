import type { ReadinessCheck } from '../../api/types';
import { strings } from '../../lib/strings';

/** Short name of a requirement: "Pièce d'identité / Carte d'assurance" or "Avance". */
export const checkLabel = (check: ReadinessCheck) =>
  check.requirement === 'DOCUMENT'
    ? check.documentCategories.map((c) => strings.documentCategories[c]).join(' / ')
    : strings.readiness.requirements[check.requirement];

/** "Carte d'assurance · Manquant" for every check that still needs work. */
export const openItems = (checks: ReadinessCheck[]) =>
  checks
    .filter((c) => c.status === 'MISSING' || c.status === 'NEEDS_REVIEW' || c.status === 'EXPIRED')
    .map((c) => `${checkLabel(c)} · ${strings.status[c.status]}`);
