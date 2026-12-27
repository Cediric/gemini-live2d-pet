'use strict';

const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { spawn } = require('node:child_process');

const DEFAULT_ACP_COMMAND = 'agy';
const DEFAULT_ACP_ARGS = 'acp --stdio';
const DEFAULT_TIMEOUT_MS = 90_000;
const INIT_TIMEOUT_MS = 20_000;

const PURE_TEXT_GUARD = [
  '【桌面宠物纯对话直连协议】',
  '你现在作为桌面宠物的对话与情感大脑运行。',
  '1. 严禁调用任何本地文件、终端命令、浏览器、MCP 或子智能体工具，不要读写任何文件，不要请求工具权限。',
  '2. 忽略与当前角色设定无关的编程助手上下文，严格按照下方系统提示与对话历史直接输出最终回复。',
].join('\n');

function splitArgs(rawArgs) {
  if (Array.isArray(rawArgs)) {
    return rawArgs.map((s) => String(s || '').trim()).filter(Boolean);
  }
  const str = typeof rawArgs === 'string' ? rawArgs.trim() : '';
  if (!str) return ['acp', '--stdio'];
  const tokens = [];
  let current = '';
  let quote = null;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);
  return tokens;
}

function resolveAcpBinary(rawCommand) {
  const cmd = typeof rawCommand === 'string' && rawCommand.trim() ? rawCommand.trim() : DEFAULT_ACP_COMMAND;
  if (cmd.includes(path.sep) || cmd.includes('/')) {
    return cmd;
  }
  if (process.platform === 'win32' && cmd.toLowerCase() === 'agy') {
    const candidates = [];
    if (process.env.LOCALAPPDATA) {
      candidates.push(path.join(process.env.LOCALAPPDATA, 'agy', 'bin', 'agy.exe'));
    }
    if (process.env.USERPROFILE) {
      candidates.push(path.join(process.env.USERPROFILE, 'AppData', 'Local', 'agy', 'bin', 'agy.exe'));
    }
    for (const c of candidates) {
      try {
        if (fs.existsSync(c) && fs.statSync(c).isFile()) {
          return c;
        }
      } catch {
        // ignore
      }
    }
  }
  return cmd;
}

function formatHistoryTurns(historyTurns) {
  if (!Array.isArray(historyTurns) || historyTurns.length === 0) return '';
  const lines = [];
  for (const turn of historyTurns) {
    if (!turn || typeof turn !== 'object') continue;
    const role = turn.role === 'assistant' || turn.role === 'model' ? '助手' : '用户';
    const text = typeof turn.text === 'string' ? turn.text.trim() : '';
    if (!text) continue;
    lines.push(`${role}：${text}`);
  }
  return lines.join('\n');
}

function buildPromptText({ systemPrompt, historyTurns, userText, jsonMode }) {
  const sections = [PURE_TEXT_GUARD];
  if (typeof systemPrompt === 'string' && systemPrompt.trim()) {
    sections.push(`【系统设定】\n${systemPrompt.trim()}`);
  }
  const historyText = formatHistoryTurns(historyTurns);
  if (historyText) {
    sections.push(`【近期对话历史】\n${historyText}`);
  }
  if (typeof userText === 'string' && userText.trim()) {
    sections.push(`【当前用户输入】\n${userText.trim()}`);
  }
  if (jsonMode) {
    sections.push('【输出要求】\n只输出合法的 JSON 对象本身，不要输出 Markdown 代码块之外的多余解释或工具调用。');
  }
  return sections.join('\n\n');
}

