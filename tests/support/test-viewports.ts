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
  [[675.9178569758842, 298.83701392828885], [676.3990797690954, 288.73860262897534], [675.4491923972546, 308.6718923737577], [676.3990797690954, 288.73860262897534]],
  [[1018.1570746196568, 417.3452191135587], [1018.9990545008776, 400.52925392923595], [1017.3387885173856, 433.6879737488091], [1018.9990545008776, 400.52925392923595]],
  [[584.7565468243392, 809.1706230144033], [585.0657084956374, 797.3001488182434], [584.4515980990461, 820.8793382621369], [585.0657084956374, 797.3001488182434]],
  [[812.801926510914, 346.3784115853854], [813.426188819076, 333.60520115655464], [812.1945892673216, 358.8053134057334], [813.426188819076, 333.60520115655464]],
  // Fifth entry repeats 1920x1080, so its anchors equal the second entry's.
  [[1018.1570746196568, 417.3452191135587], [1018.9990545008776, 400.52925392923595], [1017.3387885173856, 433.6879737488091], [1018.9990545008776, 400.52925392923595]],
];
