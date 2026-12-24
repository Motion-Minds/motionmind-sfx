// What the picture does around a moment: how much it changes, and contact sheets to look at.
import path from "node:path";
import { run } from "./files.ts";

const BIG = { maxBuffer: 64 * 1024 * 1024 };

/** Mean change (0–255) from each still to the next, on a small grey copy. */
export async function frameChanges(files: string[]): Promise<number[]> {
  const size = 96 * 96;
  const grey = await Promise.all(files.map(async (f) => (await run("ffmpeg", ["-v", "error", "-i", f, "-vf", "scale=96:96,format=gray", "-f", "rawvideo", "-"], { ...BIG, encoding: "buffer" })).stdout));
  return grey.slice(1).map((next, i) => {
    let sum = 0;
    for (let k = 0; k < size; k++) sum += Math.abs(next[k] - grey[i][k]);
    return sum / size;
  });
}

/** Rows of stills as numbered PNG sheets in `dir`, the still in column `mark` outlined; as many rows a sheet as stay readable. */
export async function frameSheet(rows: string[][], mark: number, dir: string): Promise<string[]> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", rows[0][0]]);
  const [width, height] = stdout.trim().split(",").map(Number);
  const perSheet = Math.max(1, Math.floor(1500 / ((270 * height) / width)));
  const sheets: string[] = [];
  for (let i = 0; i < rows.length; i += perSheet) {
    const part = rows.slice(i, i + perSheet);
    const cells = part.flat();
    const out = path.join(dir, `${sheets.length + 1}.png`);
    const border = (k: number) => (k % part[0].length === mark ? "red" : "white");
    const graph = [
      ...cells.map((_, k) => `[${k}:v]scale=258:-2,setsar=1,format=rgb24,pad=iw+12:ih+12:6:6:${border(k)}[c${k}]`),
      `${cells.map((_, k) => `[c${k}]`).join("")}concat=n=${cells.length}:v=1:a=0,tile=${part[0].length}x${part.length}`,
    ].join(";");
    await run("ffmpeg", ["-v", "error", "-y", ...cells.flatMap((f) => ["-i", f]), "-filter_complex", graph, "-frames:v", "1", out], BIG);
    sheets.push(out);
  }
  return sheets;
}
