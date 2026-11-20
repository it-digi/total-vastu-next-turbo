import { describe, it, expect } from 'vitest';
import {
  autoFillAllStandardRemedies,
  getQuickChipsForFinding,
  buildInitialReviewState,
  analyzeGeometry,
  getDefaultMethodology,
  getDefaultKnowledgeBase,
  type Geometry,
} from '../index';

describe('Standard Classical Remedies Library & Review Auto-Fill', () => {
  const testGeometry: Geometry = {
    plot: [
      { x: 0, y: 0 },
      { x: 300, y: 0 },
      { x: 300, y: 500 },
      { x: 0, y: 500 },
    ],
    centre: { x: 150, y: 250 },
    ftPerPx: 0.1,
    upBearing: 0,
    northRef: 'true',
    isPlotConfirmed: true,
    rooms: [
      {
        id: 'r_kitchen',
        label: 'Kitchen in NE',
        type: 'kitchen',
        polygon: [
          { x: 200, y: 50 },
          { x: 280, y: 50 },
          { x: 280, y: 150 },
          { x: 200, y: 150 },
        ],
      },
    ],
  };

  it('provides tailored quick-remedy chips for zones and rooms', () => {
    const meth = getDefaultMethodology();
    const kb = getDefaultKnowledgeBase();
    const analysis = analyzeGeometry(testGeometry, meth, kb);
    const initialReview = buildInitialReviewState(analysis);

    const findings = Object.values(initialReview.findings);
    expect(findings.length).toBeGreaterThan(0);

    for (const item of findings) {
      const chips = getQuickChipsForFinding(item);
      expect(chips.length).toBeGreaterThan(0);
      expect(chips[0].label).toBeTruthy();
      expect(chips[0].short).toBeTruthy();
      expect(chips[0].detail).toBeTruthy();
    }
  });

  it('auto-fills all placeholder fields with authentic classical Vastu remedies in 1 click', () => {
    const meth = getDefaultMethodology();
    const kb = getDefaultKnowledgeBase();
    const analysis = analyzeGeometry(testGeometry, meth, kb);
    const initialReview = buildInitialReviewState(analysis);

    // Initial review has placeholders
    const initialPlaceholders = Object.values(initialReview.findings).filter(
      f => f.shortText.includes('PLACEHOLDER') || f.detailText.includes('PLACEHOLDER')
    );
    expect(initialPlaceholders.length).toBeGreaterThan(0);

    // Run auto-fill
    const { updatedState, filledCount } = autoFillAllStandardRemedies(initialReview);

    expect(filledCount).toBe(initialPlaceholders.length);

    // After auto-fill, no included item has placeholders
    for (const item of Object.values(updatedState.findings)) {
      expect(item.shortText).not.toContain('PLACEHOLDER');
      expect(item.detailText).not.toContain('PLACEHOLDER');
      expect(item.shortText.length).toBeGreaterThan(10);
      expect(item.detailText.length).toBeGreaterThan(20);
    }

    // Default practitioner notes and reviewer name populated
    expect(updatedState.reviewerName).toBeTruthy();
    expect(updatedState.generalNotes).toBeTruthy();
  });
});
