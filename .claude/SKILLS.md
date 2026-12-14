# Installed skills

Project-level skills live in `.claude/skills/` and are picked up automatically by
Claude Code (no restart needed). Invoke directly with `/<skill-name>` or let Claude
trigger them by their description.

## Standalone — work out of the box
| Skill | From | What it does |
|-------|------|--------------|
| `hallmark` | Nutlope/hallmark | Make new pages look designed, not generated. (Optional: Together AI key for hero-image generation.) |
| `unslop` | heydamir/unslop | Redesign existing AI-looking UI into something with character. |
| `hairline-create` | lucasmarkes/hairline | Generate an isometric line figure that reacts to the pointer (self-contained HTML). |
| `hairline-adopt` | lucasmarkes/hairline | Turn an existing SVG into a Hairline figure. |

## Need external setup to be fully functional
| Skill(s) | From | Requirement |
|----------|------|-------------|
| `21st-*` (9 skills) | 21st-dev/magic-mcp | The **21st MCP server** (configured in `.mcp.json`). First use opens a 21st.dev sign-in (OAuth). AI generation needs an API key from https://21st.dev/mcp (env `TWENTY_FIRST_API_KEY` or `x-api-key` header). `search` / `get_component` / `review` work after sign-in; no key needed for those. |
| `astryx` | meta/astryx | The **`astryx` CLI** + `@astryxdesign/core` (React 19). Install per https://astryx.atmeta.com. Without it, the skill is informational only. |

## MCP server
`.mcp.json` registers the `21st` HTTP MCP server (`https://21st.dev/api/mcp`).
No secret is stored in the repo — sign-in happens on first use.

> These are third-party skills; their `scripts/` run when the skill is used.
