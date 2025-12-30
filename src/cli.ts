#!/usr/bin/env node
import { Command } from "commander";
import fs from "node:fs/promises";
import path from "node:path";
import { azJson } from "./az.js";
import { computeHunks } from "./diff.js";

const program = new Command();

program
    .name("azpr-delta")
    .description("Generate AI-friendly PR delta JSON from Azure DevOps")
    .requiredOption("--pr <id>", "Pull request ID", Number)
    .requiredOption("--out <file>", "Output JSON file")
    .option("--compareTo <iterationId>", "Compare to iteration", Number)
    .option("--includeFullContent", "Include full file contents");

program.parse();
const opts = program.opts();

async function main() {
    const pr = await azJson(["repos", "pr", "show", "--id", String(opts.pr)]);
    const repoId = pr.repository.id;
    const project = pr.repository.project.name;

    const iters = await azJson([
        "devops", "invoke",
        "--area", "git",
        "--resource", "pullRequestIterations",
        "--route-parameters", `project=${project}`, `repositoryId=${repoId}`, `pullRequestId=${opts.pr}`,
        "--api-version", "7.1"
    ]);

    const iterations = iters.value.sort((a: any, b: any) => a.id - b.id);
    const latest = iterations.at(-1);
    const compareTo = opts.compareTo ?? Math.max(1, latest.id - 1);

    const changes = await azJson([
        "devops", "invoke",
        "--area", "git",
        "--resource", "pullRequestIterationChanges",
        "--route-parameters", `project=${project}`, `repositoryId=${repoId}`, `pullRequestId=${opts.pr}`, `iterationId=${latest.id}`,
        "--query-parameters", `$compareTo=${compareTo}`, "$top=2000",
        "--api-version", "7.1"
    ]);

    const files = [];

    for (const e of changes.changeEntries ?? []) {
        const filePath = e.item?.path;
        if (!filePath) continue;

        const base = latest.commonRefCommit.commitId;
        const target = latest.sourceRefCommit.commitId;

        const before = e.changeType !== "add"
            ? (await azJson([
            "devops", "invoke", "--area", "git", "--resource", "items",
            "--route-parameters", `project=${project}`, `repositoryId=${repoId}`,
            "--query-parameters",
            `path=${filePath}`, "includeContent=true",
            `versionDescriptor.version=${base}`, "versionDescriptor.versionType=commit",
            "--api-version", "7.1"
        ])).content ?? ""
            : "";

        const after = e.changeType !== "delete"
            ? (await azJson([
            "devops", "invoke", "--area", "git", "--resource", "items",
            "--route-parameters", `project=${project}`, `repositoryId=${repoId}`,
            "--query-parameters",
            `path=${filePath}`, "includeContent=true",
            `versionDescriptor.version=${target}`, "versionDescriptor.versionType=commit",
            "--api-version", "7.1"
        ])).content ?? ""
            : "";

        const { hunks, added, removed } = computeHunks(filePath, before, after);

        files.push({
            path: filePath,
            changeType: e.changeType,
            stats: { added, removed },
            hunks,
            before: opts.includeFullContent ? before : before.split("\n").slice(0, 50).join("\n"),
            after: opts.includeFullContent ? after : after.split("\n").slice(0, 50).join("\n")
        });
    }

    const output = {
        meta: { prId: opts.pr, project, repoId, generatedAtUtc: new Date().toISOString() },
        pullRequest: pr,
        iterations,
        comparison: {
            iterationId: latest.id,
            compareToIterationId: compareTo,
            baseCommit: latest.commonRefCommit.commitId,
            targetCommit: latest.sourceRefCommit.commitId
        },
        files
    };

    const outPath = path.resolve(process.cwd(), opts.out);
    await fs.writeFile(outPath, JSON.stringify(output, null, 2), "utf8");
    console.log(`✔ Wrote ${outPath}`);
}

main().catch(err => {
    console.error(err.message ?? err);
    process.exit(1);
});
