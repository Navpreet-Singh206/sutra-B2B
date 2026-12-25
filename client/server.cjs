const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const root = path.resolve(__dirname, "dist");
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp"
};
const port = Number(process.env.PORT || 4173);

http
  .createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    } catch {
      response.writeHead(400).end("Bad request");
      return;
    }

    const requestedPath = path.resolve(root, `.${pathname}`);
    if (requestedPath !== root && !requestedPath.startsWith(`${root}${path.sep}`)) {
      response.writeHead(400).end("Bad request");
      return;
    }

    fs.stat(requestedPath, (statError, stats) => {
      const filePath = !statError && stats.isFile()
        ? requestedPath
        : path.join(root, "index.html");

      fs.readFile(filePath, (readError, contents) => {
        if (readError) {
          response.writeHead(500).end("Unable to load the app");
          return;
        }

        response.writeHead(200, {
          "Content-Type": contentTypes[path.extname(filePath)] || "application/octet-stream"
        });
        response.end(contents);
      });
    });
  })
  .listen(port, "0.0.0.0", () => {
    console.log(`Sutra client listening on port ${port}.`);
  });
