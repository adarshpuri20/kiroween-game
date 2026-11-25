// BufferGeometry builders for the city, deck and mist data in SceneData. No GL context is needed.
import { BufferAttribute, BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { WallBuffers } from "./city/facade";
import type { MistBuffers } from "./city/mist";
import type { RoofBuffers } from "./city/roof";
import type { DeckBuffers } from "./city/slab-mesh";
import { windowAttribute, type WindowTable } from "./city/windows";

/** City walls: position, normal, uv (metres), linear colour and the `aWin` window lookup (offset, bays, floors). */
export function wallGeometry(d: WallBuffers, table: WindowTable | null): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(d.positions, 3));
  g.setAttribute("normal", new BufferAttribute(d.normals, 3));
  g.setAttribute("uv", new BufferAttribute(d.uvs, 2));
  g.setAttribute("color", new BufferAttribute(d.colors, 3));
  g.setAttribute("aWin", new BufferAttribute(windowAttribute(table, d.vertexSegment), 3));
  g.setAttribute("aBid", new BufferAttribute(d.bid, 1));
  g.setAttribute("aTopY", new BufferAttribute(d.topY, 1));
  g.setIndex(new BufferAttribute(d.indices, 1));
  return g;
}

export function roofGeometry(d: RoofBuffers): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(d.positions, 3));
  g.setAttribute("normal", new BufferAttribute(d.normals, 3));
  g.setAttribute("color", new BufferAttribute(d.colors, 3));
  g.setAttribute("uv", new BufferAttribute(d.uv, 2));
  g.setAttribute("aBid", new BufferAttribute(d.bid, 1));
  g.setAttribute("aEdge", new BufferAttribute(d.edge, 1));
  g.setIndex(new BufferAttribute(d.indices, 1));
  return g;
}

/** Coarse roofs followed by the roof detail, as one geometry (one main-pass draw). Inputs are left untouched. */
export function mergeRoofGeometry(coarse: BufferGeometry, detail: BufferGeometry, extra: BufferGeometry | null = null): BufferGeometry {
  // `extra` (the surroundings, characters-feel-world 5.1) goes last, so the coarse and detail index ranges stay put.
  const merged = mergeGeometries(extra ? [coarse, detail, extra] : [coarse, detail], false);
  detail.dispose();
  extra?.dispose();
  if (!merged) throw new Error("roof geometries could not be merged");
  return merged;
}

/** Deck geometry (world metres, y up). Normals come from the deck builder, not from the index order. */
export function deckGeometry(d: DeckBuffers): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(d.positions, 3));
  g.setAttribute("normal", new BufferAttribute(d.normals, 3));
  g.setIndex(new BufferAttribute(d.indices, 1));
  return g;
}

/**
 * The bake colours the whole deck like ground. Keep that on the top surface (it carries AO and lamp
 * pools) and put the deck's own colours back on the bevel, side and park or plaza patches.
 */
export function restoreDeckColours(g: BufferGeometry, d: DeckBuffers): void {
  const colour = g.getAttribute("color");
  if (!colour) return;
  for (let i = d.topVertexCount; i < colour.count; i++) colour.setXYZ(i, d.colors[i * 3]!, d.colors[i * 3 + 1]!, d.colors[i * 3 + 2]!);
  colour.needsUpdate = true;
}

export function mistGeometry(d: MistBuffers): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(d.positions, 3));
  g.setAttribute("color", new BufferAttribute(d.colors, 4));
  g.setIndex(new BufferAttribute(d.indices, 1));
  return g;
}
