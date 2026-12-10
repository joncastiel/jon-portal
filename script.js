import {
  deleteGame,
  generateId,
  getGame,
  putGame,
} from "./js/db.js";
import {
  checkAdminPassword,
  getLibrarySort,
  isAdminLoggedIn,
  setAdminLoggedIn,
  setLibrarySort,
} from "./js/storage-prefs.js";
import {
  DEFAULT_COVER,
  getAllGamesForAdmin,
  getGameById,
  getLocalGameFilesForPlay,
  getPublishedGames,
  loadStaticManifest,
  searchGames,
  sortGames,
} from "./js/catalog.js";
import {
  guessGameNameFromPath,
  importFilesToStaging,
  importZipFile,
  persistStagingFiles,
} from "./js/import-game.js";
import { exportGameAsZip, exportManifestSnippet } from "./js/export-game.js";
import { loadGameInIframe, playStaticGame, revokeBlobUrls } from "./js/player.js";

const main = document.getElementById("main-content");
const navLinks = document.querySelectorAll("[data-nav]");
const playerOverlay = document.getElementById("player-overlay");
const playerIframe = document.getElementById("player-iframe");
const playerTitle = document.getElementById("player-title");

let currentRoute = "inicio";
let searchQuery = "";
let editingGameId = null;
let stagingImport = null;
let coverBlobPending = null;
let confirmResolver = null;

const gameFormModal = document.getElementById("game-form-modal");
const confirmModal = document.getElementById("confirm-modal");

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString("pt-BR");
  } catch {
    return "";
  }
}

function setActiveNav(route) {
  navLinks.forEach((el) => {
    el.classList.toggle("active", el.dataset.nav === route);
  });
  const adminEntry = document.getElementById("nav-admin-entry");
  const adminPanel = document.getElementById("nav-admin-panel");
  if (isAdminLoggedIn()) {
    adminEntry?.classList.add("hidden");
    adminPanel?.classList.remove("hidden");
  } else {
    adminEntry?.classList.remove("hidden");
    adminPanel?.classList.add("hidden");
  }
}

function navigate(route, params = {}) {
  currentRoute = route;
  if (params.q !== undefined) searchQuery = params.q;
  const hash = params.id ? `${route}/${params.id}` : route;
  if (location.hash.replace("#", "") !== hash) {
    location.hash = hash;
  }
  render();
  closeSidebarMobile();
}

function parseHash() {
  const raw = location.hash.replace("#", "") || "inicio";
  const parts = raw.split("/");
  const route = parts[0];
  const id = parts[1];
  currentRoute = route;
  return { route, id };
}

function gameCardHtml(g) {
  const badge =
    g.featured ? '<span class="badge badge--featured">Destaque</span> ' : "";
  const srcBadge =
    g.source === "local"
      ? '<span class="badge badge--local">Local</span>'
      : '<span class="badge badge--static">Site</span>';
  return `
    <a href="#jogo/${g.id}" class="game-card" data-game-id="${escapeHtml(g.id)}">
      <img class="game-card__cover" src="${escapeHtml(g.coverUrl)}" alt="" loading="lazy" width="460" height="215" />
      <div class="game-card__body">
        <h3 class="game-card__title">${escapeHtml(g.name)}</h3>
        <p class="game-card__meta">${badge}${srcBadge} · ${escapeHtml(g.category || "Geral")}</p>
      </div>
    </a>`;
}

async function render() {
  setActiveNav(currentRoute);
  const { route, id } = parseHash();
  currentRoute = route;

  if (route === "admin" && !isAdminLoggedIn()) {
    navigate("admin-login");
    return;
  }

  switch (route) {
    case "inicio":
      await renderHome();
      break;
    case "biblioteca":
    case "explorar":
      await renderLibrary(route === "explorar");
      break;
    case "sobre":
      renderAbout();
      break;
    case "jogo":
      await renderGameDetail(id);
      break;
    case "admin-login":
      renderAdminLogin();
      break;
    case "admin":
      await renderAdminPanel();
      break;
  }
}

