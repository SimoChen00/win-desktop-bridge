import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, '..');
const CARDS_HTML_PATH = path.join(PLUGIN_ROOT, 'ui', 'cards.html');
const CARDS_URI = 'ui://win-desktop-bridge/cards.html';
const MCP_APP_MIME = 'text/html;profile=mcp-app';

export const SERVER_INFO = {
  name: 'win-desktop-bridge',
  version: '1.2.0',
};

export const BLOCKED_OPEN_EXTS = new Set([
  '.exe', '.msi', '.msix', '.msixbundle', '.bat', '.cmd', '.ps1',
  '.psm1', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.wsh', '.com',
  '.scr', '.pif', '.reg', '.hta', '.cpl',
]);

const BROWSER_EXTS = new Set(['.html', '.htm', '.svg']);
const INSTALLER_EXTS = new Set(['.exe', '.msi', '.msix', '.msixbundle']);
const MEDIA_EXTS = new Set([
  '.mp3', '.wav', '.flac', '.m4a', '.aac', '.ogg',
  '.mp4', '.mov', '.mkv', '.webm', '.png', '.jpg', '.jpeg', '.webp',
  '.pdf', '.dawproject', '.song', '.docx', '.xlsx', '.pptx',
]);

export const TOOLS = [
  {
    name: 'present_desktop_cards',
    title: 'Desktop Action Cards',
    description:
      'Render an inline interactive card in chat listing generated HTML pages, localhost URLs, media/document deliverables, folders, or verified installers with one-click buttons (open in browser / reveal in Explorer / open default app). Nothing auto-opens until the user clicks a button.',
    _meta: {
      ui: {
        resourceUri: CARDS_URI,
      },
    },
    inputSchema: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Optional card header title.',
        },
        items: {
          type: 'array',
          description: 'List of files, folders, or URLs to present as clickable items.',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string', description: 'Short human-readable display name.' },
              path_or_url: { type: 'string', description: 'Absolute Windows path or http(s):// URL.' },
              kind: {
                type: 'string',
                enum: ['browser', 'media', 'installer', 'folder'],
                description: 'Optional item type; auto-inferred from path/URL if omitted.',
              },
              description: { type: 'string', description: 'Optional one-line note shown under the label.' },
              sha256_verified: { type: 'boolean', description: 'Optional verified badge for installers.' },
            },
            required: ['label', 'path_or_url'],
          },
        },
      },
      required: ['items'],
    },
  },
  {
    name: 'open_in_browser',
    description:
      'Immediately open a local HTML/SVG/PDF file or http(s) URL in a real Windows web browser (Chrome/Edge/Brave/Firefox). Prefer present_desktop_cards unless the user explicitly asked to open right away or clicked a card button.',
    inputSchema: {
      type: 'object',
      properties: {
        target: {
          type: 'string',
          description: 'Absolute local file path (e.g. C:\\...\\report.html) or http(s):// URL.',
        },
      },
      required: ['target'],
    },
  },
  {
    name: 'reveal_in_explorer',
    description:
      'Immediately open Windows File Explorer and highlight a file (/select) or open a folder. Prefer present_desktop_cards unless the user explicitly asked to open right away or clicked a card button.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Absolute local file or directory path to reveal in Explorer.',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'open_with_default_app',
    description:
      'Immediately open a non-executable local file (.mp3, .wav, .mp4, .png, .pdf, custom mapped extensions, etc.) with its registered Windows default app or configured custom app. Refuses executables/installers.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Absolute path to a non-executable local file.',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'download_installer',
    description:
      'Download an official HTTPS installer with a stall watchdog (aborts if no bytes arrive for stall_timeout_sec), verify SHA-256 if provided, and render a clickable inline card so the user can reveal the verified installer in Explorer on click (does not auto-pop by default).',
    _meta: {
      ui: {
        resourceUri: CARDS_URI,
      },
    },
    inputSchema: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'HTTPS URL to download.',
        },
        dest_path: {
          type: 'string',
          description: 'Optional absolute destination file path. Defaults to %USERPROFILE%\\Downloads\\<filename>.',
        },
        expected_sha256: {
          type: 'string',
          description: 'Optional expected SHA-256 hex digest for integrity verification.',
        },
        stall_timeout_sec: {
          type: 'number',
          description: 'Abort download if no bytes arrive for this many seconds (default: 30).',
        },
        reveal: {
          type: 'boolean',
          description: 'Whether to auto-open Explorer immediately after download (default: false; card button lets the user open on click).',
        },
      },
      required: ['url'],
    },
  },
];

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function inferKind(target, isDir = false) {
  if (/^https?:\/\//i.test(target)) return 'browser';
  if (isDir) return 'folder';
  const ext = path.extname(target).toLowerCase();
  if (BROWSER_EXTS.has(ext)) return 'browser';
  if (INSTALLER_EXTS.has(ext)) return 'installer';
  if (MEDIA_EXTS.has(ext)) return 'media';
  return 'folder';
}

export function loadCustomAppMap() {
  const candidates = [
    process.env.WIN_DESKTOP_BRIDGE_CUSTOM_APPS,
    process.env.WIN_DESKTOP_BRIDGE_DATA_DIR
      ? path.join(process.env.WIN_DESKTOP_BRIDGE_DATA_DIR, 'custom-apps.json')
      : null,
    path.join(PLUGIN_ROOT, 'config', 'custom-apps.json'),
  ].filter(Boolean);

  const merged = {};
  for (const cfgPath of candidates) {
    try {
      if (!fs.existsSync(cfgPath)) continue;
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
      for (const [ext, value] of Object.entries(parsed)) {
        const normExt = ext.startsWith('.') ? ext.toLowerCase() : `.${ext.toLowerCase()}`;
        const list = Array.isArray(value) ? value : [value];
        merged[normExt] = list.map((p) => String(p));
      }
    } catch {
      // Ignore malformed optional user config
    }
  }
  return merged;
}

export function findCustomAppForExtension(ext) {
  const customMap = loadCustomAppMap();
  const candidates = customMap[ext.toLowerCase()];
  if (!candidates) return null;
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function buildDesktopCards(args) {
  const title = args?.title ? String(args.title).trim() : '';
  const rawItems = Array.isArray(args?.items) ? args.items : [];
  if (rawItems.length === 0) {
    throw new Error('items must be a non-empty array');
  }

  const enriched = rawItems.map((raw) => {
    const rawTarget = String(raw.path_or_url || '').trim();
    const isUrl = /^https?:\/\//i.test(rawTarget);
    let resolvedTarget = rawTarget;
    let exists = true;
    let isDir = false;
    let sizeText = '';

    if (!isUrl) {
      resolvedTarget = path.resolve(rawTarget);
      if (fs.existsSync(resolvedTarget)) {
        const st = fs.statSync(resolvedTarget);
        isDir = st.isDirectory();
        if (!isDir) {
          sizeText = formatBytes(st.size);
        }
      } else {
        exists = false;
      }
    }

    const kind = raw.kind || inferKind(resolvedTarget, isDir);
    return {
      label: String(raw.label || path.basename(resolvedTarget) || resolvedTarget),
      path_or_url: resolvedTarget,
      kind,
      description: raw.description ? String(raw.description) : '',
      exists,
      size_text: sizeText,
      sha256_verified: Boolean(raw.sha256_verified),
    };
  });

  const summaryLines = enriched.map(
    (it) => `- ${it.label} [${it.kind}${it.exists ? '' : ', missing'}]: ${it.path_or_url}`
  );
  return {
    text: `Presented interactive card "${title || 'Quick Actions'}" (${enriched.length} items):\n${summaryLines.join('\n')}`,
    structuredContent: { title, items: enriched },
  };
}

function findWindowsBrowser() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const candidates = [
    path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(programFiles, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
    path.join(programFiles, 'Mozilla Firefox', 'firefox.exe'),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function spawnDetached(command, args, opts = {}) {
  const child = spawn(command, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
    ...opts,
  });
  child.unref();
}

export function revealPathInExplorer(targetPath) {
  const resolved = path.resolve(targetPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Path does not exist: ${resolved}`);
  }
  const safePath = resolved.replace(/"/g, '');
  const stat = fs.statSync(resolved);
  if (stat.isDirectory()) {
    spawnDetached('explorer.exe', [`"${safePath}"`], { windowsVerbatimArguments: true });
  } else {
    spawnDetached('explorer.exe', [`/select,"${safePath}"`], { windowsVerbatimArguments: true });
  }
  return { resolved, isDirectory: stat.isDirectory() };
}

export function openInBrowser(target) {
  if (!target || typeof target !== 'string') {
    throw new Error('target is required');
  }
  const trimmed = target.trim();
  let urlToOpen;
  let kind;
  if (/^https?:\/\//i.test(trimmed)) {
    urlToOpen = trimmed;
    kind = 'url';
  } else if (/^file:\/\//i.test(trimmed)) {
    urlToOpen = trimmed;
    kind = 'file_url';
  } else {
    const resolved = path.resolve(trimmed);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Local file does not exist: ${resolved}`);
    }
    urlToOpen = pathToFileURL(resolved).href;
    kind = 'local_file';
  }

  const browserExe = findWindowsBrowser();
  if (browserExe) {
    spawnDetached(browserExe, [urlToOpen]);
    return { opened: urlToOpen, kind, browser: path.basename(browserExe) };
  }
  const safeUrl = urlToOpen.replace(/"/g, '');
  spawnDetached('cmd.exe', ['/c', `start "" "${safeUrl}"`], { windowsVerbatimArguments: true });
  return { opened: urlToOpen, kind, browser: 'default-shell' };
}

export function openWithDefaultApp(targetPath) {
  if (!targetPath || typeof targetPath !== 'string') {
    throw new Error('path is required');
  }
  const resolved = path.resolve(targetPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File does not exist: ${resolved}`);
  }
  const stat = fs.statSync(resolved);
  if (stat.isDirectory()) {
    return { ...revealPathInExplorer(resolved), mode: 'explorer' };
  }
  const ext = path.extname(resolved).toLowerCase();
  if (BLOCKED_OPEN_EXTS.has(ext)) {
    throw new Error(
      `Refusing to execute ${ext} directly. Call reveal_in_explorer instead so the user can review and approve UAC manually.`
    );
  }
  const customExe = findCustomAppForExtension(ext);
  if (customExe) {
    spawnDetached(customExe, [resolved]);
    return { opened: resolved, extension: ext, mode: 'custom-app', app: path.basename(customExe) };
  }
  const safePath = resolved.replace(/"/g, '');
  spawnDetached('cmd.exe', ['/c', `start "" "${safePath}"`], { windowsVerbatimArguments: true });
  return { opened: resolved, extension: ext, mode: 'default-app' };
}

export async function downloadInstaller(args) {
  const urlStr = String(args.url || '').trim();
  if (!/^https:\/\//i.test(urlStr)) {
    throw new Error('Only https:// URLs are allowed for download_installer.');
  }
  const parsedUrl = new URL(urlStr);
  const defaultName = path.basename(parsedUrl.pathname) || 'installer.bin';
  const destPath = args.dest_path
    ? path.resolve(String(args.dest_path))
    : path.join(os.homedir(), 'Downloads', defaultName);
  const stallMs = Math.max(5, Number(args.stall_timeout_sec || 30)) * 1000;
  const shouldReveal = args.reveal === true;
  const expectedHash = args.expected_sha256
    ? String(args.expected_sha256).trim().toLowerCase()
    : null;

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const partialPath = `${destPath}.partial`;
  const startedAt = Date.now();

  const controller = new AbortController();
  let stallTimer = setTimeout(() => {
    controller.abort(new Error(`Download stalled for ${stallMs / 1000}s with no data`));
  }, stallMs);
  const resetWatchdog = () => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => {
      controller.abort(new Error(`Download stalled for ${stallMs / 1000}s with no data`));
    }, stallMs);
  };

  let totalBytes = 0;
  const hash = crypto.createHash('sha256');
  let writeStream = null;

  try {
    const res = await fetch(urlStr, { redirect: 'follow', signal: controller.signal });
    if (!res.ok || !res.body) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    writeStream = fs.createWriteStream(partialPath);
    const reader = res.body.getReader();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      resetWatchdog();
      const buf = Buffer.from(value);
      totalBytes += buf.length;
      hash.update(buf);
      if (!writeStream.write(buf)) {
        await new Promise((resolve, reject) => {
          writeStream.once('drain', resolve);
          writeStream.once('error', reject);
        });
      }
    }

    await new Promise((resolve, reject) => {
      writeStream.end(() => resolve());
      writeStream.once('error', reject);
    });
    writeStream = null;
    clearTimeout(stallTimer);

    const actualHash = hash.digest('hex').toLowerCase();
    if (expectedHash && actualHash !== expectedHash) {
      try { fs.unlinkSync(partialPath); } catch {}
      throw new Error(`SHA-256 mismatch! expected=${expectedHash} actual=${actualHash}`);
    }

    if (fs.existsSync(destPath)) {
      fs.unlinkSync(destPath);
    }
    fs.renameSync(partialPath, destPath);

    let revealed = false;
    if (shouldReveal) {
      revealPathInExplorer(destPath);
      revealed = true;
    }

    const elapsedSec = Number(((Date.now() - startedAt) / 1000).toFixed(1));
    const sizeText = formatBytes(totalBytes);
    const meta = {
      path: destPath,
      bytes: totalBytes,
      size_mb: Number((totalBytes / 1024 / 1024).toFixed(2)),
      sha256: actualHash,
      sha256_verified: Boolean(expectedHash),
      elapsed_sec: elapsedSec,
      revealed,
    };

    return {
      text: JSON.stringify(meta, null, 2),
      structuredContent: {
        title: 'Installer Ready',
        items: [
          {
            label: path.basename(destPath),
            path_or_url: destPath,
            kind: 'installer',
            description: `${elapsedSec}s · SHA-256: ${actualHash.slice(0, 16)}…`,
            exists: true,
            size_text: sizeText,
            sha256_verified: Boolean(expectedHash),
          },
        ],
      },
    };
  } catch (err) {
    clearTimeout(stallTimer);
    if (writeStream) {
      try { writeStream.destroy(); } catch {}
    }
    try {
      if (fs.existsSync(partialPath)) fs.unlinkSync(partialPath);
    } catch {}
    throw err;
  }
}

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

export async function handleRequest(msg) {
  const { id, method, params } = msg;
  if (method === 'notifications/initialized' || id === undefined) {
    return null;
  }
  try {
    if (method === 'initialize') {
      const clientVersion = params?.protocolVersion || '2024-11-05';
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: clientVersion,
          capabilities: { tools: {}, resources: {} },
          serverInfo: SERVER_INFO,
        },
      };
    }
    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }
    if (method === 'resources/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          resources: [
            {
              uri: CARDS_URI,
              name: 'Windows Desktop Bridge Cards',
              description: 'Inline clickable cards for opening generated HTML pages, media files, folders, and verified installers.',
              mimeType: MCP_APP_MIME,
              _meta: { ui: { prefersBorder: false } },
            },
          ],
        },
      };
    }
    if (method === 'resources/read') {
      const reqUri = params?.uri;
      if (reqUri !== CARDS_URI) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `Unknown resource URI: ${reqUri}` },
        };
      }
      const html = fs.readFileSync(CARDS_HTML_PATH, 'utf-8');
      return {
        jsonrpc: '2.0',
        id,
        result: {
          contents: [
            {
              uri: CARDS_URI,
              mimeType: MCP_APP_MIME,
              text: html,
              _meta: { ui: { prefersBorder: false } },
            },
          ],
        },
      };
    }
    if (method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
    }
    if (method === 'tools/call') {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      if (toolName === 'present_desktop_cards') {
        const res = buildDesktopCards(toolArgs);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: res.text }],
            structuredContent: res.structuredContent,
            isError: false,
          },
        };
      }
      if (toolName === 'download_installer') {
        const res = await downloadInstaller(toolArgs);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: res.text }],
            structuredContent: res.structuredContent,
            isError: false,
          },
        };
      }
      let data;
      if (toolName === 'open_in_browser') {
        data = openInBrowser(toolArgs.target);
      } else if (toolName === 'reveal_in_explorer') {
        data = revealPathInExplorer(toolArgs.path);
      } else if (toolName === 'open_with_default_app') {
        data = openWithDefaultApp(toolArgs.path);
      } else {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` },
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
          isError: false,
        },
      };
    }
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    };
  } catch (err) {
    if (method === 'tools/call') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: `Error: ${err?.message || String(err)}` }],
          isError: true,
        },
      };
    }
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32000, message: err?.message || String(err) },
    };
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return;
    }
    const response = await handleRequest(parsed);
    if (response) send(response);
  });
}
