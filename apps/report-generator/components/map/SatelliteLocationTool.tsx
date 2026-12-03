'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Map as MapLibreMap, Marker as MapLibreMarker } from 'maplibre-gl';
import geomagnetism from 'geomagnetism';
import { geoBearing, parseLatLng, upBearingFromEdge, type LatLng } from '../../lib/geo';
import { bearingDifference, norm, upBearingFromCompass } from '../../lib/vastu-engine';

export type MapLayerType = 'osm' | 'voyager' | 'satellite';

export interface SatelliteLocationToolProps {
  initialLat?: number;
  initialLng?: number;
  currentUpBearing: number | null;
  northRef: 'magnetic' | 'true';
  customerCompassCenterDeg?: number | null;
  customerCompassCenterCardinal?: string | null;
  onUpdateOrientation: (params: {
    /** null = the orientation has not been set yet: moving the map must not invent one */
    upBearing: number | null;
    northRef: 'magnetic' | 'true';
    lat?: number;
    lng?: number;
    declination?: number;
    orientationSource: 'manual' | 'compass' | 'satellite';
  }) => void;
  onNext?: () => void;
  onBack?: () => void;
}

interface GeocodeResult {
  place_id: string | number;
  display_name: string;
  lat: string;
  lon: string;
}

export const SatelliteLocationTool: React.FC<SatelliteLocationToolProps> = ({
  initialLat,
  initialLng,
  currentUpBearing,
  northRef,
  customerCompassCenterDeg,
  customerCompassCenterCardinal,
  onUpdateOrientation,
  onNext,
  onBack,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<MapLibreMarker[]>([]);
  const centerMarkerRef = useRef<MapLibreMarker | null>(null);

  // Active Map Layer: Default to OpenStreetMap
  const [activeLayer, setActiveLayer] = useState<MapLayerType>('osm');

  // Coordinates (default to provided props or central location)
  const defaultLat = initialLat ?? 28.6139;
  const defaultLng = initialLng ?? 77.2090;

  const [coordInput, setCoordInput] = useState<string>(
    initialLat && initialLng ? `${initialLat.toFixed(5)}, ${initialLng.toFixed(5)}` : ''
  );
  const [coords, setCoords] = useState<LatLng>({ lat: defaultLat, lng: defaultLng });
  const [declination, setDeclination] = useState<number>(1.88);

  // OpenStreetMap Search / Geocoding
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<GeocodeResult[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [showSearchResults, setShowSearchResults] = useState<boolean>(false);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Ruler Line tool for plot edge bearing
  const [rulerPoints, setRulerPoints] = useState<LatLng[]>([]);
  const [satelliteBearing, setSatelliteBearing] = useState<number | null>(null);
  const [resolvedSatelliteUpBearing, setResolvedSatelliteUpBearing] = useState<number | null>(null);
  const [toolMode, setToolMode] = useState<'ruler' | 'center'>('ruler');

  // Compass state
  const [compassActive, setCompassActive] = useState<boolean>(false);
  const [compassHeading, setCompassHeading] = useState<number | null>(null);
  const [compassStability, setCompassStability] = useState<'stable' | 'unstable' | 'sampling'>('sampling');
  const [compassSamples, setCompassSamples] = useState<number[]>([]);

  // Selected North Reference
  const [activeNorthRef, setActiveNorthRef] = useState<'magnetic' | 'true'>(northRef);

  // The map's click and the pin's drag handlers are created once; they read the current values from here.
  const latest = useRef({ toolMode, currentUpBearing, activeNorthRef, declination, onUpdateOrientation });
  useEffect(() => {
    latest.current = { toolMode, currentUpBearing, activeNorthRef, declination, onUpdateOrientation };
  });
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    if (initialLat && initialLng) {
      setCoords({ lat: initialLat, lng: initialLng });
      setCoordInput(`${initialLat.toFixed(5)}, ${initialLng.toFixed(5)}`);
    }
  }, [initialLat, initialLng]);

  // Compute declination whenever coordinates change
  useEffect(() => {
    try {
      const model = geomagnetism.model();
      const info = model.point([coords.lat, coords.lng]);
      if (info && typeof info.decl === 'number') {
        setDeclination(Math.round(info.decl * 100) / 100);
      }
    } catch (e) {
      console.warn('Declination computation error:', e);
    }
  }, [coords]);

  // Initialize MapLibre GL with OpenStreetMap as primary layer
  useEffect(() => {
    if (!mapContainerRef.current) return;
    let isMounted = true;

    async function initMap() {
      const maplibre = await import('maplibre-gl');
      if (!isMounted || !mapContainerRef.current) return;
      // Turbopack does not rewrite maplibre's internal worker URL, so point it at the bundled asset.
      maplibre.setWorkerUrl(new URL('../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      const map = new maplibre.Map({
        container: mapContainerRef.current,
        style: {
          version: 8,
          sources: {
            // 1. OpenStreetMap Standard (Open & Free)
            'osm-tiles': {
              type: 'raster',
              tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
              tileSize: 256,
              attribution:
                '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
              maxzoom: 19,
            },
            // 2. OpenStreetMap Detailed Urban / Carto Voyager
            'osm-voyager': {
              type: 'raster',
              tiles: ['https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png'],
              tileSize: 256,
              attribution:
                '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors &copy; CARTO',
              maxzoom: 20,
            },
            // 3. Open Aerial / Satellite (Esri World Imagery)
            'satellite': {
              type: 'raster',
              tiles: [
                'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
              ],
              tileSize: 256,
              attribution: 'Tiles &copy; Esri &mdash; Open GIS Community',
              maxzoom: 22,
            },
          },
          layers: [
            {
              id: 'layer-osm',
              type: 'raster',
              source: 'osm-tiles',
              minzoom: 0,
              maxzoom: 19,
              layout: { visibility: 'visible' },
            },
            {
              id: 'layer-voyager',
              type: 'raster',
              source: 'osm-voyager',
              minzoom: 0,
              maxzoom: 20,
              layout: { visibility: 'none' },
            },
            {
              id: 'layer-satellite',
              type: 'raster',
              source: 'satellite',
              minzoom: 0,
              maxzoom: 22,
              layout: { visibility: 'none' },
            },
          ],
        },
        center: [coords.lng, coords.lat],
        zoom: 18.2,
        maxZoom: 21,
      });

      map.addControl(new maplibre.NavigationControl(), 'top-right');

      // Click handler on map
      map.on('click', e => {
        const pt: LatLng = { lat: e.lngLat.lat, lng: e.lngLat.lng };
        const now = latest.current;

        if (now.toolMode === 'center') {
          // Relocate plot center
          setCoords(pt);
          setCoordInput(`${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}`);
          now.onUpdateOrientation({
            upBearing: now.currentUpBearing,
            northRef: now.activeNorthRef,
            lat: pt.lat,
            lng: pt.lng,
            declination: now.declination,
            orientationSource: 'manual',
          });
        } else {
          // Ruler alignment points
          setRulerPoints(prev => {
            if (prev.length >= 2) {
              return [pt];
            }
            return [...prev, pt];
          });
        }
      });

      mapRef.current = map;
      setMapReady(true);
    }

    initMap();

    return () => {
      isMounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Switch map layer dynamically
  const switchMapLayer = (layer: MapLayerType) => {
    setActiveLayer(layer);
    const map = mapRef.current;
    if (!map) return;

    try {
      map.setLayoutProperty('layer-osm', 'visibility', layer === 'osm' ? 'visible' : 'none');
      map.setLayoutProperty('layer-voyager', 'visibility', layer === 'voyager' ? 'visible' : 'none');
      map.setLayoutProperty('layer-satellite', 'visibility', layer === 'satellite' ? 'visible' : 'none');
    } catch (err) {
      console.warn('Error toggling map layer:', err);
    }
  };

  // Update map center and plot center pin when coordinates change
  useEffect(() => {
    async function updateCenterMarker() {
      if (!mapRef.current) return;
      const maplibre = await import('maplibre-gl');

      mapRef.current.flyTo({
        center: [coords.lng, coords.lat],
        zoom: 18.2,
        essential: true,
      });

      // Update or create center pin
      if (centerMarkerRef.current) {
        centerMarkerRef.current.setLngLat([coords.lng, coords.lat]);
      } else {
        const el = document.createElement('div');
        el.className =
          'w-7 h-7 rounded-full bg-blue-600 border-2 border-white text-white flex items-center justify-center shadow-2xl cursor-pointer ring-4 ring-blue-500/30';
        el.innerHTML = `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 2v20m10-10H2" />
        </svg>`;
        el.title = 'Plot Center';

        centerMarkerRef.current = new maplibre.Marker({ element: el, draggable: true })
          .setLngLat([coords.lng, coords.lat])
          .addTo(mapRef.current);

        centerMarkerRef.current.on('dragend', () => {
          if (!centerMarkerRef.current) return;
          const pos = centerMarkerRef.current.getLngLat();
          const newPt = { lat: pos.lat, lng: pos.lng };
          setCoords(newPt);
          setCoordInput(`${newPt.lat.toFixed(5)}, ${newPt.lng.toFixed(5)}`);
          const now = latest.current;
          now.onUpdateOrientation({
            upBearing: now.currentUpBearing,
            northRef: now.activeNorthRef,
            lat: newPt.lat,
            lng: newPt.lng,
            declination: now.declination,
            orientationSource: 'manual',
          });
        });
      }
    }

    updateCenterMarker();
  }, [coords, mapReady]);

  // Update ruler bearing calculation & edge markers
  useEffect(() => {
    async function updateMarkers() {
      if (!mapRef.current) return;
      const maplibre = await import('maplibre-gl');

      // Clear existing ruler markers
      markersRef.current.forEach(m => m.remove());
      markersRef.current = [];

      rulerPoints.forEach((pt, index) => {
        const el = document.createElement('div');
        el.className =
          'w-6 h-6 rounded-full bg-emerald-500 border-2 border-white text-white font-bold text-xs flex items-center justify-center shadow-lg';
        el.innerText = (index + 1).toString();

        const marker = new maplibre.Marker({ element: el })
          .setLngLat([pt.lng, pt.lat])
          .addTo(mapRef.current!);
        markersRef.current.push(marker);
      });

      if (rulerPoints.length === 2) {
        const bearing = geoBearing(rulerPoints[0], rulerPoints[1]);
        setSatelliteBearing(Math.round(bearing * 100) / 100);

        // Assume front edge runs downwards (+y) on image space like reference PDF
        const P = { x: 100, y: 100 };
        const Q = { x: 100, y: 300 }; // downwards on image
        const up = upBearingFromEdge(bearing, P, Q);
        setResolvedSatelliteUpBearing(Math.round(up * 100) / 100);
      } else {
        setSatelliteBearing(null);
        setResolvedSatelliteUpBearing(null);
      }
    }

    updateMarkers();
  }, [rulerPoints]);

  // Handle Geocoding Search (OpenStreetMap Nominatim)
  const handleSearchChange = (query: string) => {
    setSearchQuery(query);

    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (!query.trim() || query.trim().length < 2) {
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    setIsSearching(true);
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(query.trim())}`);
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data.results || []);
          setShowSearchResults((data.results || []).length > 0);
        }
      } catch (err) {
        console.warn('Location search error:', err);
      } finally {
        setIsSearching(false);
      }
    }, 400);
  };

  const handleSelectLocation = (result: GeocodeResult) => {
    const lat = parseFloat(result.lat);
    const lng = parseFloat(result.lon);
    if (!isNaN(lat) && !isNaN(lng)) {
      const newCoords = { lat, lng };
      setCoords(newCoords);
      setCoordInput(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      setRulerPoints([]);
      setShowSearchResults(false);
      setSearchQuery(result.display_name.split(',')[0]);

      onUpdateOrientation({
        upBearing: currentUpBearing,
        northRef: activeNorthRef,
        lat,
        lng,
        declination,
        orientationSource: 'manual',
      });
    }
  };

  // Browser Geolocation (Locate Me)
  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      pos => {
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(pt);
        setCoordInput(`${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}`);
        onUpdateOrientation({
          upBearing: currentUpBearing,
          northRef: activeNorthRef,
          lat: pt.lat,
          lng: pt.lng,
          declination,
          orientationSource: 'manual',
        });
      },
      err => {
        alert('Could not determine current location: ' + err.message);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Parse direct coordinate / URL input
  const handleParseCoordinates = () => {
    const parsed = parseLatLng(coordInput);
    if (parsed) {
      setCoords(parsed);
      setRulerPoints([]);
      onUpdateOrientation({
        upBearing: currentUpBearing,
        northRef: activeNorthRef,
        lat: parsed.lat,
        lng: parsed.lng,
        declination,
        orientationSource: 'manual',
      });
    } else {
      alert('Could not parse coordinate. Enter Decimal (28.613, 77.209), DMS, OpenStreetMap link, or Google Maps link.');
    }
  };

  // Compass capture (TP §5.5)
  const startCompassCapture = async () => {
    setCompassActive(true);
    setCompassSamples([]);
    setCompassStability('sampling');

    if (
      typeof window !== 'undefined' &&
      typeof (DeviceOrientationEvent as any)?.requestPermission === 'function'
    ) {
      try {
        const permission = await (DeviceOrientationEvent as any).requestPermission();
        if (permission !== 'granted') {
          alert('Device orientation permission denied');
          setCompassActive(false);
          return;
        }
      } catch (e) {
        console.warn('Orientation permission error:', e);
      }
    }

    const samples: number[] = [];
    const meanHeading = () => {
      let sinSum = 0;
      let cosSum = 0;
      for (const s of samples) {
        const r = (s * Math.PI) / 180;
        sinSum += Math.sin(r);
        cosSum += Math.cos(r);
      }
      return Math.round(norm((Math.atan2(sinSum, cosSum) * 180) / Math.PI) * 10) / 10;
    };
    const stop = () => {
      window.removeEventListener('deviceorientationabsolute' as any, handler);
      window.removeEventListener('deviceorientation', handler);
    };
    const handler = (e: DeviceOrientationEvent) => {
      let heading: number | null = null;
      if (typeof (e as any).webkitCompassHeading === 'number') {
        heading = (e as any).webkitCompassHeading;
      } else if (typeof e.alpha === 'number') {
        heading = (360 - e.alpha + 360) % 360;
      }

      if (heading !== null) {
        samples.push(heading);
        if (samples.length >= 15) {
          setCompassHeading(meanHeading());
          setCompassStability('stable');
          setCompassActive(false);
          stop();
        }
      }
    };

    window.addEventListener('deviceorientationabsolute' as any, handler);
    window.addEventListener('deviceorientation', handler);

    // A desktop has no compass: say so rather than offering a heading nobody measured.
    setTimeout(() => {
      stop();
      if (samples.length >= 5) {
        setCompassHeading(meanHeading());
        setCompassStability('stable');
      } else {
        setCompassHeading(null);
        setCompassStability('unstable');
      }
      setCompassActive(false);
    }, 2000);
  };

  // Apply resolved satellite / map bearing
  const handleApplySatelliteBearing = () => {
    if (resolvedSatelliteUpBearing !== null) {
      let finalUp = resolvedSatelliteUpBearing;
      if (activeNorthRef === 'magnetic') {
        finalUp = norm(finalUp - declination);
      }
      onUpdateOrientation({
        upBearing: finalUp,
        northRef: activeNorthRef,
        lat: coords.lat,
        lng: coords.lng,
        declination,
        orientationSource: 'satellite',
      });
    }
  };

  // Apply compass heading (live device)
  const handleApplyCompassHeading = () => {
    if (compassHeading !== null) {
      let finalUp = compassHeading;
      if (activeNorthRef === 'true') {
        finalUp = norm(finalUp + declination);
      }
      onUpdateOrientation({
        upBearing: finalUp,
        northRef: activeNorthRef,
        lat: coords.lat,
        lng: coords.lng,
        declination,
        orientationSource: 'compass',
      });
    }
  };

  // Apply customer's collected center compass heading (North starts at bottom 180° and rotates clockwise by center degree)
  const handleApplyCustomerCenterCompass = () => {
    if (customerCompassCenterDeg !== null && customerCompassCenterDeg !== undefined) {
      // North starts at the bottom (upBearing 180) and rotates clockwise by the reading C => upBearing = norm(180 - C)
      const calculatedUp = upBearingFromCompass(customerCompassCenterDeg);
      let finalUp = calculatedUp;
      if (activeNorthRef === 'true') {
        finalUp = norm(finalUp + declination);
      }
      onUpdateOrientation({
        upBearing: Math.round(finalUp * 10) / 10,
        northRef: activeNorthRef,
        lat: coords.lat,
        lng: coords.lng,
        declination,
        orientationSource: 'compass',
      });
    }
  };

  // Cross-check warning (>5°)
  const crossCheckDifference =
    resolvedSatelliteUpBearing !== null && currentUpBearing !== null
      ? bearingDifference(currentUpBearing, resolvedSatelliteUpBearing)
      : null;
  const showCrossCheckWarning = crossCheckDifference !== null && crossCheckDifference > 5;

  return (
    <div className="flex flex-col h-full bg-[#FFFBF5] text-[#0F172A] p-4 gap-4 overflow-y-auto">
      {/* Warning banner if cross-check differs by > 5° */}
      {showCrossCheckWarning && (
        <div className="p-3 bg-[#B91C1C]/10 border border-[#B91C1C]/40 text-[#B91C1C] rounded-xl text-xs flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2">
            <span className="text-base font-bold">⚠️</span>
            <span>
              <strong>Orientation Cross-Check Alert:</strong> Map alignment ({resolvedSatelliteUpBearing}°)
              differs from current plan upBearing ({currentUpBearing !== null ? `${currentUpBearing}°` : 'Not set'}) by{' '}
              <strong>{crossCheckDifference?.toFixed(1)}°</strong> (&gt; 5°). Review plot edge alignment.
            </span>
          </div>
          <button
            onClick={handleApplySatelliteBearing}
            className="px-3 py-1 bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded-lg font-bold text-xs ml-4 shadow-sm cursor-pointer"
          >
            Sync to Map
          </button>
        </div>
      )}

      {/* Top Controls: OpenStreetMap Address Search + Coordinates + North Reference */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-[#A8A8A8]/30 shadow-sm">
        {/* Address Search via OpenStreetMap */}
        <div className="relative flex-1 min-w-[280px]">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#A8A8A8]">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={e => handleSearchChange(e.target.value)}
              onFocus={() => searchResults.length > 0 && setShowSearchResults(true)}
              placeholder="Search address, city, or plot (OpenStreetMap)..."
              className="w-full pl-9 pr-8 py-1.5 bg-[#FFFBF5] border border-[#A8A8A8]/35 rounded-lg text-xs text-[#0F172A] placeholder-[#A8A8A8] focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C]"
            />
            {isSearching && (
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                <div className="w-3.5 h-3.5 border-2 border-[#EA580C] border-t-transparent rounded-full animate-spin" />
              </div>
            )}
          </div>

          {/* Autocomplete Dropdown */}
          {showSearchResults && searchResults.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-[#A8A8A8]/35 rounded-xl shadow-2xl z-50 max-h-60 overflow-y-auto divide-y divide-[#A8A8A8]/15 text-[#0F172A]">
              {searchResults.map(item => (
                <button
                  key={item.place_id}
                  onClick={() => handleSelectLocation(item)}
                  className="w-full px-3.5 py-2.5 text-left text-xs text-[#0F172A] hover:bg-[#FFFBF5] transition flex items-start gap-2.5 cursor-pointer"
                >
                  <span className="text-[#EA580C] mt-0.5">📍</span>
                  <span className="flex-1 truncate">{item.display_name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Coordinate Input & Locate Buttons */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={coordInput}
            onChange={e => setCoordInput(e.target.value)}
            placeholder="Lat, Lng or URL"
            className="w-48 px-3 py-1.5 bg-[#FFFBF5] border border-[#A8A8A8]/35 rounded-lg text-xs text-[#0F172A] font-mono focus:outline-none focus:border-[#EA580C]"
            title="Paste Decimal, DMS, Google Maps link, or OpenStreetMap link"
          />
          <button
            onClick={handleParseCoordinates}
            className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold shadow-sm transition shrink-0 cursor-pointer"
          >
            Locate
          </button>
          <button
            onClick={handleLocateMe}
            title="Use current GPS location"
            className="px-2.5 py-1.5 bg-white hover:bg-[#FFFBF5] text-[#0F172A] border border-[#A8A8A8]/30 rounded-lg text-xs font-semibold transition flex items-center gap-1 shrink-0 shadow-sm cursor-pointer"
          >
            <svg className="w-3.5 h-3.5 text-[#EA580C]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <span className="hidden sm:inline">My GPS</span>
          </button>
        </div>

        {/* WMM Declination & North Reference Toggle */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="text-xs bg-[#FFFBF5] px-2.5 py-1.5 rounded-lg border border-[#A8A8A8]/30 text-[#717889]">
            <span>Declination: </span>
            <span className="font-bold text-[#0F172A]">
              {declination >= 0 ? `+${declination}° E` : `${declination}° W`}
            </span>
          </div>

          <div className="flex items-center bg-[#FFFBF5] p-0.5 rounded-lg border border-[#A8A8A8]/30 text-xs">
            <button
              onClick={() => {
                setActiveNorthRef('true');
                onUpdateOrientation({
                  upBearing: currentUpBearing,
                  northRef: 'true',
                  lat: coords.lat,
                  lng: coords.lng,
                  declination,
                  orientationSource: 'manual',
                });
              }}
              className={`px-2.5 py-1 rounded-md transition font-bold cursor-pointer ${
                activeNorthRef === 'true'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-[#717889] hover:text-[#0F172A]'
              }`}
            >
              True N
            </button>
            <button
              onClick={() => {
                setActiveNorthRef('magnetic');
                onUpdateOrientation({
                  upBearing: currentUpBearing,
                  northRef: 'magnetic',
                  lat: coords.lat,
                  lng: coords.lng,
                  declination,
                  orientationSource: 'manual',
                });
              }}
              className={`px-2.5 py-1 rounded-md transition font-bold cursor-pointer ${
                activeNorthRef === 'magnetic'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-[#717889] hover:text-[#0F172A]'
              }`}
            >
              Mag N
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid: Open Maps Container + Tools Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 flex-1 min-h-[480px]">
        {/* Map Container */}
        <div className="lg:col-span-2 relative rounded-2xl overflow-hidden border border-[#A8A8A8]/30 bg-stone-100 flex flex-col shadow-sm">
          <div ref={mapContainerRef} className="flex-1 w-full h-full min-h-[420px]" />

          {/* Floating Map Layer Switcher (OpenStreetMap Standard / Voyager / Satellite) */}
          <div className="absolute top-3 right-14 z-10 bg-white/95 backdrop-blur-md border border-[#A8A8A8]/30 p-1 rounded-xl shadow-lg flex items-center gap-1 text-xs">
            <button
              onClick={() => switchMapLayer('osm')}
              className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeLayer === 'osm'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-[#717889] hover:text-[#0F172A]'
              }`}
            >
              <span>🗺️</span>
              <span>OpenStreetMap</span>
            </button>
            <button
              onClick={() => switchMapLayer('voyager')}
              className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeLayer === 'voyager'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-[#717889] hover:text-[#0F172A]'
              }`}
            >
              <span>🏢</span>
              <span>Detailed Streets</span>
            </button>
            <button
              onClick={() => switchMapLayer('satellite')}
              className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeLayer === 'satellite'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-[#717889] hover:text-[#0F172A]'
              }`}
            >
              <span>🛰️</span>
              <span>Satellite</span>
            </button>
          </div>

          {/* Tool Mode Toggle & Interactive Ruler Info */}
          <div className="absolute top-3 left-3 z-10 bg-white/95 backdrop-blur-md border border-[#A8A8A8]/35 p-3.5 rounded-2xl shadow-xl text-xs max-w-sm text-[#0F172A]">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#EA580C] animate-pulse" />
                <span>{toolMode === 'ruler' ? 'Edge Alignment Ruler' : 'Plot Center Mode'}</span>
              </div>
              <div className="flex items-center bg-[#FFFBF5] p-0.5 rounded-lg border border-[#A8A8A8]/30 text-[11px]">
                <button
                  onClick={() => setToolMode('ruler')}
                  className={`px-2 py-0.5 rounded cursor-pointer transition font-bold ${
                    toolMode === 'ruler' ? 'bg-orange-600 text-white shadow-sm' : 'text-[#717889]'
                  }`}
                >
                  Ruler
                </button>
                <button
                  onClick={() => setToolMode('center')}
                  className={`px-2 py-0.5 rounded cursor-pointer transition font-bold ${
                    toolMode === 'center' ? 'bg-orange-600 text-white shadow-sm' : 'text-[#717889]'
                  }`}
                >
                  Center Pin
                </button>
              </div>
            </div>

            {toolMode === 'ruler' ? (
              <>
                <p className="text-[#717889] mb-2 leading-relaxed">
                  Click 2 points along the front plot boundary on the map to compute edge bearing.
                </p>

                {satelliteBearing !== null ? (
                  <div className="space-y-1.5 bg-[#FFFBF5] p-2.5 rounded-xl border border-[#A8A8A8]/30">
                    <div className="flex justify-between">
                      <span className="text-[#717889]">Front Edge Bearing:</span>
                      <span className="font-bold text-[#EA580C]">{satelliteBearing}°</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#717889]">Resolved Plan UpBearing:</span>
                      <span className="font-bold text-[#0F172A]">{resolvedSatelliteUpBearing}°</span>
                    </div>
                    <button
                      onClick={handleApplySatelliteBearing}
                      className="mt-2 w-full py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-bold transition cursor-pointer shadow-sm"
                    >
                      Apply {resolvedSatelliteUpBearing}° to Plan
                    </button>
                  </div>
                ) : (
                  <div className="text-[#717889] italic text-[11px]">
                    {rulerPoints.length === 0
                      ? 'Click point 1 (front corner)...'
                      : 'Click point 2 (opposite corner of front edge)...'}
                  </div>
                )}
              </>
            ) : (
              <p className="text-[#717889] leading-relaxed">
                Click anywhere on the map or drag the blue marker to set the exact center of the property.
              </p>
            )}
          </div>

          {/* OpenStreetMap Attribution Footer */}
          <div className="absolute bottom-1 left-2 z-10 text-[10px] text-[#717889] bg-white/90 border border-[#A8A8A8]/20 px-2 py-0.5 rounded backdrop-blur">
            Powered by <strong className="text-[#0F172A]">OpenStreetMap</strong> contributors &bull; 100% Open Maps
          </div>
        </div>

        {/* Right Panel: Orientation Methods Summary */}
        <div className="flex flex-col gap-4">
          {/* Method 1: Map Alignment Result */}
          <div className="bg-white p-5 rounded-2xl border border-[#A8A8A8]/30 shadow-sm">
            <h4 className="text-xs font-bold text-[#0F172A] uppercase tracking-wider mb-2 flex items-center justify-between">
              <span>1. Open Map Alignment</span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-[#EA580C]/15 text-[#EA580C] border border-[#EA580C]/30 font-bold">
                Recommended
              </span>
            </h4>
            <div className="text-xs text-[#717889] mb-3 leading-relaxed">
              Matches OpenStreetMap or aerial ruler edge heading (e.g. 90.06° on reference p.8) directly to the floor plan.
            </div>

            {resolvedSatelliteUpBearing !== null ? (
              <div className="p-3 bg-[#FFFBF5] rounded-xl border border-[#A8A8A8]/30 mb-3">
                <div className="text-xs text-[#717889]">Calculated UpBearing:</div>
                <div className="text-2xl font-black text-[#0F172A]">
                  {resolvedSatelliteUpBearing}°
                </div>
                <div className="text-[11px] text-[#717889] mt-1">
                  Plot front edge heading: {satelliteBearing}°
                </div>
              </div>
            ) : (
              <div className="p-3 bg-[#FFFBF5]/60 rounded-xl border border-dashed border-[#A8A8A8]/35 text-[#717889] text-xs italic mb-3">
                Click 2 points on the map edge to compute
              </div>
            )}
            <button
              disabled={resolvedSatelliteUpBearing === null}
              onClick={handleApplySatelliteBearing}
              className="w-full py-2 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition shadow-sm cursor-pointer"
            >
              Use Map Orientation
            </button>
          </div>

          {/* Method 2: Compass Orientation */}
          <div className="bg-white p-5 rounded-2xl border border-[#A8A8A8]/30 shadow-sm">
            <h4 className="text-xs font-bold text-[#0F172A] uppercase tracking-wider mb-2 flex items-center justify-between">
              <span>2. Customer Compass (Center)</span>
              {customerCompassCenterDeg !== null && customerCompassCenterDeg !== undefined && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-green-50 text-green-700 border border-green-200 font-bold">
                  Verified
                </span>
              )}
            </h4>
            <div className="text-xs text-[#717889] mb-3 leading-relaxed">
              Starts North at the bottom (180°) and rotates it by the customer&apos;s center compass reading.
            </div>

            {customerCompassCenterDeg !== null && customerCompassCenterDeg !== undefined ? (
              <div className="p-3 bg-[#FFFBF5] rounded-xl border border-[#A8A8A8]/30 mb-3 space-y-1.5">
                <div className="flex justify-between items-baseline">
                  <span className="text-xs text-[#717889]">Center Reading:</span>
                  <span className="text-xl font-black text-[#EA580C]">
                    {customerCompassCenterDeg}° {customerCompassCenterCardinal ?? ''}
                  </span>
                </div>
                <div className="flex justify-between items-baseline border-t border-[#ebe5df] pt-1.5">
                  <span className="text-xs text-[#717889]">Resolved UpBearing:</span>
                  <span className="text-sm font-bold text-[#0F172A]">
                    {upBearingFromCompass(customerCompassCenterDeg)}° (Top of plan)
                  </span>
                </div>
              </div>
            ) : compassHeading !== null ? (
              <div className="p-3 bg-[#FFFBF5] rounded-xl border border-[#A8A8A8]/30 mb-3">
                <div className="text-xs text-[#717889]">Device Heading:</div>
                <div className="text-2xl font-black text-[#EA580C]">{compassHeading}°</div>
                <div className="text-[11px] text-[#717889] mt-1">
                  Status: {compassStability === 'stable' ? 'Stable (StdDev < 4°)' : 'Sampling...'}
                </div>
              </div>
            ) : (
              <div className="p-3 bg-[#FFFBF5]/60 rounded-xl border border-dashed border-[#A8A8A8]/35 text-[#717889] text-xs italic mb-3">
                No customer compass recorded on this order.
              </div>
            )}

            {customerCompassCenterDeg !== null && customerCompassCenterDeg !== undefined ? (
              <button
                onClick={handleApplyCustomerCenterCompass}
                className="w-full py-2 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-lg text-xs font-bold transition shadow-sm cursor-pointer"
              >
                Apply Center Compass ({customerCompassCenterDeg}°)
              </button>
            ) : (
              <button
                onClick={compassHeading !== null ? handleApplyCompassHeading : startCompassCapture}
                className={`w-full py-2 rounded-lg text-xs font-bold transition shadow-sm cursor-pointer ${
                  compassHeading !== null
                    ? 'bg-[#EA580C] hover:bg-[#C2410C] text-white'
                    : 'bg-white hover:bg-[#FFFBF5] text-[#0F172A] border border-[#A8A8A8]/30'
                }`}
              >
                {compassHeading !== null ? `Apply ${compassHeading}° Device Compass` : 'Capture Device Compass'}
              </button>
            )}
            {compassStability === 'unstable' && !compassActive && compassHeading === null && (
              <p role="status" className="mt-2 text-[11px] text-red-600">
                No compass sensor available on this device. Use the satellite alignment or enter the bearing in the editor.
              </p>
            )}
          </div>

          {/* Current Resolved State */}
          <div className="bg-white p-5 rounded-2xl border border-[#A8A8A8]/30 shadow-sm">
            <h4 className="text-xs font-bold text-[#0F172A] uppercase tracking-wider mb-2">
              Current Plan Orientation
            </h4>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black text-[#0F172A]">
                {currentUpBearing !== null ? `${currentUpBearing}°` : 'Not Set'}
              </span>
              <span className="text-xs text-[#717889] capitalize font-medium">{activeNorthRef} North</span>
            </div>
            <div className="text-[11px] text-[#717889] mt-1">
              {currentUpBearing !== null
                ? `Top of plan points to ${Math.round(currentUpBearing)}° compass direction.`
                : 'Orientation has not been set yet.'}
            </div>
          </div>

          {/* Navigation Action Bar */}
          {(onBack || onNext) && (
            <div className="pt-2 flex items-center justify-between gap-2">
              {onBack && (
                <button
                  onClick={onBack}
                  className="px-3 py-2 bg-white hover:bg-[#FFFBF5] text-[#0F172A] rounded-lg text-xs font-semibold border border-[#A8A8A8]/30 transition shadow-sm cursor-pointer"
                >
                  ← Back: Geometry
                </button>
              )}
              {onNext && (
                <button
                  onClick={onNext}
                  className="ml-auto px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold shadow-md transition flex items-center gap-1.5 hover:scale-105 active:scale-95 cursor-pointer"
                >
                  <span>Next: Zone Analysis</span>
                  <span className="text-sm font-black">→</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
