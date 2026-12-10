import { getAllGames, getGame, getGameFiles } from "./db.js";

const DEFAULT_COVER = "assets/default-cover.svg";

let staticManifest = [];

export async function loadStaticManifest() {
  try {
    const res = await fetch("games/manifest.json", { cache: "no-cache" });
    if (!res.ok) {
      staticManifest = [];
      return;
    }
    const data = await res.json();
    staticManifest = (data.games || []).filter((g) => g.published !== false);
  } catch {
    staticManifest = [];
  }
}

function staticToView(game) {
  const base = game.basePath || `games/${game.slug}/`;
  const cover = game.cover ? base + game.cover : base + "cover.svg";
  return {
    id: game.id || `static_${game.slug}`,
    name: game.name,
    description: game.description || "",
    category: game.category || "Geral",
    featured: !!game.featured,
    published: true,
    createdAt: game.createdAt || "2020-01-01T00:00:00.000Z",
    source: "static",
    staticBase: base.replace(/\/?$/, "/"),
    entryPath: game.entry || "index.html",
    coverUrl: cover,
    galleryUrls: (game.gallery || []).map((img) => base + img),
  };
}

async function localToView(game) {
  let coverUrl = DEFAULT_COVER;
  if (game.coverBlob) {
    coverUrl = URL.createObjectURL(game.coverBlob);
  }
  return {
    ...game,
    source: "local",
    published: !!game.published,
    coverUrl,
    galleryUrls: [],
  };
}

export async function getPublishedGames() {
  const local = await getAllGames();
  const localPublished = await Promise.all(
    local.filter((g) => g.published).map((g) => localToView(g))
  );
  const staticPublished = staticManifest.map(staticToView);
  const byId = new Map();
  for (const g of staticPublished) byId.set(g.id, g);
  for (const g of localPublished) byId.set(g.id, g);
  return [...byId.values()];
}

export async function getAllGamesForAdmin() {
  const local = await getAllGames();
  const localViews = await Promise.all(local.map((g) => localToView(g)));
  return localViews.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function getGameById(id) {
  const staticG = staticManifest.find((g) => (g.id || `static_${g.slug}`) === id);
  if (staticG) return staticToView(staticG);
  const local = await getGame(id);
  if (local) return localToView(local);
  return null;
}

export function searchGames(games, query) {
  const q = query.trim().toLowerCase();
  if (!q) return games;
  return games.filter((g) => g.name.toLowerCase().includes(q));
}

export function sortGames(games, sortKey) {
  const list = [...games];
  switch (sortKey) {
    case "name":
      return list.sort((a, b) => a.name.localeCompare(b.name));
    case "category":
      return list.sort((a, b) => (a.category || "").localeCompare(b.category || ""));
    case "recent":
    default:
      return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }
}

export async function getLocalGameFilesForPlay(id) {
  return getGameFiles(id);
}

export { DEFAULT_COVER };