'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ChakraLayer,
  Geometry,
  MethodologyConfig,
  Point,
  RoomGeometry,
} from '../../lib/vastu-engine';
import {
  chakraStage,
  distance,
  evaluatePadas,
  findPadaForBearing,
  norm,
  northRotation,
  polygonCentroid,
  upBearingFromCompass,
} from '../../lib/vastu-engine';
import { parseSingleDimensionFeet } from '../../lib/dimensions/parse';
import { ChakraSvg } from '../chakra/ChakraSvg';
import type { ItemMarker } from '../../lib/vastu-engine/report-v2.types';
import { ItemInspector } from './ItemInspector';
import { getNextItemBadgeAndLabel } from './item-editor-utils';
import { applyCentroid } from '../../lib/centroid/apply';
import { detectCentroid } from '../../lib/centroid/client';
import { LocationField } from './LocationField';

export interface CandidateCornerResult {
  corners: Point[];
  area: number;
  rectangularity: number;
  score: number;
  label?: string;
}

export interface PlanEditorProps {
  imageSrc: string;
  imageWidth: number;
  imageHeight: number;
  geometry: Geometry;
  methodology: MethodologyConfig;
  onChangeGeometry: (geom: Geometry) => void;
  onExportPng?: () => void;
  cornerCandidates?: CandidateCornerResult[];
  onSelectCandidate?: (candidate: CandidateCornerResult) => void;
  onNext?: () => void;
  onBack?: () => void;
  customerCompassCenterDeg?: number | null;
  lat?: number | null;
  lng?: number | null;
  onSaveLocation?: (input: string) => Promise<string | null>;
}

