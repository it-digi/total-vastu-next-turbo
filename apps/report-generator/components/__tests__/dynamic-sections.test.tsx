// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConsultantReviewScreen } from '../review/ConsultantReviewScreen';
import { ZonalBarChart } from '../chart/ZonalBarChart';
import {
  analyzeGeometry,
  buildInitialReviewState,
  getDefaultKnowledgeBase,
  getDefaultMethodology,
  type Geometry,
  type Point,
} from '../../lib/vastu-engine';
import { applyCentroid } from '../../lib/centroid/apply';
import { EMPTY_GEOMETRY } from '../../lib/seed-geometry';

const m = getDefaultMethodology();
const kb = getDefaultKnowledgeBase();
const rect = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 },
];

// A plan as it comes back from the AI service: 80 x 60 ft at 10 px/ft, a 10 x 10 ft courtyard.
const detected = applyCentroid(
  EMPTY_GEOMETRY,
  {
    centroid: { x: 500, y: 400 },
    coordinate_system: { image_width: 1000, image_height: 800 },
    boundary: [[100, 100], [900, 100], [900, 700], [100, 700], [100, 100]],
    holes: [[[450, 350], [550, 350], [550, 450], [450, 450], [450, 350]]],
    px_per_ft: 10,
  },
  1000,
  800
);
const plan: Geometry = {
  ...detected,
  upBearing: 0,
  rooms: [
    { id: 't', label: 'Toilet', type: 'toilet', polygon: rect(760, 110, 890, 230) }, // NE corner
    { id: 's', label: 'Store', type: 'other', polygon: rect(110, 560, 240, 690) }, // SW corner
  ],
};

describe('Zones & Balance is computed from the detected plan', () => {
  const analysis = analyzeGeometry(plan, m, kb);

  it('uses the scale read from the plan and leaves the courtyard out', () => {
    expect(plan.scaleSource).toBe('plan_dimensions');
    expect(analysis.totalAreaSqft).toBeCloseTo(80 * 60 - 100, 3);
    expect(analysis.zones.reduce((a, z) => a + (z.sqft ?? 0), 0)).toBeCloseTo(4700, 1);
  });

  it('labels the chart in hundreds of sq ft when a scale is known, in % otherwise', () => {
    const { unmount } = render(<ZonalBarChart analysis={analysis} methodology={m} height={300} />);
    expect(screen.getAllByText(/Hundred Sq Ft/).length).toBeGreaterThan(0);
    unmount();
    const noScale = analyzeGeometry({ ...plan, ftPerPx: null }, m, kb);
    render(<ZonalBarChart analysis={noScale} methodology={m} height={300} />);
    expect(screen.getAllByText(/% Area/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Hundred Sq Ft/)).toBeNull();
  });
});

describe('Review & Remedies shows the manual for each room', () => {
  const analysis = analyzeGeometry(plan, m, kb);

  it('shows the effect, the page and reference chips, and a chip fills the remedy', async () => {
    const reviewState = buildInitialReviewState(analysis);
    const onUpdateReviewState = vi.fn();
    render(
      <ConsultantReviewScreen
        analysis={analysis}
        reviewState={reviewState}
        onUpdateReviewState={onUpdateReviewState}
        onProceedToReport={vi.fn()}
        onBack={vi.fn()}
      />
    );
    expect(screen.getAllByText(/memory loss, paralysis and neurological problems/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Source: MahaVastu course manual, Ch 6\.1, p\. 91/)).toBeInTheDocument();
    for (const z of ['SSW', 'ESE', 'WNW']) {
      expect(screen.getByRole('button', { name: `🧭 Shift to ${z}` })).toBeInTheDocument();
    }
    await userEvent.click(screen.getByRole('button', { name: '🧭 Shift to SSW' }));
    const next = onUpdateReviewState.mock.calls.at(-1)![0];
    expect(next.findings.room_t.shortText).toBe('Shift the Toilet to the SSW zone.');
    expect(next.findings.room_t.detailText).toContain('best location for a toilet');
  });
});
