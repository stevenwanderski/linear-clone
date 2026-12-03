// The product name, in one place so a rename is a one-line change.
export const appName = "Linear Lite";
// The site's own URL (server only): production's domain, or localhost in dev.
export const siteUrl = process.env.BETTER_AUTH_URL!;

// The Claude Code command that connects to the MCP server. Settings fills in a real key right after creating one.
export const mcpCommand = (apiKey = "<your-api-key>", url = siteUrl) =>
  `claude mcp add --transport http linear-lite ${url}/api/mcp --header "Authorization: Bearer ${apiKey}"`;
