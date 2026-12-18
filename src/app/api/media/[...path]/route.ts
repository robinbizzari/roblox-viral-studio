import { createReadStream, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { Readable } from "node:stream";

const ROOT = resolve(process.cwd(), "storage");
const TYPES: Record<string, string> = { mp4: "video/mp4", png: "image/png", jpg: "image/jpeg", wav: "audio/wav", mp3: "audio/mpeg", srt: "text/plain" };

// Sert les médias de storage/ (prévisualisation), avec prise en charge du Range pour la lecture vidéo.
export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const file = resolve(ROOT, ...(await params).path);
  if (!file.startsWith(ROOT + sep)) return new Response("Interdit", { status: 403 }); // pas de ../
  let size: number;
  try { size = statSync(file).size; } catch { return new Response("Introuvable", { status: 404 }); }
  const type = TYPES[file.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") ?? "");
  if (!m) return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, { headers: { "Content-Type": type, "Content-Length": String(size), "Accept-Ranges": "bytes" } });
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start > end || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  return new Response(Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream, {
    status: 206, headers: { "Content-Type": type, "Content-Length": String(end - start + 1), "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes" },
  });
}
