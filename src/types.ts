export type HunkLine =
  | { type: "add"; oldLine: null; newLine: number; text: string }
  | { type: "del"; oldLine: number; newLine: null; text: string }
  | { type: "context"; oldLine: number; newLine: number; text: string };

export interface Hunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: HunkLine[];
}
