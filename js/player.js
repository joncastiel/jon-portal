import { normalizePath } from "./db.js";

const blobUrlCache = new Map();

export function revokeBlobUrls() {
  blobUrlCache.forEach((url) => URL.revokeObjectURL(url));
  blobUrlCache.clear();
}

function getBlobUrl(path, blob) {
  const key = path;
  if (blobUrlCache.has(key)) return blobUrlCache.get(key);
  const url = URL.createObjectURL(blob);
  blobUrlCache.set(key, url);
  return url;
}

/**
 * Monta mapa caminho → blob URL para arquivos do jogo.
 */
export function buildFileUrlMap(fileRecords) {
  const map = new Map();
  for (const { path, blob } of fileRecords) {
    map.set(normalizePath(path), getBlobUrl(path, blob));
  }
  return map;
}

function resolveRelative(basePath, ref) {
  if (!ref || ref.startsWith("data:") || ref.startsWith("blob:") || ref.startsWith("http://") || ref.startsWith("https://") || ref.startsWith("//") || ref.startsWith("#") || ref.startsWith("mailto:")) {
    return null;
  }
  const baseDir = basePath.includes("/") ? basePath.slice(0, basePath.lastIndexOf("/") + 1) : "";
  const combined = normalizePath(baseDir + ref.split("?")[0].split("#")[0]);
  const parts = combined.split("/").filter(Boolean);
  const out = [];
  for (const p of parts) {
    if (p === "..") out.pop();
    else if (p !== ".") out.push(p);
  }
  return out.join("/");
}

function rewriteHtml(html, basePath, urlMap) {
  const replaceAttr = (tag, attr) => {
    const re = new RegExp(`(<${tag}[^>]*\\s${attr}=["'])([^"']+)(["'])`, "gi");
    return html.replace(re, (m, pre, url, post) => {
      const resolved = resolveRelative(basePath, url);
      if (resolved && urlMap.has(resolved)) return `${pre}${urlMap.get(resolved)}${post}`;
      return m;
    });
  };
  let out = html;
  out = replaceAttr("script", "src");
  out = replaceAttr("link", "href");
  out = replaceAttr("img", "src");
  out = replaceAttr("audio", "src");
  out = replaceAttr("video", "src");
  out = replaceAttr("source", "src");
  return out;
}

export async function loadGameInIframe(iframe, fileRecords, entryPath) {
  const entry = normalizePath(entryPath || findEntry(fileRecords));
  const urlMap = buildFileUrlMap(fileRecords);
  const file = fileRecords.find((f) => normalizePath(f.path) === entry);
  if (!file) {
    iframe.srcdoc = "<p style='color:#fff;font-family:sans-serif;padding:1rem'>Arquivo principal não encontrado.</p>";
    return entry;
  }
  const text = await file.blob.text();
  const rewritten = rewriteHtml(text, entry, urlMap);
  iframe.removeAttribute("src");
  iframe.srcdoc = rewritten;
  return entry;
}

export function findEntry(fileRecords) {
  const paths = fileRecords.map((f) => normalizePath(f.path));
  const index = paths.find((p) => /(^|\/)index\.html?$/i.test(p));
  if (index) return index;
  const html = paths.find((p) => p.endsWith(".html"));
  return html || paths[0];
}

export function playStaticGame(iframe, baseUrl) {
  iframe.removeAttribute("srcdoc");
  iframe.src = baseUrl;
}