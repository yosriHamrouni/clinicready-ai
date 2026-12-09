import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { Providers } from '../app/providers';
import { routes } from '../app/router';
import { MOCK_USER, resetMockClinicData } from '../mocks/handlers';
import { server } from '../mocks/server';
import { strings } from '../lib/strings';

const t = strings.dashboard;

function renderAt(path: string) {
  server.use(http.get('*/auth/me', () => HttpResponse.json(MOCK_USER)));
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
  return router;
}

beforeEach(() => resetMockClinicData());

describe('readiness dashboard', () => {
  it('counts upcoming appointments by readiness and pending follow-ups', async () => {
    renderAt('/dashboard');

    const row = (await screen.findByText('Amel Test')).closest('li')!;
    expect(within(row).getByText(strings.aggregate.INCOMPLETE)).toBeInTheDocument();
    // Short items on the dashboard; the full sentences stay on the appointment page.
    expect(within(row).getByText("Carte d'assurance · Manquant")).toBeInTheDocument();
    expect(within(row).getByText("Pièce d'identité · À vérifier")).toBeInTheDocument();
    // The cancelled appointment is not upcoming.
    expect(screen.queryByText('Bechir Test')).not.toBeInTheDocument();

    const summary = await screen.findByRole('region', { name: t.summaryLabel });
    expect(
      within(summary).getByText(t.summary.some(1, 0, 1), { exact: false }),
    ).toBeInTheDocument();
    expect(
      await within(summary).findByRole('link', { name: t.summary.followUps(1) }),
    ).toHaveAttribute('href', '/follow-ups');

    expect(screen.getByRole('link', { name: t.cta })).toHaveAttribute('href', '/agent?prepare=1');
  });

  it('shows a failed readiness check as not loaded instead of loading forever', async () => {
    server.use(
      http.get('*/appointments/:id/readiness', () =>
        HttpResponse.json({ code: 'INTERNAL' }, { status: 500 }),
      ),
    );
    renderAt('/dashboard');

    const row = (await screen.findByText('Amel Test')).closest('li')!;
    expect(await within(row).findByText(t.notLoaded, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: t.retry })).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: t.summaryLabel });
    expect(within(summary).getByText(t.summary.failed(1), { exact: false })).toBeInTheDocument();
  });

  it('filters by readiness status and practitioner', async () => {
    renderAt('/dashboard');
    const user = userEvent.setup();
    await screen.findByText('Amel Test');

    await user.selectOptions(screen.getByLabelText(t.readiness), strings.aggregate.READY);
    expect(await screen.findByText(t.empty)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(t.readiness), strings.aggregate.INCOMPLETE);
    expect(await screen.findByText('Amel Test')).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText(strings.appointments.practitioner),
      'Dr Leila Test',
    );
    // No appointment at all: one sentence in the summary, no second "empty" card.
    expect(await screen.findByText(t.summary.none, { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(t.empty)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: t.cta })).not.toBeInTheDocument();
  });

  it('opens the checklist with reasons and evidence links', async () => {
    renderAt('/dashboard');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('link', { name: 'Amel Test' }));

    expect(await screen.findByText(strings.readiness.title)).toBeInTheDocument();
    // The mock's sentences are not the engine's, so they stay English with category labels.
    expect(
      await screen.findByText("« Pièce d'identité » text extraction failed"),
    ).toBeInTheDocument();
    expect(screen.getByText(/Ask the patient for an « Carte d'assurance »/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /v1/ })).toHaveAttribute(
      'href',
      '/patients/patient-001?document=doc-002',
    );
  });
});
