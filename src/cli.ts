#!/usr/bin/env node
import { Command } from "commander";
import path from "node:path";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import ora from "ora";
import { azJson } from "./az.js";
import { computeHunks } from "./diff.js";

const require = createRequire(import.meta.url);
const pkg = require("../package.json");

const program = new Command();

program
    .name("azpr-delta")
    .version(pkg.version)
    .description("Generate AI-friendly PR delta JSON from Azure DevOps")
    .requiredOption("--pr <id>", "Pull request ID", Number)
    .option("--out <file>", "Output JSON file")
    .option("--compareTo <iterationId>", "Compare to iteration", Number)
    .option("--includeFullContent", "Include full file contents");

program.parse();
const opts = program.opts();

if (process.env.AZPR_DRY_RUN) {
    console.log("Dry run: options validated successfully.");
    process.exit(0);
}

async function main() {
    const spinner = ora("Fetching PR metadata...").start();
    try {
        const pr = await azJson(["repos", "pr", "show", "--id", String(opts.pr)]);
        const repoId = pr.repository.id;
        const project = pr.repository.project.name;

        spinner.text = "Fetching iterations...";
        const iters = await azJson([
            "devops", "invoke",
            "--area", "git",
            "--resource", "pullRequestIterations",
            "--route-parameters", `project=${project}`, `repositoryId=${repoId}`, `pullRequestId=${opts.pr}`,
            "--api-version", "7.1"
        ]);

        const iterations = iters.value.sort((a: any, b: any) => a.id - b.id);
        const latest = iterations.at(-1);
        const compareTo = opts.compareTo ?? 0;

        spinner.text = "Fetching iteration changes...";
        const changes = await azJson([
            "devops", "invoke",
            "--area", "git",
            "--resource", "pullRequestIterationChanges",
            "--route-parameters", `project=${project}`, `repositoryId=${repoId}`, `pullRequestId=${opts.pr}`, `iterationId=${latest.id}`,
            "--query-parameters", `$compareTo=${compareTo}`, "$top=2000",
            "--api-version", "7.1"
        ]);

        const files = [];
        const changeEntries = changes.changeEntries ?? [];
        let count = 0;

        for (const e of changeEntries) {
            count++;
            const filePath = e.item?.path;
            if (!filePath) continue;

            spinner.text = `Analyzing files (${count}/${changeEntries.length})`;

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

        const outFileName = opts.out ?? `pr-${opts.pr}.json`;
        const outPath = path.resolve(process.cwd(), outFileName);
        await fs.writeFile(outPath, JSON.stringify(output, null, 2), "utf8");
        spinner.succeed(`Created ${path.basename(outPath)}`);
    } catch (err: any) {
        spinner.fail("Failed to generate PR delta");
        throw err;
    }
}

main().catch(err => {
    console.error(err.message ?? err);
    process.exit(1);
});
