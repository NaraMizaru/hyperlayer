import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

export interface BlockMeta {
  name: string;
  description: string;
  tags: string[];
}

export function listBlocks(blocksDir: string, query?: string): BlockMeta[] {
  if (!existsSync(blocksDir)) return [];
  const items: BlockMeta[] = [];

  for (const entry of readdirSync(blocksDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const metaPath = join(blocksDir, entry.name, "block.json");
    if (!existsSync(metaPath)) continue;
    try {
      const parsed = JSON.parse(readFileSync(metaPath, "utf8")) as Partial<BlockMeta>;
      items.push({
        name: parsed.name ?? entry.name,
        description: parsed.description ?? "",
        tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      });
    } catch {
      // Skip malformed block metadata.
    }
  }

  items.sort((a, b) => a.name.localeCompare(b.name));
  if (!query || !query.trim()) return items;

  const q = query.trim().toLowerCase();
  return items.filter(
    (b) =>
      b.name.toLowerCase().includes(q) ||
      b.description.toLowerCase().includes(q) ||
      b.tags.some((t) => t.toLowerCase().includes(q))
  );
}

export function addBlockToProject(options: {
  blockName: string;
  blocksDir: string;
  projectDir: string;
}): { name: string; htmlPath: string; cssPath: string; linkTag: string; snippet: string } {
  const srcDir = join(resolve(options.blocksDir), options.blockName);
  if (!existsSync(join(srcDir, "block.json"))) {
    throw new Error(`Block "${options.blockName}" not found in ${options.blocksDir}`);
  }

  const destDir = join(resolve(options.projectDir), "blocks", options.blockName);
  mkdirSync(destDir, { recursive: true });
  cpSync(srcDir, destDir, { recursive: true, force: true });

  const htmlPath = join(destDir, "block.html");
  const cssPath = join(destDir, "block.css");
  const snippet = existsSync(htmlPath) ? readFileSync(htmlPath, "utf8") : "";
  const linkTag = `<link rel="stylesheet" href="./blocks/${options.blockName}/block.css" />`;

  return {
    name: options.blockName,
    htmlPath,
    cssPath,
    linkTag,
    snippet,
  };
}
