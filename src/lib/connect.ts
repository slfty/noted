export interface AiApp {
  id: string;
  name: string;
  /** What to do with the text below it. */
  how: string;
  text: (program: string) => string;
}

const json =
  (key: string, more: object = {}) =>
  (program: string) =>
    JSON.stringify({ [key]: { noted: { ...more, command: program, args: ['mcp'] } } }, null, 2);

const terminal = 'Run this once in a terminal, then restart the app.';

export const aiApps: AiApp[] = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    how: terminal,
    text: (program) => `claude mcp add --scope user noted "--" "${program}" mcp`,
  },
  {
    id: 'claude',
    name: 'Claude app',
    how: 'Open Settings, Developer, Edit Config. Add this to the file and restart Claude.',
    text: json('mcpServers'),
  },
  {
    id: 'codex',
    name: 'ChatGPT app and Codex',
    how: 'They share one setup. Run this once in a terminal, then restart the app.',
    text: (program) => `codex mcp add noted "--" "${program}" mcp`,
  },
  {
    id: 'cursor',
    name: 'Cursor',
    how: 'Add this to the file .cursor\\mcp.json in your user folder.',
    text: json('mcpServers', { type: 'stdio' }),
  },
  {
    id: 'vscode',
    name: 'VS Code',
    how: 'Run “MCP: Open User Configuration” from the command palette and add this.',
    text: json('servers', { type: 'stdio' }),
  },
  {
    id: 'gemini',
    name: 'Gemini CLI',
    how: terminal,
    text: (program) => `gemini mcp add --scope user noted "${program}" mcp`,
  },
  {
    id: 'other',
    name: 'Another app',
    how: 'Most apps with MCP support take this in their settings. It is a local (stdio) server.',
    text: json('mcpServers'),
  },
];
