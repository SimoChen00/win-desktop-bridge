import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'Windows Desktop Bridge', version: '1.3.0' }, {});
const root = document.getElementById('app');

let currentLocale = navigator.language || 'en';
let lastPayload = null;

function isZh() {
  return String(currentLocale || '').toLowerCase().startsWith('zh');
}

function t() {
  if (isZh()) {
    return {
      defaultTitle: '快捷打开',
      loadingTitle: '准备快捷卡片...',
      loadingBody: '正在检查文件状态...',
      emptyBody: '暂无可打开的项目。',
      pillSuffix: (n) => `${n} 项 · 点击按需打开`,
      countOnly: (n) => `${n} 项`,
      openBrowser: '浏览器打开',
      revealFile: '定位文件',
      openDefault: '默认程序打开',
      installNow: '一键安装',
      locateInstaller: '资源管理器定位',
      openFolder: '打开文件夹',
      shaVerified: 'SHA-256 已校验',
      missingPath: '路径不存在',
      opening: '打开中...',
      launching: '启动安装中...',
      opened: '已打开 ✓',
      launched: '已拉起安装 ✓',
      failed: '打开失败',
    };
  }
  return {
    defaultTitle: 'Quick Open',
    loadingTitle: 'Preparing card...',
    loadingBody: 'Checking file status...',
    emptyBody: 'No items to display.',
    pillSuffix: (n) => `${n} ${n === 1 ? 'item' : 'items'} · Click to open`,
    countOnly: (n) => `${n} ${n === 1 ? 'item' : 'items'}`,
    openBrowser: 'Open in Browser',
    revealFile: 'Reveal',
    openDefault: 'Open App',
    installNow: 'Install',
    locateInstaller: 'Locate Installer',
    openFolder: 'Open Folder',
    shaVerified: 'SHA-256 Verified',
    missingPath: 'Not Found',
    opening: 'Opening...',
    launching: 'Launching...',
    opened: 'Opened ✓',
    launched: 'Launched ✓',
    failed: 'Failed to open',
  };
}

