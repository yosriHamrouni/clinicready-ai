import { http, HttpResponse } from 'msw';
import { datasetReadiness, mockDataset } from './dataset';
import type { AgentRun, AuditEvent, FollowUpTask, MessageDraft, Readiness } from '../api/types';

// Synthetic readiness results and follow-up tasks for the mock appointments.
const NOTICE =
  'Administrative completeness check only. It is not a medical decision and does not guarantee coverage or payment.';

const initialReadiness = (): Map<string, Readiness> =>
  mockDataset() === 'demo' ? demoReadiness() : datasetReadiness();

const demoReadiness = (): Map<string, Readiness> =>
  new Map([
    [
      'appt-001',
      {
        appointmentId: 'appt-001',
        status: 'INCOMPLETE',
        notice: NOTICE,
        evaluatedAt: '2026-11-10T10:00:00Z',
        incompleteReasons: ['No INSURANCE_CARD document in the record'],
        reviewReasons: ['ID_DOCUMENT text extraction failed'],
        checks: [
          {
            ruleId: 'rule-001',
            requirement: 'DOCUMENT',
            documentCategories: ['ID_DOCUMENT'],
            mandatory: true,
            applicable: true,
            status: 'NEEDS_REVIEW',
            reason: 'ID_DOCUMENT text extraction failed',
            remainingAction: 'Check the scan and correct its metadata',
            requiresHumanReview: true,
            documents: [
              {
                documentId: 'doc-002',
                category: 'ID_DOCUMENT',
                version: 1,
                status: 'UPLOADED',
                uploadedAt: '2026-11-09T14:00:00Z',
              },
            ],
            confirmations: [],
          },
          {
            ruleId: 'rule-002',
            requirement: 'DOCUMENT',
            documentCategories: ['INSURANCE_CARD'],
            mandatory: true,
            applicable: true,
            status: 'MISSING',
            reason: 'No INSURANCE_CARD document in the record',
            remainingAction: 'Ask the patient for an INSURANCE_CARD',
            requiresHumanReview: false,
            documents: [],
            confirmations: [],
          },
        ],
      },
    ],
  ]);

const initialTasks = (): FollowUpTask[] => [
  {
    id: 'task-001',
    appointmentId: 'appt-001',
    patientId: 'patient-001',
    requirementCode: 'INSURANCE_CARD',
    status: 'AWAITING_APPROVAL',
    checkStatus: 'MISSING',
    reason: 'No INSURANCE_CARD document in the record',
    suggestedAction: 'Ask the patient for an INSURANCE_CARD',
    evidenceDocumentIds: [],
    language: 'FR',
    dueAt: null,
    createdBy: null,
    runId: 'run-1',
    approvalId: null,
    deliveredAt: null,
    deliveredBy: null,
    deliveredByRun: null,
    resolvedAt: null,
    createdAt: '2026-11-10T10:01:00Z',
    updatedAt: '2026-11-10T10:01:00Z',
    approvals: [],
  },
];

/** A finished run: every request succeeds at once with the same report (mock). */
function mockRun(id: string, request: string): AgentRun {
  const at = new Date().toISOString();
  return {
    id,
    request,
    status: 'SUCCEEDED',
    statusReason: null,
    report: {
      summary: '1 appointment checked: 1 incomplete.',
      counts: { ready: 0, needsReview: 0, incomplete: 1 },
      appointments: [
        {
          appointmentId: 'appt-001',
          status: 'INCOMPLETE',
          findings: [
            {
              requirementCode: 'INSURANCE_CARD',
              status: 'MISSING',
              action: 'Ask the patient for an INSURANCE_CARD',
            },
            { requirementCode: 'ID_DOCUMENT', status: 'NEEDS_REVIEW', action: null },
          ],
        },
      ],
    },
    toolCalls: 3,
    promptTokens: 1200,
    completionTokens: 300,
    createdAt: at,
    startedAt: at,
    finishedAt: at,
    actions: [
      {
        seq: 1,
        tool: 'findAppointments',
        arguments: {},
        resultStatus: 'OK',
        latencyMs: 42,
        tokens: 0,
        at,
      },
      {
        seq: 2,
        tool: 'getReadiness',
        arguments: { appointmentId: 'appt-001' },
        resultStatus: 'OK',
        latencyMs: 18,
        tokens: 0,
        at,
      },
      {
        seq: 3,
        tool: 'createFollowUpDraft',
        arguments: { appointmentId: 'appt-001' },
        resultStatus: 'OK',
        latencyMs: 25,
        tokens: 0,
        at,
      },
    ],
  };
}

