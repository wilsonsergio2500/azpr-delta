import { createTwoFilesPatch } from "diff";
import { Hunk } from "./types.js";

export function computeHunks(
    filePath: string,
    before: string,
    after: string
): { hunks: Hunk[]; added: number; removed: number } {
    const patch = createTwoFilesPatch(filePath, filePath, before, after, "", "", { context: 3 });
    const lines = patch.split("\n");

    const hunks: Hunk[] = [];
    let current: Hunk | null = null;
    let oldLine = 0;
    let newLine = 0;
    let added = 0;
    let removed = 0;

    for (const line of lines) {
        const m = /^@@ -(\d+),?(\d*) \+(\d+),?(\d*) @@/.exec(line);
        if (m) {
            if (current) hunks.push(current);
            current = {
                oldStart: Number(m[1]),
                oldLines: Number(m[2] || 1),
                newStart: Number(m[3]),
                newLines: Number(m[4] || 1),
                lines: []
            };
            oldLine = current.oldStart;
            newLine = current.newStart;
            continue;
        }

        if (!current) continue;

        if (line.startsWith("+") && !line.startsWith("+++")) {
            current.lines.push({ type: "add", oldLine: null, newLine, text: line.slice(1) });
            newLine++;
            added++;
        } else if (line.startsWith("-") && !line.startsWith("---")) {
            current.lines.push({ type: "del", oldLine, newLine: null, text: line.slice(1) });
            oldLine++;
            removed++;
        } else if (line.startsWith(" ")) {
            current.lines.push({ type: "context", oldLine, newLine, text: line.slice(1) });
            oldLine++;
            newLine++;
        }
    }

    if (current) hunks.push(current);
    return { hunks, added, removed };
}
