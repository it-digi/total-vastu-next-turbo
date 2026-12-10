declare module 'geomagnetism' {
  export interface MagneticElements {
    x: number;
    y: number;
    z: number;
    h: number;
    f: number;
    incl: number;
    decl: number;
  }
  export interface GeoMagModel {
    point(coords: [number, number], altitude?: number, date?: Date): MagneticElements;
  }
  export function model(date?: Date): GeoMagModel;
}


