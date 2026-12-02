---
name: win-desktop-bridge
description: Present inline clickable MCP App cards for generated HTML pages, localhost previews, local deliverables, folders, and SHA-256 verified Windows installers so nothing auto-pops until the user clicks. Use whenever delivering browser-viewable outputs or installing Windows desktop software.
---

# Windows Desktop Bridge

Use the `win-desktop-bridge` MCP server to hand off Windows desktop actions cleanly without disruptive popups:

1. **Default: render an inline clickable card (`present_desktop_cards`)**
   - Group related local HTML pages, `http://127.0.0.1:...` previews, media/document deliverables, or key folders into one `present_desktop_cards` call.
   - Each card item renders localized buttons (`Open in Browser`, `Open App`, `Reveal`, `Open Folder`) that call back into the local host MCP server only when the user clicks.
   - Call `open_in_browser`, `reveal_in_explorer`, or `open_with_default_app` directly **only** when the user explicitly asks to open right away.
2. **Download & verify Windows installers (no UAC hang)**
   - Never run `winget install` for GUI/UAC software in a background terminal.
   - Look up the official URL and SHA-256 via `winget show --id <ID> --exact`, then call `download_installer` (`stall_timeout_sec: 30`, default `reveal: false`). It verifies SHA-256 and renders a clickable card so the user opens Explorer and double-clicks the verified installer when ready.
3. **Optional custom app associations**
   - For file extensions without a Windows default association (for example `.dawproject` or specialized project files), users can place a `custom-apps.json` mapping extensions to executable paths inside the plugin's `config/` or data directory (see `config/custom-apps.example.json`).
