const http = require("http");
const { spawn } = require("child_process");

const PORT = 4015;
const MAX_HISTORY_TURNS = 4; // last 4 messages are sent as context; raise for longer memory
const TIMEOUT_MS = 900000; // 15 minutes per generation; raise for very long agent tasks
const TIMEOUT_MINS = TIMEOUT_MS / 60000;
const TIMEOUT_LABEL = `${TIMEOUT_MINS} minute${TIMEOUT_MINS === 1 ? "" : "s"}`;
const HEARTBEAT_MS = 10000; // SSE keep-alive interval; lower it if VS Code drops long generations
const HEARTBEAT_LABEL =
  HEARTBEAT_MS % 1000 === 0 ? `${HEARTBEAT_MS / 1000}s` : `${HEARTBEAT_MS}ms`;
const PROJECT_DIR = process.env.OPENCODE_PROJECT_DIR || process.cwd();

const FREE_MODELS = [
  { id: "opencode/big-pickle", object: "model", owned_by: "opencode" },
  {
    id: "opencode/deepseek-v4.1-flash-free",
    object: "model",
    owned_by: "opencode",
  },
  { id: "opencode/glm-5.3-flash-free", object: "model", owned_by: "opencode" },
  {
    id: "opencode/mimo-v2.6-flash-free",
    object: "model",
    owned_by: "opencode",
  },
  { id: "opencode/beam-free", object: "model", owned_by: "opencode" },
  { id: "opencode/flint-40b-free", object: "model", owned_by: "opencode" },
  {
    id: "opencode/nemotron-3.5-lightning-free",
    object: "model",
    owned_by: "opencode",
  },
  {
    id: "opencode/nemotron-3.5-super-vl-free",
    object: "model",
    owned_by: "opencode",
  },
  { id: "opencode/tidepool-alpha-free", object: "model", owned_by: "opencode" },
  { id: "opencode/seaglass-alpha-free", object: "model", owned_by: "opencode" },
];

function stripAnsi(str) {
  return str.replace(/\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g, "");
}

function cleanCopilotBoilerplate(text) {
  return text
    .replace(/<context>[\s\S]*?<\/context>/gi, "")
    .replace(/<attachments>[\s\S]*?<\/attachments>/gi, "")
    .replace(/<editorContext>[\s\S]*?<\/editorContext>/gi, "")
    .trim();
}

function extractText(content) {
  let raw = "";
  if (typeof content === "string") raw = content;
  else if (Array.isArray(content))
    raw = content.map((part) => part.text || "").join("\n");
  return cleanCopilotBoilerplate(raw);
}

