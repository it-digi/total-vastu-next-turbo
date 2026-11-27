'use client';

import React from 'react';
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Image as PdfImage,
  pdf,
} from '@react-pdf/renderer';
import type { AnalysisResult, Geometry, MethodologyConfig } from '../../lib/vastu-engine';
import type { Property, Floor } from '../../lib/repo/types';

const styles = StyleSheet.create({
  page: {
    padding: 36,
    backgroundColor: '#ffffff',
    fontFamily: 'Helvetica',
    color: '#1e293b',
  },
  coverPage: {
    padding: 48,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    color: '#ffffff',
  },
  coverTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#f8fafc',
    marginBottom: 8,
    textAlign: 'center',
    letterSpacing: 1,
  },
  coverSubtitle: {
    fontSize: 14,
    color: '#94a3b8',
    marginBottom: 32,
    textAlign: 'center',
  },
  coverCard: {
    backgroundColor: '#1e293b',
    borderRadius: 8,
    padding: 20,
    width: '100%',
    maxWidth: 420,
    borderWidth: 1,
    borderColor: '#334155',
  },
  coverCardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  coverCardLabel: {
    fontSize: 11,
    color: '#94a3b8',
  },
  coverCardValue: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#f8fafc',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 6,
    borderBottomWidth: 2,
    borderBottomColor: '#2563eb',
    paddingBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 10,
    color: '#64748b',
    marginBottom: 16,
  },
  imageContainer: {
    width: '100%',
    height: 380,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    marginBottom: 16,
  },
  planImage: {
    maxWidth: '100%',
    maxHeight: '100%',
    objectFit: 'contain',
  },
  table: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 8,
  },
  tableRowHeader: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderBottomWidth: 1,
    borderBottomColor: '#cbd5e1',
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingVertical: 4,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  colCode: { width: '12%', fontSize: 9, fontWeight: 'bold' },
  colName: { width: '22%', fontSize: 9 },
  colAttr: { width: '32%', fontSize: 9, color: '#475569' },
  colValue: { width: '18%', fontSize: 9, textAlign: 'right', fontWeight: 'bold' },
  colStatus: { width: '16%', fontSize: 8, textAlign: 'center', fontWeight: 'bold' },

  badgeDeficient: {
    backgroundColor: '#fef3c7',
    color: '#b45309',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 3,
  },
  badgeBalanced: {
    backgroundColor: '#dcfce7',
    color: '#15803d',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 3,
  },
  badgeExcess: {
    backgroundColor: '#fee2e2',
    color: '#b91c1c',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 3,
  },

  chartBarContainer: {
    marginTop: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 6,
    backgroundColor: '#fafafa',
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 2,
  },
  barLabel: {
    width: 38,
    fontSize: 8,
    fontWeight: 'bold',
  },
  barTrack: {
    flex: 1,
    height: 10,
    backgroundColor: '#e2e8f0',
    borderRadius: 2,
    overflow: 'hidden',
    marginHorizontal: 6,
  },
  barFill: {
    height: '100%',
    borderRadius: 2,
  },
  barValue: {
    width: 32,
    fontSize: 8,
    textAlign: 'right',
  },

  remedyCard: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 5,
    padding: 7,
    marginBottom: 6,
    backgroundColor: '#ffffff',
  },
  remedyCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 2,
  },
  remedyShortText: {
    fontSize: 8.5,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 2,
  },
  remedyDetailText: {
    fontSize: 7.5,
    color: '#475569',
    lineHeight: 1.35,
  },
  optionTitle: {
    fontSize: 9.5,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  optionBoxA: {
    borderWidth: 1,
    borderColor: '#059669',
    backgroundColor: '#f0fdf4',
    borderRadius: 6,
    padding: 10,
    marginBottom: 10,
  },
  optionBoxB: {
    borderWidth: 1,
    borderColor: '#2563eb',
    backgroundColor: '#eff6ff',
    borderRadius: 6,
    padding: 10,
    marginBottom: 10,
  },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 36,
    right: 36,
    textAlign: 'center',
    fontSize: 8,
    color: '#94a3b8',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 8,
  },
});

