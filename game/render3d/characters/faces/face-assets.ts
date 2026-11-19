// Face image URLs (task 9.1, Requirement 32.2). An eager glob of the URLs of the face PNGs that exist, so a missing
// file means no entry and no request. Wolfy, Drac and Mummie are `assets-src/faces/<actor>_neo.png`; Franky and Woody
// (task 16.1) are `assets-src/faces/neo/franky.png` and `woody.png`. The other files in `neo/` are copies of the
// root files and are not globbed. `<actor>_neo_frightened.png` is used for the frightened cell when it exists.

/** URLs keyed `wolfy` and `wolfy_frightened`. */
export type FaceUrls = Readonly<Record<string, string>>;

const FACE_GLOB: Record<string, unknown> = import.meta.glob(
  [
    "../../../../assets-src/faces/*_neo.png",
    "../../../../assets-src/faces/*_neo_frightened.png",
    "../../../../assets-src/faces/neo/franky.png",
    "../../../../assets-src/faces/neo/woody.png",
  ],
  { query: "?url", import: "default", eager: true },
);

/** Pure: turns glob results (path to URL) into URLs keyed by actor, skipping anything that is not a string URL. */
export function faceUrlsFromGlob(found: Readonly<Record<string, unknown>>): FaceUrls {
  const out: Record<string, string> = {};
  for (const path of Object.keys(found).sort()) {
    const url = found[path];
    const m = /([a-z]+)_neo(_frightened)?\.png$/.exec(path) ?? /\/neo\/(franky|woody)()\.png$/.exec(path);
    if (typeof url !== "string" || m === null) continue;
    out[m[2] === undefined || m[2] === "" ? m[1]! : `${m[1]}_frightened`] = url;
  }
  return out;
}

export const FACE_URLS: FaceUrls = faceUrlsFromGlob(FACE_GLOB);
