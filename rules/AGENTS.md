# Windows Desktop Bridge Rules

1. **Default to inline clickable cards (never auto-pop windows unprompted)**
   - Whenever you generate a user-facing local HTML page (reports, previews, interactive viewers), start a localhost preview URL (`http://127.0.0.1:...`), produce primary media/document/project deliverables, or reference key folders, **call `present_desktop_cards`** from `win-desktop-bridge` to group them into one clickable card in chat. Nothing opens until the user clicks a button.
   - Call `open_in_browser`, `reveal_in_explorer`, or `open_with_default_app` directly **only** when the user explicitly asks to open immediately.
   - Prefer native inline visualizations or artifacts for lightweight charts and comparisons rather than writing unnecessary HTML files.

2. **Avoid Windows UAC installer hangs**
   - **Never** run UAC-elevating `winget install` commands or launch `.exe`/`.msi` installers directly from a background terminal (they hang or fail with `The request is not supported`).
   - Instead, call `download_installer` with `winget_id` (preferred — uses `winget download`, respects Windows system proxy, verifies official hash without UAC) or with official HTTPS `url` + `expected_sha256`. It renders an inline clickable card with a secure app-only **Install** button (invisible to the model; only user clicks trigger the Windows UAC installer).

3. **Monitor long tasks by progress deltas, never blind-wait**
   - Probe networked CLIs with a fast (<10s) lightweight check before batch operations; report proxy/network blocks early.
   - Judge active downloads, uploads, and builds by byte/log growth rather than process existence; abort and switch strategy if stalled for >30s.
   - On Windows, prefer Python `os.scandir` over slow PowerShell `Get-ChildItem -Recurse` when scanning large directory trees.
