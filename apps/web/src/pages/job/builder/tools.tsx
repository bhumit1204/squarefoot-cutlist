export type Tool = 'shelf' | 'partition' | 'drawers' | 'rod' | 'hinged' | 'sliding' | 'open';

export const TOOLS: { tool: Tool; name: string }[] = [
  { tool: 'shelf', name: 'Shelf' },
  { tool: 'partition', name: 'Partition' },
  { tool: 'drawers', name: 'Drawers' },
  { tool: 'rod', name: 'Hanging rod' },
  { tool: 'hinged', name: 'Hinged door' },
  { tool: 'sliding', name: 'Sliding doors' },
  { tool: 'open', name: 'Open section' },
];

const PATHS: Record<Tool, string> = {
  shelf: 'M4 3h16v18H4zM4 12h16',
  partition: 'M4 3h16v18H4zM12 3v18',
  drawers: 'M4 3h16v18H4zM4 9h16M4 15h16M10 6h4M10 12h4M10 18h4',
  rod: 'M4 3h16v18H4zM4 8h16M9 8l-2 4h4zM15 8l-2 4h4z',
  hinged: 'M4 3h16v18H4zM17 10v4M4 3l9 9-9 9',
  sliding: 'M4 3h16v18H4zM12 3v18M7 12h3M14 12h3',
  open: 'M4 3h16v18H4z',
};

export function ToolIcon({ tool }: { tool: Tool }) {
  return <svg className="tool-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[tool]} /></svg>;
}
