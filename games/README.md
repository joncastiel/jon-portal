# Pasta `games/`

Jogos **públicos** na hospedagem estática ficam aqui. Qualquer visitante que abrir o site vê os jogos listados em `manifest.json`.

## Publicar para todos na internet

1. No painel admin, importe a pasta do jogo e use **Exportar ZIP**.
2. Extraia o ZIP na raiz do projeto (mantendo `games/nome-do-jogo/`).
3. Adicione ou atualize a entrada em `manifest.json`.
4. Faça deploy do site completo (incluindo esta pasta).

## Limitação

Jogos salvos **apenas** no IndexedDB do seu navegador (importação local) **não** aparecem para outros visitantes até você exportar e publicar nesta pasta.