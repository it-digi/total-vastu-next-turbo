'use client';

import '../../lib/polyfills';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Compass, FileText, Loader2, Lock, MapPin, PenSquare, ShieldCheck } from 'lucide-react';
import {
  analyzeGeometry,
  buildInitialReviewState,
  getDefaultKnowledgeBase,
  getDefaultMethodology,
  polygonCentroid,
  upBearingFromCompass,
  type AnalysisResult,
  type ConsultantReviewState,
  type Geometry,
  type MethodologyConfig,
} from '../../lib/vastu-engine';
import { buildReportModel } from '../../lib/vastu-engine/report-v2';
import type { Floor, Property } from '../../lib/repo/types';
import { loadPlanImage, type ProcessedPlanImage } from '../../lib/upload/process-file';
import { generateCompositeOverlay } from '../../lib/upload/composite-overlay';
import { compositeAllReportPages } from '../../lib/upload/composite-report-pages';
import { applyCentroid } from '../../lib/centroid/apply';
import { detectCentroid } from '../../lib/centroid/client';
import { defaultPlot, EMPTY_GEOMETRY } from '../../lib/seed-geometry';
import { mergePdfs, summariseFloors, type FloorSummaryInput } from '../../lib/report-submission';
import { createClient } from '../../lib/supabase/client';
import { isEditable, STATUS_LABEL, type Task, type TaskFloor } from '../../lib/tasks';
import type { ActionResult } from '../../app/actions/tasks';
import { PlanEditor } from '../editor/PlanEditor';
import { SatelliteLocationTool } from '../map/SatelliteLocationTool';
import { ZonalBarChart } from '../chart/ZonalBarChart';
import { ConsultantReviewScreen } from '../review/ConsultantReviewScreen';
import { WebReportView } from '../report/WebReportView';
import { WebReportViewV2 } from '../report/WebReportViewV2';
import { buildReportPdfBlob, downloadReportPdf } from '../report-pdf/ReportPdfDocument';
import { downloadReportPdfV2 } from '../report-pdf/ReportPdfDocumentV2';
import { Alert, EmptyState, PrimaryButton, SecondaryButton } from './parts';
import { WorkspaceHeader, type SaveState, type StepId } from './header';
import { CustomerPanel } from './customer-panel';
import { SubmitDialog, type FloorReadiness } from './submit-dialog';

const STATUS_STYLE = {
  excess: { bg: 'rgba(185, 28, 28, 0.10)', fg: '#B91C1C' },
  deficient: { bg: 'rgba(234, 88, 12, 0.12)', fg: '#C2410C' },
  balanced: { bg: 'rgba(15, 23, 42, 0.08)', fg: '#0F172A' },
} as const;

const AUTOSAVE_MS = 1200;

export type WorkspaceActions = {
  signOut: () => Promise<void>;
  saveWorkspace: (input: {
    orderId: string;
    floorKey: string;
    page: number;
    geometry: Record<string, unknown>;
    review: Record<string, unknown> | null;
  }) => Promise<ActionResult>;
  startPreparation: (orderId: string) => Promise<ActionResult>;
  submitReport: (input: {
    orderId: string;
    path: string;
    size: number;
    pages: number;
    analysis: Record<string, unknown>;
    directions: { direction: string; note: string }[];
    remedies: { title: string; detail: string }[];
    notes?: string;
  }) => Promise<ActionResult>;
};

/** What we keep per floor while the page is open; `dirty` ones are written to the server by the autosave. */
type FloorEntry = { geometry: Geometry; review: ConsultantReviewState | null; page: number };

export function Workspace(props: { task: Task; actions: WorkspaceActions }) {
  if (props.task.floors.length === 0) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#fffbf5] p-6">
        <EmptyState
          icon={<FileText className="size-7" />}
          title="No floor plan on this order"
          body="The customer's floor plan files could not be loaded. Ask support to check the order, then reload."
          action={
            <Link href="/" className="text-sm font-semibold text-orange-600">
              Back to tasks
            </Link>
          }
        />
      </div>
    );
  }
  return <WorkspaceInner {...props} />;
}

