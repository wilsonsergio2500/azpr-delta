import { describe, it, expect } from 'vitest';
import { runCli } from '../src/test-harness';

describe('Shell CLI Tests', () => {
    it('should display the version', async () => {
        const { stdout, exitCode } = await runCli(['--version']);
        expect(exitCode).toBe(0);
        expect(stdout).toMatch(/\d+\.\d+\.\d+/);
    });

    it('should fail when a required argument is missing', async () => {
        const { stderr, exitCode } = await runCli([]); // missing args
        expect(exitCode).not.toBe(0);
        expect(stderr).toContain("error: required option '--pr <id>' not specified");
    });
});
