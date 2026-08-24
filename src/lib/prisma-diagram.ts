import type { PrismaCounts } from "./prisma-counts";

export interface DiagramBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  fill: string;
  stroke: string;
  bold?: boolean[];
}

export interface DiagramArrow {
  from: { x: number; y: number };
  to: { x: number; y: number };
}

export interface DiagramLayout {
  width: number;
  height: number;
  boxes: DiagramBox[];
  arrows: DiagramArrow[];
  sectionLabels: { text: string; y: number; height: number }[];
}

const FONT_SIZE = 12.5;
const LINE_HEIGHT = 16;
const PADDING = 10;
const MAIN_W = 340;
const SIDE_W = 320;
const MAIN_X = 70;
const SIDE_X = MAIN_X + MAIN_W + 90;
const GAP = 26;

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function boxLines(entries: string[], width: number): string[] {
  const maxChars = Math.floor((width - PADDING * 2) / (FONT_SIZE * 0.56));
  return entries.flatMap((e) => wrapText(e, maxChars));
}

function boxHeight(lineCount: number): number {
  return Math.max(56, lineCount * LINE_HEIGHT + PADDING * 2);
}

export function computeLayout(counts: PrismaCounts): DiagramLayout {
  const boxes: DiagramBox[] = [];
  const arrows: DiagramArrow[] = [];
  let y = 30;

  const idHeader = "Identificación";
  const idStart = y;

  // Box 1: identified
  const perDbLines = counts.perDatabase.map((d) => `${d.name} (n = ${d.recordsImported})`);
  const box1Lines = boxLines([`Registros identificados de bases de datos y registros (n = ${counts.totalIdentified})`, ...perDbLines], MAIN_W);
  const box1H = boxHeight(box1Lines.length);
  boxes.push({ id: "identified", x: MAIN_X, y, w: MAIN_W, h: box1H, lines: box1Lines, fill: "#eff6ff", stroke: "#93c5fd", bold: [true] });

  // Side box 1: removed before screening
  const side1Entries = [
    "Registros eliminados antes del cribado:",
    `Duplicados eliminados (n = ${counts.duplicatesRemoved})`,
    `Registros no elegibles por filtros automáticos (n = ${counts.automationExcluded})`,
    `Registros eliminados por otros motivos (n = ${counts.otherReasonsExcluded})`,
  ];
  const side1Lines = boxLines(side1Entries, SIDE_W);
  const side1H = boxHeight(side1Lines.length);
  boxes.push({ id: "removed-before", x: SIDE_X, y, w: SIDE_W, h: side1H, lines: side1Lines, fill: "#fef2f2", stroke: "#fca5a5", bold: [true] });

  const box1Bottom = y + box1H;
  const rowH1 = Math.max(box1H, side1H);
  y = y + rowH1 + GAP;

  // Box 2: screened
  const box2Lines = boxLines([`Registros cribados (n = ${counts.recordsScreened})`], MAIN_W);
  const box2H = boxHeight(box2Lines.length);
  boxes.push({ id: "screened", x: MAIN_X, y, w: MAIN_W, h: box2H, lines: box2Lines, fill: "#eff6ff", stroke: "#93c5fd", bold: [true] });
  arrows.push({ from: { x: MAIN_X + MAIN_W / 2, y: box1Bottom }, to: { x: MAIN_X + MAIN_W / 2, y } });

  const side2Lines = boxLines([`Registros excluidos (n = ${counts.screening1Excluded})`], SIDE_W);
  const side2H = boxHeight(side2Lines.length);
  boxes.push({ id: "excluded-s1", x: SIDE_X, y, w: SIDE_W, h: side2H, lines: side2Lines, fill: "#fef2f2", stroke: "#fca5a5" });

  const rowH2 = Math.max(box2H, side2H);
  const box2Bottom = y + box2H;
  const screeningStart = idStart + rowH1 + GAP;
  y = y + rowH2 + GAP;

  // Box 3: sought for retrieval
  const box3Lines = boxLines([`Informes buscados para su recuperación (n = ${counts.reportsSoughtForRetrieval})`], MAIN_W);
  const box3H = boxHeight(box3Lines.length);
  boxes.push({ id: "sought", x: MAIN_X, y, w: MAIN_W, h: box3H, lines: box3Lines, fill: "#eff6ff", stroke: "#93c5fd", bold: [true] });
  arrows.push({ from: { x: MAIN_X + MAIN_W / 2, y: box2Bottom }, to: { x: MAIN_X + MAIN_W / 2, y } });

  const side3Lines = boxLines([`Informes no recuperados (n = ${counts.reportsNotRetrieved})`], SIDE_W);
  const side3H = boxHeight(side3Lines.length);
  boxes.push({ id: "not-retrieved", x: SIDE_X, y, w: SIDE_W, h: side3H, lines: side3Lines, fill: "#fef2f2", stroke: "#fca5a5" });

  const rowH3 = Math.max(box3H, side3H);
  const box3Bottom = y + box3H;
  y = y + rowH3 + GAP;

  // Box 4: assessed for eligibility
  const box4Lines = boxLines([`Informes evaluados para elegibilidad (n = ${counts.reportsAssessedForEligibility})`], MAIN_W);
  const box4H = boxHeight(box4Lines.length);
  boxes.push({ id: "assessed", x: MAIN_X, y, w: MAIN_W, h: box4H, lines: box4Lines, fill: "#eff6ff", stroke: "#93c5fd", bold: [true] });
  arrows.push({ from: { x: MAIN_X + MAIN_W / 2, y: box3Bottom }, to: { x: MAIN_X + MAIN_W / 2, y } });

  const side4Entries = [
    `Informes excluidos (n = ${counts.screening2ExcludedTotal}):`,
    ...counts.screening2ExclusionReasons.map((r) => `${r.reason} (n = ${r.count})`),
  ];
  const side4Lines = boxLines(side4Entries, SIDE_W);
  const side4H = boxHeight(side4Lines.length);
  boxes.push({ id: "excluded-s2", x: SIDE_X, y, w: SIDE_W, h: side4H, lines: side4Lines, fill: "#fef2f2", stroke: "#fca5a5", bold: [true] });

  const rowH4 = Math.max(box4H, side4H);
  const box4Bottom = y + box4H;
  const includedStart = screeningStart + rowH2 + GAP + rowH3 + GAP + rowH4 + GAP;
  y = y + rowH4 + GAP;

  // Box 5: included
  const box5Lines = boxLines([`Estudios incluidos en la revisión (n = ${counts.studiesIncluded})`], MAIN_W);
  const box5H = boxHeight(box5Lines.length);
  boxes.push({ id: "included", x: MAIN_X, y, w: MAIN_W, h: box5H, lines: box5Lines, fill: "#f0fdf4", stroke: "#86efac", bold: [true] });
  arrows.push({ from: { x: MAIN_X + MAIN_W / 2, y: box4Bottom }, to: { x: MAIN_X + MAIN_W / 2, y } });

  // Horizontal arrows from main to side boxes at same row
  const sideBoxIds = ["removed-before", "excluded-s1", "not-retrieved", "excluded-s2"];
  const mainForSide: Record<string, string> = {
    "removed-before": "identified",
    "excluded-s1": "screened",
    "not-retrieved": "sought",
    "excluded-s2": "assessed",
  };
  for (const sideId of sideBoxIds) {
    const side = boxes.find((b) => b.id === sideId)!;
    const main = boxes.find((b) => b.id === mainForSide[sideId])!;
    arrows.push({ from: { x: main.x + main.w, y: main.y + main.h / 2 }, to: { x: side.x, y: main.y + main.h / 2 } });
  }

  const totalHeight = y + box5H + 30;

  const sectionLabels = [
    { text: "Identificación", y: idStart, height: rowH1 },
    { text: "Cribado", y: screeningStart, height: rowH2 + GAP + rowH3 + GAP + rowH4 },
    { text: "Incluidos", y: includedStart, height: box5H },
  ];

  return { width: SIDE_X + SIDE_W + 40, height: totalHeight, boxes, arrows, sectionLabels };
}
