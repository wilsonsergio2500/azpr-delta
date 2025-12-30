import { execa } from "execa";

export async function azJson(args: string[]) {
  const { stdout } = await execa("az", [...args, "-o", "json"], {
    stdio: ["ignore", "pipe", "pipe"]
  });
  return JSON.parse(stdout);
}
