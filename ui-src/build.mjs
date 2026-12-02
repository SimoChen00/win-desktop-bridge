import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const outHtmlPath = path.join(repoRoot, 'ui', 'cards.html');

const result = await esbuild.build({
  entryPoints: [path.join(__dirname, 'app.mjs')],
  bundle: true,
  minify: true,
  format: 'esm',
  write: false,
  target: ['es2022'],
});

const jsBundle = result.outputFiles[0].text.replace(/<\/script>/gi, '<\\/script>');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Windows Desktop Bridge</title>
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: transparent;
    color: var(--color-text-primary, #1f2937);
    font-family: var(--font-sans, "Segoe UI", system-ui, -apple-system, sans-serif);
    font-size: 13px;
    line-height: 1.45;
  }
  .card {
    background: var(--color-background-secondary, #f8fafc);
    border: 1px solid var(--color-border-primary, #e2e8f0);
    border-radius: 10px;
    overflow: hidden;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--color-border-secondary, var(--color-border-primary, #e2e8f0));
    background: var(--color-background-tertiary, rgba(127,127,127,0.05));
  }
  .title {
    font-weight: 600;
    font-size: 13px;
    color: var(--color-text-primary, #111827);
  }
  .pill {
    font-size: 11px;
    color: var(--color-text-secondary, #64748b);
    background: var(--color-background-primary, #ffffff);
    border: 1px solid var(--color-border-primary, #e2e8f0);
    border-radius: 999px;
    padding: 2px 8px;
    white-space: nowrap;
  }
  .list { display: flex; flex-direction: column; }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--color-border-secondary, var(--color-border-primary, #e2e8f0));
    background: var(--color-background-primary, #ffffff);
  }
  .row:last-child { border-bottom: none; }
  .row.missing { opacity: 0.65; }
  .icon {
    flex: 0 0 32px;
    width: 32px;
    height: 32px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--color-background-secondary, #f1f5f9);
    color: var(--color-text-info, #0284c7);
  }
  .icon svg { width: 18px; height: 18px; }
  .icon.kind-media { color: #7c3aed; }
  .icon.kind-installer { color: #059669; }
  .icon.kind-folder { color: #d97706; }
  .meta { flex: 1 1 auto; min-width: 0; }
  .label-line { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .label {
    font-weight: 600;
    color: var(--color-text-primary, #0f172a);
    word-break: break-word;
  }
  .badge {
    font-size: 11px;
    padding: 1px 6px;
    border-radius: 5px;
    background: var(--color-background-secondary, #f1f5f9);
    color: var(--color-text-secondary, #475569);
    border: 1px solid var(--color-border-primary, #e2e8f0);
  }
  .badge.ok {
    color: var(--color-text-success, #047857);
    border-color: var(--color-border-success, #a7f3d0);
    background: var(--color-background-success, rgba(16, 185, 129, 0.1));
  }
  .badge.warn {
    color: var(--color-text-danger, #b91c1c);
    border-color: var(--color-border-danger, #fecaca);
    background: var(--color-background-danger, rgba(239, 68, 68, 0.1));
  }
  .desc {
    font-size: 12px;
    color: var(--color-text-secondary, #475569);
    margin-top: 2px;
  }
  .path {
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: 11px;
    color: var(--color-text-tertiary, #64748b);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: 2px;
  }
  .actions {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    justify-content: flex-end;
  }
  .btn {
    appearance: none;
    border: 1px solid var(--color-border-primary, #cbd5e1);
    background: var(--color-background-secondary, #f8fafc);
    color: var(--color-text-primary, #0f172a);
    border-radius: 7px;
    padding: 5px 10px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
    transition: opacity 0.12s ease, background 0.12s ease;
  }
  .btn:hover:not(:disabled) { opacity: 0.88; }
  .btn:disabled { opacity: 0.5; cursor: default; }
  .btn.primary {
    background: var(--color-text-info, #0284c7);
    border-color: transparent;
    color: #ffffff;
  }
  .btn.done {
    background: var(--color-text-success, #059669);
    border-color: transparent;
    color: #ffffff;
  }
  .empty {
    padding: 16px;
    text-align: center;
    color: var(--color-text-secondary, #64748b);
  }
  .toast {
    padding: 8px 14px;
    font-size: 12px;
    border-top: 1px solid var(--color-border-primary, #e2e8f0);
    color: var(--color-text-primary, #1f2937);
    background: var(--color-background-secondary, #f8fafc);
  }
  .toast.error {
    color: var(--color-text-danger, #b91c1c);
    background: var(--color-background-danger, rgba(239, 68, 68, 0.08));
  }
  @media (max-width: 520px) {
    .row { flex-wrap: wrap; }
    .actions { width: 100%; justify-content: flex-start; padding-left: 44px; }
  }
</style>
</head>
<body>
<div id="app"></div>
<script type="module">${jsBundle}</script>
</body>
</html>
`;

fs.mkdirSync(path.dirname(outHtmlPath), { recursive: true });
fs.writeFileSync(outHtmlPath, html, 'utf-8');
console.log(`Built ${outHtmlPath} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
