import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { project } from './world-math';

let cache: Promise<string> | null = null;

/** Tierras del mundo (países de Natural Earth, 1:50 millones, dominio público) como un solo trazado SVG en coordenadas de zoom 0. Se carga la primera vez que se abre el mapa. */
export function loadLand(): Promise<string> {
  cache ??= import('world-atlas/countries-50m.json').then((m) => {
    const topo = ((m as { default?: unknown }).default ?? m) as unknown as Topology;
    const fc = feature(topo, topo.objects.countries as GeometryCollection) as unknown as { features: { geometry: { type: string; coordinates: number[][][] | number[][][][] } }[] };
    let d = '';
    const emit = (pts: number[][], shift: number) => {
      pts.forEach(([lon, lat], i) => {
        const p = project(lat!, lon! + shift);
        d += `${i ? 'L' : 'M'}${p.x.toFixed(4)} ${p.y.toFixed(4)}`;
      });
      d += 'Z';
    };
    // Un país que cruza el meridiano 180 (Rusia, Fiji…) trae el anillo saltando de +180 a −180: se «desenrolla» para que sea continuo y se dibuja también
    // desplazado una vuelta, así cada mitad cae en su lado del mapa y no aparece una línea que cruza el mundo entero.
    const ring = (r: number[][]) => {
      const pts: number[][] = [];
      let off = 0, prev: number | null = null;
      for (const [lon, lat] of r) {
        let l = lon! + off;
        if (prev !== null) {
          if (l - prev > 180) { off -= 360; l -= 360; } else if (l - prev < -180) { off += 360; l += 360; }
        }
        prev = l;
        pts.push([l, lat!]);
      }
      const lons = pts.map((q) => q[0]!);
      emit(pts, 0);
      if (Math.max(...lons) > 180) emit(pts, -360);
      if (Math.min(...lons) < -180) emit(pts, 360);
    };
    for (const f of fc.features) {
      if (f.geometry.type === 'Polygon') for (const r of f.geometry.coordinates as number[][][]) ring(r);
      else if (f.geometry.type === 'MultiPolygon') for (const poly of f.geometry.coordinates as number[][][][]) for (const r of poly) ring(r);
    }
    return d;
  });
  return cache;
}
