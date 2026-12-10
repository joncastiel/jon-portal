/**
 * Exportação para hospedagem estática: gera ZIP com estrutura games/{slug}/...
 * O administrador pode extrair no projeto e atualizar games/manifest.json.
 */

import { getGame, getGameFiles, normalizePath } from "./db.js";

function slugify(name) {
  return (
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "jogo"
  );
}

export async function exportGameAsZip(gameId) {
  const { zipSync } = await import("../assets/lib/fflate-browser.js");
  const game = await getGame(gameId);
  if (!game) throw new Error("Jogo não encontrado.");
  const files = await getGameFiles(gameId);
  if (!files.length) throw new Error("Jogo sem arquivos importados.");

  const slug = slugify(game.name);
  const zipEntries = {};
  const prefix = `games/${slug}/`;

  for (const f of files) {
    const buf = new Uint8Array(await f.blob.arrayBuffer());
    zipEntries[prefix + normalizePath(f.path)] = buf;
  }

  if (game.coverBlob) {
    const coverBuf = new Uint8Array(await game.coverBlob.arrayBuffer());
    zipEntries[`games/${slug}/cover.png`] = coverBuf;
  }

  const manifestEntry = {
    id: `static_${slug}`,
    slug,
    name: game.name,
    description: game.description || "",
    category: game.category || "Geral",
    featured: !!game.featured,
    published: true,
    entry: normalizePath(game.entryPath || "index.html"),
    basePath: `games/${slug}/`,
    gallery: [],
  };

  zipEntries[`games/${slug}/jon-portal.meta.json`] = new TextEncoder().encode(JSON.stringify(manifestEntry, null, 2));

  const zipped = zipSync(zipEntries);
  const blob = new Blob([zipped], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `jon-portal-${slug}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportManifestSnippet(games) {
  const staticGames = games.filter((g) => g.source === "static" || g.staticBase);
  const localPublished = games.filter((g) => g.source === "local" && g.published);
  const lines = localPublished.map((g) => ({
    note: "Exporte cada jogo local via ZIP e adicione entrada em manifest.json",
    name: g.name,
    id: g.id,
  }));
  const text = JSON.stringify(
    {
      _readme: "Copie jogos exportados para a pasta games/ e merge as entradas abaixo em games/manifest.json",
      staticGames,
      localGamesNeedExport: lines,
    },
    null,
    2
  );
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "jon-portal-manifest-hint.json";
  a.click();
  URL.revokeObjectURL(url);
}