let readiness = initialReadiness();
let tasks = initialTasks();
let runs = new Map<string, AgentRun>();

// Synthetic audit events, newest first.
const MOCK_AUDIT_EVENTS: AuditEvent[] = [
  {
    id: 'audit-003',
    action: 'AGENT_RUN_FINISHED',
    entityType: 'AGENT_RUN',
    entityId: 'run-1',
    actorUserId: 'user-001',
    actorName: 'Sarra Test',
    runId: 'run-1',
    changeSummary: { status: 'SUCCEEDED', toolCalls: 2 },
    occurredAt: '2026-11-20T09:00:05Z',
  },
  {
    id: 'audit-002',
    action: 'AGENT_TOOL_CALLED',
    entityType: 'AGENT_RUN',
    entityId: 'run-1',
    actorUserId: 'user-001',
    actorName: 'Sarra Test',
    runId: 'run-1',
    changeSummary: { tool: 'checkReadiness', seq: 1, resultStatus: 'OK' },
    occurredAt: '2026-11-20T09:00:03Z',
  },
  {
    id: 'audit-001',
    action: 'PATIENT_CREATED',
    entityType: 'PATIENT',
    entityId: 'patient-001',
    actorUserId: null,
    actorName: null,
    runId: null,
    changeSummary: { patientRef: 'P-0001' },
    occurredAt: '2026-11-19T15:30:00Z',
  },
];

const MOCK_ACTOR = 'user-001';
const OPEN_STATUSES = ['PROPOSED', 'AWAITING_APPROVAL', 'APPROVED', 'DELIVERED'];

const initialDrafts = (): Map<string, MessageDraft> =>
  new Map([
    [
      'task-001',
      {
        taskId: 'task-001',
        language: 'FR',
        body: "Bonjour, il manque votre carte d'assurance pour votre rendez-vous. Merci de nous l'envoyer.",
        templateId: null,
        editedBy: null,
        createdAt: '2026-11-10T10:01:00Z',
        updatedAt: '2026-11-10T10:01:00Z',
      },
    ],
  ]);

let drafts = initialDrafts();

/** Applies a legal status change like the API: anything else is 409 INVALID_TRANSITION. */
function transition(
  id: string,
  from: FollowUpTask['status'],
  to: FollowUpTask['status'],
  comment: string | null,
) {
  const index = tasks.findIndex((t) => t.id === id);
  if (index < 0) return notFound();
  const task = tasks[index];
  if (task.status !== from) {
    return HttpResponse.json(
      { code: 'INVALID_TRANSITION', message: `A ${task.status} task cannot become ${to}` },
      { status: 409 },
    );
  }
  const now = new Date().toISOString();
  const decided = to === 'APPROVED' || to === 'REJECTED';
  const next: FollowUpTask = {
    ...task,
    status: to,
    updatedAt: now,
    deliveredAt: to === 'DELIVERED' ? now : task.deliveredAt,
    deliveredBy: to === 'DELIVERED' ? MOCK_ACTOR : task.deliveredBy,
    resolvedAt: to === 'RESOLVED' ? now : task.resolvedAt,
    approvals: decided
      ? [
          ...task.approvals,
          {
            id: `approval-${task.approvals.length + 1}`,
            decision: to,
            actorId: MOCK_ACTOR,
            comment,
            decidedAt: now,
          },
        ]
      : task.approvals,
  };
  tasks[index] = next;
  return HttpResponse.json(next);
}

export function resetMockWorkflow(): void {
  drafts = initialDrafts();
  readiness = initialReadiness();
  tasks = initialTasks();
  runs = new Map();
}

const notFound = () =>
  HttpResponse.json({ code: 'NOT_FOUND', message: 'Not found' }, { status: 404 });

