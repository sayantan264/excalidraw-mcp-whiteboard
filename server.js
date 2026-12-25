import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { registerAppTool, registerAppResource, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json());

let boardState = { title: "Interactive Whiteboard", nodes: [], arrows: [], strokes: [] };
const RESOURCE_URI = "ui://whiteboard/excalidraw.html";

function createServer() {
  const server = new McpServer({ name: "excalidraw-whiteboard-mcp", version: "1.0.0" });

  registerAppResource(server, "Excalidraw Whiteboard UI", RESOURCE_URI, {
    mimeType: RESOURCE_MIME_TYPE
  }, async () => ({
    contents: [{
      uri: RESOURCE_URI,
      mimeType: RESOURCE_MIME_TYPE,
      text: fs.readFileSync(path.join(__dirname, "public", "whiteboard.html"), "utf-8")
    }]
  }));

  registerAppTool(server, "draw_whiteboard", {
    title: "Draw on Excalidraw Whiteboard",
    description: "Create or update a hand-drawn Excalidraw-style whiteboard with nodes and arrows.",
    inputSchema: {
      title: z.string().optional(),
      mode: z.enum(["replace", "append"]).default("replace"),
      nodes: z.array(z.object({
        id: z.string(),
        label: z.string(),
        subtext: z.string().optional(),
        x: z.number(),
        y: z.number(),
        w: z.number().default(200),
        h: z.number().default(90),
        color: z.string().default("#fef3c7")
      })).default([]),
      arrows: z.array(z.object({
        from: z.string(),
        to: z.string(),
        label: z.string().optional()
      })).default([])
    },
    _meta: { ui: { resourceUri: RESOURCE_URI } }
  }, async ({ title, mode, nodes, arrows }) => {
    if (mode === "replace") {
      boardState = { title: title || "Interactive Whiteboard", nodes, arrows, strokes: [] };
    } else {
      if (title) boardState.title = title;
      boardState.nodes.push(...nodes);
      boardState.arrows.push(...arrows);
    }
    return {
      content: [{ type: "text", text: `Whiteboard updated: ${boardState.nodes.length} nodes, ${boardState.arrows.length} arrows.` }],
      structuredContent: boardState
    };
  });

  server.registerTool("save_board", {
    title: "Save Whiteboard State",
    description: "Persist user edits from the whiteboard UI.",
    inputSchema: {
      title: z.string().optional(),
      nodes: z.array(z.any()),
      arrows: z.array(z.any()),
      strokes: z.array(z.any()).default([])
    }
  }, async (state) => {
    boardState = { ...boardState, ...state };
    return { content: [{ type: "text", text: "User whiteboard edits saved." }] };
  });

  return server;
}

app.get("/", (_req, res) => res.send("Excalidraw MCP Whiteboard server is live."));

app.post("/mcp", async (req, res) => {
  const server = createServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Excalidraw MCP server listening on port ${PORT}`));