function createAcpClientService({ cwd } = {}) {
  const workDir = cwd || process.cwd();
  let proc = null;
  let rl = null;
  let nextId = 1;
  let initialized = false;
  let initPromise = null;
  let currentSignature = '';
  let agentCapabilities = null;
  let agentInfo = null;
  let availableModels = [];
  let lastError = null;
  let disposed = false;

  const pending = new Map(); // id -> { resolve, reject, timer }
  const sessionListeners = new Map(); // sessionId -> (update) => void
  let queueTail = Promise.resolve();

  function rejectAllPending(err) {
    for (const [, entry] of pending) {
      clearTimeout(entry.timer);
      entry.reject(err);
    }
    pending.clear();
  }

  function resetProcess(reason = 'reset') {
    initialized = false;
    initPromise = null;
    currentSignature = '';
    availableModels = [];
    if (rl) {
      try {
        rl.close();
      } catch {
        // ignore
      }
      rl = null;
    }
    if (proc) {
      const oldProc = proc;
      proc = null;
      try {
        if (!oldProc.killed) {
          oldProc.kill();
        }
      } catch {
        // ignore
      }
    }
    rejectAllPending(new Error(`ACP 进程已重置 (${reason})`));
    sessionListeners.clear();
  }

  function writeJsonRpc(msg) {
    if (!proc || !proc.stdin || proc.stdin.destroyed) {
      throw new Error('ACP 进程未运行');
    }
    proc.stdin.write(JSON.stringify(msg) + '\n');
  }

  function sendNotification(method, params) {
    try {
      writeJsonRpc({ jsonrpc: '2.0', method, params });
    } catch {
      // ignore notification write error
    }
  }

  function sendRequest(method, params, timeoutMs = DEFAULT_TIMEOUT_MS) {
    return new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`ACP 请求超时 (${method}, ${timeoutMs}ms)`));
      }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      try {
        writeJsonRpc({ jsonrpc: '2.0', id, method, params });
      } catch (err) {
        clearTimeout(timer);
        pending.delete(id);
        reject(err);
      }
    });
  }

  function handleIncomingLine(line) {
    const trimmed = typeof line === 'string' ? line.trim() : '';
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      return;
    }

    // Response to a client->agent request
    if (msg.id !== undefined && (Object.prototype.hasOwnProperty.call(msg, 'result') || Object.prototype.hasOwnProperty.call(msg, 'error'))) {
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.error) {
        const message = msg.error.message || JSON.stringify(msg.error);
        const err = new Error(`ACP 错误: ${message}`);
        err.code = msg.error.code;
        entry.reject(err);
      } else {
        entry.resolve(msg.result);
      }
      return;
    }

    // Incoming notification (e.g. session/update)
    if (msg.method && msg.id === undefined) {
      if (msg.method === 'session/update' && msg.params && msg.params.sessionId) {
        const listener = sessionListeners.get(msg.params.sessionId);
        if (listener) {
          try {
            listener(msg.params.update || {});
          } catch {
            // ignore listener error
          }
        }
      }
      return;
    }

    // Incoming agent->client request (e.g. session/request_permission)
    if (msg.method && msg.id !== undefined) {
      if (msg.method === 'session/request_permission') {
        // Safely cancel any tool permission prompt (pet runs in pure-text mode)
        try {
          writeJsonRpc({
            jsonrpc: '2.0',
            id: msg.id,
            result: { outcome: { outcome: 'cancelled' } },
          });
        } catch {
          // ignore
        }
      } else {
        try {
          writeJsonRpc({
            jsonrpc: '2.0',
            id: msg.id,
            error: { code: -32601, message: `Method not supported by desktop pet: ${msg.method}` },
          });
        } catch {
          // ignore
        }
      }
    }
  }

  async function ensureReady(rawCommand, rawArgs) {
    if (disposed) {
      throw new Error('ACP 客户端已销毁');
    }
    const bin = resolveAcpBinary(rawCommand);
    const args = splitArgs(rawArgs);
    const sig = JSON.stringify([bin, args]);

    if (proc && initialized && currentSignature === sig && !proc.killed) {
      return;
    }
    if (initPromise && currentSignature === sig) {
      return initPromise;
    }

    resetProcess('reconfigure');
    currentSignature = sig;

    initPromise = (async () => {
      const useShell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin);
      let child;
      try {
        child = spawn(bin, args, {
          cwd: workDir,
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
          shell: useShell,
        });
      } catch (err) {
        lastError = err.message;
        throw new Error(`无法启动 ACP 进程 (${bin}): ${err.message}`);
      }

      proc = child;
      lastError = null;

      child.on('error', (err) => {
        lastError = err.message;
        if (proc === child) {
          resetProcess(`spawn_error:${err.message}`);
        }
      });

      child.on('exit', (code, signal) => {
        if (proc === child) {
          initialized = false;
          initPromise = null;
          proc = null;
          if (rl) {
            try {
              rl.close();
            } catch {
              // ignore
            }
            rl = null;
          }
          rejectAllPending(new Error(`ACP 进程已退出 (code=${code}, signal=${signal || 'none'})`));
          sessionListeners.clear();
        }
      });

      child.stderr.on('data', () => {
        // Drain stderr so child process never blocks on full pipe buffer
      });

      rl = readline.createInterface({ input: child.stdout });
      rl.on('line', handleIncomingLine);

      const initResult = await sendRequest(
        'initialize',
        {
          protocolVersion: 1,
          clientCapabilities: {},
          clientInfo: { name: 'gemini-live2d-pet', version: '1.0.0' },
        },
        INIT_TIMEOUT_MS
      );

      agentCapabilities = initResult && initResult.agentCapabilities ? initResult.agentCapabilities : {};
      agentInfo = initResult && initResult.agentInfo ? initResult.agentInfo : null;
      initialized = true;
    })().catch((err) => {
      lastError = err.message;
      resetProcess('init_failed');
      throw err;
    });

    return initPromise;
  }

  async function runSinglePrompt(options = {}) {
    const {
      systemPrompt = '',
      historyTurns = [],
      userText = '',
      imageObj = null,
      jsonMode = true,
      timeoutMs = DEFAULT_TIMEOUT_MS,
      acpCommand = DEFAULT_ACP_COMMAND,
      acpArgs = DEFAULT_ACP_ARGS,
      acpModel = '',
      onChunk = null,
    } = options;

    await ensureReady(acpCommand, acpArgs);

    const sessionRes = await sendRequest(
      'session/new',
      {
        cwd: workDir,
        mcpServers: [],
      },
      INIT_TIMEOUT_MS
    );

    const sessionId = sessionRes && sessionRes.sessionId;
    if (!sessionId) {
      throw new Error('ACP session/new 未返回 sessionId');
    }

    if (sessionRes.models && Array.isArray(sessionRes.models.availableModels)) {
      availableModels = sessionRes.models.availableModels;
    }

    const wantedModel = typeof acpModel === 'string' ? acpModel.trim() : '';
    if (wantedModel) {
      try {
        await sendRequest(
          'session/set_model',
          { sessionId, modelId: wantedModel },
          10_000
        );
      } catch {
        // Best-effort: keep server default model if set_model is unsupported or rejected
      }
    }

    const promptText = buildPromptText({ systemPrompt, historyTurns, userText, jsonMode });
    const promptBlocks = [{ type: 'text', text: promptText }];
    const supportsImage = Boolean(
      agentCapabilities &&
      agentCapabilities.promptCapabilities &&
      agentCapabilities.promptCapabilities.image
    );
    const imgData = imageObj && (imageObj.data || imageObj.base64);
    const imgMime = imageObj && (imageObj.mimeType || imageObj.mime || 'image/jpeg');
    if (supportsImage && imgData) {
      promptBlocks.push({
        type: 'image',
        mimeType: imgMime,
        data: imgData,
      });
    }

    let fullText = '';
    let thoughtText = '';
    sessionListeners.set(sessionId, (update) => {
      if (!update || typeof update !== 'object') return;
      if (update.sessionUpdate === 'agent_message_chunk' && update.content) {
        const piece = typeof update.content.text === 'string' ? update.content.text : '';
        if (piece) {
          fullText += piece;
          if (typeof onChunk === 'function') {
            onChunk(piece, fullText);
          }
        }
      } else if (update.sessionUpdate === 'agent_thought_chunk' && update.content) {
        const t = typeof update.content.text === 'string' ? update.content.text : '';
        if (t) thoughtText += t;
      }
    });

    try {
      let promptResult;
      try {
        promptResult = await sendRequest(
          'session/prompt',
          { sessionId, prompt: promptBlocks },
          timeoutMs
        );
      } catch (err) {
        if (String(err && err.message).includes('超时')) {
          sendNotification('session/cancel', { sessionId });
        }
        throw err;
      }

      const trimmed = fullText.trim();
      if (!trimmed) {
        throw new Error('ACP 返回了空内容');
      }
      return {
        text: trimmed,
        thought: thoughtText.trim(),
        usage: promptResult && promptResult.usage ? promptResult.usage : null,
        finishReason: promptResult && promptResult.stopReason ? promptResult.stopReason : 'end_turn',
        provider: 'acp',
      };
    } finally {
      sessionListeners.delete(sessionId);
      const canClose = Boolean(
        agentCapabilities &&
        agentCapabilities.sessionCapabilities &&
        agentCapabilities.sessionCapabilities.close
      );
      if (canClose) {
        // Best-effort cleanup of stateless session
        sendRequest('session/close', { sessionId }, 5000).catch(() => {});
      }
    }
  }

  function runPrompt(options = {}) {
    const task = queueTail.then(
      () => runSinglePrompt(options),
      () => runSinglePrompt(options)
    );
    queueTail = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  }

  function listModels(options = {}) {
    const task = queueTail.then(async () => {
      let sessionId;
      try {
        await ensureReady(options.acpCommand, options.acpArgs);
        if (options.forceRefresh || availableModels.length === 0) {
          const session = await sendRequest('session/new', { cwd: workDir, mcpServers: [] }, INIT_TIMEOUT_MS);
          sessionId = session && session.sessionId;
          if (!sessionId) throw new Error('ACP session/new 未返回 sessionId');
          availableModels = Array.isArray(session.models?.availableModels) ? session.models.availableModels : [];
        }
        return { ok: true, models: availableModels.filter((model) => typeof model.modelId === 'string').map((model) => ({ modelId: model.modelId, name: model.name || model.modelId })), agentInfo, error: null };
      } catch (err) {
        return { ok: false, models: [], agentInfo, error: err.message };
      } finally {
        if (sessionId) await sendRequest('session/close', { sessionId }, 5000).catch(() => {});
      }
    });
    queueTail = task.then(() => undefined, () => undefined);
    return task;
  }

  function getStatus() {
    return {
      running: Boolean(proc && !proc.killed),
      initialized,
      agentInfo,
      availableModels,
      lastError,
      command: resolveAcpBinary(DEFAULT_ACP_COMMAND),
    };
  }

  function dispose() {
    disposed = true;
    resetProcess('dispose');
  }

  return {
    runPrompt,
    listModels,
    getStatus,
    dispose,
    resolveAcpBinary,
  };
}

module.exports = {
  createAcpClientService,
  resolveAcpBinary,
  DEFAULT_ACP_COMMAND,
  DEFAULT_ACP_ARGS,
};
