# Clockify MCP

A local [Model Context Protocol](https://modelcontextprotocol.io) server for [Clockify](https://clockify.me).
Lets Claude (or any MCP-compatible client) read and modify your Clockify time entries.

## Quick start

Prereq: **Node.js 22+** ([nodejs.org](https://nodejs.org) or via `nvm`).

**macOS / Linux:**

```bash
./setup.sh
```

**Windows (PowerShell):**

```powershell
./setup.ps1
```

The script prompts for your Clockify API key + typical work hours (only on first run), saves them to your user config dir (not the repo), installs deps, builds, and smoke-tests. It prints an MCP client config snippet at the end.

## Tools

| Name                            | Purpose                                                                    |
|---------------------------------|----------------------------------------------------------------------------|
| `clockify_list_time_entries`    | List your entries (date range, description filter, paging)                 |
| `clockify_get_time_entry`       | Get one by ID                                                              |
| `clockify_create_time_entry`    | Log a completed entry (`start` + `end` required)                           |
| `clockify_update_time_entry`    | Update an entry (`start` + `end` required)                                 |
| `clockify_delete_time_entry`    | Delete by ID                                                               |
| `clockify_list_projects`        | List projects (id, name, color, clientId, clientName, billable, archived) |
| `clockify_list_tags`            | List tags (id, name, archived)                                             |
| `clockify_get_working_hours`    | Return your configured start/end hours so Claude can fill in default times |

## Where your config lives

Outside the repo, in the OS-standard user config dir:

- macOS / Linux: `$XDG_CONFIG_HOME/clockify-mcp/config.json` (defaults to `~/.config/clockify-mcp/config.json`)
- Windows: `%APPDATA%\clockify-mcp\config.json`

`chmod 600` on Unix so only your user can read it.

Schema:

```json
{
  "apiKey": "your_clockify_api_key_here",
  "workspaceId": "",
  "baseUrl": "https://api.clockify.me/api/v1",
  "workingHours": { "start": 9, "end": 17 }
}
```

| Field                | Required | Description                                                          |
|----------------------|----------|----------------------------------------------------------------------|
| `apiKey`             | Yes      | Clockify → avatar → Preferences → Advanced → API → Generate          |
| `workspaceId`        | No       | Defaults to your active workspace                                    |
| `baseUrl`            | No       | Defaults to `https://api.clockify.me/api/v1`                         |
| `workingHours.start` | No       | Whole number 0–23 (24h time)                                         |
| `workingHours.end`   | No       | Whole number 0–23                                                    |

Env vars override the file:

- `CLOCKIFY_API_KEY`
- `CLOCKIFY_WORKSPACE_ID`
- `CLOCKIFY_BASE_URL`
- `CLOCKIFY_WORK_START` / `CLOCKIFY_WORK_END`
- `CLOCKIFY_CONFIG_PATH` — load from a custom path

## Wire it into an MCP client

After running `setup.sh` it prints exactly this — paste into your client's MCP config:

```json
{
  "mcpServers": {
    "clockify": {
      "command": "node",
      "args": ["/absolute/path/to/clockify-mcp/dist/index.js"]
    }
  }
}
```

Common config locations:

- **Claude Code CLI**: `~/.claude.json` (or per-project `.mcp.json`)
- **Claude Desktop**: `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Cowork**: Settings → Connectors → Add MCP server

Restart the client after editing.

## Development

```bash
npm run dev        # tsx watch mode
npm run build      # esbuild → dist/
npm run typecheck  # tsc --noEmit
npm start          # node dist/index.js
```

## Updating

After `git pull`:

```bash
./setup.sh    # idempotent — skips prompts if config is already set, just rebuilds
```

## Project layout

```
src/
  index.ts       # MCP server entry — tool registration
  clockify.ts    # Clockify REST client
  config.ts      # Config loader (file + env, platform-aware path)
setup.sh / setup.ps1
config.example.json
```
