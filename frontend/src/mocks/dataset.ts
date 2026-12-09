import type {
  Appointment,
  AppointmentType,
  Patient,
  Practitioner,
  Readiness,
  ReadinessCheck,
} from '../api/types';

/**
 * Dev-only mock datasets for the break-ui toggle (src/dev/dataToggle.ts).
 * "demo" is the normal fixture. The others replace patients, appointments and readiness
 * at the mock boundary so the real components render them unchanged.
 * Values are realistic or at the backend's limits (full_name 200, patient_ref 20, label 200).
 */
export type MockDataset = 'demo' | 'worst' | 'empty' | 'one' | 'many';

export function mockDataset(): MockDataset {
  const stored = typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem('mockData');
  return (['worst', 'empty', 'one', 'many'] as const).find((d) => d === stored) ?? 'demo';
}

const NOTICE =
  'Administrative completeness check only. It is not a medical decision and does not guarantee coverage or payment.';
const SOURCES = 'STAFF_UPLOAD, EMAIL, SCAN, PATIENT_SUBMISSION';

export const WORST_PRACTITIONERS: Practitioner[] = [
  {
    id: 'prac-w1',
    fullName: 'Pr Mohamed Habib Ben Ammar El Mekki',
    specialty: 'Anesthésie-réanimation',
  },
  { id: 'prac-w2', fullName: 'Dr Ali', specialty: 'Cardiologie' },
];

export const WORST_TYPES: AppointmentType[] = [
  {
    id: 'type-w1',
    code: 'PREANESTH',
    label: 'Consultation pré-anesthésique avec bilan biologique complet et ECG',
  },
  { id: 'type-w2', code: 'IRM', label: 'IRM' },
];

export const worstPatients = (): Patient[] => [
  {
    id: 'patient-w1',
    patientRef: 'CLINIQUE-2026-000042', // 20 chars, the column limit
    fullName: 'Mohamed Amine Ben Hadj Abdallah Bouazizi-Trabelsi',
    phone: '+216 20 000 001',
    preferredLanguage: 'FR',
  },
  {
    id: 'patient-w2',
    patientRef: 'P-0002',
    fullName: 'نور الهدى عبد الرحمن',
    phone: null,
    preferredLanguage: 'AR',
  },
  { id: 'patient-w3', patientRef: 'P-3', fullName: 'Ali', phone: null, preferredLanguage: 'AR' },
  {
    id: 'patient-w4',
    patientRef: 'P-0004',
    fullName: "Marie-Hélène d'Arcy-Boulanger",
    phone: null,
    preferredLanguage: 'FR',
  },
  {
    id: 'patient-w5',
    patientRef: 'P-0005',
    fullName: 'Slim Ben Youssef',
    phone: null,
    preferredLanguage: 'FR',
  },
];

type MakeAppointment = (
  id: string,
  patient: Patient,
  practitioner: Practitioner,
  type: AppointmentType,
  startsAt: string,
) => Appointment;

function at(daysFromToday: number, hours: number, minutes = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
}

export function datasetAppointments(make: MakeAppointment, patients: Patient[]): Appointment[] {
  const [p1, p2, p3, p4, p5] = patients;
  const [d1, d2] = WORST_PRACTITIONERS;
  const [t1, t2] = WORST_TYPES;
  switch (mockDataset()) {
    case 'empty':
      return [];
    case 'one':
      return [make('appt-w1', p1!, d1!, t1!, at(0, 9))];
    case 'many':
      // 1,200 rows: the list is unpaginated, like the real API for a date range.
      return Array.from({ length: 1200 }, (_, i) =>
        make(
          `appt-m${i}`,
          patients[i % patients.length]!,
          WORST_PRACTITIONERS[i % 2]!,
          WORST_TYPES[i % 2]!,
          at(i % 7, 7 + (i % 12), (i * 5) % 60),
        ),
      );
    default:
      return [
        make('appt-w1', p1!, d1!, t1!, at(0, 7, 30)),
        make('appt-w2', p2!, d2!, t2!, at(0, 9)),
        make('appt-w3', p3!, d1!, t2!, at(0, 23, 45)),
        make('appt-w4', p4!, d2!, t1!, at(1, 8)),
        make('appt-w5-error', p5!, d2!, t2!, at(2, 10)),
      ];
  }
}

const doc = (
  id: string,
  category: ReadinessCheck['documents'][number]['category'],
  version: number,
) => ({
  documentId: id,
  category,
  version,
  status: 'UPLOADED' as const,
  uploadedAt: '2026-11-09T14:00:00Z',
});

const check = (over: Partial<ReadinessCheck>): ReadinessCheck => ({
  ruleId: null,
  requirement: 'DOCUMENT',
  documentCategories: [],
  mandatory: true,
  applicable: true,
  status: 'PRESENT',
  reason: '',
  remainingAction: null,
  requiresHumanReview: false,
  documents: [],
  confirmations: [],
  ...over,
});

