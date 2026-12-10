import { deg, norm, rad } from '../vastu-engine/bearing';
import type { Point } from '../vastu-engine/types';

export interface LatLng {
  lat: number;
  lng: number;
}

/** Initial great-circle bearing from point A to point B in degrees (0–360 true north). */
export function geoBearing(a: LatLng, b: LatLng): number {
  const phi1 = rad(a.lat);
  const phi2 = rad(b.lat);
  const deltaLambda = rad(b.lng - a.lng);

  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);

  return norm(deg(Math.atan2(y, x)));
}

/**
 * Calculates plan upBearing when user draws A->B on satellite (mapBearing)
 * and taps the same edge P->Q on the plan.
 */
export function upBearingFromEdge(mapBearing: number, P: Point, Q: Point): number {
  const dx = Q.x - P.x;
  const dyUp = P.y - Q.y; // image y is down, so dyUp is positive upwards
  const edgeFromUp = deg(Math.atan2(dx, dyUp));
  return norm(mapBearing - edgeFromUp);
}

/**
 * Parses DMS string like: 29°55'11.1"N or 73°52'53.2"E
 */
export function parseDMSCoordinate(dms: string): number | null {
  const trimmed = dms.trim();
  // Match degrees, minutes, seconds, and direction hemisphere
  const match = trimmed.match(/^(\d+(?:\.\d+)?)[°\s]+(\d+(?:\.\d+)?)[′'\s]+(\d+(?:\.\d+)?)[″"]?\s*([NSEWnsew])$/);
  if (!match) return null;

  const degVal = parseFloat(match[1]);
  const minVal = parseFloat(match[2]);
  const secVal = parseFloat(match[3]);
  const dir = match[4].toUpperCase();

  let dec = degVal + minVal / 60 + secVal / 3600;
  if (dir === 'S' || dir === 'W') {
    dec = -dec;
  }
  return dec;
}

/**
 * Parses lat/long from various string inputs:
 * 1. Decimal pairs: "29.91975, 73.881444"
 * 2. DMS pairs: '29°55\'11.1"N 73°52\'53.2"E'
 * 3. Google Maps URLs: https://www.google.com/maps/@29.91975,73.881444,19z
 */
export function parseLatLng(input: string): LatLng | null {
  const str = input.trim();
  if (!str) return null;

  // 1. OpenStreetMap URL:
  // e.g. https://www.openstreetmap.org/#map=19/28.61390/77.20900
  // or https://www.openstreetmap.org/?mlat=28.61390&mlon=77.20900
  const osmMatch = str.match(/openstreetmap\.org\/.*(?:#map=\d+\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)|[?&]mlat=(-?\d+(?:\.\d+)?)[&]mlon=(-?\d+(?:\.\d+)?))/);
  if (osmMatch) {
    const lat = parseFloat(osmMatch[1] || osmMatch[3]);
    const lng = parseFloat(osmMatch[2] || osmMatch[4]);
    if (!isNaN(lat) && !isNaN(lng)) {
      return { lat, lng };
    }
  }

  // 2. Google Maps URL regex: @(-?\d+\.\d+),(-?\d+\.\d+) or ?q=(-?\d+\.\d+),(-?\d+\.\d+)
  const urlMatch = str.match(/[@?&](?:q=)?(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (urlMatch) {
    const lat = parseFloat(urlMatch[1]);
    const lng = parseFloat(urlMatch[2]);
    if (!isNaN(lat) && !isNaN(lng)) {
      return { lat, lng };
    }
  }

  // 2. DMS coordinates: e.g. 29°55'11.1"N 73°52'53.2"E or 29°55'11.1"N, 73°52'53.2"E
  const dmsRegex = /((?:\d+(?:\.\d+)?)[°\s]+(?:\d+(?:\.\d+)?)[′'\s]+(?:\d+(?:\.\d+)?)[″"]?\s*[NSns])[\s,]+((?:\d+(?:\.\d+)?)[°\s]+(?:\d+(?:\.\d+)?)[′'\s]+(?:\d+(?:\.\d+)?)[″"]?\s*[EWew])/;
  const dmsMatch = str.match(dmsRegex);
  if (dmsMatch) {
    const lat = parseDMSCoordinate(dmsMatch[1]);
    const lng = parseDMSCoordinate(dmsMatch[2]);
    if (lat !== null && lng !== null) {
      return { lat, lng };
    }
  }

  // 3. Decimal coordinates: "29.91975, 73.881444" or "29.91975 73.881444"
  const decMatch = str.match(/^(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)$/);
  if (decMatch) {
    const lat = parseFloat(decMatch[1]);
    const lng = parseFloat(decMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat, lng };
    }
  }

  return null;
}
