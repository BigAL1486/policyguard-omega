// PolicyGuard HTTP Server (Pure Node 24, zero extra web deps)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { PolicyGuardEngine, isLiveModelEnabled, DEFAULT_MODEL } from "./src/engine.mjs";
import { POLICY_CLAUSES } from "./src/policy.mjs";
import { ORDERS, REFERENCE_DATE } from "./src/orders.mjs";
import { runEvalSuite } from "./src/evals.mjs";

const PORT = Number(process.env.PORT || 8080);
const PUBLIC_DIR = path.resolve(process.cwd(), "public");
const engine = new PolicyGuardEngine(path.resolve(process.cwd(), "data"));

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

async function readJsonBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 200_000) throw new Error("Body too large");
  }
  return raw ? JSON.parse(raw) : {};
}

const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml" };

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const p = url.pathname;

    if (p === "/api/health" && req.method === "GET") {
      return sendJson(res, 200, {
        ok: true,
        app: "PolicyGuard",
        framework: "@future-agi/omega-core + @future-agi/omega-memory",
        liveModel: isLiveModelEnabled(),
        model: isLiveModelEnabled() ? DEFAULT_MODEL : "deterministic-offline",
        referenceDate: REFERENCE_DATE
      });
    }
    if (p === "/api/meta" && req.method === "GET") {
      return sendJson(res, 200, { referenceDate: REFERENCE_DATE, policies: Object.values(POLICY_CLAUSES), orders: Object.values(ORDERS) });
    }
    if (p === "/api/runs" && req.method === "GET") {
      return sendJson(res, 200, { runs: engine.listRuns() });
    }
    if (p === "/api/runs" && req.method === "POST") {
      const body = await readJsonBody(req);
      if (!body.ticketText || !String(body.ticketText).trim()) return sendJson(res, 400, { error: "ticketText is required" });
      const run = await engine.startRun({ ticketText: body.ticketText, interruptAfterStage: body.interruptAfterStage || null });
      return sendJson(res, 200, { run });
    }
    const resumeMatch = p.match(/^\/api\/runs\/([^/]+)\/resume$/);
    if (resumeMatch && req.method === "POST") {
      return sendJson(res, 200, { run: await engine.resumeRun(resumeMatch[1]) });
    }
    const approveMatch = p.match(/^\/api\/runs\/([^/]+)\/approve$/);
    if (approveMatch && req.method === "POST") {
      const body = await readJsonBody(req);
      const run = await engine.decideHumanApproval(approveMatch[1], {
        decision: body.decision === "reject" ? "reject" : "approve",
        reviewer: body.reviewer || "Alex (Supervisor)",
        note: body.note || ""
      });
      return sendJson(res, 200, { run });
    }
    if (p === "/api/ledger" && req.method === "GET") {
      return sendJson(res, 200, { entries: engine.ledger.list() });
    }
    if (p === "/api/memory" && req.method === "GET") {
      return sendJson(res, 200, { records: await engine.getCustomerMemory(url.searchParams.get("customerId") || null) });
    }
    if (p === "/api/traces" && req.method === "GET") {
      return sendJson(res, 200, { events: await engine.listOmegaTraces(50) });
    }
    if (p === "/api/evals" && req.method === "GET") {
      const reportPath = path.resolve(process.cwd(), "data", "eval-report.json");
      if (fs.existsSync(reportPath)) return sendJson(res, 200, JSON.parse(fs.readFileSync(reportPath, "utf8")));
      const shippedPath = path.join(PUBLIC_DIR, "eval-report.live.json");
      if (fs.existsSync(shippedPath)) return sendJson(res, 200, JSON.parse(fs.readFileSync(shippedPath, "utf8")));
      const report = await runEvalSuite({ forceOffline: true });
      const payload = { generatedAt: new Date().toISOString(), ...report };
      fs.writeFileSync(reportPath, JSON.stringify(payload, null, 2));
      return sendJson(res, 200, payload);
    }
    if (p === "/api/evals/run" && req.method === "POST") {
      const report = await runEvalSuite({ forceOffline: !isLiveModelEnabled() });
      const payload = { generatedAt: new Date().toISOString(), ...report };
      fs.writeFileSync(path.resolve(process.cwd(), "data", "eval-report.json"), JSON.stringify(payload, null, 2));
      return sendJson(res, 200, payload);
    }

    const rel = p === "/" ? "index.html" : p.replace(/^\/+/, "");
    const filePath = path.join(PUBLIC_DIR, rel);
    if (filePath.startsWith(PUBLIC_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      res.writeHead(200, { "Content-Type": MIME[path.extname(filePath)] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    sendJson(res, 500, { error: err.message });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`PolicyGuard running on http://0.0.0.0:${PORT} (liveModel=${isLiveModelEnabled()})`);
});
