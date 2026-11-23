// Local helper for the video maker: serves the maker page and project media,
// and saves rendered videos to marketing/videos/. Run: node marketing/video-maker/server.mjs
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const publicDir = join(root, "public");
const outDir = join(root, "marketing", "videos");
const PORT = 3200;

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
};

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);

    if (req.method === "POST" && url.pathname.startsWith("/save/")) {
      const name = url.pathname.slice(6).replace(/[^\w.-]/g, "");
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      await mkdir(outDir, { recursive: true });
      await writeFile(join(outDir, name), Buffer.concat(chunks));
      res.writeHead(200, { "Content-Type": "text/plain" }).end(`saved ${name}`);
      return;
    }

    let file;
    if (url.pathname === "/" || url.pathname === "/index.html") file = join(here, "index.html");
    else if (url.pathname.startsWith("/assets/")) {
      file = normalize(join(publicDir, decodeURIComponent(url.pathname.slice(8))));
      if (!file.startsWith(publicDir)) throw new Error("bad path");
    } else if (url.pathname.startsWith("/out/")) {
      file = normalize(join(outDir, decodeURIComponent(url.pathname.slice(5))));
      if (!file.startsWith(outDir)) throw new Error("bad path");
    } else {
      res.writeHead(404).end("not found");
      return;
    }

    const info = await stat(file);
    const type = types[extname(file).toLowerCase()] || "application/octet-stream";
    const range = req.headers.range;
    if (range && type === "video/mp4") {
      const [startText, endText] = range.replace("bytes=", "").split("-");
      const start = Number(startText);
      const end = endText ? Number(endText) : info.size - 1;
      res.writeHead(206, {
        "Content-Type": type,
        "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${start}-${end}/${info.size}`,
        "Content-Length": end - start + 1,
      });
      createReadStream(file, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, { "Content-Type": type, "Content-Length": info.size, "Accept-Ranges": "bytes" });
    if (type.startsWith("text/html")) res.end(await readFile(file));
    else createReadStream(file).pipe(res);
  } catch (error) {
    res.writeHead(500).end(String(error));
  }
}).listen(PORT, () => console.log(`Video maker on http://localhost:${PORT}`));
