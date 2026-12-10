'use client';

import React, { useState } from 'react';
import type {
  AnalysisResult,
  ConsultantReviewState,
  Geometry,
  MethodologyConfig,
} from '../../lib/vastu-engine';
import { ChakraSvg } from '../chakra/ChakraSvg';

interface WebReportViewProps {
  geometry: Geometry;
  methodology: MethodologyConfig;
  analysis: AnalysisResult;
  reviewState: ConsultantReviewState;
  projectName: string;
  clientName?: string;
  address?: string;
  onDownloadPdf: () => void;
  onBackToReview?: () => void;
}

export const WebReportView: React.FC<WebReportViewProps> = ({
  geometry,
  methodology,
  analysis,
  reviewState,
  projectName,
  clientName,
  address,
  onDownloadPdf,
  onBackToReview,
}) => {
  const [expandedZone, setExpandedZone] = useState<string | null>(null);
  const [expandedRoom, setExpandedRoom] = useState<string | null>(null);
  const [dimmedChakraMode, setDimmedChakraMode] = useState<boolean>(false);
  const [inspectedRoomId, setInspectedRoomId] = useState<string | null>(null);

  const findings = reviewState.findings;

  // Filter items that consultant included in report
  const includedZoneFindings = Object.values(findings).filter(
    f => f.type === 'zone' && f.included
  );
  const includedRoomFindings = Object.values(findings).filter(
    f => f.type === 'room' && f.included
  );
  const allRooms = analysis.roomPlacements ?? [];

  // Determine inspected room recommendations for chakra highlighting
  const inspectedPlacement = allRooms.find(r => r.roomId === inspectedRoomId);
  const highlightZones = inspectedPlacement?.recommendedZones ?? [];
  const avoidZones = inspectedPlacement?.avoidZones ?? [];

  const toggleZone = (id: string) => {
    setExpandedZone(prev => (prev === id ? null : id));
  };

  const toggleRoom = (id: string) => {
    setExpandedRoom(prev => (prev === id ? null : id));
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto pb-12">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white border border-[#A8A8A8]/30 rounded-2xl p-5 shadow-sm">
        <div>
          <span className="text-xs font-bold text-[#EA580C] uppercase tracking-widest">
            VastuScan v1.1 Interactive Web Report
          </span>
          <h1 className="text-2xl font-black text-[#0F172A]">{projectName || 'Vastu Audit Report'}</h1>
          <p className="text-xs text-[#717889] mt-0.5">
            {address || 'Standard 16-Zone Shakti Chakra Diagnostic & Remedial Protocol'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {onBackToReview && (
            <button
              onClick={onBackToReview}
              className="px-4 py-2 rounded-xl border border-[#A8A8A8]/40 bg-[#FFFBF5] hover:bg-[#F3EFE6] text-[#0F172A] text-xs font-semibold transition shadow-sm"
            >
              ← Edit Review
            </button>
          )}
          <button
            onClick={onDownloadPdf}
            className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-sm transition flex items-center gap-2 cursor-pointer"
          >
            <span>Download Official PDF</span>
            <span>↓</span>
          </button>
        </div>
      </div>

      {/* Property & Orientation Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-[#A8A8A8]/30 rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-semibold text-[#717889] uppercase tracking-wider">Facing Direction</div>
          <div className="text-lg font-black text-[#0F172A] mt-1">{analysis.facingDirection}</div>
          <div className="text-[11px] text-[#717889] mt-0.5">Top: {analysis.upBearing}° True North</div>
        </div>

        <div className="bg-white border border-[#A8A8A8]/30 rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-semibold text-[#717889] uppercase tracking-wider">Entrance Pada</div>
          <div className="text-lg font-black text-[#EA580C] mt-1">
            {analysis.entryPada || 'Unmarked'}
          </div>
          <div className="text-[11px] text-[#717889] mt-0.5">Derived from entry marker</div>
        </div>

        <div className="bg-white border border-[#A8A8A8]/30 rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-semibold text-[#717889] uppercase tracking-wider">Total Floor Area</div>
          <div className="text-lg font-black text-[#0F172A] mt-1">
            {analysis.totalAreaSqft
              ? `${Math.round(analysis.totalAreaSqft).toLocaleString()} sq ft`
              : `${Math.round(analysis.totalAreaPx).toLocaleString()} px`}
          </div>
          <div className="text-[11px] text-[#717889] mt-0.5">Polygon area verified</div>
        </div>

        <div className="bg-white border border-[#A8A8A8]/30 rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-semibold text-[#717889] uppercase tracking-wider">Remedy Status</div>
          <div className="text-lg font-black text-[#EA580C] mt-1">
            {includedZoneFindings.length + includedRoomFindings.length} Items
          </div>
          <div className="text-[11px] text-[#717889] mt-0.5">Consultant confirmed</div>
        </div>
      </div>

      {/* Visual Chakra & Floor Plan Overlay Section */}
      <div className="bg-white border border-[#A8A8A8]/30 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row items-center justify-between pb-4 border-b border-[#A8A8A8]/20 gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">Shakti Chakra & Spatial Layout</h2>
            <p className="text-xs text-[#717889]">
              Interactive 16-zone alignment overlay with targeted room defect visualization.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setDimmedChakraMode(prev => !prev);
                setInspectedRoomId(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                dimmedChakraMode
                  ? 'bg-orange-600 border-orange-600 text-white'
                  : 'bg-[#FFFBF5] border-[#A8A8A8]/40 text-[#0F172A] hover:bg-[#F3EFE6]'
              }`}
            >
              {dimmedChakraMode ? 'Normal Chakra View' : 'Focus Harmonisation (Dim Chakra)'}
            </button>
            {inspectedRoomId && (
              <button
                onClick={() => setInspectedRoomId(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FFFBF5] border border-[#A8A8A8]/40 text-[#0F172A] hover:bg-[#F3EFE6]"
              >
                Clear Room Focus
              </button>
            )}
          </div>
        </div>

        <div className="flex justify-center p-6 bg-[#FFFBF5] rounded-xl mt-4 border border-[#A8A8A8]/30 overflow-hidden">
          <svg
            viewBox="0 0 500 500"
            className="w-full max-w-[460px] h-auto drop-shadow-sm select-none"
          >
            <ChakraSvg
              geometry={geometry}
              methodology={methodology}
              activeLayers={
                new Set([
                  'background',
                  'rings',
                  'sectors',
                  'labels',
                  'ticks',
                  'padas',
                  'centre',
                  'rooms',
                ])
              }
              radius={210}
              chakraModelOptions={{
                dimChakra: dimmedChakraMode || Boolean(inspectedRoomId),
                highlightRoomId: inspectedRoomId ?? undefined,
                highlightZones,
                avoidZones,
              }}
            />
          </svg>
        </div>

        {inspectedPlacement && (
          <div className="mt-3 p-3 bg-[#FFFBF5] border border-[#A8A8A8]/30 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-[#0F172A]">
              Focusing on: <strong className="text-[#0F172A]">{inspectedPlacement.roomLabel}</strong> (
              {inspectedPlacement.statusLabel})
            </span>
            {inspectedPlacement.recommendedZones.length > 0 && (
              <span className="text-[#EA580C] font-bold">
                Recommended relocation sectors: {inspectedPlacement.recommendedZones.join(', ')}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Section 13.2: Zone Remedies Accordion */}
      <div className="bg-white border border-[#A8A8A8]/30 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-4 border-b border-[#A8A8A8]/20">
          <div>
            <div className="text-xs font-bold text-[#EA580C] uppercase tracking-widest">
              Spatial Energy Harmonisation
            </div>
            <h2 className="text-xl font-bold text-[#0F172A] mt-0.5">
              Zone Remedies (Deficit & Excess Zones)
            </h2>
            <p className="text-xs text-[#717889] mt-1">
              Corrective protocols for elemental balance. Balanced zones require no intervention.
            </p>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-[#EA580C]/15 border border-[#EA580C]/40 text-[#EA580C] font-bold">
            {includedZoneFindings.length} Zones Flagged
          </span>
        </div>

        {includedZoneFindings.length === 0 ? (
          <div className="p-8 text-center bg-[#FFFBF5] border border-[#A8A8A8]/30 rounded-xl text-[#717889] text-xs">
            All 16 zones are currently in balanced state or have been excluded from the report.
          </div>
        ) : (
          <div className="space-y-3">
            {includedZoneFindings.map(item => {
              const isExpanded = expandedZone === item.id;
              const isDeficit = item.status === 'Deficit';

              return (
                <div
                  key={item.id}
                  className="border border-[#A8A8A8]/30 bg-white rounded-xl overflow-hidden transition-all shadow-sm"
                >
                  <button
                    onClick={() => toggleZone(item.id)}
                    className="w-full text-left p-4 flex items-center justify-between hover:bg-[#FFFBF5] transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-xs font-black px-2.5 py-0.5 rounded-full border ${
                          isDeficit
                            ? 'bg-amber-500/15 border-amber-500/40 text-amber-800'
                            : 'bg-[#EA580C]/15 border-[#EA580C]/40 text-[#EA580C]'
                        }`}
                      >
                        {item.status}
                      </span>
                      <div>
                        <div className="text-sm font-bold text-[#0F172A] flex flex-wrap items-center gap-2">
                          <span>{item.targetLabel}</span>
                          {(() => {
                            const roomsInZone = item.affectedRooms ?? (analysis.roomPlacements ?? [])
                              .filter(rp => rp.zoneShares?.some(zs => zs.zoneCode === item.targetCode && zs.pctOfRoom >= 5))
                              .map(rp => rp.roomLabel);
                            if (roomsInZone.length === 0) return null;
                            return (
                              <span className="text-[11px] font-medium text-[#0F172A] bg-[#FFFBF5] border border-[#A8A8A8]/30 px-2 py-0.5 rounded-full">
                                🏠 Rooms: {roomsInZone.join(', ')}
                              </span>
                            );
                          })()}
                        </div>
                        <div className="text-xs text-[#717889] font-medium mt-0.5">
                          {item.shortText}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs text-[#717889] font-medium">
                        {isExpanded ? 'Hide Detail' : 'Show Detail'}
                      </span>
                      <span className="text-[#717889] font-mono text-xs">
                        {isExpanded ? '▲' : '▼'}
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="p-4 pt-0 text-xs text-[#0F172A] space-y-2 border-t border-[#A8A8A8]/20 bg-[#FFFBF5]/60">
                      {(() => {
                        const roomsInZone = item.affectedRooms ?? (analysis.roomPlacements ?? [])
                          .filter(rp => rp.zoneShares?.some(zs => zs.zoneCode === item.targetCode && zs.pctOfRoom >= 5))
                          .map(rp => {
                            const share = rp.zoneShares?.find(zs => zs.zoneCode === item.targetCode);
                            return `${rp.roomLabel} (${Math.round(share?.pctOfRoom ?? 0)}% in zone)`;
                          });
                        if (roomsInZone.length === 0) return null;
                        return (
                          <div className="mt-3 p-2.5 bg-white rounded-lg border border-[#A8A8A8]/30 shadow-sm">
                            <strong className="text-[#EA580C] uppercase text-[10px] tracking-wider block mb-1">
                              Located Rooms & Spaces in this Zone
                            </strong>
                            <p className="text-[#0F172A] font-medium">{roomsInZone.join(' · ')}</p>
                          </div>
                        );
                      })()}
                      <div className="mt-3">
                        <strong className="text-[#717889] uppercase text-[10px] tracking-wider block mb-1">
                          Diagnostic Summary
                        </strong>
                        <p className="text-[#0F172A]">{item.summary}</p>
                      </div>

                      <div>
                        <strong className="text-[#717889] uppercase text-[10px] tracking-wider block mb-1">
                          Detailed Remedial Treatment Guidance
                        </strong>
                        <p className="text-[#0F172A] leading-relaxed bg-white p-3 rounded-lg border border-[#A8A8A8]/30 shadow-sm">
                          {item.detailText}
                        </p>
                      </div>

                      {item.consultantNotes && (
                        <div>
                          <strong className="text-[#EA580C] uppercase text-[10px] tracking-wider block mb-1">
                            Consultant Site Note
                          </strong>
                          <p className="text-[#0F172A] italic bg-white/70 p-2.5 rounded-lg border border-[#A8A8A8]/30">{item.consultantNotes}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 13.3 & 13.4: Room Placements & Dedicated Fault Remedies */}
      <div className="bg-white border border-[#A8A8A8]/30 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-4 border-b border-[#A8A8A8]/20">
          <div>
            <div className="text-xs font-bold text-[#EA580C] uppercase tracking-widest">
              Room Placements & Relocation Options
            </div>
            <h2 className="text-xl font-bold text-[#0F172A] mt-0.5">
              Room Placement Diagnostics & Remedies
            </h2>
            <p className="text-xs text-[#717889] mt-1">
              Detailed breakdown of internal rooms, avoid-zone overlaps, and dual remedial options.
            </p>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-[#FFFBF5] border border-[#A8A8A8]/30 text-[#0F172A] font-medium">
            {allRooms.length} Rooms Evaluated
          </span>
        </div>

        {allRooms.length === 0 ? (
          <div className="p-8 text-center bg-[#FFFBF5] border border-[#A8A8A8]/30 rounded-xl text-[#717889] text-xs">
            No rooms have been marked on this floor plan yet.
          </div>
        ) : (
          <div className="space-y-4">
            {allRooms.map(room => {
              const isWrong = room.verdict === 'avoid';
              const reviewFinding = findings[`room_${room.roomId}`];
              const isIncluded = reviewFinding ? reviewFinding.included : isWrong;
              const isExpanded = expandedRoom === room.roomId;

              return (
                <div
                  key={room.roomId}
                  className={`border rounded-2xl p-5 transition-all shadow-sm ${
                    isWrong
                      ? 'border-[#B91C1C]/30 bg-[#B91C1C]/5'
                      : 'border-[#A8A8A8]/30 bg-white'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-base font-bold text-[#0F172A]">{room.roomLabel}</span>
                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                            isWrong
                              ? 'bg-[#B91C1C]/15 border-[#B91C1C]/40 text-[#B91C1C]'
                              : 'bg-[#EA580C]/15 border-[#EA580C]/40 text-[#EA580C]'
                          }`}
                        >
                          {room.statusLabel}
                        </span>
                        <span className="text-xs text-[#717889]">
                          Dominant: <strong className="text-[#0F172A]">{room.dominantZone}</strong> (
                          {room.dominantSharePct}%)
                        </span>
                      </div>

                      {isWrong && (
                        <div className="text-xs text-[#B91C1C] mt-1 font-semibold">
                          {room.reason}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setInspectedRoomId(room.roomId);
                          setDimmedChakraMode(true);
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FFFBF5] hover:bg-[#F3EFE6] text-[#0F172A] border border-[#A8A8A8]/40 transition shadow-sm"
                      >
                        Inspect on Chakra
                      </button>
                      {isWrong && (
                        <button
                          onClick={() => toggleRoom(room.roomId)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-orange-600 text-white hover:bg-orange-700 border border-orange-600 transition shadow-sm"
                        >
                          {isExpanded ? 'Hide Options' : 'View Options A & B'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Dual Solution Options for Wrongly Placed Room */}
                  {isWrong && isExpanded && (
                    <div className="mt-4 pt-4 border-t border-[#A8A8A8]/20 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      {/* Option A: Structural Relocation */}
                      <div className="bg-[#FFFBF5] border border-[#A8A8A8]/30 rounded-xl p-4 shadow-sm">
                        <div className="flex items-center gap-2 text-[#0F172A] font-bold uppercase text-[11px] mb-2">
                          <span>Option A (Preferred)</span>
                          <span>•</span>
                          <span>Physical Relocation</span>
                        </div>
                        <p className="text-[#0F172A] leading-relaxed">
                          Shift {room.roomLabel} to{' '}
                          <strong className="text-[#EA580C]">
                            {room.recommendedZones.join(' or ')}
                          </strong>{' '}
                          to fully harness auspicious energy flow and eliminate the defect.
                        </p>
                      </div>

                      {/* Option B: Non-Invasive Remedies */}
                      <div className="bg-[#EA580C]/10 border border-[#EA580C]/30 rounded-xl p-4 shadow-sm">
                        <div className="flex items-center gap-2 text-[#EA580C] font-bold uppercase text-[11px] mb-2">
                          <span>Option B (Remedial)</span>
                          <span>•</span>
                          <span>Non-Invasive Neutralization</span>
                        </div>
                        <div className="font-bold text-[#0F172A] mb-1">
                          {reviewFinding?.shortText || room.remedies[0]?.short}
                        </div>
                        <p className="text-[#0F172A] leading-relaxed">
                          {reviewFinding?.detailText || room.remedies[0]?.detail}
                        </p>
                        {reviewFinding?.consultantNotes && (
                          <p className="text-[#EA580C] mt-2 italic font-semibold">
                            Consultant note: {reviewFinding.consultantNotes}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* General Practitioner Notes */}
      {reviewState.generalNotes && (
        <div className="bg-white border border-[#A8A8A8]/30 rounded-2xl p-6 shadow-sm">
          <h3 className="text-base font-bold text-[#0F172A] mb-2">
            Consultant Remarks & Strategic Recommendations
          </h3>
          <p className="text-xs text-[#0F172A] leading-relaxed whitespace-pre-wrap">
            {reviewState.generalNotes}
          </p>
        </div>
      )}
    </div>
  );
};