export const workflowHandlers = [
  http.post('*/agent-runs', async ({ request }) => {
    const body = (await request.json()) as { request?: string };
    const text = body.request?.trim() ?? '';
    if (!text || text.length > 500) {
      return HttpResponse.json(
        { code: 'VALIDATION_ERROR', message: 'The request must be 1 to 500 characters' },
        { status: 400 },
      );
    }
    const id = `run-${runs.size + 1}`;
    runs.set(id, mockRun(id, text));
    return HttpResponse.json({ runId: id, status: 'QUEUED' }, { status: 202 });
  }),

  http.get('*/agent-runs/:id', ({ params }) => {
    const run = runs.get(String(params.id));
    return run ? HttpResponse.json(run) : notFound();
  }),

  http.get('*/appointments/:id/readiness', ({ params }) => {
    if (String(params.id).endsWith('-error')) {
      return HttpResponse.json({ code: 'INTERNAL', message: 'Unexpected error' }, { status: 500 });
    }
    const found = readiness.get(String(params.id));
    return found ? HttpResponse.json(found) : notFound();
  }),

  http.post('*/appointments/:id/readiness-checks', ({ params }) => {
    const id = String(params.id);
    const result: Readiness = readiness.get(id) ?? {
      appointmentId: id,
      status: 'READY',
      notice: NOTICE,
      evaluatedAt: new Date().toISOString(),
      incompleteReasons: [],
      reviewReasons: [],
      checks: [],
    };
    const next = { ...result, evaluatedAt: new Date().toISOString() };
    readiness.set(id, next);
    return HttpResponse.json(next);
  }),

  http.get('*/audit-events', ({ request }) => {
    const params = new URL(request.url).searchParams;
    const runId = params.get('runId');
    const items = MOCK_AUDIT_EVENTS.filter((e) => !runId || e.runId === runId);
    return HttpResponse.json({ items, page: 0, size: 25, total: items.length });
  }),

  http.get('*/follow-up-tasks', ({ request }) => {
    const params = new URL(request.url).searchParams;
    const statuses = params.get('status')?.split(',') ?? [];
    const appointmentId = params.get('appointmentId');
    // Like the API: no status means every open task.
    const wanted = statuses.length > 0 ? statuses : OPEN_STATUSES;
    return HttpResponse.json(
      tasks
        .filter((t) => !appointmentId || t.appointmentId === appointmentId)
        .filter((t) => appointmentId || wanted.includes(t.status))
        .map((t) => ({ ...t, approvals: [] })),
    );
  }),

  http.get('*/follow-up-tasks/:id', ({ params }) => {
    const task = tasks.find((t) => t.id === params.id);
    return task ? HttpResponse.json(task) : notFound();
  }),

  http.get('*/follow-up-tasks/:id/draft', ({ params }) => {
    const draft = drafts.get(String(params.id));
    return draft ? HttpResponse.json(draft) : notFound();
  }),

  http.put('*/follow-up-tasks/:id/draft', async ({ params, request }) => {
    const task = tasks.find((t) => t.id === params.id);
    const draft = drafts.get(String(params.id));
    if (!task || !draft) return notFound();
    if (task.status !== 'AWAITING_APPROVAL') {
      return HttpResponse.json(
        { code: 'DRAFT_LOCKED', message: 'The draft can no longer be edited' },
        { status: 409 },
      );
    }
    const body = ((await request.json()) as { body?: string }).body ?? '';
    const next: MessageDraft = {
      ...draft,
      body,
      editedBy: MOCK_ACTOR,
      updatedAt: new Date().toISOString(),
    };
    drafts.set(task.id, next);
    return HttpResponse.json(next);
  }),

  http.post('*/follow-up-tasks/:id/approve', async ({ params, request }) => {
    const comment =
      ((await request.json().catch(() => ({}))) as { comment?: string }).comment ?? null;
    return transition(String(params.id), 'AWAITING_APPROVAL', 'APPROVED', comment);
  }),

  http.post('*/follow-up-tasks/:id/reject', async ({ params, request }) => {
    const comment = (
      (await request.json().catch(() => ({}))) as { comment?: string }
    ).comment?.trim();
    if (!comment) {
      return HttpResponse.json(
        { code: 'VALIDATION_ERROR', message: 'A comment is required to reject' },
        { status: 400 },
      );
    }
    return transition(String(params.id), 'AWAITING_APPROVAL', 'REJECTED', comment);
  }),

  http.post('*/follow-up-tasks/:id/delivered', ({ params }) =>
    transition(String(params.id), 'APPROVED', 'DELIVERED', null),
  ),

  http.post('*/follow-up-tasks/:id/resolve', ({ params }) =>
    transition(String(params.id), 'DELIVERED', 'RESOLVED', null),
  ),
];