const result = (
  appointmentId: string,
  status: Readiness['status'],
  checks: ReadinessCheck[],
): Readiness => ({
  appointmentId,
  status,
  notice: NOTICE,
  evaluatedAt: '2026-12-07T06:58:00Z',
  incompleteReasons: checks
    .filter((c) => c.status === 'MISSING' || c.status === 'EXPIRED')
    .map((c) => c.reason),
  reviewReasons: checks.filter((c) => c.status === 'NEEDS_REVIEW').map((c) => c.reason),
  checks,
});

/** Every check status at once, real engine sentences, one sentence the UI cannot translate yet. */
const worstChecks: ReadinessCheck[] = [
  check({
    ruleId: 'rule-w1',
    documentCategories: ['ID_DOCUMENT', 'INSURANCE_CARD', 'REFERRAL_LETTER'],
    status: 'MISSING',
    reason: `No ID_DOCUMENT or INSURANCE_CARD or REFERRAL_LETTER document found in the sources checked: ${SOURCES}`,
    remainingAction:
      'Obtain and upload a ID_DOCUMENT or INSURANCE_CARD or REFERRAL_LETTER document',
  }),
  check({
    ruleId: 'rule-w2',
    documentCategories: ['PRESCRIPTION'],
    status: 'EXPIRED',
    reason: 'PRESCRIPTION document expired before the appointment date 2026-12-01',
    remainingAction: 'Obtain a valid PRESCRIPTION document',
    documents: [doc('doc-w1', 'PRESCRIPTION', 12)],
  }),
  check({
    ruleId: 'rule-w3',
    documentCategories: ['LAB_RESULT'],
    status: 'NEEDS_REVIEW',
    reason:
      'LAB_RESULT document found but text extraction failed; AI extraction flagged it (LOW_CONFIDENCE); conflicting dates on the document',
    remainingAction: 'Review the LAB_RESULT document, then verify or correct it',
    requiresHumanReview: true,
    documents: Array.from({ length: 7 }, (_, i) => doc(`doc-w${10 + i}`, 'LAB_RESULT', i + 1)),
  }),
  check({
    ruleId: 'rule-w4',
    documentCategories: ['CONSENT_FORM'],
    status: 'NEEDS_REVIEW',
    // A sentence a newer backend could send: the UI shows it in English.
    reason: 'CONSENT_FORM document is password-protected and could not be opened',
    remainingAction: 'Ask the patient for an unprotected copy',
    requiresHumanReview: true,
    documents: [doc('doc-w20', 'CONSENT_FORM', 1)],
  }),
  check({
    ruleId: 'rule-w5',
    requirement: 'ADVANCE_PAYMENT',
    status: 'PRESENT',
    reason: 'Advance payment confirmed by staff',
    confirmations: [
      {
        type: 'ADVANCE_PAYMENT',
        confirmedBy: 'user-w9',
        confirmedByName: 'Aleksandra Wiśniewska-Kowalczyk Ben Romdhane',
        confirmedAt: '2026-12-06T16:12:00Z',
      },
    ],
  }),
  check({
    ruleId: 'rule-w6',
    requirement: 'EXPECTED_EXAMINATIONS',
    mandatory: false,
    status: 'NOT_APPLICABLE',
    reason: 'No examination expected',
  }),
  check({
    ruleId: 'rule-w7',
    documentCategories: ['IMAGING_REPORT'],
    mandatory: false,
    status: 'PRESENT',
    reason: 'IMAGING_REPORT document found',
    documents: [doc('doc-w30', 'IMAGING_REPORT', 1), doc('doc-w31', 'IMAGING_REPORT', 2)],
  }),
];

/** Readiness per appointment; a missing id = never checked (404), "-error" ids fail (500). */
export function datasetReadiness(): Map<string, Readiness> {
  const ready = (id: string) =>
    result(id, 'READY', [
      check({ documentCategories: ['ID_DOCUMENT'], reason: 'ID_DOCUMENT document found' }),
    ]);
  switch (mockDataset()) {
    case 'one':
      return new Map([['appt-w1', result('appt-w1', 'INCOMPLETE', worstChecks)]]);
    case 'many':
      return new Map(
        Array.from({ length: 1200 }, (_, i) => {
          const id = `appt-m${i}`;
          return [id, i % 3 === 0 ? ready(id) : result(id, 'INCOMPLETE', worstChecks.slice(0, 2))];
        }),
      );
    default:
      return new Map([
        ['appt-w1', result('appt-w1', 'INCOMPLETE', worstChecks)],
        ['appt-w2', ready('appt-w2')],
        ['appt-w3', result('appt-w3', 'NEEDS_REVIEW', [worstChecks[3]!])],
      ]);
  }
}