async function renderHome() {
  const all = await getPublishedGames();
  const featured = all.filter((g) => g.featured).slice(0, 6);
  const recent = sortGames(all, "recent").slice(0, 8);
  const featHtml = featured.length ? featured.map(gameCardHtml).join("") : `<p class="empty-state">Nenhum destaque ainda. Marque jogos como destaque no painel admin.</p>`;
  const recentHtml = recent.length ? recent.map(gameCardHtml).join("") : `<p class="empty-state">Nenhum jogo publicado. Importe no painel admin ou adicione entradas em games/manifest.json.</p>`;

  main.innerHTML = `
    <section class="hero-banner">
      <h2>Bem-vindo ao JON PORTAL</h2>
      <p>Sua biblioteca de jogos no navegador — sem login para jogar.</p>
    </section>
    <section class="section">
      <h2 class="section__title">Jogos em destaque</h2>
      <div class="cards-grid">${featHtml}</div>
    </section>
    <section class="section">
      <h2 class="section__title">Adicionados recentemente</h2>
      <div class="cards-grid">${recentHtml}</div>
    </section>
    <section class="section">
      <h2 class="section__title">Novidades</h2>
      <div class="news-list">
        <article class="news-item">
          <strong>Biblioteca local + site estático</strong>
          <p>Jogos na pasta <code>games/</code> são visíveis para todos após o deploy. Importações no admin ficam no IndexedDB deste navegador até você exportar.</p>
        </article>
        <article class="news-item">
          <strong>Importar pastas</strong>
          <p>Use &quot;Selecionar pasta do jogo&quot; no painel para enviar HTML, CSS, JS e mídia preservando subpastas.</p>
        </article>
      </div>
    </section>`;
}

async function renderLibrary(isExplore) {
  let games = await getPublishedGames();
  if (searchQuery.trim()) {
    games = searchGames(games, searchQuery);
  }
  const sort = getLibrarySort();
  games = sortGames(games, sort);

  const emptyMsg = searchQuery.trim()
    ? "Nenhum jogo encontrado."
    : "Nenhum jogo publicado na biblioteca.";

  const grid =
    games.length > 0
      ? `<div class="cards-grid">${games.map(gameCardHtml).join("")}</div>`
      : `<p class="empty-state">${emptyMsg}</p>`;

  const cats = [...new Set(games.map((g) => g.category || "Geral"))].sort();

  main.innerHTML = `
    <header class="page-head">
      <h1>${isExplore ? "Explorar" : "Biblioteca"}</h1>
      <p>${isExplore ? "Navegue por categorias e descubra jogos." : "Todos os seus jogos publicados."}</p>
    </header>
  <div class="toolbar">
      <label>
        <span class="sr-only">Ordenar</span>
        <select id="sort-select">
          <option value="recent" ${sort === "recent" ? "selected" : ""}>Mais recentes</option>
          <option value="name" ${sort === "name" ? "selected" : ""}>Nome (A–Z)</option>
          <option value="category" ${sort === "category" ? "selected" : ""}>Categoria</option>
        </select>
      </label>
    </div>
    ${
      isExplore && cats.length
        ? `<section class="section"><h2 class="section__title">Categorias</h2><p>${cats.map((c) => `<span class="badge badge--featured">${escapeHtml(c)}</span> `).join("")}</p></section>`
        : ""
    }
    <section class="section">
      ${searchQuery ? `<p class="page-head"><small>Resultados para: <strong>${escapeHtml(searchQuery)}</strong></small></p>` : ""}
      ${grid}
    </section>`;

  document.getElementById("sort-select")?.addEventListener("change", (e) => {
    setLibrarySort(e.target.value);
    renderLibrary(isExplore);
  });
}

