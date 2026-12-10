'use client';

import React from 'react';
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Image as PdfImage,
  Svg,
  G,
  Polygon,
  Line,
  Circle,
} from '@react-pdf/renderer';
import type { ReportModelV2, ItemEvaluationResult } from '../../lib/vastu-engine/report-v2.types';
import { PdfBarChart } from './PdfBarChart';

const styles = StyleSheet.create({
  page: {
    paddingTop: 24,
    paddingBottom: 34,
    paddingHorizontal: 28,
    backgroundColor: '#FFFFFF',
    fontFamily: 'Helvetica',
    color: '#0F172A',
    fontSize: 8.5,
  },
  coverPage: {
    padding: 24,
    backgroundColor: '#FFFFFF',
    fontFamily: 'Helvetica',
    position: 'relative',
    height: '100%',
  },
  coverOuterBorder: {
    position: 'absolute',
    top: 20,
    bottom: 20,
    left: 20,
    right: 20,
    borderWidth: 2,
    borderColor: '#451A03',
  },
  coverInnerBorder: {
    position: 'absolute',
    top: 25,
    bottom: 25,
    left: 25,
    right: 25,
    borderWidth: 0.8,
    borderColor: '#EA580C',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 45,
    paddingHorizontal: 30,
  },
  coverTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#451A03',
    textAlign: 'center',
    marginBottom: 10,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  coverSubtitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#0F172A',
    textAlign: 'center',
  },
  coverSeparator: {
    width: 120,
    height: 1,
    backgroundColor: '#EA580C',
    marginBottom: 10,
  },
  coverPreparedBy: {
    fontSize: 8,
    color: '#64748B',
    marginBottom: 4,
  },
  coverConsultantName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#451A03',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  coverConsultantTitle: {
    fontSize: 7.5,
    color: '#EA580C',
    fontWeight: 'bold',
    letterSpacing: 1,
    marginTop: 2,
    textTransform: 'uppercase',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 5,
    marginBottom: 8,
  },
  headerPageNum: {
    fontSize: 8,
    color: '#64748B',
    width: '25%',
  },
  headerTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#0F172A',
    textAlign: 'center',
    width: '50%',
  },
  headerDate: {
    fontSize: 8,
    color: '#64748B',
    textAlign: 'right',
    width: '25%',
  },
  footer: {
    position: 'absolute',
    bottom: 14,
    left: 28,
    right: 28,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 5,
  },
  footerText: {
    fontSize: 7.5,
    color: '#64748B',
  },
  planContainer: {
    width: '100%',
    height: 270,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    overflow: 'hidden',
  },
  planImage: {
    maxWidth: '100%',
    maxHeight: '100%',
    objectFit: 'contain',
  },
  chartImageContainer: {
    width: '100%',
    minHeight: 195,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  table: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 4,
    marginTop: 4,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
    paddingVertical: 5,
    paddingHorizontal: 6,
    fontWeight: 'bold',
    fontSize: 8,
    color: '#334155',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingVertical: 6,
    paddingHorizontal: 6,
    fontSize: 7.5,
  },
  marmaColHeader: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
    paddingVertical: 3,
    paddingHorizontal: 4,
    fontSize: 7,
    fontWeight: 'bold',
    color: '#334155',
  },
  marmaColRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: '#F1F5F9',
    paddingVertical: 3,
    paddingHorizontal: 4,
    fontSize: 6.8,
  },
});

export interface ReportPdfDocumentV2Props {
  reportModel: ReportModelV2;
  planImageSrc?: string;
  overlayImageSrc?: string;
  overlays?: {
    brahmBindu?: string;
    shaktiChakra?: string;
    zones16?: string;
    zones16Chart?: string;
    items?: string;
    marma?: string;
    devta4?: string;
    devta4Chart?: string;
    devta8?: string;
    devta8Chart?: string;
    devta32?: string;
    devta32Chart?: string;
    allDevtas?: string;
  };
}