function WorkspaceInner({ task, actions }: { task: Task; actions: WorkspaceActions }) {
  const router = useRouter();
  const methodology: MethodologyConfig = useMemo(() => getDefaultMethodology(), []);
  const knowledgeBase = useMemo(() => getDefaultKnowledgeBase(), []);
  const editable = isEditable(task.status);

  const [step, setStep] = useState<StepId>(editable ? 'editor' : 'report');
  const [activeFloorId, setActiveFloorId] = useState(task.floors[0]!.id);
  const floorIdRef = useRef(activeFloorId);
  floorIdRef.current = activeFloorId;
  const [pages, setPages] = useState<Record<string, number>>(() => Object.fromEntries(task.floors.map((f) => [f.id, f.page])));
  const [planImage, setPlanImage] = useState<ProcessedPlanImage | null>(null);
  const [geometry, setGeometry] = useState<Geometry>(EMPTY_GEOMETRY);
  const [reviewState, setReviewState] = useState<ConsultantReviewState | null>(null);
  const [reviewFor, setReviewFor] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [showCustomer, setShowCustomer] = useState(false);
  const [flowBusy, setFlowBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [submit, setSubmit] = useState<{ floors: FloorReadiness[]; busy: string | null; error: string | null } | null>(null);

  const [property, setProperty] = useState<Property>({
    id: task.id,
    name: task.property,
    address: task.address,
    lat: task.lat,
    lng: task.lng,
    created_at: '',
  });

  // Working copies of every floor, plan files already fetched, and what still has to be saved.
  const floorsRef = useRef<TaskFloor[]>(task.floors);
  const entries = useRef(new Map<string, FloorEntry>());
  const buffers = useRef(new Map<string, ArrayBuffer>());
  const dirty = useRef(new Map<string, number>()); // floor id -> revision of its last unsaved change
  const revision = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef({ reviewState, activeFloorId });
  useEffect(() => {
    floorsRef.current = task.floors;
    latest.current = { reviewState, activeFloorId };
  });

  const activePage = pages[activeFloorId] ?? 1;
  const activeFloor = task.floors.find((f) => f.id === activeFloorId) ?? task.floors[0]!;
  const floors: Floor[] = useMemo(
    () => task.floors.map((f, level) => ({ id: f.id, property_id: task.id, level, label: f.label, created_at: '' })),
    [task],
  );
  const floor = floors.find((f) => f.id === activeFloorId) ?? floors[0]!;

  const entryFor = useCallback((id: string): FloorEntry | null => {
    const hit = entries.current.get(id);
    if (hit) return hit;
    const f = floorsRef.current.find((x) => x.id === id);
    const g = f?.geometry as Geometry | null | undefined;
    if (!f || !g || !Array.isArray(g.plot)) return null;
    const entry = { geometry: g, review: (f.review as ConsultantReviewState | null) ?? null, page: f.page };
    entries.current.set(id, entry);
    return entry;
  }, []);

  const loadFloorPlan = useCallback(async (f: TaskFloor, page: number) => {
    let buf = buffers.current.get(f.id);
    if (!buf) {
      if (!f.url) throw new Error('Could not load the floor plan for this task. Reload the page and try again.');
      const res = await fetch(f.url);
      if (!res.ok) throw new Error('Could not load the floor plan for this task. Reload the page and try again.');
      buf = await res.arrayBuffer();
      buffers.current.set(f.id, buf);
    }
    return loadPlanImage(buf, f.mime, page);
  }, []);

  // ---- autosave ----------------------------------------------------------------------------------------
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    if (dirty.current.size === 0) return true;
    setSaveState('saving');
    const snap = latest.current;
    let ok = true;
    for (const [id, rev] of [...dirty.current]) {
      const e = entries.current.get(id);
      if (!e) {
        dirty.current.delete(id);
        continue;
      }
      const review = id === snap.activeFloorId ? snap.reviewState : e.review;
      const res = await actions.saveWorkspace({
        orderId: task.id,
        floorKey: id,
        page: e.page,
        geometry: e.geometry as unknown as Record<string, unknown>,
        review: review as unknown as Record<string, unknown> | null,
      });
      if (!res.ok) ok = false;
      else if (dirty.current.get(id) === rev) dirty.current.delete(id); // not edited again while saving
    }
    if (ok && dirty.current.size > 0) {
      timer.current = setTimeout(() => void flush(), AUTOSAVE_MS);
      setSaveState('dirty');
    } else {
      setSaveState(ok ? 'saved' : 'error');
    }
    return ok;
  }, [actions, task.id]);

  const markDirty = useCallback(
    (id: string) => {
      dirty.current.set(id, ++revision.current);
      setSaveState('dirty');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), AUTOSAVE_MS);
    },
    [flush],
  );

  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && void flush();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      void flush();
    };
  }, [flush]);

  // First open of a floor: let the AI service plot the footprint polygon + centroid (chakra centre).
  // Skipped if the user touched the geometry meanwhile; failures are silent (the editor has a retry button).
  function autoDetectCentroid(floorId: string, plan: { dataUrl: string; width: number; height: number }, seed: FloorEntry) {
    detectCentroid(plan.dataUrl)
      .then((res) => {
        if (entries.current.get(floorId)?.geometry !== seed.geometry) return;
        const g = applyCentroid(seed.geometry, res, plan.width, plan.height);
        entries.current.set(floorId, { ...seed, geometry: g });
        if (floorIdRef.current === floorId) setGeometry(g);
        markDirty(floorId);
      })
      .catch((err) => console.warn('Auto centroid failed:', err));
  }

  // ---- plan + saved geometry for the active floor -------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const f = floorsRef.current.find((x) => x.id === activeFloorId)!;
        const plan = await loadFloorPlan(f, activePage);
        if (cancelled) return;
        let entry = entryFor(activeFloorId);
        if (!entry) {
          entry = { geometry: defaultPlot(plan.width, plan.height), review: null, page: activePage };
          entries.current.set(activeFloorId, entry);
          if (editable) autoDetectCentroid(activeFloorId, plan, entry);
        }
        setPlanImage(plan);
        setGeometry(entry.geometry);
        setReviewState(entry.review);
        setReviewFor(null);
        setLoadError(null);
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Could not load the floor plan.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // autoDetectCentroid / editable are read once per floor open on purpose: re-running would re-fetch the plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFloorId, activePage, entryFor, loadFloorPlan]);

  function switchFloor(id: string) {
    if (id === activeFloorId) return;
    const e = entries.current.get(activeFloorId);
    if (e) entries.current.set(activeFloorId, { ...e, review: reviewState });
    void flush();
    setLoading(true);
    setPlanImage(null);
    setActiveFloorId(id);
  }

  function changePage(p: number) {
    const e = entries.current.get(activeFloorId);
    if (e) entries.current.set(activeFloorId, { ...e, page: p });
    if (editable) markDirty(activeFloorId);
    setLoading(true);
    setPlanImage(null);
    setPages((prev) => ({ ...prev, [activeFloorId]: p }));
  }

  const handleGeometryChange = useCallback(
    (g: Geometry) => {
      setGeometry(g);
      if (!editable) return;
      const e = entries.current.get(activeFloorId);
      entries.current.set(activeFloorId, { geometry: g, review: e?.review ?? null, page: e?.page ?? 1 });
      markDirty(activeFloorId);
    },
    [activeFloorId, editable, markDirty],
  );

  function updateReview(next: ConsultantReviewState) {
    setReviewState(next);
    if (editable) markDirty(activeFloorId);
  }

  // ---- analysis + review ----------------------------------------------------------------------------
  const analysis: AnalysisResult | null = useMemo(() => {
    if (!geometry.plot || geometry.plot.length < 3 || geometry.upBearing === null) return null;
    try {
      return analyzeGeometry(geometry, methodology, knowledgeBase);
    } catch (err) {
      console.warn('Analysis calculation error:', err);
      return null;
    }
  }, [geometry, methodology, knowledgeBase]);

  // Keep the reviewer's edits when the analysis recomputes (adjust state while rendering, not in an effect).
  if (analysis && analysis !== reviewFor) {
    setReviewFor(analysis);
    const fresh = buildInitialReviewState(analysis);
    const prev = reviewState;
    if (!prev) {
      setReviewState(fresh);
    } else {
      const findings = { ...fresh.findings };
      for (const [key, item] of Object.entries(prev.findings)) {
        if (findings[key]) {
          findings[key] = {
            ...findings[key],
            included: item.included,
            shortText: item.shortText,
            detailText: item.detailText,
            consultantNotes: item.consultantNotes,
          };
        }
      }
      setReviewState({ findings, generalNotes: prev.generalNotes, reviewerName: prev.reviewerName });
    }
  }

  const reportModelV2 = useMemo(() => {
    if (!geometry.plot || geometry.plot.length < 3) return null;
    try {
      return buildReportModel({
        propertyId: property.id,
        propertyName: property.name,
        customerName: task.client,
        consultantName: 'Total Vastu',
        consultantTitle: 'VASTU ANALYSIS',
        geometry,
        methodology,
        items: geometry.items ?? [],
      });
    } catch (e) {
      console.warn('buildReportModel error:', e);
      return null;
    }
  }, [property, geometry, methodology, task]);

  // ---- workflow: verify -> prepare -> deliver ----------------------------------------------------
  async function startReport() {
    setFlowBusy(true);
    setNotice(null);
    if (!(await flush())) setNotice({ tone: 'error', text: 'Your latest changes could not be saved. Retry the save, then continue.' });
    else {
      const res = await actions.startPreparation(task.id);
      if (res.ok) router.refresh();
      else setNotice({ tone: 'error', text: res.error });
    }
    setFlowBusy(false);
  }

  function readiness(): FloorReadiness[] {
    return task.floors.map((f) => {
      const g = entryFor(f.id)?.geometry;
      const problems: string[] = [];
      if (!g) problems.push('Not started');
      else {
        if (g.plot.length < 3 || !g.isPlotConfirmed) problems.push('Plot boundary not confirmed');
        if (g.upBearing === null) problems.push('Orientation not set');
        // Rooms are optional (plotting only).
        // if (!g.rooms || g.rooms.length === 0) problems.push('No rooms marked');
      }
      return { id: f.id, label: f.label, problems };
    });
  }

  async function doSubmit(notes: string) {
    const many = task.floors.length > 1;
    const progress = (text: string | null) => setSubmit((s) => (s ? { ...s, busy: text, error: text ? null : s.error } : s));
    try {
      progress('Saving your work…');
      if (!(await flush())) throw new Error('Could not save your work. Check your connection and try again.');
      const parts: Blob[] = [];
      const summaries: FloorSummaryInput[] = [];
      for (const [i, f] of task.floors.entries()) {
        progress(`Building the report PDF (${i + 1} of ${task.floors.length})…`);
        const entry = entryFor(f.id)!;
        const plan = await loadFloorPlan(f, entry.page);
        const floorAnalysis = analyzeGeometry(entry.geometry, methodology, knowledgeBase);
        const review = (f.id === activeFloorId ? reviewState : entry.review) ?? buildInitialReviewState(floorAnalysis);
        summaries.push({ label: f.label, analysis: floorAnalysis, review });
        const overlay = await generateCompositeOverlay(plan.dataUrl, plan.width, plan.height, entry.geometry, methodology);
        parts.push(
          await buildReportPdfBlob({
            property,
            floor: floors.find((x) => x.id === f.id)!,
            geometry: entry.geometry,
            analysis: floorAnalysis,
            methodology,
            overlayImageSrc: overlay || plan.dataUrl,
            planImageSrc: plan.dataUrl,
            reviewState: review,
          }),
        );
      }
      const { blob, pages: pageTotal } = await mergePdfs(parts);

      progress('Uploading the report…');
      const path = `${task.id}/${crypto.randomUUID()}.pdf`;
      const up = await createClient().storage.from('reports').upload(path, blob, { contentType: 'application/pdf' });
      if (up.error) throw new Error('Could not upload the report. Please try again.');

      const res = await actions.submitReport({
        orderId: task.id,
        path,
        size: blob.size,
        pages: pageTotal,
        ...summariseFloors(task.propertyType, summaries),
        notes: notes.trim() || undefined,
      });
      if (!res.ok) throw new Error(res.error);
      setSubmit(null);
      setNotice({ tone: 'success', text: 'Report delivered. The customer can download it now.' });
      setStep('report');
      router.refresh();
    } catch (err) {
      console.error('Submit error:', err);
      setSubmit((s) => (s ? { ...s, busy: null, error: err instanceof Error ? err.message : 'Submission failed.' } : s));
    }
  }

  // ---- exports ----------------------------------------------------------------------------------------
  async function exportPdf() {
    if (!geometry.isPlotConfirmed) {
      alert('Confirm the plot boundary in the editor before exporting.');
      return setStep('editor');
    }
    if (geometry.upBearing === null) {
      alert('Set the plan orientation before exporting.');
      return setStep('location');
    }
    // Rooms are optional (plotting only).
    // if (!geometry.rooms || geometry.rooms.length === 0) {
    //   alert('Mark at least one room in the editor before exporting.');
    //   return setStep('editor');
    // }
    if (!analysis || !planImage) return;
    setBusy('Compositing the Shakti Chakra overlay and generating the PDF…');
    try {
      const overlay = await generateCompositeOverlay(planImage.dataUrl, planImage.width, planImage.height, geometry, methodology);
      await downloadReportPdf({
        property,
        floor,
        geometry,
        analysis,
        methodology,
        overlayImageSrc: overlay || planImage.dataUrl,
        planImageSrc: planImage.dataUrl,
        reviewState: reviewState ?? undefined,
      });
    } catch (err) {
      console.error('PDF export error:', err);
      alert('PDF generation error: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(null);
    }
  }

  async function exportPdfV2() {
    if (!reportModelV2) return alert('Set up the plot polygon in the editor first.');
    setBusy('Compositing floor plan overlays and charts…');
    try {
      const overlays = planImage
        ? await compositeAllReportPages({
            planImageSrc: planImage.dataUrl,
            imageWidth: planImage.width,
            imageHeight: planImage.height,
            geometry,
            methodology,
            reportModel: reportModelV2,
          })
        : undefined;
      setBusy('Rendering the client report PDF…');
      await downloadReportPdfV2({ reportModel: reportModelV2, planImageSrc: planImage?.dataUrl, overlays });
    } catch (err) {
      console.error('Report v2 PDF export error:', err);
      alert('PDF generation error: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(null);
    }
  }

  const needsEditor = (
    <EmptyState
      icon={<PenSquare className="size-7" />}
      title="Set up the floor plan first"
      body="Confirm the plot boundary, scale and rooms in the editor, then set the orientation."
      action={<PrimaryButton onClick={() => setStep('editor')}>Go to Geometry &amp; Rooms</PrimaryButton>}
    />
  );

  const locked = (
    <EmptyState
      icon={<Lock className="size-7" />}
      title="Editing is locked"
      body={
        task.status === 'delivered'
          ? 'This report has been delivered to the customer.'
          : 'This order is not open for editing.'
      }
      action={<PrimaryButton onClick={() => setStep('report')}>View the report</PrimaryButton>}
    />
  );

  const workflow =
    task.status === 'data_verification' ? (
      <PrimaryButton onClick={startReport} disabled={flowBusy || loading} className="!rounded-lg !px-3.5 !py-2">
        Data verified — start report
      </PrimaryButton>
    ) : task.status === 'report_preparation' ? (
      <PrimaryButton
        onClick={() => setSubmit({ floors: readiness(), busy: null, error: null })}
        disabled={flowBusy || loading}
        className="!rounded-lg !px-3.5 !py-2"
      >
        Deliver report
      </PrimaryButton>
    ) : (
      <span className="rounded-full border border-sky-100 bg-sky-50 px-3 py-1.5 text-[11px] font-semibold text-sky-700">
        {STATUS_LABEL[task.status] ?? task.status}
      </span>
    );

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#fffbf5] text-slate-900">
      <WorkspaceHeader
        task={task}
        step={step}
        onStep={setStep}
        activeFloorId={activeFloorId}
        onFloor={switchFloor}
        page={activePage}
        pageCount={planImage?.pageCount ?? 1}
        onPage={changePage}
        saveState={saveState}
        onRetrySave={() => void flush()}
        canExport={Boolean(analysis && planImage)}
        onExport={exportPdf}
        onToggleCustomer={() => setShowCustomer((v) => !v)}
        workflow={workflow}
        signOutAction={actions.signOut}
      />

      <main className={`relative flex min-h-0 flex-1 flex-col ${step === 'editor' && planImage ? 'overflow-hidden' : 'overflow-y-auto'}`}>
        {(loading || busy) && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#fffbf5]/85 p-6 text-center backdrop-blur-sm">
            <Loader2 className="mb-3 size-9 animate-spin text-orange-600" aria-hidden />
            <p className="text-sm font-semibold text-slate-900">{busy ?? 'Loading the floor plan…'}</p>
          </div>
        )}

        {(notice || task.status === 'delivered') && (
          <div className="flex shrink-0 flex-col gap-2 px-4 pt-3">
            {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
            {task.status === 'delivered' && <Alert tone="success">This report has been delivered to the customer.</Alert>}
          </div>
        )}

        {showCustomer && <CustomerPanel task={task} onClose={() => setShowCustomer(false)} />}

        {submit && (
          <SubmitDialog
            floors={submit.floors}
            busy={submit.busy}
            error={submit.error}
            onClose={() => setSubmit(null)}
            onSubmit={(notes) => void doSubmit(notes)}
            onOpenFloor={(id) => {
              setSubmit(null);
              setStep('editor');
              switchFloor(id);
            }}
          />
        )}

        {loadError && (
          <div className="mx-auto my-auto max-w-md p-6">
            <Alert tone="error">{loadError}</Alert>
            <div className="mt-4 text-center">
              <Link href="/" className="text-sm font-semibold text-orange-600">
                Back to tasks
              </Link>
            </div>
          </div>
        )}

        {/* 1. GEOMETRY & ROOMS */}
        {step === 'editor' && planImage && editable && (
          <PlanEditor
            imageSrc={planImage.dataUrl}
            imageWidth={planImage.width}
            imageHeight={planImage.height}
            geometry={geometry}
            methodology={methodology}
            customerCompassCenterDeg={task.compassCenterDeg}
            onChangeGeometry={handleGeometryChange}
            onSelectCandidate={(cand) =>
              handleGeometryChange({ ...geometry, plot: cand.corners, centre: polygonCentroid(cand.corners), isPlotConfirmed: false })
            }
            onNext={() => {
              if (geometry.plot.length >= 3 && !geometry.isPlotConfirmed) handleGeometryChange({ ...geometry, isPlotConfirmed: true });
              setStep('location');
            }}
          />
        )}

        {step === 'editor' && !editable && locked}
        {step === 'location' && !editable && locked}

        {/* 2. MAPS & ORIENTATION */}
        {step === 'location' && editable && (
          <div className="flex h-full min-h-0 flex-1 flex-col">
            <SatelliteLocationTool
              initialLat={property.lat ?? undefined}
              initialLng={property.lng ?? undefined}
              currentUpBearing={geometry.upBearing}
              northRef={geometry.northRef}
              customerCompassCenterDeg={task.compassCenterDeg}
              customerCompassCenterCardinal={task.compassCenterCardinal}
              onUpdateOrientation={(params) => {
                const centre =
                  geometry.centre || (geometry.plot.length >= 3 ? polygonCentroid(geometry.plot) : { x: 0, y: 0 });
                handleGeometryChange({
                  ...geometry,
                  centre,
                  upBearing: params.upBearing,
                  northRef: params.northRef,
                  declination: params.declination ?? geometry.declination,
                  orientationSource: params.orientationSource,
                });
                if (params.lat && params.lng) setProperty({ ...property, lat: params.lat, lng: params.lng });
              }}
              onBack={() => setStep('editor')}
              onNext={() => setStep('analysis')}
            />
          </div>
        )}

        {/* 3. ZONES & BALANCE */}
        {step === 'analysis' &&
          (analysis ? (
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 pb-32">
              {!geometry.isPlotConfirmed && (
                <Alert
                  tone="error"
                  action={
                    <button
                      onClick={() => setStep('editor')}
                      className="ml-3 shrink-0 cursor-pointer rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800"
                    >
                      Confirm in editor
                    </button>
                  }
                >
                  <strong>Plot boundary unconfirmed.</strong> Review the vertices and confirm the boundary in the editor before exporting.
                </Alert>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#ebe5df] bg-white p-5">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">{property.name}</h2>
                    <span className="rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold text-orange-600">
                      {floor.label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#717889]">{property.address || 'Address not specified'}</p>
                </div>
                <PrimaryButton onClick={exportPdf}>
                  <FileText className="size-3.5" aria-hidden /> Download PDF report
                </PrimaryButton>
              </div>

              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                <Stat
                  label="Total area"
                  value={analysis.totalAreaSqft ? `${Math.round(analysis.totalAreaSqft)} sq ft` : `${Math.round(analysis.totalAreaPx)} px²`}
                  hint={geometry.ftPerPx ? `Scale: ${(1 / geometry.ftPerPx).toFixed(1)} px/ft` : 'Percent-only mode'}
                />
                <Stat
                  label="Resolved bearing"
                  value={geometry.upBearing !== null ? `${geometry.upBearing.toFixed(1)}°` : 'Not set'}
                  hint={`${geometry.northRef === 'true' ? 'True' : 'Magnetic'} north`}
                />
                <Stat
                  label="Primary facing"
                  accent
                  value={analysis.facingDirection}
                  hint={`Entrance pada: ${analysis.entryPada ?? analysis.padas.find((p) => p.hasEntrance)?.code ?? 'Unmarked'}`}
                />
                <Stat
                  label="WMM declination"
                  accent
                  value={geometry.declination == null ? 'Not set' : `${geometry.declination >= 0 ? '+' : ''}${geometry.declination}° ${geometry.declination >= 0 ? 'E' : 'W'}`}
                  hint={property.lat && property.lng ? `At ${property.lat.toFixed(3)}°N, ${property.lng.toFixed(3)}°E` : 'Manual / custom plan'}
                />
              </div>

              <div className="rounded-2xl border border-[#ebe5df] bg-white p-4">
                <ZonalBarChart analysis={analysis} methodology={methodology} height={320} />
              </div>

              <div className="rounded-2xl border border-[#ebe5df] bg-white p-5">
                <div className="mb-3 flex items-center justify-between border-b border-[#f1ece6] pb-2">
                  <h3 className="text-sm font-bold text-slate-900">16-zone energy table</h3>
                  <span className="text-xs text-[#717889]">Unit: hundreds of sq ft</span>
                </div>
                {(() => {
                  const hasElements = Object.values(methodology.groups).some((g) => g.confirmed);
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#f1ece6] font-semibold text-[#717889]">
                            <th className="pb-2">Zone</th>
                            <th className="pb-2">Attribute</th>
                            {hasElements && <th className="pb-2">Element</th>}
                            <th className="pb-2 text-right">Computed area</th>
                            <th className="pb-2 text-right">Share (%)</th>
                            <th className="pb-2 text-center">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f1ece6]">
                          {analysis.zones.map((z) => {
                            const group = methodology.groups[z.group];
                            const style = STATUS_STYLE[z.status as keyof typeof STATUS_STYLE] ?? STATUS_STYLE.balanced;
                            return (
                              <tr key={z.code} className="transition hover:bg-[#fffbf5]">
                                <td className="flex items-center gap-2 py-2.5 font-bold text-slate-900">
                                  <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: group?.color ?? '#3b82f6' }} />
                                  {z.code}
                                </td>
                                <td className="py-2.5 text-slate-900">{z.attribute}</td>
                                {hasElements && <td className="py-2.5 text-[#717889]">{group?.confirmed ? group.label : ''}</td>}
                                <td className="py-2.5 text-right font-mono font-bold text-slate-900">{z.value.toFixed(2)}</td>
                                <td className="py-2.5 text-right font-mono text-[#717889]">{z.pct.toFixed(1)}%</td>
                                <td className="py-2.5 text-center">
                                  <span
                                    className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                                    style={{ backgroundColor: style.bg, color: style.fg }}
                                  >
                                    {z.status}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
                <div className="mt-8 flex items-center justify-between gap-3 border-t border-[#f1ece6] pt-4">
                  <SecondaryButton onClick={() => setStep('location')}>← Back: maps</SecondaryButton>
                  <PrimaryButton onClick={() => setStep('review')}>Next: review findings &amp; remedies →</PrimaryButton>
                </div>
              </div>
            </div>
          ) : geometry.plot.length >= 3 && geometry.upBearing === null ? (
            <EmptyState
              icon={<Compass className="size-7" />}
              title="Orientation required"
              body="The analysis stays blocked until the plan orientation is set. Align with satellite imagery, capture a compass heading, or enter a bearing."
              action={
                <>
                  {task.compassCenterDeg !== null && task.compassCenterDeg !== undefined && (
                    <PrimaryButton
                      onClick={() => {
                        const calculatedUp = upBearingFromCompass(task.compassCenterDeg!);
                        const centre =
                          geometry.centre || (geometry.plot.length >= 3 ? polygonCentroid(geometry.plot) : { x: 0, y: 0 });
                        handleGeometryChange({
                          ...geometry,
                          centre,
                          upBearing: calculatedUp,
                          orientationSource: 'compass',
                        });
                      }}
                    >
                      <Compass className="size-3.5" aria-hidden /> Apply Customer Compass ({task.compassCenterDeg}° {task.compassCenterCardinal ?? ''})
                    </PrimaryButton>
                  )}
                  <SecondaryButton onClick={() => setStep('location')}>
                    <MapPin className="size-3.5" aria-hidden /> Set orientation
                  </SecondaryButton>
                  <SecondaryButton
                    onClick={() => {
                      const centre =
                        geometry.centre || (geometry.plot.length >= 3 ? polygonCentroid(geometry.plot) : { x: 0, y: 0 });
                      handleGeometryChange({ ...geometry, centre, upBearing: 180 });
                    }}
                  >
                    Use 0° North (at bottom)
                  </SecondaryButton>
                </>
              }
            />
          ) : (
            needsEditor
          ))}

        {/* 4. REVIEW & REMEDIES */}
        {step === 'review' &&
          (analysis && reviewState ? (
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 pb-32">
              <ConsultantReviewScreen
                analysis={analysis}
                reviewState={reviewState}
                onUpdateReviewState={updateReview}
                onBack={() => setStep('analysis')}
                onProceedToReport={() => setStep('report')}
              />
            </div>
          ) : (
            <EmptyState
              icon={<ShieldCheck className="size-7" />}
              title="Analysis and orientation required"
              body="To audit findings, edit remedy texts or add site notes, set up the floor plan geometry, rooms and orientation first."
              action={<PrimaryButton onClick={() => setStep('editor')}>Go to Geometry &amp; Rooms</PrimaryButton>}
            />
          ))}

        {/* 5. REPORT */}
        {step === 'report' &&
          (reportModelV2 ? (
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 pb-32 sm:p-6">
              <WebReportViewV2
                reportModel={reportModelV2}
                geometry={geometry}
                methodology={methodology}
                planImageSrc={planImage?.dataUrl}
                imageWidth={planImage?.width || 800}
                imageHeight={planImage?.height || 600}
                onDownloadPdf={exportPdfV2}
                onBackToEditor={() => setStep('editor')}
              />
            </div>
          ) : analysis && reviewState ? (
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 pb-32">
              <WebReportView
                geometry={geometry}
                methodology={methodology}
                analysis={analysis}
                reviewState={reviewState}
                projectName={property.name}
                address={property.address || undefined}
                onDownloadPdf={exportPdf}
                onBackToReview={() => setStep('review')}
              />
            </div>
          ) : (
            needsEditor
          ))}
      </main>
    </div>
  );
}

function Stat({ label, value, hint, accent }: { label: string; value: string; hint: string; accent?: boolean }) {
  return (
    <div className="rounded-2xl border border-[#ebe5df] bg-white p-4">
      <div className="text-xs font-medium text-[#717889]">{label}</div>
      <div className={`mt-1 text-xl font-extrabold ${accent ? 'text-orange-600' : 'text-slate-900'}`}>{value}</div>
      <div className="mt-0.5 text-[11px] text-[#717889]">{hint}</div>
    </div>
  );
}
