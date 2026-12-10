import React, { useState } from 'react';
import type { Geometry, MethodologyConfig } from '../../lib/vastu-engine';
import type { ReportModelV2 } from '../../lib/vastu-engine/report-v2.types';
import { V2BarChartSvg } from '../chart/V2BarChartSvg';
import { PlanStageOverlay } from './PlanStageOverlay';

export interface WebReportViewV2Props {
  reportModel: ReportModelV2;
  geometry: Geometry;
  methodology: MethodologyConfig;
  planImageSrc?: string;
  imageWidth?: number;
  imageHeight?: number;
  onDownloadPdf?: () => void;
  onBackToEditor?: () => void;
}

export const WebReportViewV2: React.FC<WebReportViewV2Props> = ({
  reportModel,
  geometry,
  methodology,
  planImageSrc,
  imageWidth = 800,
  imageHeight = 600,
  onDownloadPdf,
  onBackToEditor,
}) => {
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const { metadata, pages } = reportModel;

  // Build the complete list of sequential pages matching the sample reports
  const reportPages = [
    { id: 'cover', title: 'Cover Page' },
    { id: 'brahmBindu', title: 'Brahm Bindu (CG)' },
    { id: 'shaktiChakra', title: 'Shakti Chakra' },
    { id: 'zones16', title: '16 Zones Area Analysis' },
    { id: 'items', title: 'Deep Residential Vastu' },
    ...(pages.remedies.entries.length > 0 || pages.remedies.generalNotes ? [{ id: 'remedies', title: 'Remedies' }] : []),
    { id: 'marma', title: 'Marma Report' },
    { id: 'devta4', title: '4-Devta' },
    { id: 'devta8', title: '8-Devta' },
    { id: 'devta32', title: '32-Devta' },
    { id: 'allDevtas', title: 'All Devtas' },
  ];

  const currentPage = reportPages[activePageIndex] || reportPages[0];

  return (
    <div className="flex flex-col min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Header & Page Navigation Toolbar */}
      <div className="sticky top-0 z-30 bg-white border-b border-[#A8A8A8]/25 shadow-sm px-4 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#EA580C] uppercase tracking-wider">
                Report v2
              </span>
              <span className="text-xs text-[#717889]">·</span>
              <span className="text-xs font-semibold text-[#717889]">
                {metadata.customerName}
              </span>
            </div>
            <h1 className="text-lg font-black text-[#0F172A] leading-tight">
              {currentPage.title}
            </h1>
          </div>

          {/* Page selector buttons & PDF action */}
          <div className="flex items-center gap-2">
            {onBackToEditor && (
              <button
                onClick={onBackToEditor}
                className="px-3 py-1.5 rounded-lg border border-[#A8A8A8]/30 bg-white hover:bg-[#FFFBF5] text-xs font-semibold text-[#0F172A] cursor-pointer"
              >
                ← Back to Editor
              </button>
            )}

            <div className="flex items-center bg-[#FFFBF5] p-1 rounded-lg border border-[#A8A8A8]/30">
              <button
                disabled={activePageIndex === 0}
                onClick={() => setActivePageIndex(prev => Math.max(0, prev - 1))}
                className="px-2 py-1 text-xs font-bold disabled:opacity-30 cursor-pointer"
              >
                ◀
              </button>
              <span className="px-2 text-xs font-bold text-[#0F172A]">
                {activePageIndex + 1} / {reportPages.length}
              </span>
              <button
                disabled={activePageIndex === reportPages.length - 1}
                onClick={() => setActivePageIndex(prev => Math.min(reportPages.length - 1, prev + 1))}
                className="px-2 py-1 text-xs font-bold disabled:opacity-30 cursor-pointer"
              >
                ▶
              </button>
            </div>

            {onDownloadPdf && (
              <button
                onClick={onDownloadPdf}
                className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-sm transition flex items-center gap-1.5 cursor-pointer"
              >
                <span>Download PDF</span>
                <span>↓</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Page Jump Pills */}
        <div className="max-w-6xl mx-auto flex items-center gap-1 overflow-x-auto pt-2 pb-1 text-xs">
          {reportPages.map((p, idx) => (
            <button
              key={p.id}
              onClick={() => setActivePageIndex(idx)}
              className={`px-2.5 py-1 rounded-full whitespace-nowrap transition cursor-pointer text-[11px] font-semibold ${
                activePageIndex === idx
                  ? 'bg-orange-600 text-white'
                  : 'bg-white text-[#717889] hover:text-[#0F172A] border border-[#A8A8A8]/20'
              }`}
            >
              {idx + 1}. {p.title}
            </button>
          ))}
        </div>
      </div>

      {/* Main Page Content Container */}
      <div className="max-w-4xl mx-auto w-full p-4 sm:p-6 flex-1 flex flex-col items-center">
        {/* Printable/Exportable Canvas Container (A4 Aspect Ratio: 1 : 1.414) */}
        <div className="w-full bg-white border border-[#A8A8A8]/30 rounded-2xl shadow-md p-6 sm:p-8 space-y-6 flex flex-col justify-between min-h-[820px]">
          {/* Standard Page Header */}
          {currentPage.id !== 'cover' && (
            <div className="flex items-center justify-between border-b border-[#A8A8A8]/20 pb-3 text-xs">
              <div>
                <span className="text-[#717889] font-medium">Page {activePageIndex + 1}</span>
                <h2 className="text-base font-black text-[#0F172A]">{currentPage.title}</h2>
              </div>
              <div className="text-right text-[#717889] font-medium">
                {metadata.generationDate}
              </div>
            </div>
          )}

          {/* Page 1: Cover Page */}
          {currentPage.id === 'cover' && (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-16 space-y-8">
              <div className="space-y-3">
                <span className="text-xs font-bold text-[#EA580C] uppercase tracking-widest">
                  Vastu Scan Audit & Remediation
                </span>
                <h1 className="text-4xl sm:text-5xl font-black text-[#0F172A] uppercase tracking-tight">
                  {metadata.customerName}
                </h1>
                <p className="text-lg font-bold text-[#717889]">
                  {metadata.reportType}
                </p>
              </div>

              <div className="w-24 h-0.5 bg-[#EA580C]/40 my-6" />

              <div className="pt-12 text-xs text-[#717889] space-y-1">
                <p className="uppercase tracking-widest font-semibold text-[10px]">Prepared By</p>
                <p className="text-base font-black text-[#0F172A]">{metadata.consultantName}</p>
                <p className="text-xs font-bold text-[#EA580C]">{metadata.consultantTitle}</p>
              </div>
            </div>
          )}

          {/* Page 2: Brahm Bindu */}
          {currentPage.id === 'brahmBindu' && (
            <div className="space-y-4 flex-1">
              <p className="text-xs text-[#717889]">
                Center of Gravity (Brahm Bindu) calculated using exact polygon centroid.
              </p>
              <PlanStageOverlay
                geometry={geometry}
                methodology={methodology}
                reportModel={reportModel}
                pageType="brahmBindu"
                imageSrc={planImageSrc}
                imageWidth={imageWidth}
                imageHeight={imageHeight}
                containerHeight={440}
              />
            </div>
          )}

          {/* Page 3: Shakti Chakra */}
          {currentPage.id === 'shaktiChakra' && (
            <div className="space-y-4 flex-1">
              <p className="text-xs text-[#717889]">
                16 Vastu directional zones, 32 entrance padas, and outer degree ring aligned to{' '}
                <span className="font-bold text-[#0F172A]">
                  {metadata.resolvedBearing.toFixed(1)}°
                </span>.
              </p>
              <PlanStageOverlay
                geometry={geometry}
                methodology={methodology}
                reportModel={reportModel}
                pageType="shaktiChakra"
                imageSrc={planImageSrc}
                imageWidth={imageWidth}
                imageHeight={imageHeight}
                containerHeight={440}
              />
            </div>
          )}

          {/* Page 4: 16 Zones Area Analysis */}
          {currentPage.id === 'zones16' && (
            <div className="space-y-5 flex-1">
              <PlanStageOverlay
                geometry={geometry}
                methodology={methodology}
                reportModel={reportModel}
                pageType="zones16"
                imageSrc={planImageSrc}
                imageWidth={imageWidth}
                imageHeight={imageHeight}
                containerHeight={320}
              />
              <V2BarChartSvg chart={pages.zonesAreaAnalysis16.chart} />
            </div>
          )}

          {currentPage.id === 'remedies' && (
            <div className="w-full flex-1 space-y-4 text-xs">
              {pages.remedies.entries.map(entry => (
                <div key={entry.id} className="border-b border-[#A8A8A8]/20 pb-3 space-y-1">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-bold text-[#0F172A]">{entry.title}</h3>
                    <span className="font-bold text-orange-600">{entry.status}</span>
                  </div>
                  {entry.short && <p className="font-semibold text-[#334155]">{entry.short}</p>}
                  {entry.detail && entry.detail !== entry.short && <p className="text-[#4B5563]">{entry.detail}</p>}
                  {entry.note && <p className="text-[#717889]">Consultant note: {entry.note}</p>}
                </div>
              ))}
              {pages.remedies.generalNotes && (
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">General notes</h3>
                  <p className="text-[#4B5563] whitespace-pre-wrap">{pages.remedies.generalNotes}</p>
                </div>
              )}
            </div>
          )}

          {/* Page 5: Deep Residential Vastu (Items & Table) */}
          {currentPage.id === 'items' && (
            <div className="space-y-5 flex-1">
              <PlanStageOverlay
                geometry={geometry}
                methodology={methodology}
                reportModel={reportModel}
                pageType="items"
                imageSrc={planImageSrc}
                imageWidth={imageWidth}
                imageHeight={imageHeight}
                containerHeight={300}
              />

              {/* Items Evaluation & Remediation Table */}
              <div className="overflow-x-auto border border-[#A8A8A8]/30 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF7F2] border-b border-[#A8A8A8]/30 text-[11px] font-bold text-[#0F172A]">
                    <tr>
                      <th className="py-2.5 px-3 w-28">Item</th>
                      <th className="py-2.5 px-3 w-24">Zone / Pada</th>
                      <th className="py-2.5 px-3 w-28">Result</th>
                      <th className="py-2.5 px-3">Remedy & Diagnostic Block</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#A8A8A8]/20 bg-white">
                    {pages.itemPlacement.items.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-4 px-3 text-[#717889]">No items were marked on this plan.</td>
                      </tr>
                    )}
                    {pages.itemPlacement.items.map(item => (
                      <tr key={item.itemId} className="hover:bg-[#FFFBF5]">
                        <td className="py-3 px-3 align-top font-bold text-[#0F172A]">
                          <div className="flex items-center gap-1.5">
                            <span className="w-5 h-5 rounded-full bg-orange-600 text-white flex items-center justify-center text-[10px]">
                              {item.badge}
                            </span>
                            <span>{item.label}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top font-semibold text-[#717889]">
                          {item.zoneOrPadaCodes.join(', ') || '—'}
                        </td>
                        <td className="py-3 px-3 align-top">
                          <div className="space-y-1">
                            {item.resultsPerZone.map((r, rIdx) => (
                              <div
                                key={rIdx}
                                className={`text-[11px] font-bold ${
                                  r.grade === 'best' || r.grade === 'good'
                                    ? 'text-[#16A34A]'
                                    : 'text-[#DC2626]'
                                }`}
                              >
                                {r.targetCode}: {r.gradeLabel}
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top space-y-2">
                          {/* Zone Analysis */}
                          <div>
                            <span className="font-bold text-[#0F172A]">🔍 Zone Analysis: </span>
                            <span className="text-[#4B5563]">{item.zoneAnalysisText}</span>
                          </div>

                          {/* Color Analysis */}
                          {item.colorAnalysis.length > 0 && (
                            <div>
                              <span className="font-bold text-[#0F172A]">🎨 Color Analysis: </span>
                              <div className="text-[11px] text-[#4B5563] space-y-0.5 mt-0.5">
                                {item.colorAnalysis.map((ca, cIdx) => (
                                  <div key={cIdx}>
                                    <span className="font-semibold">{ca.surfaceLabel}: </span>
                                    <span>{ca.analysisText}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Shift advice */}
                          {item.shiftAdviceText && (
                            <div className="bg-[#FEF3C7] border border-[#F59E0B]/30 rounded p-1.5 text-[11px] text-[#92400E]">
                              <span className="font-bold">⚠️ Shift Advice: </span>
                              <span>{item.shiftAdviceText}</span>
                            </div>
                          )}

                          {/* Vastu Remedy */}
                          <div>
                            <span className="font-bold text-[#0F172A]">🛠️ Vastu Remedy: </span>
                            <span className="text-[#1E293B] font-medium">{item.vastuRemedyText}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Page 6: Marma Report */}
          {currentPage.id === 'marma' && (
            <div className="space-y-5 flex-1">
              <PlanStageOverlay
                geometry={geometry}
                methodology={methodology}
                reportModel={reportModel}
                pageType="marma"
                imageSrc={planImageSrc}
                imageWidth={imageWidth}
                imageHeight={imageHeight}
                containerHeight={320}
              />

              {/* 33 Marma Points Identification Table */}
              <div className="border border-[#A8A8A8]/30 rounded-xl overflow-hidden">
                <div className="bg-[#FAF7F2] px-3 py-2 border-b border-[#A8A8A8]/30 font-bold text-xs text-[#0F172A]">
                  Marma Points Identification Table
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#A8A8A8]/20 text-xs bg-white max-h-72 overflow-y-auto">
                  {[0, 11, 22].map(colStart => (
                    <div key={colStart} className="divide-y divide-[#A8A8A8]/15">
                      {pages.marma.points.slice(colStart, colStart + 11).map(mp => (
                        <div key={mp.pointId} className="flex items-center justify-between p-2">
                          <span className="w-7 h-5 rounded bg-[#16A34A] text-white flex items-center justify-center font-bold text-[10px]">
                            {mp.pointId}
                          </span>
                          <span className="flex-1 px-2 font-medium text-[#0F172A]">
                            {mp.bodyPart}
                          </span>
                          <span className="font-bold text-[#717889]">{mp.zones}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Page 7: 4-Devta */}
          {currentPage.id === 'devta4' && (
            <div className="space-y-5 flex-1">
              <PlanStageOverlay
                geometry={geometry}
                methodology={methodology}
                reportModel={reportModel}
                pageType="devta4"
                imageSrc={planImageSrc}
                imageWidth={imageWidth}
                imageHeight={imageHeight}
                containerHeight={320}
              />
              <V2BarChartSvg chart={pages.devta4.chart} />
            </div>
          )}

          {/* Page 8: 8-Devta */}
          {currentPage.id === 'devta8' && (
            <div className="space-y-5 flex-1">
              <PlanStageOverlay
                geometry={geometry}
                methodology={methodology}
                reportModel={reportModel}
                pageType="devta8"
                imageSrc={planImageSrc}
                imageWidth={imageWidth}
                imageHeight={imageHeight}
                containerHeight={320}
              />
              <V2BarChartSvg chart={pages.devta8.chart} />
            </div>
          )}

          {/* Page 9: 32-Devta */}
          {currentPage.id === 'devta32' && (
            <div className="space-y-5 flex-1">
              <PlanStageOverlay
                geometry={geometry}
                methodology={methodology}
                reportModel={reportModel}
                pageType="devta32"
                imageSrc={planImageSrc}
                imageWidth={imageWidth}
                imageHeight={imageHeight}
                containerHeight={300}
              />
              <V2BarChartSvg chart={pages.devta32.chart} />
            </div>
          )}

          {/* Page 10: All Devtas Composite */}
          {currentPage.id === 'allDevtas' && (
            <div className="space-y-4 flex-1">
              <p className="text-xs text-[#717889]">
                Harmonized composite overlay featuring the core Brahmasthan, 4 inner Devtas, 8 mid
                Devtas, and 32 outer Devtas.
              </p>
              <PlanStageOverlay
                geometry={geometry}
                methodology={methodology}
                reportModel={reportModel}
                pageType="allDevtas"
                imageSrc={planImageSrc}
                imageWidth={imageWidth}
                imageHeight={imageHeight}
                containerHeight={440}
              />
            </div>
          )}

          {/* Standard Page Footer (Customer name, north arrow bearing, consultant name) */}
          <div className="border-t border-[#A8A8A8]/20 pt-3 flex items-center justify-between text-xs text-[#717889]">
            <span className="font-medium">Client: {metadata.customerName}</span>
            <div className="flex items-center gap-1 font-bold text-[#0F172A]">
              <span className="text-[#2563EB]">↑</span>
              <span>{metadata.resolvedBearing.toFixed(1)}°</span>
            </div>
            <span className="font-medium">Consultant: {metadata.consultantName}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
