import { describe, it, expect } from 'vitest';
import { runCli } from '../src/test-harness';

describe('Shell CLI Tests', () => {
    it('should display the version', async () => {
        const { stdout, exitCode } = await runCli(['--version']);
        expect(exitCode).toBe(0);
        expect(stdout).toContain("1.0.1");
    });

    it('should fail when a required argument is missing', async () => {
        const { stderr, exitCode } = await runCli([]); // missing args
        expect(exitCode).not.toBe(0);
        expect(stderr).toContain("error: required option '--pr <id>' not specified");
    });

    it('should NOT fail when --out is missing but --pr is provided', async () => {
        const { stdout, exitCode } = await runCli(['--pr', '1234'], { AZPR_DRY_RUN: 'true' });
        expect(exitCode).toBe(0);
        expect(stdout).toContain("Dry run: options validated successfully.");
    });
});