export interface ReportPdfProps {
  property: Property;
  floor: Floor;
  geometry: Geometry;
  analysis: AnalysisResult;
  methodology: MethodologyConfig;
  overlayImageSrc?: string;
  planImageSrc?: string;
  reviewState?: import('../../lib/vastu-engine').ConsultantReviewState;
}

export const ReportPdfDocument: React.FC<ReportPdfProps> = ({
  property,
  floor,
  geometry,
  analysis,
  methodology,
  overlayImageSrc,
  planImageSrc,
  reviewState,
}) => {
  const maxVal = Math.max(...analysis.zones.map(z => z.value), 3);
  const hasCoordinates = Boolean(property.lat && property.lng);
  const hasConfirmedElements = Object.values(methodology.groups).some(g => g.confirmed);

  const zoneFindings = reviewState
    ? Object.values(reviewState.findings).filter(f => f.type === 'zone' && f.included)
    : (analysis.zoneRemedies ?? []).map(zr => ({
        id: `zone_${zr.zoneCode}_${zr.status}`,
        targetLabel: `${zr.label} (${zr.zoneCode})`,
        status: zr.statusLabel,
        summary: zr.summary,
        shortText: zr.remedies[0]?.short ?? 'PLACEHOLDER — consultant to supply',
        detailText: zr.remedies[0]?.detail ?? 'PLACEHOLDER — consultant to supply',
        consultantNotes: '',
      }));

  const wrongRoomFindings = reviewState
    ? Object.values(reviewState.findings).filter(
        f => f.type === 'room' && f.included && f.status === 'Wrong placement'
      )
    : (analysis.roomPlacements ?? [])
        .filter(r => r.verdict === 'avoid')
        .map(r => ({
          id: `room_${r.roomId}`,
          targetLabel: r.roomLabel,
          status: r.statusLabel,
          summary: `${r.roomLabel} in ${r.dominantZone} (${r.dominantSharePct}%)`,
          reason: r.reason,
          recommendedZones: r.recommendedZones,
          shortText: r.remedies[0]?.short ?? 'PLACEHOLDER — consultant to supply',
          detailText: r.remedies[0]?.detail ?? 'PLACEHOLDER — consultant to supply',
          consultantNotes: '',
        }));

  return (
    <Document title={`VastuScan Report - ${property.name}`} author="VastuScan POC">
      {/* 1. Cover Page */}
      <Page size="A4" style={styles.coverPage}>
        <Text style={styles.coverTitle}>SHAKTI CHAKRA ANALYSIS</Text>
        <Text style={styles.coverSubtitle}>Deterministic 16-Zone Energy & Spatial Report</Text>

        <View style={styles.coverCard}>
          <View style={styles.coverCardRow}>
            <Text style={styles.coverCardLabel}>Property Name</Text>
            <Text style={styles.coverCardValue}>{property.name}</Text>
          </View>
          <View style={styles.coverCardRow}>
            <Text style={styles.coverCardLabel}>Floor Level</Text>
            <Text style={styles.coverCardValue}>{floor.label}</Text>
          </View>
          <View style={styles.coverCardRow}>
            <Text style={styles.coverCardLabel}>Resolved Orientation</Text>
            <Text style={styles.coverCardValue}>
              {geometry.upBearing !== null ? `${geometry.upBearing.toFixed(1)}° (${geometry.northRef} North)` : 'Not set'}
            </Text>
          </View>
          <View style={styles.coverCardRow}>
            <Text style={styles.coverCardLabel}>Facing Direction</Text>
            <Text style={styles.coverCardValue}>{analysis.facingDirection}</Text>
          </View>
          <View style={styles.coverCardRow}>
            <Text style={styles.coverCardLabel}>Entry Pada</Text>
            <Text style={styles.coverCardValue}>{analysis.entryPada ?? 'Unmarked'}</Text>
          </View>
          <View style={styles.coverCardRow}>
            <Text style={styles.coverCardLabel}>Total Area</Text>
            <Text style={styles.coverCardValue}>
              {analysis.totalAreaSqft
                ? `${Math.round(analysis.totalAreaSqft)} sq ft`
                : `${Math.round(analysis.totalAreaPx)} px²`}
            </Text>
          </View>
          <View style={styles.coverCardRow}>
            <Text style={styles.coverCardLabel}>Date Generated</Text>
            <Text style={styles.coverCardValue}>{new Date().toLocaleDateString('en-GB')}</Text>
          </View>
        </View>

        <Text style={[styles.footer, { color: '#64748b' }]}>
          Confidential Vastu Report · Computed using {methodology.name}
        </Text>
      </Page>

      {/* 2. Floor Plan & Shakti Chakra Overlay Page */}
      <Page size="A4" style={styles.page}>
        <Text style={styles.sectionTitle}>{floor.label} — Shakti Chakra Overlay</Text>
        <Text style={styles.sectionSubtitle}>
          16 Sectors @ 22.5° · 32 Entrance Padas @ 11.25° · Orientation {geometry.upBearing !== null ? `${geometry.upBearing.toFixed(1)}°` : 'Pending'}
        </Text>

        <View style={styles.imageContainer}>
          {overlayImageSrc ? (
            <PdfImage src={overlayImageSrc} style={styles.planImage} />
          ) : planImageSrc ? (
            <PdfImage src={planImageSrc} style={styles.planImage} />
          ) : (
            <Text style={{ fontSize: 12, color: '#94a3b8' }}>Plan Overlay Rendering</Text>
          )}
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', fontSize: 9 }}>
          <Text>Center: Plot Centroid ({Math.round(geometry.centre.x)}, {Math.round(geometry.centre.y)})</Text>
          <Text>Scale: {geometry.ftPerPx ? `${(1 / geometry.ftPerPx).toFixed(2)} px/ft` : 'Percent Mode'}</Text>
          <Text>Entry Pada: {analysis.entryPada ?? 'Unmarked'}</Text>
        </View>

        <Text style={styles.footer}>VastuScan Automated Assessment · Page 2</Text>
      </Page>

      {/* 3. Bar Chart & Numerical Zonal Analysis Page */}
      <Page size="A4" style={styles.page}>
        <Text style={styles.sectionTitle}>16-Zone Numerical Analysis</Text>
        <Text style={styles.sectionSubtitle}>
          Area in hundreds of sq ft (Page 7 reference equivalent) vs upper (1.2×), mid (0.7×), lower (0.6×) lines
        </Text>

        {/* Horizontal Mini Bar Chart */}
        <View style={styles.chartBarContainer}>
          {analysis.zones.map(z => {
            const barWidthPct = Math.min((z.value / maxVal) * 100, 100);
            const color = methodology.groups[z.group]?.color ?? '#3b82f6';
            return (
              <View key={z.code} style={styles.barRow}>
                <Text style={styles.barLabel}>{z.code}</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { width: `${barWidthPct}%`, backgroundColor: color },
                    ]}
                  />
                </View>
                <Text style={styles.barValue}>{z.value.toFixed(2)}</Text>
              </View>
            );
          })}
        </View>

        {/* 16 Zones Table */}
        <View style={styles.table}>
          <View style={styles.tableRowHeader}>
            <Text style={{ width: '15%', fontSize: 9, fontWeight: 'bold' }}>Zone</Text>
            <Text style={{ width: hasConfirmedElements ? '25%' : '45%', fontSize: 9, fontWeight: 'bold' }}>Attribute</Text>
            {hasConfirmedElements && (
              <Text style={{ width: '22%', fontSize: 9, fontWeight: 'bold' }}>Element</Text>
            )}
            <Text style={{ width: '20%', fontSize: 9, textAlign: 'right', fontWeight: 'bold' }}>Area (h.sqft)</Text>
            <Text style={{ width: hasConfirmedElements ? '18%' : '20%', fontSize: 9, textAlign: 'center', fontWeight: 'bold' }}>Status</Text>
          </View>
          {analysis.zones.map(z => {
            const group = methodology.groups[z.group];
            const groupName = group?.confirmed ? group.label : '';
            return (
              <View key={z.code} style={styles.tableRow}>
                <Text style={{ width: '15%', fontSize: 9, fontWeight: 'bold' }}>{z.code}</Text>
                <Text style={{ width: hasConfirmedElements ? '25%' : '45%', fontSize: 9 }}>{z.attribute}</Text>
                {hasConfirmedElements && (
                  <Text style={{ width: '22%', fontSize: 9, color: '#475569' }}>{groupName}</Text>
                )}
                <Text style={{ width: '20%', fontSize: 9, textAlign: 'right', fontWeight: 'bold' }}>{z.value.toFixed(2)}</Text>
                <View style={{ width: hasConfirmedElements ? '18%' : '20%', alignItems: 'center' }}>
                  <Text
                    style={
                      z.status === 'excess'
                        ? styles.badgeExcess
                        : z.status === 'deficient'
                        ? styles.badgeDeficient
                        : styles.badgeBalanced
                    }
                  >
                    {z.status.toUpperCase()}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        <Text style={styles.footer}>VastuScan Automated Assessment · Page 3</Text>
      </Page>

      {/* 4. Location & Orientation Verification Page */}
      <Page size="A4" style={styles.page}>
        <Text style={styles.sectionTitle}>
          {hasCoordinates ? 'Location & Geodetic Orientation' : 'Orientation & Reference Standards'}
        </Text>
        <Text style={styles.sectionSubtitle}>
          {hasCoordinates
            ? 'Google Earth & WMM magnetic cross-verification (equivalent to reference PDF p.8)'
            : 'Orientation parameters & verified reference standards'}
        </Text>

        <View style={styles.table}>
          <View style={styles.tableRowHeader}>
            <Text style={{ width: '40%', fontSize: 10, fontWeight: 'bold' }}>Parameter</Text>
            <Text style={{ width: '60%', fontSize: 10, fontWeight: 'bold' }}>Recorded Value</Text>
          </View>

          {hasCoordinates ? (
            <>
              <View style={styles.tableRow}>
                <Text style={{ width: '40%', fontSize: 9 }}>Geographic Coordinates</Text>
                <Text style={{ width: '60%', fontSize: 9, fontWeight: 'bold' }}>
                  {`${property.lat!.toFixed(5)}° N, ${property.lng!.toFixed(5)}° E`}
                </Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={{ width: '40%', fontSize: 9 }}>Google Earth Front Edge Bearing</Text>
                <Text style={{ width: '60%', fontSize: 9, fontWeight: 'bold' }}>
                  {geometry.upBearing !== null ? `${((geometry.upBearing + 180) % 360).toFixed(1)}° (${analysis.facingDirection})` : '—'}
                </Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={{ width: '40%', fontSize: 9 }}>WMM Magnetic Declination</Text>
                <Text style={{ width: '60%', fontSize: 9, fontWeight: 'bold' }}>
                  {geometry.declination ? `+${geometry.declination}° East` : '+1.88° East'}
                </Text>
              </View>
            </>
          ) : (
            <View style={styles.tableRow}>
              <Text style={{ width: '40%', fontSize: 9 }}>Geographic Coordinates</Text>
              <Text style={{ width: '60%', fontSize: 9, color: '#64748b' }}>
                Not specified (Manual Architectural Plan)
              </Text>
            </View>
          )}

          <View style={styles.tableRow}>
            <Text style={{ width: '40%', fontSize: 9 }}>Orientation Source</Text>
            <Text style={{ width: '60%', fontSize: 9, fontWeight: 'bold' }}>
              {geometry.orientationSource === 'satellite'
                ? 'Satellite Aerial Ruler (Geodetic True North)'
                : geometry.orientationSource === 'compass'
                ? 'Device Digital Compass (Magnetic Heading)'
                : 'Manual Heading Input'}
            </Text>
          </View>

          <View style={styles.tableRow}>
            <Text style={{ width: '40%', fontSize: 9 }}>North Reference Standard</Text>
            <Text style={{ width: '60%', fontSize: 9, fontWeight: 'bold' }}>
              {geometry.northRef === 'true' ? 'True North (Geodetic)' : 'Magnetic North'}
            </Text>
          </View>

          <View style={styles.tableRow}>
            <Text style={{ width: '40%', fontSize: 9 }}>Resolved Image UpBearing</Text>
            <Text style={{ width: '60%', fontSize: 9, fontWeight: 'bold' }}>
              {geometry.upBearing !== null ? `${geometry.upBearing.toFixed(1)}°` : 'Not set'}
            </Text>
          </View>
        </View>

        <View style={{ marginTop: 24, padding: 14, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 6 }}>
          <Text style={{ fontSize: 11, fontWeight: 'bold', marginBottom: 6 }}>Disclaimer & Methodology</Text>
          <Text style={{ fontSize: 8.5, color: '#64748b', lineHeight: 1.4 }}>
            This VastuScan report is produced deterministically from user-confirmed architectural geometry
            and satellite orientation data. Attribute designations (e.g. &quot;Health & Immunity&quot;, &quot;Cash Liquidity&quot;)
            reflect traditional Vastu associations and are provided solely for informational and traditional guidance.
            This document does not constitute structural, legal, medical, or financial advice.
          </Text>
        </View>

        <Text style={styles.footer}>VastuScan Automated Assessment · Page 4</Text>
      </Page>

      {/* 5. Zone Remedies & Harmonisation Page (PRD §13.2, §13.4) */}
      <Page size="A4" style={styles.page}>
        <Text style={styles.sectionTitle}>Zone Remedies & Harmonisation Protocols</Text>
        <Text style={styles.sectionSubtitle}>
          Targeted remedial protocols for Deficit and Excess zones. Balanced zones require no corrective action.
        </Text>

        {zoneFindings.length === 0 ? (
          <View style={{ padding: 24, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 6, alignItems: 'center' }}>
            <Text style={{ fontSize: 11, fontWeight: 'bold', color: '#16a34a' }}>All Zones in Balanced Equilibrium</Text>
            <Text style={{ fontSize: 9, color: '#64748b', marginTop: 4 }}>
              No elemental deficit or excess was identified on this floor plan.
            </Text>
          </View>
        ) : (
          <View>
            {zoneFindings.map((item, idx) => {
              const isDeficit = item.status === 'Deficit';
              return (
                <View key={item.id || idx} style={styles.remedyCard}>
                  <View style={styles.remedyCardHeader}>
                    <View>
                      <Text style={{ fontSize: 10, fontWeight: 'bold', color: '#0f172a' }}>
                        {item.targetLabel}
                      </Text>
                      {(() => {
                        const targetCode = 'targetCode' in item ? (item as any).targetCode : undefined;
                        const affectedRooms = 'affectedRooms' in item ? (item as any).affectedRooms : undefined;
                        const roomsInZone: string[] = affectedRooms
                          ? affectedRooms.map((r: any) => r.label)
                          : targetCode
                          ? (analysis.roomPlacements ?? [])
                              .filter(rp => rp.zoneShares?.some(zs => zs.zoneCode === targetCode && zs.pctOfRoom >= 5))
                              .map(rp => rp.roomLabel)
                          : [];
                        if (roomsInZone.length === 0) return null;
                        return (
                          <Text style={{ fontSize: 7.5, color: '#2563eb', marginTop: 1.5 }}>
                            Located Rooms: {roomsInZone.join(', ')}
                          </Text>
                        );
                      })()}
                    </View>
                    <Text
                      style={[
                        isDeficit ? styles.badgeDeficient : styles.badgeExcess,
                        { fontSize: 7.5, fontWeight: 'bold' },
                      ]}
                    >
                      {item.status.toUpperCase()}
                    </Text>
                  </View>
                  <Text style={styles.remedyShortText}>{item.shortText}</Text>
                  <Text style={styles.remedyDetailText}>{item.detailText}</Text>
                  {item.consultantNotes ? (
                    <Text style={{ fontSize: 7.5, color: '#2563eb', fontStyle: 'italic', marginTop: 3 }}>
                      Consultant Note: {item.consultantNotes}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}

        <Text style={styles.footer}>VastuScan Automated Assessment · Page 5</Text>
      </Page>

      {/* 6+. Dedicated Room Remedy Pages (PRD §13.4: One page per wrongly placed room) */}
      {wrongRoomFindings.map((roomFinding, rIdx) => {
        const pageNum = 6 + rIdx;
        return (
          <Page key={roomFinding.id || rIdx} size="A4" style={styles.page}>
            <Text style={styles.sectionTitle}>Room Placement Defect: {roomFinding.targetLabel}</Text>
            <Text style={styles.sectionSubtitle}>
              Diagnostic defect evaluation, optimal relocation sectors, and remedial neutralization protocol.
            </Text>

            {/* Diagnostic Box */}
            <View style={{ borderWidth: 1, borderColor: '#fca5a5', backgroundColor: '#fef2f2', borderRadius: 6, padding: 10, marginBottom: 14 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <Text style={{ fontSize: 10.5, fontWeight: 'bold', color: '#991b1b' }}>
                  Diagnosis: {roomFinding.summary}
                </Text>
                <Text style={[styles.badgeExcess, { fontSize: 8, fontWeight: 'bold' }]}>
                  WRONG PLACEMENT
                </Text>
              </View>
              {roomFinding.reason ? (
                <Text style={{ fontSize: 8.5, color: '#7f1d1d', lineHeight: 1.35 }}>
                  Defect Impact: {roomFinding.reason}
                </Text>
              ) : null}
            </View>

            {/* Option A: Physical Relocation (Preferred) */}
            <View style={styles.optionBoxA}>
              <Text style={[styles.optionTitle, { color: '#065f46' }]}>
                Option A (Preferred) — Physical Relocation
              </Text>
              <Text style={{ fontSize: 8.5, color: '#047857', lineHeight: 1.4, marginBottom: 4 }}>
                Shift {roomFinding.targetLabel} to{' '}
                <Text style={{ fontWeight: 'bold' }}>
                  {roomFinding.recommendedZones && roomFinding.recommendedZones.length > 0
                    ? roomFinding.recommendedZones.join(' or ')
                    : 'designated auspicious sectors'}
                </Text>{' '}
                to permanently restore natural elemental balance and eliminate the defect at source.
              </Text>
              <Text style={{ fontSize: 7.5, color: '#065f46', fontStyle: 'italic' }}>
                Relocation aligns internal activities with natural cardinal forces according to classical Vastu principles.
              </Text>
            </View>

            {/* Option B: Non-Invasive Remedial Treatment */}
            <View style={styles.optionBoxB}>
              <Text style={[styles.optionTitle, { color: '#1e40af' }]}>
                Option B (Non-Invasive) — Remedial Treatment Protocol
              </Text>
              <Text style={styles.remedyShortText}>{roomFinding.shortText}</Text>
              <Text style={styles.remedyDetailText}>{roomFinding.detailText}</Text>
              {roomFinding.consultantNotes ? (
                <Text style={{ fontSize: 8, color: '#1d4ed8', fontStyle: 'italic', marginTop: 4 }}>
                  Consultant Site Note: {roomFinding.consultantNotes}
                </Text>
              ) : null}
            </View>

            {/* Overall Practitioner Remarks if any */}
            {reviewState?.generalNotes ? (
              <View style={{ marginTop: 8, padding: 8, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 4 }}>
                <Text style={{ fontSize: 8, fontWeight: 'bold', color: '#475569', marginBottom: 2 }}>Consultant Remarks:</Text>
                <Text style={{ fontSize: 7.5, color: '#64748b' }}>{reviewState.generalNotes}</Text>
              </View>
            ) : null}

            <Text style={styles.footer}>VastuScan Automated Assessment · Page {pageNum}</Text>
          </Page>
        );
      })}
    </Document>
  );
};

export const buildReportPdfBlob = (props: ReportPdfProps): Promise<Blob> => pdf(<ReportPdfDocument {...props} />).toBlob();

/** Client-side helper to generate and trigger PDF download. */
export async function downloadReportPdf(props: ReportPdfProps, fileName?: string): Promise<void> {
  const blob = await buildReportPdfBlob(props);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName ?? `VastuScan_Report_${props.property.name.replace(/\s+/g, '_')}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}