function renderAbout() {
  main.innerHTML = `
    <header class="page-head">
      <h1>Sobre</h1>
      <p>JON PORTAL — frontend puro, hospedagem estática.</p>
    </header>
    <article class="about-prose">
      <h2>O que é</h2>
      <p>Portal inspirado na Steam para exibir e jogar jogos HTML5 no navegador, criados pelo administrador.</p>
      <h2>Armazenamento local (limitações)</h2>
      <ul>
        <li><strong>IndexedDB</strong> guarda os arquivos dos jogos importados neste navegador.</li>
        <li><strong>localStorage / sessionStorage</strong> guardam preferências e sessão admin (não segura).</li>
        <li>Dados podem ser apagados pelo usuário, pelo modo privado ou por falta de espaço.</li>
        <li><strong>Não há sincronização</strong> entre dispositivos ou visitantes.</li>
      </ul>
      <h2>Publicação pública</h2>
      <p>Para que outros na internet joguem um título, coloque os arquivos em <code>games/</code> e registre em <code>games/manifest.json</code>, ou exporte ZIP pelo admin e faça deploy do site completo.</p>
      <h2>Execução dos jogos</h2>
      <p>Jogos importados rodam em iframe com <code>sandbox</code> (scripts e formulários permitidos). Jogos com carregamento dinâmico complexo podem exigir ajustes de caminhos relativos.</p>
    </article>`;
}

async function renderGameDetail(id) {
  if (!id) {
    main.innerHTML = `<p class="empty-state">Jogo não especificado.</p>`;
    return;
  }
  const game = await getGameById(id);
  if (!game || !game.published) {
    main.innerHTML = `<p class="empty-state">Jogo não encontrado ou não publicado.</p>`;
    return;
  }

  const gallery =
    game.galleryUrls?.length > 0
      ? `<section><h2 class="section__title">Galeria</h2><div class="gallery">${game.galleryUrls.map((u) => `<img src="${escapeHtml(u)}" alt="" loading="lazy" />`).join("")}</div></section>`
      : "";

  main.innerHTML = `
    <div class="detail-hero">
      <img class="detail-cover" src="${escapeHtml(game.coverUrl)}" alt="" width="460" height="215" />
      <div>
        <header class="page-head">
          <h1>${escapeHtml(game.name)}</h1>
          <p>${escapeHtml(game.category || "Geral")} · ${game.source === "local" ? "Biblioteca local" : "Hospedagem estática"}</p>
        </header>
        <p>${escapeHtml(game.description || "Sem descrição.")}</p>
        <div class="detail-actions">
          <button type="button" class="btn btn--accent btn--play" id="btn-play-game">JOGAR</button>
          <a href="#biblioteca" class="btn btn--ghost">Voltar à biblioteca</a>
        </div>
      </div>
    </div>
    ${gallery}`;

  document.getElementById("btn-play-game")?.addEventListener("click", () => playGame(game));
}

function renderAdminLogin() {
  main.innerHTML = `
    <div class="login-card">
      <h1>Conta de administrador</h1>
      <p class="modal__text">Acesso ao painel de jogos neste dispositivo.</p>
      <p class="notice-box">
        A senha é verificada apenas no JavaScript do navegador — não é segurança real. Qualquer pessoa pode inspecionar o código.
      </p>
      <form id="admin-login-form">
        <label class="field">
          <span class="field__label">Senha</span>
          <div class="password-wrap">
            <input type="password" class="field__input" id="admin-password" autocomplete="current-password" required />
            <button type="button" class="btn btn--ghost" id="toggle-admin-password" aria-label="Mostrar senha">👁</button>
          </div>
        </label>
        <p class="field-error hidden" id="admin-login-error">Senha incorreta.</p>
        <button type="submit" class="btn btn--accent btn--large" style="width:100%">ENTRAR</button>
      </form>
    </div>`;

  const pwd = document.getElementById("admin-password");
  const toggle = document.getElementById("toggle-admin-password");
  let visible = false;
  toggle?.addEventListener("click", () => {
    visible = !visible;
    pwd.type = visible ? "text" : "password";
    toggle.setAttribute("aria-label", visible ? "Ocultar senha" : "Mostrar senha");
  });

  document.getElementById("admin-login-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const err = document.getElementById("admin-login-error");
    if (checkAdminPassword(pwd.value)) {
      setAdminLoggedIn(true);
      err.classList.add("hidden");
      navigate("admin");
    } else {
      err.classList.remove("hidden");
    }
  });
}

