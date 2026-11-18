// visual-pipeline-characters: the Test_Viewports. The three existing ones (1280x720, 1920x1080, 1080x1729) plus 1536x864.
// visual-city-shape task 1.1: 1920x1080 is listed again as the fifth entry, as the spec lists it explicitly.
// It repeats the second entry, so the distinct set still has four sizes.
export const TEST_VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 1080, height: 1729 },
  { width: 1536, height: 864 },
  { width: 1920, height: 1080 },
] as const;

// Monster anchors (head, 3x3 synthetic maze, seed 1, spacing 40, all monsters at their start) frozen in task 1.1,
// in TEST_VIEWPORTS order. Four monsters per viewport, [x, y] in CSS pixels.
export const FROZEN_MONSTER_ANCHORS: readonly (readonly (readonly [number, number])[])[] = [
  // INTENTIONAL CHANGE (task 3.23 second pass, Forest 2026-11-17 21:54): heights are now [18, 30, 25, 20] (were
  // [22, 24, 20, 24]) and the scale comes from the 24 m reference, so every anchor (head height x scale) moved.
  [[674.9926007773954, 318.253421009154], [677.9233564134518, 256.75181250639434], [676.6445592974669, 283.58723973006454], [675.4491923972546, 308.6718923737577]],
  [[1016.5432099369328, 449.5772152956391], [1021.6779150124718, 347.0272331549249], [1019.4292535451748, 391.93734774171105], [1017.3387885173856, 433.6879737488091]],
  [[584.1507767878089, 832.4295786192323], [586.0193627045963, 760.6839420550648], [585.2218965632248, 791.3032009486722], [584.4515980990461, 820.8793382621369]],
  [[811.6034979831195, 370.8998019837629], [815.4079097030531, 293.0566408297622], [813.7448895149969, 327.08417465921946], [812.1945892673216, 358.8053134057334]],
  // Fifth entry repeats 1920x1080, so its anchors equal the second entry's.
  [[1016.5432099369328, 449.5772152956391], [1021.6779150124718, 347.0272331549249], [1019.4292535451748, 391.93734774171105], [1017.3387885173856, 433.6879737488091]],
];
