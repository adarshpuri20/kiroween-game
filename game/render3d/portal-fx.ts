// Wrap effect maths (characters-feel-world task 8.16, R4). The pure model lives in game/render/wrap-model.ts so that
// Renderer_2D can use it without importing from render3d/ (see tests/game/render3d/imports.test.ts); this module is
// the render3d entry point to it.
export * from "../render/wrap-model";
