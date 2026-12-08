import { createServer } from "node:http";
import { readFile } from "node:fs";
import { extname, join } from "node:path";
import {
  contentTypes,
  root,
  defaultPageSize,
  defaultNewsTab,
} from "./server-config.js";
import { getNews } from "./news-service.js";

const setCorsHeaders = (response: import("node:http").ServerResponse): void => {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
};

export const startServer = (port: number): void => {
  const server = createServer((request, response) => {
    const requestUrl = new URL(
      request.url ?? "/",
      `http://${request.headers.host ?? "localhost"}`,
    );

    setCorsHeaders(response);

    if (request.method === "OPTIONS") {
      response.writeHead(204);
      response.end();
      return;
    }

    if (requestUrl.pathname === "/api/insight") {
      // Generate the AI daily insight on demand
      import("./insight-service.js")
        .then(({ generateDailyInsight }) => generateDailyInsight())
        .then((insight) => {
          response.writeHead(200, {
            "Content-Type": "application/json; charset=utf-8",
          });
          response.end(JSON.stringify({ insight }));
        })
        .catch((err) => {
          response.writeHead(502, {
            "Content-Type": "application/json; charset=utf-8",
          });
          response.end(JSON.stringify({ error: err.message }));
        });
      return;
    }
    if (requestUrl.pathname === "/api/news") {
      const page = Number(requestUrl.searchParams.get("page") ?? "1");
      const pageSize = Number(
        requestUrl.searchParams.get("pageSize") ?? defaultPageSize,
      );
      getNews(
        requestUrl.searchParams.get("tab") ?? defaultNewsTab,
        page,
        pageSize,
      )
        .then((payload) => {
          response.writeHead(200, {
            "Content-Type": "application/json; charset=utf-8",
          });
          response.end(JSON.stringify(payload));
        })
        .catch((error: Error) => {
          response.writeHead(502, {
            "Content-Type": "application/json; charset=utf-8",
          });
          response.end(JSON.stringify({ error: error.message }));
        });
      return;
    }

    if (requestUrl.pathname === "/health") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ ok: true, service: "backend" }));
      return;
    }

    response.writeHead(404, { "Content-Type": "text/plain" });
    response.end("API endpoint not found");
  });

  server.once("error", (error: NodeJS.ErrnoException) => {
    if (error.code === "EADDRINUSE") {
      console.log(`Port ${port} is busy; trying ${port + 1}`);
      startServer(port + 1);
      return;
    }
    throw error;
  });

  server.listen(port, () => console.log(`Serving http://localhost:${port}`));
};
