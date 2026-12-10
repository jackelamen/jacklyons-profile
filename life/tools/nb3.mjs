#!/usr/bin/env node
/**
 * Nano Banana 3 helper for the kie.ai jobs API.
 *
 *   node nb3.mjs gen   <out-basename> <prompt-file> [--ar 3:4] [--res 2K] [--ref url ...] [--bg transparent]
 *   node nb3.mjs layer <out-basename> <image-url> [--prompt "..."] [--layers 4] [--res 2K]
 *   node nb3.mjs upload <file>
 *   node nb3.mjs status <taskId>
 *
 * The API key is injected by the network proxy (run with NODE_USE_ENV_PROXY=1
 * so Node's fetch uses it), so no Authorization header is set here. Result URLs
 * are written to <out>.json so a later step can download them, or feed one into
 * a layer split. `upload <file>` sends a local image to kie.ai's private store.
 */
import fs from "node:fs";
import path from "node:path";

const API = "https://api.kie.ai";
const H = { "Content-Type": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function flag(argv, name, dflt = null) {
  const i = argv.indexOf(name);
  return i > -1 && argv[i + 1] ? argv[i + 1] : dflt;
}
function flags(argv, name) {
  const out = [];
  argv.forEach((a, i) => { if (a === name && argv[i + 1]) out.push(argv[i + 1]); });
  return out;
}

async function createTask(model, input) {
  const res = await fetch(`${API}/api/v1/jobs/createTask`, { method: "POST", headers: H, body: JSON.stringify({ model, input }) });
  const j = await res.json();
  if (j.code !== 200 || !j?.data?.taskId) throw new Error(`createTask ${model}: ${JSON.stringify(j)}`);
  return j.data.taskId;
}

async function waitTask(taskId, label) {
  const t0 = Date.now();
  let delay = 5000;
  for (;;) {
    if (Date.now() - t0 > 20 * 60 * 1000) throw new Error(`${label}: timed out`);
    const res = await fetch(`${API}/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`, { headers: H });
    const j = await res.json();
    const d = j?.data || {};
    const state = d.state || d.status;
    if (state === "success") {
      let out = d.resultJson;
      if (typeof out === "string") { try { out = JSON.parse(out); } catch {} }
      return { urls: out?.resultUrls || out?.result_urls || out?.urls || [], raw: out };
    }
    if (state === "fail" || state === "failed") throw new Error(`${label} failed: ${d.failMsg || d.failCode || JSON.stringify(d)}`);
    await sleep(delay);
    delay = Math.min(delay * 1.2, 15000);
  }
}

const [cmd, out, arg, ...rest] = process.argv.slice(2);
try {
  if (cmd === "gen") {
    const prompt = fs.readFileSync(arg, "utf8").trim();
    const input = {
      prompt,
      aspect_ratio: flag(rest, "--ar", "3:4"),
      resolution: flag(rest, "--res", "2K"),
    };
    const refs = flags(rest, "--ref");
    if (refs.length) input.image_input = refs;
    const bg = flag(rest, "--bg");
    if (bg) input.background = bg;
    const id = await createTask("nano-banana-3", input);
    const r = await waitTask(id, path.basename(out));
    fs.writeFileSync(out + ".json", JSON.stringify({ taskId: id, input, ...r }, null, 2));
    console.log(out, r.urls.join(" "));
  } else if (cmd === "layer") {
    const input = { image_url: arg, resolution: flag(rest, "--res", "2K") };
    const p = flag(rest, "--prompt");
    if (p) input.prompt = p;
    const n = flag(rest, "--layers");
    if (n) input.num_layers = n;
    const id = await createTask("nano-banana-3-layer-decomposition", input);
    const r = await waitTask(id, path.basename(out));
    fs.writeFileSync(out + ".json", JSON.stringify({ taskId: id, input, ...r }, null, 2));
    console.log(out, r.urls.join(" "));
  } else if (cmd === "upload") {
    // Private upload to kie.ai's own file store; prints the temporary URL.
    const abs = path.resolve(out);
    const ext = path.extname(abs).slice(1).toLowerCase();
    const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
    const res = await fetch("https://kieai.redpandaai.co/api/file-base64-upload", {
      method: "POST", headers: H,
      body: JSON.stringify({ base64Data: `data:${mime};base64,${fs.readFileSync(abs).toString("base64")}`, uploadPath: "jacklyons", fileName: path.basename(abs) }),
    });
    const j = await res.json();
    const url = j?.data?.downloadUrl || j?.data?.fileUrl || j?.data?.url;
    if (!url) throw new Error("upload failed: " + JSON.stringify(j));
    console.log(url);
  } else if (cmd === "status") {
    const res = await fetch(`${API}/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(out)}`, { headers: H });
    console.log(JSON.stringify(await res.json(), null, 2));
  } else {
    console.error("usage: nb3.mjs gen|layer|status ...");
    process.exit(1);
  }
} catch (e) {
  console.error("ERROR:", e.message);
  process.exit(1);
}