async function renderAdminPanel() {
  const games = await getAllGamesForAdmin();
  const rows = games.length
    ? games
        .map(
          (g) => `
      <tr>
        <td><img src="${escapeHtml(g.coverUrl)}" alt="" width="80" height="38" style="border-radius:4px;object-fit:cover" /></td>
        <td>${escapeHtml(g.name)}</td>
        <td>${escapeHtml(g.category || "—")}</td>
        <td>${g.published ? '<span class="badge badge--static">Publicado</span>' : '<span class="badge badge--local">Rascunho</span>'}</td>
        <td class="admin-actions">
          <button type="button" class="btn btn--ghost" data-admin-edit="${escapeHtml(g.id)}">Editar</button>
          <button type="button" class="btn btn--ghost" data-admin-preview="${escapeHtml(g.id)}">Visualizar</button>
          ${g.published ? `<button type="button" class="btn btn--ghost" data-admin-unpub="${escapeHtml(g.id)}">Despublicar</button>` : `<button type="button" class="btn btn--ghost" data-admin-pub="${escapeHtml(g.id)}">Publicar</button>`}
          <button type="button" class="btn btn--ghost" data-admin-export="${escapeHtml(g.id)}">Exportar ZIP</button>
          <button type="button" class="btn btn--danger" data-admin-del="${escapeHtml(g.id)}">Excluir</button>
        </td>
      </tr>`
        )
        .join("")
    : `<tr><td colspan="5">Nenhum jogo local. Use &quot;+ Adicionar jogo&quot;.</td></tr>`;

  main.innerHTML = `
    <div class="admin-header">
      <header class="page-head">
        <h1>Painel administrativo</h1>
        <p>Gerencie jogos armazenados no IndexedDB deste navegador.</p>
      </header>
      <div style="display:flex;flex-wrap:wrap;gap:0.5rem">
        <button type="button" class="btn btn--accent btn--large" id="btn-add-game">+ ADICIONAR JOGO</button>
        <button type="button" class="btn btn--ghost" id="btn-export-hint">Exportar dicas manifest</button>
        <button type="button" class="btn btn--ghost" id="btn-admin-logout">Sair</button>
      </div>
    </div>
    <p class="notice-box">Publicar aqui torna o jogo visível <strong>neste navegador</strong>. Para visitantes na internet, exporte e publique na pasta <code>games/</code>.</p>
    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead><tr><th>Capa</th><th>Nome</th><th>Categoria</th><th>Status</th><th>Ações</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;

  document.getElementById("btn-add-game")?.addEventListener("click", () => openGameForm(null));
  document.getElementById("btn-export-hint")?.addEventListener("click", async () => {
    const published = await getPublishedGames();
    await exportManifestSnippet(published);
  });
  document.getElementById("btn-admin-logout")?.addEventListener("click", () => {
    setAdminLoggedIn(false);
    navigate("inicio");
  });

  main.querySelectorAll("[data-admin-edit]").forEach((btn) =>
    btn.addEventListener("click", () => openGameForm(btn.dataset.adminEdit))
  );
  main.querySelectorAll("[data-admin-pub]").forEach((btn) =>
    btn.addEventListener("click", () => togglePublish(btn.dataset.adminPub, true))
  );
  main.querySelectorAll("[data-admin-unpub]").forEach((btn) =>
    btn.addEventListener("click", () => togglePublish(btn.dataset.adminUnpub, false))
  );
  main.querySelectorAll("[data-admin-del]").forEach((btn) =>
    btn.addEventListener("click", () => confirmDeleteGame(btn.dataset.adminDel))
  );
  main.querySelectorAll("[data-admin-preview]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const g = await getGameById(btn.dataset.adminPreview);
      if (g) playGame(g, true);
    })
  );
  main.querySelectorAll("[data-admin-export]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      try {
        await exportGameAsZip(btn.dataset.adminExport);
      } catch (e) {
        alert(e.message);
      }
    })
  );
}

async function togglePublish(id, published) {
  const game = await getGame(id);
  if (!game) return;
  game.published = published;
  await putGame(game);
  await renderAdminPanel();
}

async function confirmDeleteGame(id) {
  const game = await getGame(id);
  const ok = await openConfirm(`Excluir "${game?.name || "jogo"}"?`, "Esta ação remove arquivos do IndexedDB neste navegador.");
  if (!ok) return;
  await deleteGame(id);
  await renderAdminPanel();
}

function openConfirm(title, text) {
  document.getElementById("confirm-modal-title").textContent = title;
  document.getElementById("confirm-modal-text").textContent = text;
  return new Promise((resolve) => {
    confirmResolver = resolve;
    confirmModal.showModal();
  });
}

async function playGame(game, allowUnpublished = false) {
  if (!game.published && !allowUnpublished) return;

  playerTitle.textContent = game.name;
  playerOverlay.classList.remove("hidden");
  revokeBlobUrls();

  if (game.source === "static") {
    const url = game.staticBase + (game.entryPath || "index.html");
    playStaticGame(playerIframe, url);
    return;
  }

  const files = await getLocalGameFilesForPlay(game.id);
  if (!files.length) {
    playerIframe.srcdoc = "<p style='color:#fff;padding:1rem'>Arquivos do jogo não encontrados no IndexedDB.</p>";
    return;
  }
  await loadGameInIframe(playerIframe, files, game.entryPath);
}

async function openGameForm(gameId) {
  editingGameId = gameId;
  stagingImport = null;
  coverBlobPending = null;

  const form = document.getElementById("game-form");
  const title = document.getElementById("game-form-title");
  const status = document.getElementById("import-status");
  const coverPreview = document.getElementById("game-cover-preview");
  const previewIframe = document.getElementById("game-preview-iframe");

  status.textContent = gameId
    ? "Edite os dados ou importe uma nova pasta para substituir os arquivos."
    : "Selecione a pasta do jogo para começar.";

  if (gameId) {
    const game = await getGame(gameId);
    title.textContent = "Editar jogo";
    form.name.value = game?.name || "";
    form.description.value = game?.description || "";
    document.getElementById("game-category").value = game?.category || "";
    document.getElementById("game-featured").checked = !!game?.featured;
    if (game?.coverBlob) {
      coverPreview.src = URL.createObjectURL(game.coverBlob);
      coverPreview.classList.remove("hidden");
    } else {
      coverPreview.classList.add("hidden");
    }
    if (game?.entryPath) {
      const files = await getLocalGameFilesForPlay(gameId);
      if (files.length) await loadGameInIframe(previewIframe, files, game.entryPath);
    }
  } else {
    title.textContent = "Adicionar jogo";
    form.reset();
    coverPreview.classList.add("hidden");
    previewIframe.srcdoc = "";
  }

  gameFormModal.showModal();
}

async function saveGameFromForm(publishAfter) {
  const name = document.getElementById("game-name").value.trim();
  if (!name) {
    alert("Informe o nome do jogo.");
    return;
  }

  const description = document.getElementById("game-description").value.trim();
  const category = document.getElementById("game-category").value.trim() || "Geral";
  const featured = document.getElementById("game-featured").checked;

  let id = editingGameId || generateId();
  let existing = await getGame(id);
  const createdAt = existing?.createdAt || new Date().toISOString();
  const entryPath = stagingImport?.entryPath || existing?.entryPath || "index.html";

  if (stagingImport && !stagingImport.files?.length && !existing) {
    alert("Importe a pasta do jogo antes de salvar.");
    return;
  }

  const game = {
    id,
    name,
    description,
    category,
    featured,
    published: publishAfter ? true : !!existing?.published,
    createdAt,
    entryPath,
    coverBlob: coverBlobPending || existing?.coverBlob || null,
  };

  await putGame(game);
  if (stagingImport?.files?.length) {
    await persistStagingFiles(id, stagingImport.files);
  }

  gameFormModal.close();
  editingGameId = null;
  stagingImport = null;
  coverBlobPending = null;
  await renderAdminPanel();
}

function setupGameFormModal() {
  document.getElementById("btn-select-folder")?.addEventListener("click", () => {
    document.getElementById("folder-input").click();
  });
  document.getElementById("btn-select-files")?.addEventListener("click", () => {
    document.getElementById("files-input").click();
  });
  document.getElementById("btn-select-zip")?.addEventListener("click", () => {
    document.getElementById("zip-input").click();
  });

  document.getElementById("folder-input")?.addEventListener("change", onImportInput);
  document.getElementById("files-input")?.addEventListener("change", onImportInput);
  document.getElementById("zip-input")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      stagingImport = await importZipFile(file);
      await afterStagingImport();
    } catch (err) {
      alert(err.message);
    }
  });

  document.getElementById("game-cover-input")?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    coverBlobPending = file;
    const img = document.getElementById("game-cover-preview");
    img.src = URL.createObjectURL(file);
    img.classList.remove("hidden");
  });

  document.getElementById("game-form-close")?.addEventListener("click", () => gameFormModal.close());
  document.getElementById("game-form-preview")?.addEventListener("click", async () => {
    if (!stagingImport?.files?.length && editingGameId) {
      const g = await getGame(editingGameId);
      if (g) playGame({ ...g, source: "local", published: true }, true);
      return;
    }
    if (stagingImport?.files?.length) {
      const fake = {
        source: "local",
        published: true,
        name: document.getElementById("game-name").value || "Prévia",
        id: "preview",
        entryPath: stagingImport.entryPath,
      };
      playerOverlay.classList.remove("hidden");
      revokeBlobUrls();
      await loadGameInIframe(playerIframe, stagingImport.files, stagingImport.entryPath);
      playerTitle.textContent = fake.name;
    }
  });

  document.getElementById("game-form-publish")?.addEventListener("click", () => saveGameFromForm(true));
  document.getElementById("game-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    saveGameFromForm(false);
  });
}

async function onImportInput(e) {
  const list = [...(e.target.files || [])];
  e.target.value = "";
  if (!list.length) return;
  try {
    stagingImport = await importFilesToStaging(list);
    await afterStagingImport();
  } catch (err) {
    alert(err.message);
  }
}

async function afterStagingImport() {
  const status = document.getElementById("import-status");
  status.textContent = `${stagingImport.files.length} arquivo(s). Entrada: ${stagingImport.entryPath}`;
  if (!document.getElementById("game-name").value.trim()) {
    document.getElementById("game-name").value = guessGameNameFromPath(stagingImport.entryPath, stagingImport.files);
  }
  const previewIframe = document.getElementById("game-preview-iframe");
  await loadGameInIframe(previewIframe, stagingImport.files, stagingImport.entryPath);
}

function setupSearch() {
  const form = document.getElementById("global-search-form");
  const input = document.getElementById("global-search");
  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    searchQuery = input.value.trim();
    navigate("biblioteca", { q: searchQuery });
  });
}

function setupSidebar() {
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebar-overlay");
  document.getElementById("sidebar-open")?.addEventListener("click", () => {
    sidebar.classList.add("is-open");
    overlay.hidden = false;
    overlay.classList.add("is-visible");
  });
  const close = () => {
    sidebar.classList.remove("is-open");
    overlay.classList.remove("is-visible");
    overlay.hidden = true;
  };
  document.getElementById("sidebar-close")?.addEventListener("click", close);
  overlay?.addEventListener("click", close);
  navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      const nav = link.dataset.nav;
      if (nav) navigate(nav);
    });
  });
}

function closeSidebarMobile() {
  document.getElementById("sidebar")?.classList.remove("is-open");
  const overlay = document.getElementById("sidebar-overlay");
  overlay?.classList.remove("is-visible");
  if (overlay) overlay.hidden = true;
}

function setupPlayer() {
  document.getElementById("player-close")?.addEventListener("click", () => {
    playerOverlay.classList.add("hidden");
    playerIframe.removeAttribute("src");
    playerIframe.srcdoc = "";
    revokeBlobUrls();
  });
}

function setupConfirmModal() {
  document.getElementById("confirm-modal-cancel")?.addEventListener("click", () => {
    confirmResolver?.(false);
    confirmResolver = null;
    confirmModal.close();
  });
  document.getElementById("confirm-modal-ok")?.addEventListener("click", (e) => {
    e.preventDefault();
    confirmResolver?.(true);
    confirmResolver = null;
    confirmModal.close();
  });
}

async function init() {
  setupSidebar();
  setupSearch();
  setupPlayer();
  setupGameFormModal();
  setupConfirmModal();

  window.addEventListener("hashchange", () => render());

  await loadStaticManifest();
  const { route } = parseHash();
  navigate(route || "inicio");
}

init().catch((err) => {
  main.innerHTML = `<p class="empty-state">Erro ao iniciar: ${escapeHtml(err.message)}</p>`;
  console.error(err);
});