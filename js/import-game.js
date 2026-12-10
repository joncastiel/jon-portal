import { normalizePath, putGameFile } from "./db.js";
import { findEntry } from "./player.js";

/**
 * Importa lista de File (webkitRelativePath ou nome simples).
 */
export async function importFilesToStaging(files) {
  const staging = [];
  for (const file of files) {
    const rel = normalizePath(file.webkitRelativePath || file.name);
    if (!rel || rel.endsWith("/")) continue;
    staging.push({ path: rel, blob: file });
  }
  if (staging.length === 0) {
    throw new Error("Nenhum arquivo válido selecionado.");
  }
  const entryPath = findEntry(staging);
  return { files: staging, entryPath };
}

export async function persistStagingFiles(gameId, stagingFiles) {
  for (const { path, blob } of stagingFiles) {
    await putGameFile(gameId, path, blob);
  }
}

export async function importZipFile(file) {
  const { unzipSync } = await import("../assets/lib/fflate-browser.js");
  const buf = new Uint8Array(await file.arrayBuffer());
  const entries = unzipSync(buf);
  const staging = [];
  for (const [path, data] of Object.entries(entries)) {
    const norm = normalizePath(path);
    if (!norm || norm.endsWith("/")) continue;
    staging.push({ path: norm, blob: new Blob([data]) });
  }
  if (staging.length === 0) throw new Error("ZIP vazio ou inválido.");
  const entryPath = findEntry(staging);
  return { files: staging, entryPath };
}

export function guessGameNameFromPath(entryPath, files) {
  if (entryPath && entryPath.includes("/")) {
    return entryPath.split("/")[0];
  }
  const first = files[0]?.path?.split("/")[0];
  return first || "Novo jogo";
}