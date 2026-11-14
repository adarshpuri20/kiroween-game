// Local_Plane (x east, y north, metres) <-> Scene_Space (x east, y up, z south).

export type Vec3 = { x: number; y: number; z: number };

export function toScene(x: number, y: number, up = 0): Vec3 {
  return { x, y: up, z: -y };
}

export function toLocal(p: Vec3): { x: number; y: number } {
  return { x: p.x, y: -p.z };
}
