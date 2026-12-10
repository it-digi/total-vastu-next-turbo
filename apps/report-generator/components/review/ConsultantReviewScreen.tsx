'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  type AnalysisResult,
  type ConsultantReviewState,
  type FindingReviewItem,
  autoFillAllStandardRemedies,
  getQuickChipsForFinding,
} from '../../lib/vastu-engine';

interface ConsultantReviewScreenProps {
  analysis: AnalysisResult;
  reviewState: ConsultantReviewState;
  onUpdateReviewState: (updated: ConsultantReviewState) => void;
  onProceedToReport: () => void;
  onBack?: () => void;
}

export const ConsultantReviewScreen: React.FC<ConsultantReviewScreenProps> = ({
  analysis,
  reviewState,
  onUpdateReviewState,
  onProceedToReport,
  onBack,
}) => {
  const [filter, setFilter] = useState<'all' | 'included' | 'rooms' | 'zones' | 'placeholders'>('all');
  const [activeTab, setActiveTab] = useState<'items' | 'notes'>('items');
  const [feedbackMsg, setFeedbackMsg] = useState<string>('');

  // Persist / restore reviewer name from localStorage
  useEffect(() => {
    try {
      const savedName = localStorage.getItem('vastuscan_reviewer_name');
      if (savedName && !reviewState.reviewerName) {
        onUpdateReviewState({ ...reviewState, reviewerName: savedName });
      }
    } catch {}
  }, []);

  const handleReviewerNameChange = (val: string) => {
    onUpdateReviewState({ ...reviewState, reviewerName: val });
    try {
      localStorage.setItem('vastuscan_reviewer_name', val);
    } catch {}
  };

  const findingsList = Object.values(reviewState.findings);
  const totalFindings = findingsList.length;
  const includedFindings = findingsList.filter(f => f.included).length;
  const roomFindings = findingsList.filter(f => f.type === 'room');
  const wrongPlacements = findingsList.filter(
    f => f.type === 'room' && (f.status === 'Wrong placement' || f.verdict === 'avoid')
  );
  const zoneAnomalies = findingsList.filter(f => f.type === 'zone');

  const placeholderCount = findingsList.filter(
    f =>
      f.included &&
      (!f.shortText ||
        f.shortText.includes('PLACEHOLDER') ||
        !f.detailText ||
        f.detailText.includes('PLACEHOLDER'))
  ).length;

  const filteredFindings = useMemo(() => {
    const list = findingsList.filter(f => {
      if (filter === 'included') return f.included;
      if (filter === 'rooms') return f.type === 'room';
      if (filter === 'zones') return f.type === 'zone';
      if (filter === 'placeholders') {
        return (
          f.included &&
          (!f.shortText ||
            f.shortText.includes('PLACEHOLDER') ||
            !f.detailText ||
            f.detailText.includes('PLACEHOLDER'))
        );
      }
      return true;
    });

    // Prioritize wrong room placements at the very top, then any rooms, then directional zones
    return list.sort((a, b) => {
      const aIsWrong = a.type === 'room' && (a.status === 'Wrong placement' || a.verdict === 'avoid');
      const bIsWrong = b.type === 'room' && (b.status === 'Wrong placement' || b.verdict === 'avoid');
      if (aIsWrong && !bIsWrong) return -1;
      if (!aIsWrong && bIsWrong) return 1;

      if (a.type === 'room' && b.type !== 'room') return -1;
      if (a.type !== 'room' && b.type === 'room') return 1;

      return 0;
    });
  }, [findingsList, filter]);

  const handleToggleInclude = (id: string) => {
    const current = reviewState.findings[id];
    if (!current) return;
    onUpdateReviewState({
      ...reviewState,
      findings: {
        ...reviewState.findings,
        [id]: {
          ...current,
          included: !current.included,
        },
      },
    });
  };

  const handleUpdateItem = (id: string, updates: Partial<FindingReviewItem>) => {
    const current = reviewState.findings[id];
    if (!current) return;
    onUpdateReviewState({
      ...reviewState,
      findings: {
        ...reviewState.findings,
        [id]: {
          ...current,
          ...updates,
        },
      },
    });
  };

  const handleSelectAll = (included: boolean) => {
    const updated: Record<string, FindingReviewItem> = {};
    for (const [key, item] of Object.entries(reviewState.findings)) {
      updated[key] = { ...item, included };
    }
    onUpdateReviewState({
      ...reviewState,
      findings: updated,
    });
  };

  const [aiGenerating, setAiGenerating] = useState(false);
  const aiEnabled = process.env.NEXT_PUBLIC_AI_ENABLED === 'true';

  // 1-Click Auto-Fill of Classical Standard Remedies
  const handleAutoFillAll = () => {
    const { updatedState, filledCount } = autoFillAllStandardRemedies(reviewState);
    onUpdateReviewState(updatedState);
    setFeedbackMsg(`⚡ Successfully auto-filled ${filledCount} classical Vastu remedies! All placeholders populated.`);
    setTimeout(() => setFeedbackMsg(''), 5000);
  };

  // AI-Powered Remedy Generation
  const handleAiGenerateRemedies = async () => {
    setAiGenerating(true);
    setFeedbackMsg('Formulating custom Vedic Vastu remedies with AI...');
    try {
      const defects = (analysis.roomPlacements || [])
        .filter(r => r.verdict === 'avoid')
        .map(r => ({
          key: `room_${r.roomId}`,
          roomLabel: r.roomLabel,
          roomType: r.ruleRoomType ?? r.roomType,
          dominantZone: r.dominantZone,
          reason: r.reason,
          source: r.sourceLabel,
          recommendedZones: r.recommendedZones,
        }));

      const zoneAnomalies = (analysis.zones || [])
        .filter(z => z.status !== 'balanced')
        .map(z => ({
          key: `zone_${z.code}`,
          code: z.code,
          label: z.label,
          status: z.status,
          attribute: z.attribute,
          pct: z.pct,
        }));

      const res = await fetch('/api/remedies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          facingDirection: analysis.facingDirection,
          upBearing: analysis.upBearing,
          entryPada: analysis.entryPada,
          defects,
          zoneAnomalies,
        }),
      });

      const data = await res.json();
      if (data.remedies) {
        const updatedFindings = { ...reviewState.findings };
        let count = 0;
        for (const [key, rem] of Object.entries<any>(data.remedies)) {
          if (updatedFindings[key]) {
            updatedFindings[key] = {
              ...updatedFindings[key],
              shortText: rem.shortText || updatedFindings[key].shortText,
              detailText: rem.detailText || updatedFindings[key].detailText,
              consultantNotes: rem.consultantNotes || updatedFindings[key].consultantNotes,
            };
            count++;
          }
        }
        onUpdateReviewState({
          ...reviewState,
          findings: updatedFindings,
          generalNotes: data.executiveSummary || reviewState.generalNotes,
        });
        setFeedbackMsg(`✨ AI successfully formulated ${count} custom remedies & generated executive audit summary!`);
      } else {
        setFeedbackMsg(data.error || 'Failed to generate AI remedies.');
      }
    } catch (e: any) {
      setFeedbackMsg('AI remedy formulation failed: ' + e.message);
    } finally {
      setAiGenerating(false);
      setTimeout(() => setFeedbackMsg(''), 7000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white border border-[#A8A8A8]/30 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#A8A8A8]/20">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-800 text-xs font-semibold mb-2">
              Pre-Export Audit
            </div>
            <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight flex items-center gap-3">
              <span>Consultant Review & Customization</span>
              {placeholderCount > 0 ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                  {placeholderCount} Placeholders Pending
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#EA580C]/15 text-[#EA580C] border border-[#EA580C]/30">
                  ✓ Remedies Complete
                </span>
              )}
            </h2>
            <p className="text-sm text-[#717889] mt-1">
              Review diagnostic findings, toggle report inclusions, fine-tune remedy prescriptions, and add site notes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {aiEnabled && (
              <button
                disabled={aiGenerating}
                onClick={handleAiGenerateRemedies}
                className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:bg-stone-300 text-white font-bold text-xs shadow-sm transition-all flex items-center gap-2 hover:scale-105 active:scale-95 cursor-pointer"
                title="Use AI to formulate site-specific Vedic remedies and executive summary"
              >
                <span>{aiGenerating ? '⌛ Formulating with AI...' : '✨ AI Formulate Remedies'}</span>
              </button>
            )}
            <button
              onClick={handleAutoFillAll}
              className="px-4 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs shadow-sm transition-all flex items-center gap-2 hover:scale-105 active:scale-95 cursor-pointer"
              title="Populate all placeholder fields with authentic non-demolition classical Vastu treatments"
            >
              <span>⚡ Auto-Fill Standard Remedies</span>
            </button>
            {onBack && (
              <button
                onClick={onBack}
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-[#FFFBF5] text-[#717889] font-semibold text-xs border border-[#A8A8A8]/30 shadow-sm transition cursor-pointer"
              >
                ← Back: Zones
              </button>
            )}
            <button
              onClick={onProceedToReport}
              className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-sm transition-all flex items-center gap-2 hover:scale-105 active:scale-95 cursor-pointer"
            >
              <span>Next: View Report</span>
              <span>→</span>
            </button>
          </div>
        </div>

        {/* Feedback Alert Banner */}
        {feedbackMsg && (
          <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-semibold flex items-center justify-between shadow-sm animate-in fade-in duration-200">
            <div className="flex items-center gap-2">
              <span className="text-base text-[#EA580C]">✓</span>
              <span>{feedbackMsg}</span>
            </div>
            <button
              onClick={() => setFeedbackMsg('')}
              className="text-emerald-700 hover:text-emerald-900 px-2 py-0.5 rounded cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Status Metrics Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6">
          <div className="bg-[#FFFBF5] p-4 rounded-xl border border-[#A8A8A8]/25 shadow-sm">
            <div className="text-xs text-[#717889] font-medium">Included in Report</div>
            <div className="text-2xl font-extrabold text-[#0F172A] mt-1">
              {includedFindings} <span className="text-xs text-[#717889]">/ {totalFindings}</span>
            </div>
          </div>
          <div className="bg-[#FFFBF5] p-4 rounded-xl border border-[#A8A8A8]/25 shadow-sm">
            <div className="text-xs text-[#717889] font-medium">Wrong Placements</div>
            <div className="text-2xl font-extrabold text-[#B91C1C] mt-1">
              {wrongPlacements.length}
            </div>
          </div>
          <div className="bg-[#FFFBF5] p-4 rounded-xl border border-[#A8A8A8]/25 shadow-sm">
            <div className="text-xs text-[#717889] font-medium">Zone Deficit / Excess</div>
            <div className="text-2xl font-extrabold text-[#EA580C] mt-1">
              {zoneAnomalies.length}
            </div>
          </div>
          <div className="bg-[#FFFBF5] p-4 rounded-xl border border-[#A8A8A8]/25 shadow-sm">
            <div className="text-xs text-[#717889] font-medium">Reviewer / Consultant</div>
            <input
              type="text"
              placeholder="e.g. Dr. A. Sharma (Vastu Expert)"
              value={reviewState.reviewerName ?? ''}
              onChange={e => handleReviewerNameChange(e.target.value)}
              className="w-full bg-white border border-[#A8A8A8]/35 rounded-lg px-2.5 py-1 text-xs text-[#0F172A] placeholder-stone-400 mt-1 focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C]"
            />
          </div>
        </div>
      </div>

      {/* Tabs and Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2 bg-white p-1 rounded-xl border border-[#A8A8A8]/30 shadow-sm">
          <button
            onClick={() => setActiveTab('items')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'items'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-[#717889] hover:text-[#0F172A]'
            }`}
          >
            Itemized Findings ({totalFindings})
          </button>
          <button
            onClick={() => setActiveTab('notes')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'notes'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-[#717889] hover:text-[#0F172A]'
            }`}
          >
            General Practitioner Notes
          </button>
        </div>

        {activeTab === 'items' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-[#A8A8A8]/30 shadow-sm">
              <button
                onClick={() => setFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  filter === 'all' ? 'bg-orange-600 text-white font-bold shadow-sm' : 'text-[#717889] hover:text-[#0F172A]'
                }`}
              >
                All ({totalFindings})
              </button>
              <button
                onClick={() => setFilter('rooms')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
                  filter === 'rooms' ? 'bg-[#EA580C]/15 border border-[#EA580C]/40 text-[#EA580C] font-bold' : 'text-[#717889] hover:text-[#0F172A]'
                }`}
              >
                <span>🚪 Rooms ({roomFindings.length})</span>
                {wrongPlacements.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#B91C1C]/10 text-[#B91C1C] border border-[#B91C1C]/30 text-[10px] font-bold">
                    {wrongPlacements.length} defect
                  </span>
                )}
              </button>
              <button
                onClick={() => setFilter('zones')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
                  filter === 'zones' ? 'bg-[#0F172A]/10 border border-[#0F172A]/30 text-[#0F172A] font-bold' : 'text-[#717889] hover:text-[#0F172A]'
                }`}
              >
                <span>🧭 Zones ({zoneAnomalies.length})</span>
              </button>
              <button
                onClick={() => setFilter('placeholders')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                  filter === 'placeholders'
                    ? 'bg-amber-100 border border-amber-300 text-amber-900 font-bold'
                    : 'text-amber-700 hover:text-amber-900'
                }`}
              >
                <span>⚠️ Needs Remedies</span>
                {placeholderCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-200 text-amber-900 text-[10px] font-bold">
                    {placeholderCount}
                  </span>
                )}
              </button>
              <button
                onClick={() => setFilter('included')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  filter === 'included' ? 'bg-stone-100 text-[#0F172A] font-bold' : 'text-[#717889] hover:text-[#0F172A]'
                }`}
              >
                Included ({includedFindings})
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => handleSelectAll(true)}
                className="px-3 py-1.5 rounded-xl border border-[#A8A8A8]/30 bg-white text-[#717889] hover:text-[#0F172A] hover:bg-[#FFFBF5] text-xs font-medium cursor-pointer shadow-sm"
              >
                Select All
              </button>
              <button
                onClick={() => handleSelectAll(false)}
                className="px-3 py-1.5 rounded-xl border border-[#A8A8A8]/30 bg-white text-[#717889] hover:text-[#0F172A] hover:bg-[#FFFBF5] text-xs font-medium cursor-pointer shadow-sm"
              >
                Deselect All
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {activeTab === 'notes' ? (
        <div className="bg-white border border-[#A8A8A8]/30 rounded-2xl p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-[#0F172A]">General Report Recommendations & Notes</h3>
          <p className="text-xs text-[#717889]">
            These remarks will appear on the final summary and recommendations pages of the exported report.
          </p>
          <textarea
            rows={8}
            placeholder="Enter overall client consultation notes, site observations, or strategic property recommendations..."
            value={reviewState.generalNotes ?? ''}
            onChange={e => onUpdateReviewState({ ...reviewState, generalNotes: e.target.value })}
            className="w-full bg-[#FFFBF5] border border-[#A8A8A8]/35 rounded-xl p-4 text-sm text-[#0F172A] placeholder-stone-400 focus:outline-none focus:border-[#EA580C] focus:bg-white focus:ring-1 focus:ring-[#EA580C]"
          />
        </div>
      ) : (
        <div className="space-y-4">
          {filteredFindings.length === 0 ? (
            <div className="p-12 text-center bg-white border border-[#A8A8A8]/30 rounded-2xl text-[#717889]">
              No findings matched the selected filter.
            </div>
          ) : (
            filteredFindings.map(item => {
              const isRoom = item.type === 'room';
              const isWrong = item.status === 'Wrong placement' || item.verdict === 'avoid';
              const isDeficit = item.status === 'Deficit';
              const isExcess = item.status === 'Excess';

              const badgeColor = isWrong
                ? 'bg-[#B91C1C]/10 border-[#B91C1C]/30 text-[#B91C1C]'
                : isDeficit
                ? 'bg-[#EA580C]/15 border-[#EA580C]/30 text-[#EA580C]'
                : isExcess
                ? 'bg-[#0F172A]/10 border-[#0F172A]/30 text-[#0F172A]'
                : 'bg-emerald-50 border-emerald-300 text-emerald-700';

              const isPlaceholder =
                !item.shortText ||
                item.shortText.includes('PLACEHOLDER') ||
                !item.detailText ||
                item.detailText.includes('PLACEHOLDER');

              const quickChips = getQuickChipsForFinding(item);

              // Calculate which rooms are located in this zone (for zone cards)
              const roomsInThisZone = !isRoom
                ? (item.affectedRooms ?? (analysis.roomPlacements ?? [])
                    .filter(rp => rp.zoneShares?.some(zs => zs.zoneCode === item.targetCode && zs.pctOfRoom >= 5))
                    .map(rp => {
                      const share = rp.zoneShares?.find(zs => zs.zoneCode === item.targetCode);
                      return {
                        label: rp.roomLabel,
                        pct: Math.round(share?.pctOfRoom ?? 0),
                        isAvoid: rp.verdict === 'avoid',
                      };
                    }))
                : [];

              return (
                <div
                  key={item.id}
                  className={`border rounded-2xl p-5 transition-all ${
                    item.included
                      ? isPlaceholder
                        ? 'bg-white border-2 border-[#EA580C] shadow-sm'
                        : isRoom && isWrong
                        ? 'bg-white border-2 border-[#B91C1C]/60 shadow-sm'
                        : 'bg-white border border-[#A8A8A8]/30 shadow-sm'
                      : 'bg-[#FFFBF5] border border-[#A8A8A8]/20 opacity-60'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    {/* Checkbox and Title */}
                    <div className="flex items-start gap-3 flex-1">
                      <input
                        type="checkbox"
                        checked={item.included}
                        onChange={() => handleToggleInclude(item.id)}
                        className="mt-2 h-4 w-4 rounded border-stone-300 text-[#0F172A] focus:ring-[#EA580C] cursor-pointer shrink-0"
                      />
                      <div className="flex-1">
                        {isRoom ? (
                          /* ROOM CARD HEADER */
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xl">🚪</span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-[#B91C1C]/10 text-[#B91C1C] border border-[#B91C1C]/30">
                                Room Remedy
                              </span>
                              <span className="font-extrabold text-[#0F172A] text-lg tracking-tight">
                                {item.roomName || item.targetLabel}
                              </span>
                              <span
                                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badgeColor}`}
                              >
                                {item.status}
                              </span>
                              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-[#EA580C]/15 text-[#EA580C] border border-[#EA580C]/30">
                                Zone: {item.dominantZone || 'Sector'} {item.dominantSharePct ? `(${item.dominantSharePct}%)` : ''}
                              </span>
                              {isPlaceholder && item.included && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                                  Needs Remedy
                                </span>
                              )}
                            </div>

                            <div className="text-xs text-[#0F172A] mt-2 font-medium">
                              Room Diagnosis: {item.summary}
                            </div>

                            {item.reason && item.verdict === 'avoid' && (
                              <div className="text-xs text-[#B91C1C] mt-2 font-medium bg-[#B91C1C]/10 border border-[#B91C1C]/30 rounded-xl px-3 py-2 flex items-start gap-2">
                                <span className="text-base shrink-0">⚠️</span>
                                <div>
                                  <strong className="text-[#B91C1C]">Architectural Defect: </strong>
                                  <span>{item.reason}</span>
                                </div>
                              </div>
                            )}

                            {item.reason && item.verdict !== 'avoid' && (
                              <div className="text-xs text-[#0F172A] mt-2 bg-[#FFFBF5] border border-[#A8A8A8]/30 rounded-xl px-3 py-2">
                                <strong>Effect in this zone: </strong>
                                <span>{item.reason}</span>
                              </div>
                            )}

                            {item.sourceLabel && (
                              <div className="mt-1.5 text-[10px] text-[#717889]">
                                Source: MahaVastu course manual, {item.sourceLabel}
                                {item.verdictExplicit === false && ' · verdict read from the effect, please confirm'}
                              </div>
                            )}

                            {item.recommendedZones && item.recommendedZones.length > 0 && (
                              <div className="text-xs text-emerald-800 mt-2 font-medium bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-start gap-2">
                                <span className="text-base shrink-0">🧭</span>
                                <div>
                                  <strong className="text-emerald-900">Option A (Physical Relocation): </strong>
                                  <span>Shift {item.roomName || item.targetLabel} to recommended zones: {item.recommendedZones.join(' or ')}</span>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          /* ZONE CARD HEADER */
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xl">🧭</span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-[#0F172A]/10 text-[#0F172A] border border-[#0F172A]/30">
                                Zone Balancing
                              </span>
                              <span className="font-extrabold text-[#0F172A] text-lg tracking-tight">
                                {item.targetLabel}
                              </span>
                              <span
                                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badgeColor}`}
                              >
                                {item.status}
                              </span>
                              {isPlaceholder && item.included && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                                  Needs Remedy
                                </span>
                              )}
                            </div>

                            <div className="text-xs text-[#717889] mt-1.5">
                              {item.summary}
                            </div>

                            {/* Overlapping Rooms in this Zone */}
                            <div className="mt-2.5 flex flex-wrap items-center gap-2 bg-[#FFFBF5] px-3 py-2 rounded-xl border border-[#A8A8A8]/25">
                              <span className="text-xs font-bold text-[#0F172A] flex items-center gap-1 shrink-0">
                                <span>🏠</span>
                                <span>Rooms in {item.targetLabel}:</span>
                              </span>
                              {roomsInThisZone.length > 0 ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {roomsInThisZone.map((r, i) => (
                                    <span
                                      key={i}
                                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] border font-medium ${
                                        r.isAvoid
                                          ? 'bg-[#B91C1C]/10 border-[#B91C1C]/30 text-[#B91C1C]'
                                          : 'bg-white border-[#A8A8A8]/30 text-[#0F172A]'
                                      }`}
                                    >
                                      <span className="font-bold">{r.label}</span>
                                      <span className="text-[10px] text-[#717889] font-mono">({r.pct}% in this zone)</span>
                                      {r.isAvoid && (
                                        <span className="text-[#B91C1C] text-[10px] font-black ml-1">
                                          ⚠️ Defect
                                        </span>
                                      )}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-[#717889] text-xs italic">
                                  Open perimeter / exterior walls (no interior rooms assigned to this zone)
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${
                          item.included
                            ? 'bg-[#EA580C]/15 text-[#EA580C] border border-[#EA580C]/30'
                            : 'bg-stone-100 text-[#717889] border border-stone-200'
                        }`}
                      >
                        {item.included ? 'Included in Report' : 'Excluded from Report'}
                      </span>
                    </div>
                  </div>

                  {/* Editable Remedy Details */}
                  {item.included && (
                    <div className="mt-4 pt-4 border-t border-[#A8A8A8]/20 space-y-4">
                      {/* Quick-Select Remedy Chips */}
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-[10px] uppercase font-bold text-[#717889] tracking-wider">
                            ⚡ Quick-Apply Standard Vastu Treatment:
                          </span>
                          {isPlaceholder && (
                            <span className="text-[10px] font-semibold text-amber-700">
                              Click any treatment chip below to fill:
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {quickChips.map((chip, cIdx) => (
                            <button
                              key={cIdx}
                              type="button"
                              onClick={() =>
                                handleUpdateItem(item.id, {
                                  shortText: chip.short,
                                  detailText: chip.detail,
                                  consultantNotes:
                                    item.consultantNotes || 'Standard non-demolition protocol selected.',
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[#FFFBF5] hover:bg-[#EA580C]/15 text-[#0F172A] hover:text-[#EA580C] border border-[#A8A8A8]/30 hover:border-[#EA580C]/40 text-xs font-medium transition cursor-pointer flex items-center gap-1.5 hover:scale-[1.02] active:scale-95"
                            >
                              <span>{chip.label}</span>
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateItem(item.id, {
                                shortText: 'PLACEHOLDER — consultant to supply',
                                detailText: 'PLACEHOLDER — consultant to supply',
                              })
                            }
                            className="px-2 py-1 rounded-lg text-[#717889] hover:text-[#0F172A] text-[11px] transition ml-auto cursor-pointer"
                            title="Reset to placeholder"
                          >
                            Reset
                          </button>
                        </div>
                      </div>

                      {/* Inputs Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#717889] uppercase tracking-wider mb-1">
                            {isRoom
                              ? `Prescription / Short Recommendation for ${item.roomName || item.targetLabel} (Option B)`
                              : `Prescription / Short Recommendation for ${item.targetLabel} Sector`}
                          </label>
                          <input
                            type="text"
                            value={item.shortText}
                            onChange={e => handleUpdateItem(item.id, { shortText: e.target.value })}
                            className={`w-full bg-white border rounded-lg px-3 py-1.5 text-xs text-[#0F172A] placeholder-stone-400 focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C] ${
                              item.shortText.includes('PLACEHOLDER')
                                ? 'border-amber-400 bg-amber-50/50'
                                : 'border-[#A8A8A8]/35'
                            }`}
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#717889] uppercase tracking-wider mb-1">
                            Consultant Notes / Site Remarks
                          </label>
                          <input
                            type="text"
                            placeholder="Client-specific site notes (optional)"
                            value={item.consultantNotes}
                            onChange={e => handleUpdateItem(item.id, { consultantNotes: e.target.value })}
                            className="w-full bg-white border border-[#A8A8A8]/35 rounded-lg px-3 py-1.5 text-xs text-[#0F172A] placeholder-stone-400 focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C]"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-semibold text-[#717889] uppercase tracking-wider mb-1">
                            {isRoom
                              ? `Detailed Remedial Treatment Guidance for ${item.roomName || item.targetLabel}`
                              : `Detailed Remedial Treatment Guidance for ${item.targetLabel} Sector`}
                          </label>
                          <textarea
                            rows={2}
                            value={item.detailText}
                            onChange={e => handleUpdateItem(item.id, { detailText: e.target.value })}
                            className={`w-full bg-white border rounded-lg px-3 py-1.5 text-xs text-[#0F172A] placeholder-stone-400 focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C] ${
                              item.detailText.includes('PLACEHOLDER')
                                ? 'border-amber-400 bg-amber-50/50'
                                : 'border-[#A8A8A8]/35'
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Bottom Action & Navigation Bar */}
      <div className="pt-6 border-t border-[#A8A8A8]/20 flex flex-wrap items-center justify-between gap-4">
        {onBack ? (
          <button
            onClick={onBack}
            className="px-4 py-2.5 rounded-xl bg-white hover:bg-[#FFFBF5] text-[#717889] font-semibold text-xs border border-[#A8A8A8]/30 shadow-sm transition cursor-pointer"
          >
            ← Back: Zones
          </button>
        ) : <div />}

        <div className="flex flex-wrap items-center gap-3">
          {aiEnabled && (
            <button
              disabled={aiGenerating}
              onClick={handleAiGenerateRemedies}
              className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:bg-stone-300 text-white font-bold text-xs shadow-sm transition-all flex items-center gap-2 hover:scale-105 active:scale-95 cursor-pointer"
              title="Use AI to formulate site-specific Vedic remedies and executive summary"
            >
              <span>{aiGenerating ? '⌛ Formulating with AI...' : '✨ AI Formulate Remedies'}</span>
            </button>
          )}
          {placeholderCount > 0 && (
            <button
              onClick={handleAutoFillAll}
              className="px-4 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs shadow-sm transition-all flex items-center gap-2 hover:scale-105 active:scale-95 cursor-pointer"
            >
              <span>⚡ Auto-Fill Standard Remedies ({placeholderCount})</span>
            </button>
          )}
          <button
            onClick={onProceedToReport}
            className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-sm transition-all flex items-center gap-2 hover:scale-105 active:scale-95 cursor-pointer"
          >
            <span>Next: View Report</span>
            <span className="text-sm font-black">→</span>
          </button>
        </div>
      </div>
    </div>
  );
};