export const ReportPdfDocumentV2: React.FC<ReportPdfDocumentV2Props> = ({
  reportModel,
  planImageSrc,
  overlayImageSrc,
  overlays,
}) => {
  const { metadata, pages } = reportModel;

  // Render Footer for standard content pages
  const renderFooter = () => (
    <View style={styles.footer} fixed>
      <Text style={styles.footerText}>Client Name: {metadata.customerName}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Svg width={10} height={11}>
          <Line x1={5} y1={11} x2={5} y2={2} stroke="#2563EB" strokeWidth={1.5} />
          <Polygon points="5,0 2,4.5 8,4.5" fill="#2563EB" />
        </Svg>
        <Text style={styles.footerText}>{metadata.resolvedBearing.toFixed(0)}°</Text>
      </View>
      <Text style={styles.footerText}>Consultant Name: {metadata.consultantName}</Text>
    </View>
  );

  // Render Header for standard content pages
  const renderHeader = (title: string) => (
    <View style={styles.header}>
      <Text
        style={styles.headerPageNum}
        render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
      />
      <Text style={styles.headerTitle}>{title}</Text>
      <Text style={styles.headerDate}>{metadata.generationDate}</Text>
    </View>
  );

  // Helper to render an item row in the Deep Residential Vastu table
  const renderItemRow = (item: ItemEvaluationResult) => (
    <View key={item.itemId} style={styles.tableRow}>
      {/* Col 1: Item */}
      <View style={{ width: '18%' }}>
        <Text style={{ fontWeight: 'bold', fontSize: 8, color: '#0F172A' }}>{item.label}</Text>
        <Text style={{ fontSize: 7, color: '#64748B', marginTop: 1 }}>Badge: {item.badge}</Text>
      </View>

      {/* Col 2: Zone/Pada */}
      <View style={{ width: '14%' }}>
        <Text style={{ fontSize: 7.5, fontWeight: 'bold', color: '#0F172A' }}>
          {item.zoneOrPadaCodes.join(', ')}
        </Text>
      </View>

      {/* Col 3: Result */}
      <View style={{ width: '18%' }}>
        {item.resultsPerZone.map((r, ri) => {
          const isGood = r.grade === 'best' || r.grade === 'good';
          return (
            <Text
              key={ri}
              style={{
                fontSize: 7,
                fontWeight: 'bold',
                color: isGood ? '#16A34A' : '#DC2626',
                marginBottom: 2,
              }}
            >
              {r.targetCode}: {r.gradeLabel}
            </Text>
          );
        })}
      </View>

      {/* Col 4: Remedy Block */}
      <View style={{ width: '50%' }}>
        {/* Zone Analysis */}
        {item.zoneAnalysisText && (
          <View style={{ marginBottom: 3 }}>
            <Text style={{ fontSize: 7, fontWeight: 'bold', color: '#1E293B' }}>Zone Analysis:</Text>
            <Text style={{ fontSize: 6.8, color: '#334155', lineHeight: 1.2 }}>
              {item.zoneAnalysisText}
            </Text>
          </View>
        )}

        {/* Color Analysis */}
        {item.colorAnalysis && item.colorAnalysis.length > 0 && (
          <View style={{ marginBottom: 3 }}>
            <Text style={{ fontSize: 7, fontWeight: 'bold', color: '#1E293B' }}>Color Analysis:</Text>
            {item.colorAnalysis.map((col, ci) => (
              <Text key={ci} style={{ fontSize: 6.6, color: '#475569', lineHeight: 1.15 }}>
                • {col.surfaceLabel}: {col.analysisText}
              </Text>
            ))}
          </View>
        )}

        {/* Shift Advice / Caution */}
        {item.shiftAdviceText && (
          <View style={{ marginBottom: 3 }}>
            <Text style={{ fontSize: 7, fontWeight: 'bold', color: '#B45309' }}>
              Caution / Shift Advice:
            </Text>
            <Text style={{ fontSize: 6.8, color: '#B45309', lineHeight: 1.2 }}>
              {item.shiftAdviceText}
            </Text>
          </View>
        )}

        {/* Vastu Remedy */}
        {item.vastuRemedyText && (
          <View>
            <Text style={{ fontSize: 7, fontWeight: 'bold', color: '#1E293B' }}>Vastu Remedy:</Text>
            <Text style={{ fontSize: 6.8, color: '#334155', lineHeight: 1.2 }}>
              {item.vastuRemedyText}
            </Text>
          </View>
        )}
      </View>
    </View>
  );

  const paginatedItems = pages.itemPlacement.paginatedPages || [];
  const firstPageItems = paginatedItems[0]?.items || [];
  const remainingPageItems = paginatedItems.slice(1).flatMap(p => p.items);

  // Marma points partitioned into 3 balanced columns of 9 rows
  const marmaCol1 = pages.marma.points.slice(0, 9);
  const marmaCol2 = pages.marma.points.slice(9, 18);
  const marmaCol3 = pages.marma.points.slice(18, 27);

  return (
    <Document title={`${metadata.propertyName} - Vastu Report v2`} author={metadata.consultantName}>
      {/* 1. Cover Page */}
      <Page size="A4" style={styles.coverPage}>
        <View style={styles.coverOuterBorder} />
        <View style={styles.coverInnerBorder}>
          {/* Subtle Decorative Mandala Graphic */}
          <Svg width={70} height={70} style={{ marginTop: 20 }}>
            <Circle cx={35} cy={35} r={32} stroke="#EA580C" strokeWidth={0.8} fill="none" opacity={0.4} />
            <Circle cx={35} cy={35} r={22} stroke="#EA580C" strokeWidth={0.6} fill="none" opacity={0.4} />
            <Line x1={35} y1={3} x2={35} y2={67} stroke="#EA580C" strokeWidth={0.6} opacity={0.4} />
            <Line x1={3} y1={35} x2={67} y2={35} stroke="#EA580C" strokeWidth={0.6} opacity={0.4} />
          </Svg>

          {/* Centered Title */}
          <View style={{ alignItems: 'center', marginTop: 100 }}>
            <Text style={styles.coverTitle}>{metadata.customerName}</Text>
            <Text style={styles.coverSubtitle}>{metadata.reportType}</Text>
          </View>

          {/* Bottom Consultant Signature */}
          <View style={{ alignItems: 'center', width: '100%', marginBottom: 15 }}>
            <View style={styles.coverSeparator} />
            <Text style={styles.coverPreparedBy}>Prepared By</Text>
            <Text style={styles.coverConsultantName}>{metadata.consultantName}</Text>
            <Text style={styles.coverConsultantTitle}>{metadata.consultantTitle}</Text>
          </View>

          {/* Compass Star at Bottom-Right */}
          <View style={{ position: 'absolute', bottom: 25, right: 25, alignItems: 'center' }}>
            <Text style={{ fontSize: 6, color: '#451A03', fontWeight: 'bold', marginBottom: 1 }}>N</Text>
            <Svg width={36} height={36}>
              <Circle cx={18} cy={18} r={14} stroke="#EA580C" strokeWidth={0.8} fill="none" />
              <Polygon points="18,4 21,18 18,15 15,18" fill="#451A03" />
              <Polygon points="18,32 21,18 18,21 15,18" fill="#EA580C" />
            </Svg>
          </View>
        </View>
      </Page>

      {/* 2. Brahm Bindu (CG) */}
      <Page size="A4" style={styles.page}>
        {renderHeader('Brahm Bindu (CG)')}
        <View style={[styles.planContainer, { height: 440 }]}>
          {overlays?.brahmBindu ? (
            <PdfImage src={overlays.brahmBindu} style={styles.planImage} />
          ) : planImageSrc ? (
            <PdfImage src={planImageSrc} style={styles.planImage} />
          ) : (
            <Text style={{ color: '#94A3B8' }}>Brahm Bindu Centroid Overlay</Text>
          )}
        </View>
        <View style={{ paddingHorizontal: 4, marginTop: 4 }}>
          <Text style={{ fontSize: 8, color: '#64748B' }}>
            Centroid Coordinates: ({metadata.brahmBindu.x.toFixed(1)}, {metadata.brahmBindu.y.toFixed(1)}) — Exact geometric centroid of the boundary polygon.
          </Text>
        </View>
        {renderFooter()}
      </Page>

      {/* 3. Shakti Chakra */}
      <Page size="A4" style={styles.page}>
        {renderHeader('Shakti Chakra')}
        <View style={[styles.planContainer, { height: 460 }]}>
          {overlays?.shaktiChakra ? (
            <PdfImage src={overlays.shaktiChakra} style={styles.planImage} />
          ) : overlayImageSrc ? (
            <PdfImage src={overlayImageSrc} style={styles.planImage} />
          ) : planImageSrc ? (
            <PdfImage src={planImageSrc} style={styles.planImage} />
          ) : (
            <Text style={{ color: '#94A3B8' }}>Shakti Chakra 16 Zones Overlay</Text>
          )}
        </View>
        {renderFooter()}
      </Page>

      {/* 4. 16 Zones Area Analysis */}
      <Page size="A4" style={styles.page}>
        {renderHeader('16 Zones Area Analysis')}
        <View style={[styles.planContainer, { height: 260 }]}>
          {overlays?.zones16 ? (
            <PdfImage src={overlays.zones16} style={styles.planImage} />
          ) : overlayImageSrc ? (
            <PdfImage src={overlayImageSrc} style={styles.planImage} />
          ) : planImageSrc ? (
            <PdfImage src={planImageSrc} style={styles.planImage} />
          ) : (
            <Text style={{ color: '#94A3B8' }}>16 Zones Wedges Overlay</Text>
          )}
        </View>

        {/* Bar Chart Container */}
        <View style={styles.chartImageContainer}>
          {overlays?.zones16Chart ? (
            <PdfImage src={overlays.zones16Chart} style={styles.planImage} />
          ) : (
            <PdfBarChart chart={pages.zonesAreaAnalysis16.chart} />
          )}
        </View>
        {renderFooter()}
      </Page>

      {/* 5. Deep Residential Vastu (Page 1: Plan + First 2 Items) */}
      <Page size="A4" style={styles.page}>
        {renderHeader('Deep Residential Vastu')}
        <View style={[styles.planContainer, { height: 230 }]}>
          {overlays?.items ? (
            <PdfImage src={overlays.items} style={styles.planImage} />
          ) : planImageSrc ? (
            <PdfImage src={planImageSrc} style={styles.planImage} />
          ) : (
            <Text style={{ color: '#94A3B8' }}>Item Markers Plan View</Text>
          )}
        </View>

        {/* Table Part 1 */}
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={{ width: '18%' }}>Item</Text>
            <Text style={{ width: '14%' }}>Zone/Pada</Text>
            <Text style={{ width: '18%' }}>Result</Text>
            <Text style={{ width: '50%' }}>Remedy</Text>
          </View>
          {firstPageItems.map(renderItemRow)}
          {firstPageItems.length === 0 && <Text style={{ padding: 8, color: '#64748B' }}>No items were marked on this plan.</Text>}
        </View>
        {renderFooter()}
      </Page>

      {/* 6. Deep Residential Vastu (Page 2: Continuation Table) */}
      {remainingPageItems.length > 0 && (
        <Page size="A4" style={styles.page}>
          {renderHeader('Deep Residential Vastu')}
          <View style={[styles.table, { marginTop: 8 }]}>
            <View style={styles.tableHeader}>
              <Text style={{ width: '18%' }}>Item</Text>
              <Text style={{ width: '14%' }}>Zone/Pada</Text>
              <Text style={{ width: '18%' }}>Result</Text>
              <Text style={{ width: '50%' }}>Remedy</Text>
            </View>
            {remainingPageItems.map(renderItemRow)}
          </View>
          {renderFooter()}
        </Page>
      )}

      {/* Remedies: flows onto as many pages as it needs */}
      {(pages.remedies.entries.length > 0 || pages.remedies.generalNotes !== '') && (
        <Page size="A4" style={styles.page}>
          <View fixed>{renderHeader('Remedies')}</View>
          {pages.remedies.entries.map(entry => (
            <View key={entry.id} style={{ marginBottom: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 }} minPresenceAhead={30}>
                <Text style={{ fontSize: 10, fontWeight: 'bold', color: '#0F172A' }}>{entry.title}</Text>
                <Text style={{ fontSize: 8, fontWeight: 'bold', color: '#EA580C' }}>{entry.status}</Text>
              </View>
              {entry.short !== '' && <Text style={{ fontWeight: 'bold', color: '#334155', marginBottom: 2 }}>{entry.short}</Text>}
              {entry.detail !== '' && entry.detail !== entry.short && <Text style={{ fontSize: 8.5, color: '#334155', lineHeight: 1.4 }}>{entry.detail}</Text>}
              {entry.note !== '' && <Text style={{ color: '#64748B', marginTop: 3 }}>Consultant note: {entry.note}</Text>}
            </View>
          ))}
          {pages.remedies.generalNotes !== '' && (
            <View>
              <Text style={{ fontSize: 10, fontWeight: 'bold', color: '#0F172A', marginBottom: 3 }}>General notes</Text>
              <Text style={{ fontSize: 8.5, color: '#334155', lineHeight: 1.4 }}>{pages.remedies.generalNotes}</Text>
            </View>
          )}
          {renderFooter()}
        </Page>
      )}

      {/* 7. Marma Report */}
      <Page size="A4" style={styles.page}>
        {renderHeader('Marma Report')}
        <View style={[styles.planContainer, { height: 250 }]}>
          {overlays?.marma ? (
            <PdfImage src={overlays.marma} style={styles.planImage} />
          ) : planImageSrc ? (
            <PdfImage src={planImageSrc} style={styles.planImage} />
          ) : (
            <Text style={{ color: '#94A3B8' }}>33 Marma Points Grid</Text>
          )}
        </View>

        {/* 3-Column Marma Points Identification Table */}
        <View style={{ marginTop: 2 }}>
          <Text style={{ fontSize: 9, fontWeight: 'bold', textAlign: 'center', marginBottom: 4, color: '#0F172A' }}>
            Marma Points Identification Table
          </Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {/* Col 1 */}
            <View style={[styles.table, { flex: 1, marginTop: 0 }]}>
              <View style={styles.marmaColHeader}>
                <Text style={{ width: '22%' }}>Point</Text>
                <Text style={{ width: '58%' }}>Body Part / Organ</Text>
                <Text style={{ width: '20%', textAlign: 'right' }}>Zone</Text>
              </View>
              {marmaCol1.map(mp => (
                <View key={mp.pointId} style={styles.marmaColRow}>
                  <Text style={{ width: '22%', fontWeight: 'bold' }}>{mp.pointId}</Text>
                  <Text style={{ width: '58%' }}>{mp.bodyPart}</Text>
                  <Text style={{ width: '20%', textAlign: 'right', fontWeight: 'bold' }}>{mp.zones}</Text>
                </View>
              ))}
            </View>

            {/* Col 2 */}
            <View style={[styles.table, { flex: 1, marginTop: 0 }]}>
              <View style={styles.marmaColHeader}>
                <Text style={{ width: '22%' }}>Point</Text>
                <Text style={{ width: '58%' }}>Body Part / Organ</Text>
                <Text style={{ width: '20%', textAlign: 'right' }}>Zone</Text>
              </View>
              {marmaCol2.map(mp => (
                <View key={mp.pointId} style={styles.marmaColRow}>
                  <Text style={{ width: '22%', fontWeight: 'bold' }}>{mp.pointId}</Text>
                  <Text style={{ width: '58%' }}>{mp.bodyPart}</Text>
                  <Text style={{ width: '20%', textAlign: 'right', fontWeight: 'bold' }}>{mp.zones}</Text>
                </View>
              ))}
            </View>

            {/* Col 3 */}
            <View style={[styles.table, { flex: 1, marginTop: 0 }]}>
              <View style={styles.marmaColHeader}>
                <Text style={{ width: '22%' }}>Point</Text>
                <Text style={{ width: '58%' }}>Body Part / Organ</Text>
                <Text style={{ width: '20%', textAlign: 'right' }}>Zone</Text>
              </View>
              {marmaCol3.map(mp => (
                <View key={mp.pointId} style={styles.marmaColRow}>
                  <Text style={{ width: '22%', fontWeight: 'bold' }}>{mp.pointId}</Text>
                  <Text style={{ width: '58%' }}>{mp.bodyPart}</Text>
                  <Text style={{ width: '20%', textAlign: 'right', fontWeight: 'bold' }}>{mp.zones}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
        {renderFooter()}
      </Page>

      {/* 8. 4-Devta */}
      <Page size="A4" style={styles.page}>
        {renderHeader('4-Devta')}
        <View style={[styles.planContainer, { height: 260 }]}>
          {overlays?.devta4 ? (
            <PdfImage src={overlays.devta4} style={styles.planImage} />
          ) : planImageSrc ? (
            <PdfImage src={planImageSrc} style={styles.planImage} />
          ) : (
            <Text style={{ color: '#94A3B8' }}>4 Inner Devta Regions Overlay</Text>
          )}
        </View>

        <View style={styles.chartImageContainer}>
          {overlays?.devta4Chart ? (
            <PdfImage src={overlays.devta4Chart} style={styles.planImage} />
          ) : (
            <PdfBarChart chart={pages.devta4.chart} />
          )}
        </View>
        {renderFooter()}
      </Page>

      {/* 9. 8-Devta */}
      <Page size="A4" style={styles.page}>
        {renderHeader('8-Devta')}
        <View style={[styles.planContainer, { height: 260 }]}>
          {overlays?.devta8 ? (
            <PdfImage src={overlays.devta8} style={styles.planImage} />
          ) : planImageSrc ? (
            <PdfImage src={planImageSrc} style={styles.planImage} />
          ) : (
            <Text style={{ color: '#94A3B8' }}>8 Devta Regions Overlay</Text>
          )}
        </View>

        <View style={styles.chartImageContainer}>
          {overlays?.devta8Chart ? (
            <PdfImage src={overlays.devta8Chart} style={styles.planImage} />
          ) : (
            <PdfBarChart chart={pages.devta8.chart} />
          )}
        </View>
        {renderFooter()}
      </Page>

      {/* 10. 32-Devta */}
      <Page size="A4" style={styles.page}>
        {renderHeader('32-Devta')}
        <View style={[styles.planContainer, { height: 260 }]}>
          {overlays?.devta32 ? (
            <PdfImage src={overlays.devta32} style={styles.planImage} />
          ) : planImageSrc ? (
            <PdfImage src={planImageSrc} style={styles.planImage} />
          ) : (
            <Text style={{ color: '#94A3B8' }}>32 Devta Radial Wedges Overlay</Text>
          )}
        </View>

        <View style={styles.chartImageContainer}>
          {overlays?.devta32Chart ? (
            <PdfImage src={overlays.devta32Chart} style={styles.planImage} />
          ) : (
            <PdfBarChart chart={pages.devta32.chart} />
          )}
        </View>
        {renderFooter()}
      </Page>

      {/* 11. All Devtas */}
      <Page size="A4" style={styles.page}>
        {renderHeader('All Devtas')}
        <View style={[styles.planContainer, { height: 480 }]}>
          {overlays?.allDevtas ? (
            <PdfImage src={overlays.allDevtas} style={styles.planImage} />
          ) : planImageSrc ? (
            <PdfImage src={planImageSrc} style={styles.planImage} />
          ) : (
            <Text style={{ color: '#94A3B8' }}>All Devtas Composite Overlay</Text>
          )}
        </View>
        {renderFooter()}
      </Page>
    </Document>
  );
};

/** Client-side helpers: build the Report v2 PDF as a Blob, or trigger its download. */
export async function buildReportPdfV2Blob(props: ReportPdfDocumentV2Props): Promise<Blob> {
  const { pdf } = await import('@react-pdf/renderer');
  return pdf(<ReportPdfDocumentV2 {...props} />).toBlob();
}

export async function downloadReportPdfV2(
  props: ReportPdfDocumentV2Props,
  fileName?: string
): Promise<void> {
  const blob = await buildReportPdfV2Blob(props);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download =
    fileName ??
    `VastuScan_Report_v2_${props.reportModel.metadata.customerName.replace(/\s+/g, '_')}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}
