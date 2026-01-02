import { execa } from 'execa';

export async function runCli(args: string[], env: Record<string, string> = {}) {
  try {
    // This runs your CLI using tsx so you don't have to compile first
    const result = await execa('npx', ['tsx', 'src/cli.ts', ...args], { env });
    return {
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exitCode,
    };
  } catch (error: any) {
    return {
      stdout: error.stdout,
      stderr: error.stderr,
      exitCode: error.exitCode,
    };
  }
}