export const PlanEditor: React.FC<PlanEditorProps> = ({
  imageSrc,
  imageWidth,
  imageHeight,
  geometry,
  methodology,
  onChangeGeometry,
  onExportPng,
  cornerCandidates,
  onSelectCandidate,
  onNext,
  onBack,
  customerCompassCenterDeg,
  lat,
  lng,
  onSaveLocation,
}) => {
  // Viewport transforms (pan & zoom)
  const [scale, setScale] = useState<number>(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Active chakra layers
  const [activeLayers, setActiveLayers] = useState<Set<ChakraLayer>>(
    new Set<ChakraLayer>(['labels', 'centre', 'rooms'])
  );

  // Editor mode
  const [activeMode, setActiveMode] = useState<'polygon' | 'scale' | 'entrance' | 'centre' | 'rooms' | 'items'>('polygon');
  const [selectedVertexIndex, setSelectedVertexIndex] = useState<number | null>(null);

  // Item placement editor state (Report v2)
  const [selectedItemType, setSelectedItemType] = useState<ItemMarker['itemType']>('toilet');
  const [activeItemGeometryType, setActiveItemGeometryType] = useState<'point' | 'line' | 'area'>('point');
  const [activeLineItemStart, setActiveLineItemStart] = useState<Point | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  // Room editor state
  const [selectedRoomType, setSelectedRoomType] = useState<string>('kitchen');
  const [newRoomLabel, setNewRoomLabel] = useState<string>('Kitchen');

  // Scale calibration state
  const [scalePoints, setScalePoints] = useState<Point[]>([]);
  const [scaleInputModal, setScaleInputModal] = useState<boolean>(false);
  const [scaleDimensionString, setScaleDimensionString] = useState<string>('37\'-6"');
  const [scaleError, setScaleError] = useState<string | null>(null);

  // Dragging interaction state
  const [draggedTarget, setDraggedTarget] = useState<
    | { type: 'vertex'; index: number }
    | { type: 'centre' }
    | { type: 'pan'; startX: number; startY: number; origOffset: Point }
    | { type: 'room-vertex'; roomIndex: number; vertexIndex: number }
    | { type: 'item-point'; itemId: string }
    | { type: 'item-line-endpoint'; itemId: string; which: 'start' | 'end' }
    | { type: 'item-area-vertex'; itemId: string; vertexIndex: number }
    | null
  >(null);

  // Initial fit to container: the plan and the whole chakra
  const geometryRef = useRef(geometry);
  useEffect(() => {
    geometryRef.current = geometry;
  });
  useEffect(() => {
    if (containerRef.current && imageWidth > 0 && imageHeight > 0) {
      const { clientWidth, clientHeight } = containerRef.current;
      const stage = chakraStage(geometryRef.current, imageWidth, imageHeight);
      const fitScale = Math.max(Math.min((clientWidth - 40) / stage.width, (clientHeight - 40) / stage.height, 1.2), 0.1);
      setScale(fitScale);
      setOffset({
        x: (clientWidth - stage.width * fitScale) / 2 - stage.x * fitScale,
        y: (clientHeight - stage.height * fitScale) / 2 - stage.y * fitScale,
      });
    }
  }, [imageSrc, imageWidth, imageHeight]);

  // Convert client viewport coordinates to plan image coordinates
  const clientToPlanCoords = useCallback(
    (clientX: number, clientY: number): Point => {
      if (!containerRef.current) return { x: 0, y: 0 };
      const rect = containerRef.current.getBoundingClientRect();
      const vx = clientX - rect.left - offset.x;
      const vy = clientY - rect.top - offset.y;
      return {
        x: vx / scale,
        y: vy / scale,
      };
    },
    [offset, scale]
  );

  // Layer toggle handler
  const toggleLayer = (layer: ChakraLayer) => {
    setActiveLayers(prev => {
      const next = new Set(prev);
      if (next.has(layer)) next.delete(layer);
      else next.add(layer);
      return next;
    });
  };

  // Center on Centroid
  const handleResetCentroid = () => {
    if (geometry.plot.length >= 3) {
      const c = polygonCentroid(geometry.plot);
      onChangeGeometry({
        ...geometry,
        centre: c,
        centreMode: 'plot_centroid',
      });
    }
  };

  // Ask the AI service for the plan footprint + centroid; plot the polygon and centre the chakra on it.
  const [centroidBusy, setCentroidBusy] = useState(false);
  const handleAutoCentre = async () => {
    setCentroidBusy(true);
    try {
      const data = await detectCentroid(imageSrc);
      onChangeGeometry(applyCentroid(geometry, data, imageWidth, imageHeight));
      if (data.requires_manual_review) alert('The service flagged this plan for manual review. Check the polygon and centre.');
    } catch (e) {
      alert(`Auto Centroid failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    } finally {
      setCentroidBusy(false);
    }
  };

  // UpBearing changes
  const handleBearingChange = (newBearing: number) => {
    const centre =
      geometry.centre ||
      (geometry.plot.length >= 3 ? polygonCentroid(geometry.plot) : { x: imageWidth / 2, y: imageHeight / 2 });
    onChangeGeometry({
      ...geometry,
      centre,
      upBearing: norm(newBearing),
    });
  };

  // Pointer Down handler
  const handlePointerDown = (e: React.PointerEvent) => {
    // The inspector, zoom and delete panels sit on top of the canvas: pressing their controls is not a click on the plan.
    if ((e.target as Element).closest?.('button, input, select, textarea')) return;

    if (e.button === 1 || e.altKey) {
      // Middle click or Alt+click pans
      setDraggedTarget({
        type: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origOffset: { ...offset },
      });
      return;
    }

    const planPt = clientToPlanCoords(e.clientX, e.clientY);

    // Scale tool mode
    if (activeMode === 'scale') {
      if (scalePoints.length === 0) {
        setScalePoints([planPt]);
      } else if (scalePoints.length === 1) {
        setScalePoints([scalePoints[0], planPt]);
        setScaleInputModal(true);
      }
      return;
    }

    // Entrance placement mode
    if (activeMode === 'entrance') {
      const newEntrances = [...(geometry.entrances ?? []), planPt];
      onChangeGeometry({
        ...geometry,
        entrances: newEntrances,
      });
      return;
    }

    // Centre placement mode
    if (activeMode === 'centre') {
      setDraggedTarget({ type: 'centre' });
      onChangeGeometry({
        ...geometry,
        centre: planPt,
        centreMode: 'builtup_centroid',
      });
      return;
    }

    // Items placement and editing mode (Report v2)
    if (activeMode === 'items') {
      const items = geometry.items ?? [];
      // 1. Check if clicking on existing item handles or markers
      for (const item of items) {
        if (item.geometry.type === 'point') {
          if (distance(planPt, item.geometry.point) <= Math.max(22 / scale, 18)) {
            setSelectedItemId(item.id);
            setDraggedTarget({ type: 'item-point', itemId: item.id });
            return;
          }
        } else if (item.geometry.type === 'line') {
          if (distance(planPt, item.geometry.start) <= Math.max(22 / scale, 16)) {
            setSelectedItemId(item.id);
            setDraggedTarget({ type: 'item-line-endpoint', itemId: item.id, which: 'start' });
            return;
          }
          if (distance(planPt, item.geometry.end) <= Math.max(22 / scale, 16)) {
            setSelectedItemId(item.id);
            setDraggedTarget({ type: 'item-line-endpoint', itemId: item.id, which: 'end' });
            return;
          }
        } else if (item.geometry.type === 'area') {
          for (let vIdx = 0; vIdx < item.geometry.polygon.length; vIdx++) {
            if (distance(planPt, item.geometry.polygon[vIdx]) <= Math.max(22 / scale, 16)) {
              setSelectedItemId(item.id);
              setDraggedTarget({ type: 'item-area-vertex', itemId: item.id, vertexIndex: vIdx });
              return;
            }
          }
        }
      }

      // 2. If clicking on empty canvas in items mode:
      if (activeItemGeometryType === 'point') {
        handleAddItemMarker(selectedItemType, 'point', planPt);
        return;
      }
      if (activeItemGeometryType === 'line') {
        if (!activeLineItemStart) {
          setActiveLineItemStart(planPt);
          return;
        } else {
          // Finish line item
          const currentItems = geometry.items ?? [];
          const { badge, label } = getNextItemBadgeAndLabel(selectedItemType, currentItems);
          const newItem: ItemMarker = {
            id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            itemType: selectedItemType,
            badge,
            label,
            geometry: {
              type: 'line',
              start: activeLineItemStart,
              end: planPt,
            },
            colors: {},
          };
          onChangeGeometry({
            ...geometry,
            items: [...currentItems, newItem],
          });
          setSelectedItemId(newItem.id);
          setActiveLineItemStart(null);
          return;
        }
      }
      if (activeItemGeometryType === 'area') {
        handleAddItemMarker(selectedItemType, 'area', planPt);
        return;
      }
    }

    // Check hit on room vertices if in rooms mode
    if (activeMode === 'rooms' && geometry.rooms) {
      for (let rIdx = 0; rIdx < geometry.rooms.length; rIdx++) {
        const rm = geometry.rooms[rIdx];
        for (let vIdx = 0; vIdx < rm.polygon.length; vIdx++) {
          const dist = distance(planPt, rm.polygon[vIdx]);
          if (dist <= Math.max(22 / scale, 16)) {
            setDraggedTarget({ type: 'room-vertex', roomIndex: rIdx, vertexIndex: vIdx });
            return;
          }
        }
      }
    }

    // Check hit on Centre marker
    const distToCentre = distance(planPt, geometry.centre);
    if (distToCentre <= 20 / scale) {
      setDraggedTarget({ type: 'centre' });
      return;
    }

    // Check hit on polygon vertices
    for (let i = 0; i < geometry.plot.length; i++) {
      const dist = distance(planPt, geometry.plot[i]);
      // Touch target >= 44px
      if (dist <= Math.max(22 / scale, 15)) {
        setSelectedVertexIndex(i);
        setDraggedTarget({ type: 'vertex', index: i });
        return;
      }
    }

    // If nothing hit and background dragged: pan
    setDraggedTarget({
      type: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      origOffset: { ...offset },
    });
  };

  // Pointer Move handler
  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggedTarget) return;

    if (draggedTarget.type === 'pan') {
      const dx = e.clientX - draggedTarget.startX;
      const dy = e.clientY - draggedTarget.startY;
      setOffset({
        x: draggedTarget.origOffset.x + dx,
        y: draggedTarget.origOffset.y + dy,
      });
      return;
    }

    const planPt = clientToPlanCoords(e.clientX, e.clientY);

    if (draggedTarget.type === 'room-vertex') {
      if (!geometry.rooms) return;
      const rooms = [...geometry.rooms];
      const curRoom = { ...rooms[draggedTarget.roomIndex] };
      const newPoly = [...curRoom.polygon];
      newPoly[draggedTarget.vertexIndex] = planPt;
      curRoom.polygon = newPoly;
      rooms[draggedTarget.roomIndex] = curRoom;
      onChangeGeometry({
        ...geometry,
        rooms,
      });
      return;
    }

    if (draggedTarget.type === 'vertex') {
      const newPlot = [...geometry.plot];
      newPlot[draggedTarget.index] = planPt;
      // If centreMode is centroid, update centre too
      const newCentre =
        geometry.centreMode === 'plot_centroid'
          ? polygonCentroid(newPlot)
          : geometry.centre;

      onChangeGeometry({
        ...geometry,
        plot: newPlot,
        centre: newCentre,
      });
      return;
    }

    if (draggedTarget.type === 'centre') {
      onChangeGeometry({
        ...geometry,
        centre: planPt,
        centreMode: 'builtup_centroid',
      });
      return;
    }

    if (draggedTarget.type === 'item-point') {
      const items = geometry.items ?? [];
      const updated = items.map(it => {
        if (it.id !== draggedTarget.itemId || it.geometry.type !== 'point') return it;
        return {
          ...it,
          geometry: { type: 'point' as const, point: planPt },
        };
      });
      onChangeGeometry({ ...geometry, items: updated });
      return;
    }

    if (draggedTarget.type === 'item-line-endpoint') {
      const items = geometry.items ?? [];
      const updated = items.map(it => {
        if (it.id !== draggedTarget.itemId || it.geometry.type !== 'line') return it;
        return {
          ...it,
          geometry: {
            type: 'line' as const,
            start: draggedTarget.which === 'start' ? planPt : it.geometry.start,
            end: draggedTarget.which === 'end' ? planPt : it.geometry.end,
          },
        };
      });
      onChangeGeometry({ ...geometry, items: updated });
      return;
    }

    if (draggedTarget.type === 'item-area-vertex') {
      const items = geometry.items ?? [];
      const updated = items.map(it => {
        if (it.id !== draggedTarget.itemId || it.geometry.type !== 'area') return it;
        const newPoly = [...it.geometry.polygon];
        newPoly[draggedTarget.vertexIndex] = planPt;
        return {
          ...it,
          geometry: { type: 'area' as const, polygon: newPoly },
        };
      });
      onChangeGeometry({ ...geometry, items: updated });
      return;
    }
  };

  // Pointer Up handler
  const handlePointerUp = () => {
    setDraggedTarget(null);
  };

  // Add vertex on edge click
  const handleEdgeClick = (edgeIndex: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const planPt = clientToPlanCoords(e.clientX, e.clientY);
    const newPlot = [...geometry.plot];
    newPlot.splice(edgeIndex + 1, 0, planPt);
    onChangeGeometry({
      ...geometry,
      plot: newPlot,
      centre:
        geometry.centreMode === 'plot_centroid'
          ? polygonCentroid(newPlot)
          : geometry.centre,
    });
  };

  // Delete selected vertex
  const handleDeleteVertex = (index: number) => {
    if (geometry.plot.length <= 3) return; // Keep minimum 3 vertices
    const newPlot = geometry.plot.filter((_, i) => i !== index);
    setSelectedVertexIndex(null);
    onChangeGeometry({
      ...geometry,
      plot: newPlot,
      centre:
        geometry.centreMode === 'plot_centroid'
          ? polygonCentroid(newPlot)
          : geometry.centre,
    });
  };

  // Apply Scale calibration
  const applyScaleCalibration = () => {
    if (scalePoints.length === 2) {
      const feet = parseSingleDimensionFeet(scaleDimensionString);
      if (!feet || feet <= 0) {
        setScaleError(`Enter the length between the two points, like 37'-6" or 40 ft.`);
        return;
      }
      const pxDist = distance(scalePoints[0], scalePoints[1]);
      if (pxDist <= 5) {
        setScaleError('The two points are too close together. Cancel and mark points further apart.');
        return;
      }
      onChangeGeometry({ ...geometry, ftPerPx: feet / pxDist, scaleSource: 'manual' });
    }
    setScaleError(null);
    setScaleInputModal(false);
    setScalePoints([]);
    setActiveMode('polygon');
  };

  // High-Res PNG Export (3000px long edge) (PRD §6.6 FR-6.4)
  const handleExportHighResPng = async () => {
    try {
      await exportHighResPng();
    } catch (e) {
      alert(`PNG export failed: ${e instanceof Error ? e.message : 'the plan image could not be loaded'}`);
    }
  };

  const exportHighResPng = async () => {
    const offscreen = document.createElement('canvas');
    const stage = chakraStage(geometry, imageWidth, imageHeight);
    const toExport = 3000 / Math.max(stage.width, stage.height);
    const exportW = Math.round(stage.width * toExport);
    const exportH = Math.round(stage.height * toExport);

    offscreen.width = exportW;
    offscreen.height = exportH;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return;

    // 1. Draw base plan image
    const baseImg = new Image();
    baseImg.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      baseImg.onload = () => resolve();
      baseImg.onerror = () => reject(new Error('the plan image could not be loaded'));
      baseImg.src = imageSrc;
    });
    ctx.drawImage(baseImg, -stage.x * toExport, -stage.y * toExport, imageWidth * toExport, imageHeight * toExport);

    // 2. Draw SVG chakra overlay
    if (svgRef.current) {
      const svgClone = svgRef.current.cloneNode(true) as SVGSVGElement;
      svgClone.setAttribute('width', exportW.toString());
      svgClone.setAttribute('height', exportH.toString());
      svgClone.setAttribute('viewBox', `${stage.x} ${stage.y} ${stage.width} ${stage.height}`);

      const svgData = new XMLSerializer().serializeToString(svgClone);
      const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
      const svgUrl = URL.createObjectURL(svgBlob);

      const overlayImg = new Image();
      await new Promise<void>((resolve, reject) => {
        overlayImg.onload = () => resolve();
        overlayImg.onerror = () => reject(new Error('the chakra overlay could not be drawn'));
        overlayImg.src = svgUrl;
      });

      ctx.drawImage(overlayImg, 0, 0, exportW, exportH);
      URL.revokeObjectURL(svgUrl);
    }

    // 3. Download link
    const pngUrl = offscreen.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `VastuScan_Overlay_${Date.now()}.png`;
    a.click();
  };

  const handleAddRoom = (type: string, label: string) => {
    const c = geometry.centre;
    const roomSize = 40;
    const newRoom: RoomGeometry = {
      id: `room_${Date.now()}`,
      label: label || type,
      type: type,
      polygon: [
        { x: c.x - roomSize, y: c.y - roomSize },
        { x: c.x + roomSize, y: c.y - roomSize },
        { x: c.x + roomSize, y: c.y + roomSize },
        { x: c.x - roomSize, y: c.y + roomSize },
      ],
    };
    onChangeGeometry({
      ...geometry,
      rooms: [...(geometry.rooms ?? []), newRoom],
    });
  };

  const handleAddItemMarker = (
    itemType: ItemMarker['itemType'],
    geomType: 'point' | 'line' | 'area',
    initialPos?: Point
  ) => {
    const currentItems = geometry.items ?? [];
    const { badge, label } = getNextItemBadgeAndLabel(itemType, currentItems);
    const c = initialPos || geometry.centre;
    const id = `item_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    let newGeom: ItemMarker['geometry'];
    if (geomType === 'point') {
      newGeom = { type: 'point', point: { ...c } };
    } else if (geomType === 'line') {
      newGeom = {
        type: 'line',
        start: { x: c.x - 30, y: c.y },
        end: { x: c.x + 30, y: c.y },
      };
    } else {
      const size = 35;
      newGeom = {
        type: 'area',
        polygon: [
          { x: c.x - size, y: c.y - size },
          { x: c.x + size, y: c.y - size },
          { x: c.x + size, y: c.y + size },
          { x: c.x - size, y: c.y + size },
        ],
      };
    }

    const newItem: ItemMarker = {
      id,
      itemType,
      badge,
      label,
      geometry: newGeom,
      colors: {},
    };

    onChangeGeometry({
      ...geometry,
      items: [...currentItems, newItem],
    });
    setSelectedItemId(id);
  };

  const handleUpdateItemMarker = (updated: ItemMarker) => {
    const currentItems = geometry.items ?? [];
    onChangeGeometry({
      ...geometry,
      items: currentItems.map(it => (it.id === updated.id ? updated : it)),
    });
  };

  const handleDeleteItemMarker = (id: string) => {
    const currentItems = geometry.items ?? [];
    onChangeGeometry({
      ...geometry,
      items: currentItems.filter(it => it.id !== id),
    });
    if (selectedItemId === id) setSelectedItemId(null);
  };

  const handleDeleteRoom = (idOrIndex: string | number) => {
    const currentRooms = geometry.rooms ?? [];
    const updated =
      typeof idOrIndex === 'number'
        ? currentRooms.filter((_, i) => i !== idOrIndex)
        : currentRooms.filter(r => r.id !== idOrIndex);
    onChangeGeometry({
      ...geometry,
      rooms: updated,
    });
  };

  const handlePreloadStandardRooms = () => {
    const plot = geometry.plot;
    if (plot.length < 3) return;
    const xs = plot.map(p => p.x);
    const ys = plot.map(p => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const w = maxX - minX;
    const h = maxY - minY;

    const sampleRooms: RoomGeometry[] = [
      {
        id: 'sample_kitchen',
        label: 'Kitchen',
        type: 'kitchen',
        polygon: [
          { x: minX + w * 0.55, y: minY + h * 0.65 },
          { x: minX + w * 0.92, y: minY + h * 0.65 },
          { x: minX + w * 0.92, y: minY + h * 0.92 },
          { x: minX + w * 0.55, y: minY + h * 0.92 },
        ],
      },
      {
        id: 'sample_mandir',
        label: 'Puja / Mandir',
        type: 'mandir',
        polygon: [
          { x: minX + w * 0.65, y: minY + h * 0.1 },
          { x: minX + w * 0.9, y: minY + h * 0.1 },
          { x: minX + w * 0.9, y: minY + h * 0.35 },
          { x: minX + w * 0.65, y: minY + h * 0.35 },
        ],
      },
      {
        id: 'sample_bedroom',
        label: 'Master Bedroom',
        type: 'bedroom',
        polygon: [
          { x: minX + w * 0.08, y: minY + h * 0.65 },
          { x: minX + w * 0.48, y: minY + h * 0.65 },
          { x: minX + w * 0.48, y: minY + h * 0.92 },
          { x: minX + w * 0.08, y: minY + h * 0.92 },
        ],
      },
      {
        id: 'sample_living',
        label: 'Living Room',
        type: 'living',
        polygon: [
          { x: minX + w * 0.08, y: minY + h * 0.1 },
          { x: minX + w * 0.5, y: minY + h * 0.1 },
          { x: minX + w * 0.5, y: minY + h * 0.45 },
          { x: minX + w * 0.08, y: minY + h * 0.45 },
        ],
      },
    ];

    onChangeGeometry({
      ...geometry,
      rooms: sampleRooms,
    });
  };

  // Computed pada evaluation
  const padas = evaluatePadas(geometry, methodology);
  const activeEntrancePadas = padas.filter(p => p.hasEntrance);

  return (
    <div className="flex flex-col h-full bg-[#FFFBF5] text-[#0F172A] select-none">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between px-4 py-2.5 bg-white border-b border-[#A8A8A8]/25 gap-2 z-10 shadow-sm">
        {/* Editor Modes */}
        <div className="flex items-center gap-1 bg-[#FFFBF5] p-1 rounded-lg border border-[#A8A8A8]/30">
          {/* <button
            onClick={() => setActiveMode('polygon')}
            className={`px-3 py-1.5 rounded text-xs font-bold transition cursor-pointer ${
              activeMode === 'polygon'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-[#717889] hover:text-[#0F172A] hover:bg-white'
            }`}
          >
            Plot Polygon
          </button> */}
          {/* Plotting only for now: the other tools are kept here, commented out.
          <button
            onClick={() => {
              setActiveMode('scale');
              setScalePoints([]);
            }}
            className={`px-3 py-1.5 rounded text-xs font-bold transition cursor-pointer ${
              activeMode === 'scale'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-[#717889] hover:text-[#0F172A] hover:bg-white'
            }`}
          >
            Scale Calibrate
          </button>
          <button
            onClick={() => setActiveMode('centre')}
            className={`px-3 py-1.5 rounded text-xs font-bold transition cursor-pointer ${
              activeMode === 'centre'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-[#717889] hover:text-[#0F172A] hover:bg-white'
            }`}
          >
            Set Centre
          </button>
          <button
            onClick={() => setActiveMode('entrance')}
            className={`px-3 py-1.5 rounded text-xs font-bold transition cursor-pointer ${
              activeMode === 'entrance'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-[#717889] hover:text-[#0F172A] hover:bg-white'
            }`}
          >
            Mark Entrance
          </button>
          <button
            onClick={() => setActiveMode('rooms')}
            className={`px-3 py-1.5 rounded text-xs font-bold transition cursor-pointer ${
              activeMode === 'rooms'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-[#717889] hover:text-[#0F172A] hover:bg-white'
            }`}
          >
            Mark Rooms
          </button>
          <button
            onClick={() => setActiveMode('items')}
            className={`px-3 py-1.5 rounded text-xs font-bold transition cursor-pointer ${
              activeMode === 'items'
                ? 'bg-[#EA580C] text-white shadow-sm'
                : 'text-[#EA580C] hover:text-[#9A3412] hover:bg-white'
            }`}
            title="Mark Items & Fixtures (Bed, Mandir, Kitchen, Toilet) for Report v2"
          >
            ✨ Mark Items
          </button>
          */}
        </div>

        {/* Plot Candidate Selection (TP §6.2) */}
        {geometry.plot.length >= 3 && cornerCandidates && cornerCandidates.length > 1 && (
          <div className="flex items-center gap-1 bg-[#FFFBF5] px-2 py-1 rounded-lg border border-[#A8A8A8]/30">
            <span className="text-xs text-[#717889]">Boundary:</span>
            {cornerCandidates.map((cand, i) => (
              <button
                key={i}
                onClick={() => {
                  if (onSelectCandidate) {
                    onSelectCandidate(cand);
                  } else {
                    onChangeGeometry({
                      ...geometry,
                      plot: cand.corners,
                    });
                  }
                }}
                className="px-2 py-0.5 rounded text-xs font-medium bg-white hover:bg-[#FFFBF5] text-[#0F172A] border border-[#A8A8A8]/25 transition cursor-pointer"
                title={cand.label}
              >
                Opt {i + 1}
              </button>
            ))}
          </div>
        )}

        {/* Orientation Control (PRD §6.5) */}
        {geometry.upBearing === null ? (
          <div className="flex items-center gap-2 bg-[#EA580C]/10 px-3 py-1.5 rounded-lg border border-[#EA580C]/30">
            <span className="text-xs font-medium text-[#EA580C]">Orientation:</span>
            <span className="text-xs font-bold text-[#0F172A]">Not Set</span>
            {customerCompassCenterDeg !== null && customerCompassCenterDeg !== undefined ? (
              <button
                onClick={() => handleBearingChange(upBearingFromCompass(customerCompassCenterDeg))}
                className="px-2 py-0.5 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded text-xs font-bold ml-1 shadow-sm cursor-pointer"
                title={`North starts at the bottom (0°) and turns clockwise to ${customerCompassCenterDeg}°`}
              >
                Apply Center Compass ({customerCompassCenterDeg}°)
              </button>
            ) : (
              <button
                onClick={() => handleBearingChange(180)}
                className="px-2 py-0.5 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded text-xs font-bold ml-1 shadow-sm cursor-pointer"
                title="North at the bottom of the plan (rotation 0°)"
              >
                Set 0° North (Bottom)
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 bg-[#FFFBF5] px-3 py-1.5 rounded-lg border border-[#A8A8A8]/30">
            <span className="text-xs font-medium text-[#717889]" title="0° = North at the bottom of the plan; increases clockwise">North rotation:</span>
            <input
              type="number"
              min={0}
              max={360}
              step={0.5}
              value={Math.round(northRotation(geometry.upBearing) * 10) / 10}
              onChange={e => handleBearingChange(upBearingFromCompass(parseFloat(e.target.value) || 0))}
              className="w-18 px-2 py-0.5 bg-white border border-[#A8A8A8]/30 rounded text-center text-sm font-bold text-[#0F172A] focus:outline-none focus:border-[#EA580C]"
            />
            <span className="text-xs text-[#717889]">°</span>

            <div className="flex items-center gap-1 border-l border-[#A8A8A8]/25 pl-2">
              <button
                onClick={() => handleBearingChange(upBearingFromCompass(northRotation(geometry.upBearing ?? 180) - 1))}
                title="-1° (anti-clockwise)"
                className="px-1.5 py-0.5 bg-white hover:bg-stone-100 border border-[#A8A8A8]/25 rounded text-xs text-[#0F172A] cursor-pointer"
              >
                -1°
              </button>
              <button
                onClick={() => handleBearingChange(upBearingFromCompass(northRotation(geometry.upBearing ?? 180) + 1))}
                title="+1° (clockwise)"
                className="px-1.5 py-0.5 bg-white hover:bg-stone-100 border border-[#A8A8A8]/25 rounded text-xs text-[#0F172A] cursor-pointer"
              >
                +1°
              </button>
              {customerCompassCenterDeg !== null && customerCompassCenterDeg !== undefined && (
                <button
                  onClick={() => handleBearingChange(upBearingFromCompass(customerCompassCenterDeg))}
                  title={`North starts at the bottom (0°) and turns clockwise to ${customerCompassCenterDeg}°`}
                  className="px-2 py-0.5 bg-orange-100 hover:bg-orange-200 border border-orange-300 rounded text-xs text-[#EA580C] font-bold cursor-pointer"
                >
                  Center ({customerCompassCenterDeg}°)
                </button>
              )}
              <button
                onClick={() => handleBearingChange(180)}
                title="North at the bottom of the plan (rotation 0°)"
                className="px-2 py-0.5 bg-white hover:bg-stone-100 border border-[#A8A8A8]/25 rounded text-xs text-[#EA580C] font-bold cursor-pointer"
              >
                0° North (Bottom)
              </button>
            </div>
          </div>
        )}

        {/* Scale & Export Actions */}
        <div className="flex items-center gap-2">
          {/* {geometry.ftPerPx ? (
            <span className="text-xs px-2.5 py-1 bg-[#0F172A]/10 border border-[#0F172A]/30 text-[#0F172A] rounded font-bold">
              Scale: {(1 / geometry.ftPerPx).toFixed(1)} px/ft
            </span>
          ) : (
            <span className="text-xs px-2.5 py-1 bg-[#EA580C]/15 border border-[#EA580C]/30 text-[#EA580C] rounded font-medium">
              Scale: Percent Mode
            </span>
          )} */}

          <LocationField lat={lat} lng={lng} onSave={onSaveLocation} />

          <button
            onClick={handleResetCentroid}
            className="text-xs px-2.5 py-1.5 bg-white hover:bg-[#FFFBF5] border border-[#A8A8A8]/30 rounded transition font-medium text-[#0F172A] shadow-sm cursor-pointer"
            title="Reset Centre to Geometric Centroid"
          >
            Centroid
          </button>

          <button
            onClick={handleAutoCentre}
            disabled={centroidBusy}
            className="text-xs px-2.5 py-1.5 bg-white hover:bg-[#FFFBF5] border border-[#A8A8A8]/30 rounded transition font-medium text-[#0F172A] shadow-sm cursor-pointer disabled:opacity-50"
            title="Detect plot polygon and centroid from the floor plan image (AI)"
          >
            {centroidBusy ? 'Detecting…' : 'Auto Centroid'}
          </button>

          {/* <button
            onClick={handleExportHighResPng}
            className="text-xs px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded font-bold shadow-sm transition cursor-pointer"
          >
            Export PNG (3000px)
          </button> */}

          {onNext && (
            <div className="flex items-center gap-1.5 border-l border-[#A8A8A8]/20 pl-2">
              {onBack && (
                <button
                  onClick={onBack}
                  className="text-xs px-2.5 py-1.5 bg-white hover:bg-[#FFFBF5] text-[#0F172A] border border-[#A8A8A8]/30 rounded font-medium transition shadow-sm cursor-pointer"
                  title="Return to Upload"
                >
                  ← Back
                </button>
              )}
              {/* <button
                onClick={onNext}
                className="text-xs px-3.5 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded font-bold shadow-sm transition flex items-center gap-1 cursor-pointer"
                title="Proceed to Satellite & Heading"
              >
                <span>Next: Satellite</span>
                <span>→</span>
              </button> */}
            </div>
          )}
        </div>
      </div>

      {/* Layer Toggles Pill Bar */}
      {/* Layer Toggles Pill Bar */}
      <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 bg-[#FFFBF5] border-b border-[#A8A8A8]/20 text-xs">
        <span className="text-[#717889] font-medium mr-1">Chakra Layers:</span>
        {(
          [
            { id: 'labels', label: 'Shakti Chakra' },
            { id: 'centre', label: 'Centre Point' },
          ] as const
        ).map(layer => (
          <button
            key={layer.id}
            onClick={() => toggleLayer(layer.id)}
            className={`px-2.5 py-0.5 rounded-full border transition cursor-pointer ${
              activeLayers.has(layer.id)
                ? 'bg-[#EA580C]/15 border-[#EA580C]/40 text-[#EA580C] font-semibold'
                : 'bg-white border-[#A8A8A8]/30 text-[#717889] hover:text-[#0F172A]'
            }`}
          >
            {layer.label}
          </button>
        ))}

        {activeEntrancePadas.length > 0 && (
          <div className="ml-auto text-xs text-[#EA580C] font-bold flex items-center gap-1">
            <span>Entrance pada:</span>
            {activeEntrancePadas.map(p => (
              <span key={p.code} className="px-1.5 py-0.5 bg-[#EA580C]/15 border border-[#EA580C]/40 text-[#EA580C] rounded">
                {p.code}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Room Management Sub-Bar */}
      {activeMode === 'rooms' && (
        <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 bg-white border-b border-[#A8A8A8]/20 text-xs shadow-sm">
          <span className="font-bold text-[#0F172A] flex items-center gap-1">
            <span>🏠</span> Room Tool:
          </span>
          <div className="flex items-center gap-2">
            <select
              value={selectedRoomType}
              onChange={e => {
                const val = e.target.value;
                setSelectedRoomType(val);
                const defaultLabels: Record<string, string> = {
                  kitchen: 'Kitchen',
                  mandir: 'Puja / Mandir',
                  bedroom: 'Master Bedroom',
                  living: 'Living Room',
                  toilet: 'Toilet / Bath',
                  stairs: 'Staircase',
                  dining: 'Dining',
                  family_lounge: 'Family Lounge',
                  guest_room: 'Guest Bedroom',
                  store: 'Store Room',
                  servant_room: 'Servant Room',
                  bar: 'Bar',
                  other: 'Room',
                };
                setNewRoomLabel(defaultLabels[val] || val);
              }}
              className="bg-[#FFFBF5] border border-[#A8A8A8]/35 rounded px-2.5 py-1 text-[#0F172A] text-xs font-medium focus:outline-none focus:border-[#EA580C]"
            >
              <option value="kitchen">Kitchen</option>
              <option value="mandir">Puja / Mandir</option>
              <option value="bedroom">Master Bedroom</option>
              <option value="living">Living / Drawing Room</option>
              <option value="toilet">Toilet / Bath</option>
              <option value="stairs">Staircase</option>
              <option value="dining">Dining</option>
              <option value="family_lounge">Family Lounge</option>
              <option value="guest_room">Guest Bedroom</option>
              <option value="store">Store Room</option>
              <option value="servant_room">Servant Room</option>
              <option value="bar">Bar</option>
              <option value="other">Other Room</option>
            </select>
            <input
              type="text"
              value={newRoomLabel}
              onChange={e => setNewRoomLabel(e.target.value)}
              placeholder="Room label"
              className="bg-[#FFFBF5] border border-[#A8A8A8]/35 rounded px-2.5 py-1 text-[#0F172A] text-xs w-32 focus:outline-none focus:border-[#EA580C]"
            />
            <button
              onClick={() => handleAddRoom(selectedRoomType, newRoomLabel)}
              className="px-3 py-1 bg-orange-600 hover:bg-orange-700 text-white rounded font-bold shadow-sm transition flex items-center gap-1 cursor-pointer"
            >
              <span>+</span> Add Room Box
            </button>
            <button
              onClick={handlePreloadStandardRooms}
              className="px-3 py-1 bg-white hover:bg-[#FFFBF5] text-[#0F172A] border border-[#A8A8A8]/35 rounded font-semibold transition shadow-sm cursor-pointer"
              title="Preload 4 standard rooms (Kitchen, Mandir, Master Bedroom, Living) inside plot"
            >
              ⚡ Preset Standard Rooms
            </button>
          </div>

          {/* Room chips */}
          <div className="flex flex-wrap items-center gap-1.5 ml-auto">
            {geometry.rooms && geometry.rooms.length > 0 ? (
              geometry.rooms.map((room, idx) => (
                <span
                  key={room.id || idx}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFFBF5] border border-[#A8A8A8]/30 text-[11px] text-[#0F172A] font-medium"
                >
                  <span>{room.label || room.type}</span>
                  <button
                    onClick={() => handleDeleteRoom(room.id || idx)}
                    className="hover:text-[#B91C1C] font-bold ml-1 text-xs cursor-pointer"
                    title="Delete Room"
                  >
                    ×
                  </button>
                </span>
              ))
            ) : (
              <span className="text-[#EA580C] font-medium text-[11px] animate-pulse">
                ⚠️ Rooms are required before generating report
              </span>
            )}
          </div>
        </div>
      )}

      {/* Item Placement Sub-Bar (Report v2 / PRD §14) */}
      {activeMode === 'items' && (
        <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 bg-[#FAF7F2] border-b border-[#EA580C]/30 text-xs shadow-sm">
          <span className="font-bold text-[#0F172A] flex items-center gap-1">
            <span>✨</span> Item Placement:
          </span>

          <div className="flex items-center gap-2">
            {/* Item Type Picker */}
            <select
              value={selectedItemType}
              onChange={e => setSelectedItemType(e.target.value as ItemMarker['itemType'])}
              className="bg-white border border-[#A8A8A8]/35 rounded px-2.5 py-1 text-[#0F172A] text-xs font-bold focus:outline-none focus:border-[#EA580C]"
            >
              <option value="toilet">Toilet Seat (T1..Tn)</option>
              <option value="bedroom">Bed Head (OB1..OBn)</option>
              <option value="kitchen">Kitchen Burner (K)</option>
              <option value="mandir">Mandir / Pooja (M)</option>
              <option value="entrance">Main Entrance (E)</option>
              <option value="other">Other Fixture</option>
            </select>

            {/* Geometry Mode Toggle */}
            <div className="flex items-center bg-white border border-[#A8A8A8]/30 rounded p-0.5">
              <button
                onClick={() => {
                  setActiveItemGeometryType('point');
                  setActiveLineItemStart(null);
                }}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition cursor-pointer ${
                  activeItemGeometryType === 'point'
                    ? 'bg-orange-600 text-white'
                    : 'text-[#717889] hover:text-[#0F172A]'
                }`}
                title="Point marker (Bed head, Burner, Toilet seat, Mandir)"
              >
                ● Point
              </button>
              <button
                onClick={() => {
                  setActiveItemGeometryType('line');
                  setActiveLineItemStart(null);
                }}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition cursor-pointer ${
                  activeItemGeometryType === 'line'
                    ? 'bg-orange-600 text-white'
                    : 'text-[#717889] hover:text-[#0F172A]'
                }`}
                title="Line segment (Entrance door opening)"
              >
                ― Line
              </button>
              <button
                onClick={() => {
                  setActiveItemGeometryType('area');
                  setActiveLineItemStart(null);
                }}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition cursor-pointer ${
                  activeItemGeometryType === 'area'
                    ? 'bg-orange-600 text-white'
                    : 'text-[#717889] hover:text-[#0F172A]'
                }`}
                title="Area enclosure (Room perimeter)"
              >
                ■ Area
              </button>
            </div>

            <button
              onClick={() => handleAddItemMarker(selectedItemType, activeItemGeometryType)}
              className="px-3 py-1 bg-[#EA580C] hover:bg-[#9A3412] text-white rounded font-bold shadow-sm transition flex items-center gap-1 cursor-pointer"
            >
              <span>+</span> Add at Centre
            </button>
          </div>

          {/* Active items badges list */}
          <div className="flex flex-wrap items-center gap-1.5 ml-auto">
            {geometry.items && geometry.items.length > 0 ? (
              geometry.items.map(it => {
                const isSelected = selectedItemId === it.id;
                return (
                  <button
                    key={it.id}
                    onClick={() => setSelectedItemId(isSelected ? null : it.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold cursor-pointer transition ${
                      isSelected
                        ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                        : 'bg-white text-[#0F172A] border-[#A8A8A8]/30 hover:border-[#EA580C]'
                    }`}
                  >
                    <span className="w-3.5 h-3.5 rounded-full bg-[#EA580C] text-white flex items-center justify-center text-[9px]">
                      {it.badge}
                    </span>
                    <span>{it.label}</span>
                  </button>
                );
              })
            ) : (
              <span className="text-[#717889] italic text-[11px]">
                Click anywhere on floor plan to place item marker
              </span>
            )}
          </div>
        </div>
      )}

      {/* Main Interactive Stage */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="relative flex-1 overflow-hidden bg-[#f8fafc] cursor-crosshair"
      >
        <div
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
            transformOrigin: '0 0',
            width: imageWidth,
            height: imageHeight,
          }}
          className="relative transition-transform duration-75"
        >
          {/* Base Architectural Floor Plan Image */}
          <img
            src={imageSrc}
            alt="Floor plan"
            width={imageWidth}
            height={imageHeight}
            className="absolute inset-0 pointer-events-none"
            style={{ width: imageWidth, height: imageHeight }}
          />

          {/* SVG Overlay containing Polygon, Handles, and Shakti Chakra */}
          <svg
            ref={svgRef}
            width={imageWidth}
            height={imageHeight}
            viewBox={`0 0 ${imageWidth} ${imageHeight}`}
            className="absolute inset-0 overflow-visible"
          >
            {/* 1. Live Shakti Chakra */}
            <ChakraSvg
              geometry={geometry}
              methodology={methodology}
              activeLayers={activeLayers}
              width={imageWidth}
              height={imageHeight}
            />

            {/* 2. Interactive Polygon Edges */}
            {geometry.plot.length >= 3 && (
              <polygon
                points={geometry.plot.map(p => `${p.x},${p.y}`).join(' ')}
                fill="rgba(56, 189, 248, 0.05)"
                stroke="#38bdf8"
                strokeWidth={2}
              />
            )}

            {/* Edge clickable zones to insert vertex */}
            {geometry.plot.map((p, i) => {
              const nextP = geometry.plot[(i + 1) % geometry.plot.length];
              return (
                <line
                  key={`edge-${i}`}
                  x1={p.x}
                  y1={p.y}
                  x2={nextP.x}
                  y2={nextP.y}
                  stroke="transparent"
                  strokeWidth={14 / scale}
                  className="cursor-copy"
                  onClick={e => handleEdgeClick(i, e)}
                />
              );
            })}

            {/* 3. Polygon Draggable Vertices (touch target >= 44px) */}
            {geometry.plot.map((p, i) => (
              <g key={`vertex-${i}`} transform={`translate(${p.x}, ${p.y})`}>
                {/* 44px transparent touch target hit area */}
                <circle
                  r={22 / scale}
                  fill="transparent"
                  className="cursor-move"
                />
                {/* Visible handle */}
                <circle
                  r={selectedVertexIndex === i ? 9 / scale : 7 / scale}
                  fill={selectedVertexIndex === i ? '#f59e0b' : '#38bdf8'}
                  stroke="#ffffff"
                  strokeWidth={2 / scale}
                  className="cursor-move shadow"
                />
              </g>
            ))}

            {/* 4. Centre Marker Handle */}
            <g transform={`translate(${geometry.centre.x}, ${geometry.centre.y})`}>
              <circle r={22 / scale} fill="transparent" className="cursor-move" />
              <circle r={6 / scale} fill="#dc2626" stroke="#ffffff" strokeWidth={2 / scale} />
            </g>

            {/* 5. Scale line preview */}
            {scalePoints.length > 0 && (
              <g>
                <circle
                  cx={scalePoints[0].x}
                  cy={scalePoints[0].y}
                  r={8 / scale}
                  fill="#10b981"
                  stroke="#ffffff"
                  strokeWidth={2 / scale}
                />
                {scalePoints.length === 2 && (
                  <>
                    <circle
                      cx={scalePoints[1].x}
                      cy={scalePoints[1].y}
                      r={8 / scale}
                      fill="#10b981"
                      stroke="#ffffff"
                      strokeWidth={2 / scale}
                    />
                    <line
                      x1={scalePoints[0].x}
                      y1={scalePoints[0].y}
                      x2={scalePoints[1].x}
                      y2={scalePoints[1].y}
                      stroke="#10b981"
                      strokeWidth={3 / scale}
                      strokeDasharray="6,4"
                    />
                  </>
                )}
              </g>
            )}

            {/* 6. Entrances */}
            {(geometry.entrances ?? []).map((ent, i) => (
              <g key={`entrance-${i}`} transform={`translate(${ent.x}, ${ent.y})`}>
                <polygon
                  points="0,-12 10,6 -10,6"
                  fill="#10b981"
                  stroke="#ffffff"
                  strokeWidth={1.5 / scale}
                />
                <circle r={3 / scale} fill="#ffffff" />
              </g>
            ))}

            {/* 7. Interactive Rooms Layer */}
            {(geometry.rooms ?? []).map((room, rIdx) => {
              if (!room.polygon || room.polygon.length < 3) return null;
              const c = polygonCentroid(room.polygon);
              return (
                <g key={room.id || rIdx}>
                  <polygon
                    points={room.polygon.map(p => `${p.x},${p.y}`).join(' ')}
                    fill="rgba(99, 102, 241, 0.22)"
                    stroke={activeMode === 'rooms' ? '#6366f1' : '#4f46e5'}
                    strokeWidth={activeMode === 'rooms' ? 2.5 / scale : 1.5 / scale}
                    strokeDasharray={activeMode === 'rooms' ? '6,3' : undefined}
                  />
                  <text
                    x={c.x}
                    y={c.y}
                    fill="#ffffff"
                    fontSize={Math.max(10, 13 / scale)}
                    fontWeight="bold"
                    textAnchor="middle"
                    dominantBaseline="central"
                    style={{ textShadow: '0 1px 4px rgba(0,0,0,0.9)', pointerEvents: 'none' }}
                  >
                    {room.label || room.type}
                  </text>
                  {/* Draggable handles when in rooms mode */}
                  {activeMode === 'rooms' &&
                    room.polygon.map((p, vIdx) => (
                      <circle
                        key={`rm-${rIdx}-v-${vIdx}`}
                        cx={p.x}
                        cy={p.y}
                        r={6 / scale}
                        fill="#f59e0b"
                        stroke="#ffffff"
                        strokeWidth={1.5 / scale}
                        className="cursor-move shadow"
                      />
                    ))}
                </g>
              );
            })}

            {/* 8. Item Markers (Report v2 / PRD §14) */}
            {(geometry.items ?? []).map(item => {
              const isSelected = selectedItemId === item.id;
              const isItemMode = activeMode === 'items';

              if (item.geometry.type === 'point') {
                const pt = item.geometry.point;
                const wallColor = item.colors?.wall;
                return (
                  <g
                    key={item.id}
                    className="cursor-pointer"
                    onClick={e => {
                      e.stopPropagation();
                      setSelectedItemId(item.id);
                    }}
                  >
                    {/* Touch target >= 44px */}
                    <circle cx={pt.x} cy={pt.y} r={22 / scale} fill="transparent" />
                    {/* Outer accent circle */}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={14 / scale}
                      fill={isSelected ? '#0F172A' : '#EA580C'}
                      stroke="#ffffff"
                      strokeWidth={2 / scale}
                      className="shadow-md"
                    />
                    {/* Badge text */}
                    <text
                      x={pt.x}
                      y={pt.y}
                      fill="#ffffff"
                      fontSize={Math.max(9, 11 / scale)}
                      fontWeight="bold"
                      textAnchor="middle"
                      dominantBaseline="central"
                      style={{ pointerEvents: 'none' }}
                    >
                      {item.badge}
                    </text>
                    {/* Label & Color Tag Callout */}
                    <g transform={`translate(${pt.x + 18 / scale}, ${pt.y - 12 / scale})`}>
                      <rect
                        x={0}
                        y={0}
                        width={Math.max(60, item.label.length * 6.5) / scale}
                        height={(wallColor ? 24 : 14) / scale}
                        rx={3 / scale}
                        fill="rgba(255, 255, 255, 0.92)"
                        stroke="#A8A8A8"
                        strokeWidth={0.8 / scale}
                        className="shadow-sm"
                      />
                      <text
                        x={4 / scale}
                        y={9 / scale}
                        fill="#0F172A"
                        fontSize={Math.max(8, 9 / scale)}
                        fontWeight="bold"
                      >
                        {item.label}
                      </text>
                      {wallColor && (
                        <text
                          x={4 / scale}
                          y={19 / scale}
                          fill="#717889"
                          fontSize={Math.max(7, 8 / scale)}
                        >
                          Wall: {wallColor}
                        </text>
                      )}
                    </g>
                  </g>
                );
              }

              if (item.geometry.type === 'line') {
                const { start, end } = item.geometry;
                const midX = (start.x + end.x) / 2;
                const midY = (start.y + end.y) / 2;
                return (
                  <g
                    key={item.id}
                    className="cursor-pointer"
                    onClick={e => {
                      e.stopPropagation();
                      setSelectedItemId(item.id);
                    }}
                  >
                    {/* Hit line */}
                    <line
                      x1={start.x}
                      y1={start.y}
                      x2={end.x}
                      y2={end.y}
                      stroke="transparent"
                      strokeWidth={20 / scale}
                    />
                    {/* Visual line */}
                    <line
                      x1={start.x}
                      y1={start.y}
                      x2={end.x}
                      y2={end.y}
                      stroke={isSelected ? '#0F172A' : '#EA580C'}
                      strokeWidth={4 / scale}
                      strokeLinecap="round"
                    />
                    {/* Central Badge */}
                    <circle
                      cx={midX}
                      cy={midY}
                      r={13 / scale}
                      fill={isSelected ? '#0F172A' : '#EA580C'}
                      stroke="#ffffff"
                      strokeWidth={2 / scale}
                    />
                    <text
                      x={midX}
                      y={midY}
                      fill="#ffffff"
                      fontSize={Math.max(8, 10 / scale)}
                      fontWeight="bold"
                      textAnchor="middle"
                      dominantBaseline="central"
                      style={{ pointerEvents: 'none' }}
                    >
                      {item.badge}
                    </text>
                    {/* Endpoints handles in items mode */}
                    {isItemMode && (
                      <>
                        <circle
                          cx={start.x}
                          cy={start.y}
                          r={22 / scale}
                          fill="transparent"
                          className="cursor-move"
                        />
                        <circle
                          cx={start.x}
                          cy={start.y}
                          r={6 / scale}
                          fill="#f59e0b"
                          stroke="#ffffff"
                          strokeWidth={1.5 / scale}
                          className="cursor-move"
                        />
                        <circle
                          cx={end.x}
                          cy={end.y}
                          r={22 / scale}
                          fill="transparent"
                          className="cursor-move"
                        />
                        <circle
                          cx={end.x}
                          cy={end.y}
                          r={6 / scale}
                          fill="#f59e0b"
                          stroke="#ffffff"
                          strokeWidth={1.5 / scale}
                          className="cursor-move"
                        />
                      </>
                    )}
                  </g>
                );
              }

              if (item.geometry.type === 'area') {
                const poly = item.geometry.polygon;
                const c = polygonCentroid(poly);
                return (
                  <g
                    key={item.id}
                    className="cursor-pointer"
                    onClick={e => {
                      e.stopPropagation();
                      setSelectedItemId(item.id);
                    }}
                  >
                    <polygon
                      points={poly.map(p => `${p.x},${p.y}`).join(' ')}
                      fill={isSelected ? 'rgba(176, 141, 87, 0.25)' : 'rgba(176, 141, 87, 0.15)'}
                      stroke={isSelected ? '#0F172A' : '#EA580C'}
                      strokeWidth={2 / scale}
                      strokeDasharray="4,2"
                    />
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={14 / scale}
                      fill={isSelected ? '#0F172A' : '#EA580C'}
                      stroke="#ffffff"
                      strokeWidth={2 / scale}
                    />
                    <text
                      x={c.x}
                      y={c.y}
                      fill="#ffffff"
                      fontSize={Math.max(9, 11 / scale)}
                      fontWeight="bold"
                      textAnchor="middle"
                      dominantBaseline="central"
                      style={{ pointerEvents: 'none' }}
                    >
                      {item.badge}
                    </text>
                    {isItemMode &&
                      poly.map((p, vIdx) => (
                        <g key={`area-handle-${vIdx}`}>
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r={22 / scale}
                            fill="transparent"
                            className="cursor-move"
                          />
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r={6 / scale}
                            fill="#f59e0b"
                            stroke="#ffffff"
                            strokeWidth={1.5 / scale}
                            className="cursor-move"
                          />
                        </g>
                      ))}
                  </g>
                );
              }

              return null;
            })}

            {/* Line item in-progress preview */}
            {activeLineItemStart && activeMode === 'items' && (
              <circle
                cx={activeLineItemStart.x}
                cy={activeLineItemStart.y}
                r={8 / scale}
                fill="#f59e0b"
                stroke="#ffffff"
                strokeWidth={2 / scale}
              />
            )}
          </svg>
        </div>

        {/* Viewport Zoom & Mode Hints */}
        <div className="absolute bottom-4 left-4 flex items-center gap-1.5 bg-white/95 border border-[#A8A8A8]/30 px-3 py-1.5 rounded-xl text-xs shadow-md backdrop-blur text-[#0F172A]">
          <button
            onClick={() => setScale(s => Math.min(s * 1.25, 4))}
            className="px-2 py-0.5 bg-[#FFFBF5] hover:bg-stone-100 border border-[#A8A8A8]/30 rounded font-bold text-[#0F172A] cursor-pointer"
          >
            +
          </button>
          <button
            onClick={() => setScale(s => Math.max(s / 1.25, 0.1))}
            className="px-2 py-0.5 bg-[#FFFBF5] hover:bg-stone-100 border border-[#A8A8A8]/30 rounded font-bold text-[#0F172A] cursor-pointer"
          >
            -
          </button>
          <span className="text-[#717889] pl-1 font-semibold">{Math.round(scale * 100)}%</span>

          <span className="border-l border-[#A8A8A8]/20 pl-2 text-[#717889] font-medium">
            {activeMode === 'polygon' && 'Drag vertices · Click edge to add · Drag background to pan'}
            {activeMode === 'scale' && 'Click 2 points across a known wall to calibrate scale'}
            {activeMode === 'centre' && 'Click or drag anywhere to place plot centre'}
            {activeMode === 'entrance' && 'Click on the boundary to mark main entrance'}
            {activeMode === 'rooms' && 'Add Room Box or Preset Rooms · Drag room corners to reshape'}
            {activeMode === 'items' && 'Click plan to place item or select handles to move/inspect'}
          </span>
        </div>

        {/* Floating Next Step Button (PRD §6 / Screen Workflow) */}
        {onNext && (
          <div className="absolute bottom-4 right-4 z-20 flex items-center gap-2">
            {onBack && (
              <button
                onClick={onBack}
                className="px-3 py-2 bg-white/95 hover:bg-[#FFFBF5] text-[#0F172A] border border-[#A8A8A8]/30 rounded-xl text-xs font-semibold shadow-md backdrop-blur transition flex items-center gap-1 cursor-pointer"
              >
                <span>← Back</span>
              </button>
            )}
            <button
              onClick={onNext}
              className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold shadow-md transition flex items-center gap-2 hover:scale-105 active:scale-95 animate-pulse cursor-pointer"
              title="Proceed to Step 3: Satellite & Orientation"
            >
              <span>Next: Satellite & Orientation</span>
              <span className="text-sm font-black">→</span>
            </button>
          </div>
        )}

        {/* Item Inspector Drawer when an item is selected */}
        {selectedItemId && (() => {
          const selectedItem = (geometry.items ?? []).find(it => it.id === selectedItemId);
          if (!selectedItem) return null;
          return (
            <ItemInspector
              item={selectedItem}
              onUpdateItem={handleUpdateItemMarker}
              onDeleteItem={handleDeleteItemMarker}
              onClose={() => setSelectedItemId(null)}
            />
          );
        })()}

        {/* Vertex Delete button if selected */}
        {selectedVertexIndex !== null && geometry.plot.length > 3 && (
          <div className="absolute top-4 right-4 bg-white/95 border border-[#A8A8A8]/30 p-2.5 rounded-xl shadow-lg flex items-center gap-2 text-xs text-[#0F172A] backdrop-blur">
            <span className="text-[#EA580C] font-bold">Vertex #{selectedVertexIndex + 1} selected</span>
            <button
              onClick={() => handleDeleteVertex(selectedVertexIndex)}
              className="px-2.5 py-1 bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded font-medium shadow-sm cursor-pointer"
            >
              Delete
            </button>
          </div>
        )}
      </div>

      {/* Scale Input Modal */}
      {scaleInputModal && (
        <div className="fixed inset-0 bg-[#0F172A]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#A8A8A8]/40 rounded-2xl p-6 max-w-sm w-full shadow-2xl text-[#0F172A]">
            <h3 className="text-base font-bold mb-1 text-[#0F172A]">Calibrate Plot Scale</h3>
            <p className="text-xs text-[#717889] mb-4">
              Enter the real physical distance between the two tapped points:
            </p>
            <input
              type="text"
              autoFocus
              value={scaleDimensionString}
              onChange={e => setScaleDimensionString(e.target.value)}
              placeholder="e.g. 37'-6&quot; or 37.5 ft"
              className="w-full px-3 py-2 bg-[#FFFBF5] border border-[#A8A8A8]/35 rounded-lg text-sm mb-4 focus:outline-none focus:border-[#EA580C] text-[#0F172A]"
            />
            {scaleError && (
              <p role="alert" className="mb-3 text-xs text-red-600">
                {scaleError}
              </p>
            )}
            <div className="flex justify-end gap-2 text-xs">
              <button
                onClick={() => {
                  setScaleInputModal(false);
                  setScalePoints([]);
                  setScaleError(null);
                }}
                className="px-3 py-2 bg-[#FFFBF5] hover:bg-stone-100 text-[#0F172A] border border-[#A8A8A8]/30 rounded-lg font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={applyScaleCalibration}
                className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-bold shadow-sm cursor-pointer"
              >
                Apply Scale
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