function buildCompactPrompt(messages) {
  const validMsgs = (messages || [])
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({ role: m.role, text: extractText(m.content) }))
    .filter((m) => m.text.length > 0);

  const recent = validMsgs.slice(-MAX_HISTORY_TURNS);
  if (recent.length === 0) return "Hello";
  if (recent.length === 1) return recent[0].text;

  const historyLines = recent.slice(0, -1).map((m) => {
    const label = m.role === "user" ? "User" : "Assistant";
    return `${label}: ${m.text.slice(0, 3500)}`;
  });

  const latestUserText = recent[recent.length - 1].text;
  return `Previous conversation:\n${historyLines.join("\n\n")}\n\nFollow-up question:\n${latestUserText}`;
}

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/v1/models") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ object: "list", data: FREE_MODELS }));
  }

  if (req.method === "POST" && req.url === "/v1/chat/completions") {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      try {
        const parsed = JSON.parse(body);
        const modelId = parsed.model || "opencode/big-pickle";
        const promptText = buildCompactPrompt(parsed.messages);
        const id = "chatcmpl-" + Date.now();
        const isStream = Boolean(parsed.stream);

        console.log(
          `[${new Date().toLocaleTimeString()}] Running: opencode run -m ${modelId} (${promptText.length} chars)`
        );

        if (isStream) {
          res.writeHead(200, {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
          });
          // Send initial role chunk immediately so VS Code knows connection is alive
          res.write(
            `data: ${JSON.stringify({
              id,
              object: "chat.completion.chunk",
              created: Math.floor(Date.now() / 1000),
              model: modelId,
              choices: [
                {
                  index: 0,
                  delta: { role: "assistant", content: "" },
                  finish_reason: null,
                },
              ],
            })}\n\n`
          );
        }

        const child = spawn(
          "opencode",
          ["run", "--model", modelId, promptText],
          {
            cwd: PROJECT_DIR,
            stdio: ["ignore", "pipe", "pipe"],
            env: { ...process.env, NO_COLOR: "1" },
          }
        );

        let output = "";
        let errorOut = "";
        let finished = false;

        // Send SSE comment heartbeat so VS Code never drops long generations
        const heartbeat = setInterval(() => {
          if (!finished && isStream) {
            res.write(": keep-alive\n\n");
          }
        }, HEARTBEAT_MS);

        const timer = setTimeout(() => {
          if (!finished) {
            finished = true;
            clearInterval(heartbeat);
            child.kill("SIGKILL");
            console.error(
              `[${new Date().toLocaleTimeString()}] Timeout after ${TIMEOUT_MINS}m on ${modelId}`
            );
            finishResponse(
              res,
              isStream,
              id,
              modelId,
              `Error: OpenCode CLI timed out after ${TIMEOUT_LABEL}.`
            );
          }
        }, TIMEOUT_MS);

        child.stdout.on("data", (d) => {
          const text = stripAnsi(d.toString());
          output += text;
          // Stream text live to VS Code as OpenCode generates it
          if (isStream && text) {
            res.write(
              `data: ${JSON.stringify({
                id,
                object: "chat.completion.chunk",
                created: Math.floor(Date.now() / 1000),
                model: modelId,
                choices: [
                  { index: 0, delta: { content: text }, finish_reason: null },
                ],
              })}\n\n`
            );
          }
        });

        child.stderr.on("data", (d) => (errorOut += d.toString()));

        child.on("close", (code) => {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          clearInterval(heartbeat);

          const cleanOut = output.trim();
          const cleanErr = stripAnsi(errorOut).trim();
          console.log(
            `[${new Date().toLocaleTimeString()}] Done (exit ${code}) | out: ${cleanOut.length} chars | err: ${cleanErr.length} chars`
          );

          if (isStream) {
            // If stdout was empty (e.g., error in stderr), send stderr before closing
            if (!cleanOut && cleanErr) {
              res.write(
                `data: ${JSON.stringify({
                  id,
                  object: "chat.completion.chunk",
                  created: Math.floor(Date.now() / 1000),
                  model: modelId,
                  choices: [
                    {
                      index: 0,
                      delta: { content: cleanErr },
                      finish_reason: null,
                    },
                  ],
                })}\n\n`
              );
            }
            res.write(
              `data: ${JSON.stringify({
                id,
                object: "chat.completion.chunk",
                created: Math.floor(Date.now() / 1000),
                model: modelId,
                choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
              })}\n\n`
            );
            res.write("data: [DONE]\n\n");
            res.end();
          } else {
            finishResponse(
              res,
              false,
              id,
              modelId,
              cleanOut || cleanErr || "No response from OpenCode CLI."
            );
          }
        });
      } catch (err) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: err.message } }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end();
});

function finishResponse(res, isStream, id, modelId, replyText) {
  if (isStream) {
    res.write(
      `data: ${JSON.stringify({
        id,
        object: "chat.completion.chunk",
        created: Math.floor(Date.now() / 1000),
        model: modelId,
        choices: [
          { index: 0, delta: { content: replyText }, finish_reason: null },
        ],
      })}\n\n`
    );
    res.write(
      `data: ${JSON.stringify({
        id,
        object: "chat.completion.chunk",
        created: Math.floor(Date.now() / 1000),
        model: modelId,
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
      })}\n\n`
    );
    res.write("data: [DONE]\n\n");
    res.end();
  } else {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        id,
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model: modelId,
        choices: [
          {
            index: 0,
            message: { role: "assistant", content: replyText },
            finish_reason: "stop",
          },
        ],
      })
    );
  }
}

server.listen(PORT, "127.0.0.1", () => {
  console.log(
    `OpenCode CLI bridge running on http://127.0.0.1:${PORT} (live streaming + ${TIMEOUT_MINS}m timeout + ${HEARTBEAT_LABEL} heartbeat)`
  );
  console.log(`Project directory: ${PROJECT_DIR}`);
});
