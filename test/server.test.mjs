import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildDesktopCards,
  formatBytes,
  handleRequest,
  inferKind,
  isVerifiedInstaller,
} from '../bin/server.mjs';

test('MCP initialize declares both tools and resources capabilities', async () => {
  const res = await handleRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-03-26' },
  });
  assert.equal(res.result.protocolVersion, '2025-03-26');
  assert.ok(res.result.capabilities.tools);
  assert.ok(res.result.capabilities.resources);
});

test('tools/list exposes UI metadata and restricts launch_installer to app-only within 64-char MCP limit', async () => {
  const res = await handleRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  const toolsByName = Object.fromEntries(res.result.tools.map((t) => [t.name, t]));
  for (const tool of res.result.tools) {
    assert.ok(
      `mcp_win-desktop-bridge_win-desktop-bridge_${tool.name}`.length <= 64,
      `Tool name too long for Antigravity 64-char limit: ${tool.name}`
    );
  }
  assert.equal(toolsByName.present_desktop_cards._meta.ui.resourceUri, 'ui://win-desktop-bridge/cards.html');
  assert.equal(toolsByName.download_installer._meta.ui.resourceUri, 'ui://win-desktop-bridge/cards.html');
  assert.deepEqual(toolsByName.launch_installer._meta.ui.visibility, ['app']);
  assert.ok(toolsByName.open_in_browser);
  assert.ok(toolsByName.reveal_in_explorer);
  assert.ok(toolsByName.open_with_default_app);
});

test('resources/list and resources/read serve self-contained MCP App HTML', async () => {
  const listRes = await handleRequest({ jsonrpc: '2.0', id: 3, method: 'resources/list' });
  assert.equal(listRes.result.resources[0].uri, 'ui://win-desktop-bridge/cards.html');
  assert.equal(listRes.result.resources[0].mimeType, 'text/html;profile=mcp-app');

  const readRes = await handleRequest({
    jsonrpc: '2.0',
    id: 4,
    method: 'resources/read',
    params: { uri: 'ui://win-desktop-bridge/cards.html' },
  });
  const html = readRes.result.contents[0].text;
  assert.ok(html.includes('<!doctype html>'));
  assert.ok(html.includes('launch_installer'));
});

test('open_with_default_app blocks executable extensions for UAC safety', async () => {
  const tmpFile = path.join(os.tmpdir(), `wdb-test-${Date.now()}.exe`);
  fs.writeFileSync(tmpFile, 'stub');
  try {
    const res = await handleRequest({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'open_with_default_app', arguments: { path: tmpFile } },
    });
    assert.equal(res.result.isError, true);
    assert.match(res.result.content[0].text, /Refusing to execute \.exe/i);
  } finally {
    fs.unlinkSync(tmpFile);
  }
});

test('launch_installer refuses unverified installers', async () => {
  const tmpMsi = path.join(os.tmpdir(), `wdb-unverified-${Date.now()}.msi`);
  fs.writeFileSync(tmpMsi, 'stub');
  try {
    const res = await handleRequest({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'launch_installer', arguments: { path: tmpMsi } },
    });
    assert.equal(res.result.isError, true);
    assert.match(res.result.content[0].text, /Refusing to launch unverified installer/i);
  } finally {
    fs.unlinkSync(tmpMsi);
  }
});

test('buildDesktopCards only registers sha256_verified installers in allowlist', () => {
  const verifiedMsi = path.join(os.tmpdir(), `wdb-ver-${Date.now()}.msi`);
  const unverifiedMsi = path.join(os.tmpdir(), `wdb-unver-${Date.now()}.msi`);
  fs.writeFileSync(verifiedMsi, 'ok');
  fs.writeFileSync(unverifiedMsi, 'no');
  try {
    buildDesktopCards({
      title: 'Installer Card',
      items: [
        { label: 'Verified', path_or_url: verifiedMsi, kind: 'installer', sha256_verified: true },
        { label: 'Unverified', path_or_url: unverifiedMsi, kind: 'installer', sha256_verified: false },
      ],
    });
    assert.equal(isVerifiedInstaller(verifiedMsi), true);
    assert.equal(isVerifiedInstaller(unverifiedMsi), false);
  } finally {
    fs.unlinkSync(verifiedMsi);
    fs.unlinkSync(unverifiedMsi);
  }
});

test('download_installer rejects non-HTTPS URLs', async () => {
  const res = await handleRequest({
    jsonrpc: '2.0',
    id: 7,
    method: 'tools/call',
    params: { name: 'download_installer', arguments: { url: 'http://example.com/setup.exe' } },
  });
  assert.equal(res.result.isError, true);
  assert.match(res.result.content[0].text, /Only https:\/\/ URLs/i);
});

test('buildDesktopCards infers kinds, file existence, and sizes', () => {
  const tmpHtml = path.join(os.tmpdir(), `wdb-card-${Date.now()}.html`);
  fs.writeFileSync(tmpHtml, '<h1>hello</h1>');
  try {
    const out = buildDesktopCards({
      title: 'Test Card',
      items: [
        { label: 'Preview', path_or_url: tmpHtml },
        { label: 'Local Server', path_or_url: 'http://127.0.0.1:3040' },
        { label: 'Missing File', path_or_url: path.join(os.tmpdir(), 'definitely-missing-file.mp4') },
      ],
    });
    assert.equal(out.structuredContent.items[0].kind, 'browser');
    assert.equal(out.structuredContent.items[0].exists, true);
    assert.equal(out.structuredContent.items[1].kind, 'browser');
    assert.equal(out.structuredContent.items[1].exists, true);
    assert.equal(out.structuredContent.items[2].exists, false);
  } finally {
    fs.unlinkSync(tmpHtml);
  }
});

test('formatBytes and inferKind handle common cases', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(inferKind('https://example.com'), 'browser');
  assert.equal(inferKind('C:\\Downloads\\app.msi', false), 'installer');
  assert.equal(inferKind('C:\\Output\\clip.mp4', false), 'media');
  assert.equal(inferKind('C:\\Output', true), 'folder');
});