const ICONS = {
  browser: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.5"/><path d="M2.8 10h14.4M10 2.5a11.5 11.5 0 0 1 0 15M10 2.5a11.5 11.5 0 0 0 0 15"/></svg>`,
  media: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.5"/><polygon points="8.3,6.8 13.8,10 8.3,13.2" fill="currentColor" stroke="none"/></svg>`,
  installer: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.5L16.5 5v4.8c0 3.7-2.6 6.8-6.5 7.7-3.9-.9-6.5-4-6.5-7.7V5L10 2.5z"/><path d="M7.3 10.2l1.8 1.8 3.6-3.8"/></svg>`,
  folder: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 5.5A1.5 1.5 0 0 1 4 4h3.6l1.7 1.8H16A1.5 1.5 0 0 1 17.5 7.3v7.2A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5v-9z"/></svg>`,
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isHttpUrl(v) {
  return /^https?:\/\//i.test(String(v || '').trim());
}

function getActionsForItem(item, labels) {
  const kind = item.kind || (isHttpUrl(item.path_or_url) ? 'browser' : 'folder');
  const target = item.path_or_url;
  const actions = [];

  if (kind === 'browser') {
    actions.push({
      label: labels.openBrowser,
      primary: true,
      tool: 'open_in_browser',
      args: { target },
    });
    if (!isHttpUrl(target)) {
      actions.push({
        label: labels.revealFile,
        primary: false,
        tool: 'reveal_in_explorer',
        args: { path: target },
      });
    }
  } else if (kind === 'media') {
    actions.push({
      label: labels.openDefault,
      primary: true,
      tool: 'open_with_default_app',
      args: { path: target },
    });
    actions.push({
      label: labels.revealFile,
      primary: false,
      tool: 'reveal_in_explorer',
      args: { path: target },
    });
  } else if (kind === 'installer') {
    if (item.sha256_verified) {
      actions.push({
        label: labels.installNow,
        primary: true,
        tool: 'launch_verified_installer',
        args: { path: target },
        busyText: labels.launching,
        doneText: labels.launched,
      });
      actions.push({
        label: labels.revealFile,
        primary: false,
        tool: 'reveal_in_explorer',
        args: { path: target },
      });
    } else {
      actions.push({
        label: labels.locateInstaller,
        primary: true,
        tool: 'reveal_in_explorer',
        args: { path: target },
      });
    }
  } else {
    actions.push({
      label: labels.openFolder,
      primary: true,
      tool: 'reveal_in_explorer',
      args: { path: target },
    });
  }
  return actions;
}

function renderLoading(args) {
  const labels = t();
  const count = Array.isArray(args?.items) ? args.items.length : 0;
  root.innerHTML = `
    <div class="card">
      <div class="header">
        <span class="title">${escapeHtml(args?.title || labels.loadingTitle)}</span>
        ${count ? `<span class="pill">${escapeHtml(labels.countOnly(count))}</span>` : ''}
      </div>
      <div class="empty">${escapeHtml(labels.loadingBody)}</div>
    </div>
  `;
}

function renderPayload(payload) {
  lastPayload = payload;
  const labels = t();
  if (!payload || !Array.isArray(payload.items) || payload.items.length === 0) {
    root.innerHTML = `
      <div class="card">
        <div class="empty">${escapeHtml(labels.emptyBody)}</div>
      </div>
    `;
    return;
  }

  const title = payload.title || labels.defaultTitle;
  const items = payload.items;

  root.innerHTML = `
    <div class="card">
      <div class="header">
        <span class="title">${escapeHtml(title)}</span>
        <span class="pill">${escapeHtml(labels.pillSuffix(items.length))}</span>
      </div>
      <div class="list" id="item-list"></div>
      <div class="toast" id="toast" hidden></div>
    </div>
  `;

  const listEl = document.getElementById('item-list');
  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  function showToast(msg, isError = false) {
    if (!toastEl) return;
    clearTimeout(toastTimer);
    toastEl.textContent = msg;
    toastEl.className = isError ? 'toast error' : 'toast';
    toastEl.hidden = false;
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 3500);
  }

  items.forEach((item) => {
    const kind = item.kind || (isHttpUrl(item.path_or_url) ? 'browser' : 'folder');
    const missing = item.exists === false;

    const row = document.createElement('div');
    row.className = missing ? 'row missing' : 'row';

    const badges = [];
    if (item.size_text) badges.push(`<span class="badge">${escapeHtml(item.size_text)}</span>`);
    if (item.sha256_verified) badges.push(`<span class="badge ok">${escapeHtml(labels.shaVerified)}</span>`);
    if (missing) badges.push(`<span class="badge warn">${escapeHtml(labels.missingPath)}</span>`);

    row.innerHTML = `
      <div class="icon kind-${escapeHtml(kind)}">${ICONS[kind] || ICONS.folder}</div>
      <div class="meta">
        <div class="label-line">
          <span class="label">${escapeHtml(item.label || item.path_or_url)}</span>
          ${badges.join('')}
        </div>
        ${item.description ? `<div class="desc">${escapeHtml(item.description)}</div>` : ''}
        <div class="path" title="${escapeHtml(item.path_or_url)}">${escapeHtml(item.path_or_url)}</div>
      </div>
      <div class="actions"></div>
    `;

    const actionsEl = row.querySelector('.actions');
    const actions = getActionsForItem(item, labels);

    actions.forEach((act) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = act.primary ? 'btn primary' : 'btn';
      btn.textContent = act.label;
      if (missing) {
        btn.disabled = true;
      } else {
        btn.addEventListener('click', async () => {
          const orig = act.label;
          btn.disabled = true;
          btn.textContent = act.busyText || labels.opening;
          try {
            const res = await app.callServerTool({
              name: act.tool,
              arguments: act.args,
            });
            if (res?.isError) {
              const errText = res?.content?.[0]?.text || labels.failed;
              btn.textContent = orig;
              btn.disabled = false;
              showToast(errText, true);
              return;
            }
            btn.textContent = act.doneText || labels.opened;
            btn.classList.add('done');
            setTimeout(() => {
              btn.textContent = orig;
              btn.classList.remove('done');
              btn.disabled = false;
            }, 1800);
          } catch (err) {
            btn.textContent = orig;
            btn.disabled = false;
            showToast(err?.message || String(err), true);
          }
        });
      }
      actionsEl.appendChild(btn);
    });

    listEl.appendChild(row);
  });
}

function applyContext(ctx) {
  if (!ctx) return;
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.locale && ctx.locale !== currentLocale) {
    currentLocale = ctx.locale;
    if (lastPayload) renderPayload(lastPayload);
  }
}

app.ontoolinput = ({ arguments: args }) => {
  renderLoading(args);
};

app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    renderPayload(result.structuredContent);
    return;
  }
  try {
    const txt = result?.content?.[0]?.text;
    if (txt) {
      renderPayload(JSON.parse(txt));
      return;
    }
  } catch {}
  renderPayload(null);
};

app.onhostcontextchanged = (ctx) => {
  applyContext(ctx);
};

await app.connect();
applyContext(app.getHostContext());
