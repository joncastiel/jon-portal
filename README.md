# JON PORTAL

Portal de jogos no navegador (HTML, CSS e JavaScript puros), inspirado na Steam. Hospedagem **estática** — sem backend.

## Como abrir localmente

Abra com um servidor HTTP (módulos ES e `fetch` do `manifest` não funcionam bem em `file://`):

```bash
python -m http.server 8765
```

Acesse `http://localhost:8765`.

## Estrutura

- `index.html` — layout e modais
- `style.css` — visual
- `script.js` — aplicação (roteamento e UI)
- `js/` — IndexedDB, importação, player, catálogo, exportação
- `assets/` — imagens e biblioteca ZIP (fflate)
- `games/` — jogos públicos + `manifest.json`

## Administrador

Menu **Usar conta de administrador** → senha inicial: `jon.` (verificada só no navegador; não é segurança real).

## Publicação para visitantes

| Origem | Quem vê |
|--------|---------|
| `games/` + `manifest.json` | Todos após deploy |
| Importação no admin (IndexedDB) | Apenas este navegador |

Use **Exportar ZIP** no painel e siga `games/README.md`.

## Limitações

- Armazenamento local limitado e apagável.
- Sem sincronização entre dispositivos.
- Jogos com assets carregados dinamicamente podem precisar de caminhos relativos simples.