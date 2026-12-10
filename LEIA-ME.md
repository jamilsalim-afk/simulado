# App de Simulados — PWA

App instalável (PWA) para celular, tablet e PC. Um único código; no celular e no tablet vira ícone na tela inicial e abre em tela cheia.

## Arquivos

| Arquivo | Para que serve |
| --- | --- |
| index.html | Página do app |
| app.js | Telas e regras (login, plano gratuito de 2 questões/dia, filtros, treino, simulado, comentários, PDF, PIX) |
| styles.css | Visual, tema claro/escuro, alto contraste, layout de celular, tablet e PC |
| config.js | **O único arquivo que vocês editam**: nome do app, link da planilha, QR Code PIX, preço |
| questoes.js | 30 questões de demonstração (usadas enquanto a planilha não estiver ligada) |
| manifest.webmanifest | Nome, cores e ícones do app instalado |
| sw.js | Guarda o app para abrir rápido e funcionar sem internet |
| icons/ | Ícones (provisórios até decidirem o nome) |

## Como publicar no seu site (ex.: novalabti.com.br)

1. Crie uma pasta no servidor, por exemplo `/simulados/`.
2. Envie todos os arquivos desta pasta para lá, mantendo a subpasta `icons`.
3. O site precisa estar em **HTTPS** (cadeado no navegador). Sem HTTPS, o app abre, mas não instala nem funciona offline.
4. Acesse `https://novalabti.com.br/simulados/` no celular. No Android (Chrome): menu ⋮ → "Instalar app". No iPhone/iPad (Safari): Compartilhar → "Adicionar à Tela de Início".

Também funciona em hospedagens gratuitas de sites estáticos (Netlify, Vercel, GitHub Pages, Cloudflare Pages).

## Como ligar a planilha Google

1. Na planilha de questões: Arquivo → Compartilhar → Publicar na web.
2. Escolha a aba **Questoes** e o formato **CSV**. Publique e copie o link.
3. Cole o link em `config.js`, no campo `SHEET_CSV_URL`.

O app passa a ler a planilha toda vez que é aberto. Só entram as linhas com status **Publicada**, e os filtros (área, subárea, esfera, banca, ano, etc.) se montam sozinhos a partir delas.

Atenção: publicar na web deixa a aba legível por quem tiver o link. Publique só a aba de questões, **nunca** a de assinantes.

## Como colocar o PIX

1. Salve a imagem do QR Code fixo como `pix-qrcode.png` nesta pasta.
2. Em `config.js`: `PIX_QR_IMAGE: "pix-qrcode.png"` e cole o código copia e cola em `PIX_COPIA_E_COLA`.

## O que ainda é demonstração

- **Contas, respostas e comentários** ficam salvos só no aparelho de cada pessoa (navegador). Para valer de verdade, o próximo passo é ligar ao Supabase: login com senha criptografada no servidor, contagem das 2 questões/dia no servidor, comentários compartilhados entre alunos e moderação.
- **Botão "simular PIX conferido"** aparece porque `DEMO: true`. Em produção, troque para `false`; o plano pago passa a ser liberado pela equipe.
- **Comprovante**: hoje só registra o nome do arquivo. Com o Supabase, o arquivo vai para o armazenamento e cai na fila da equipe.

## Acessibilidade incluída

Tema claro/escuro/do aparelho, alto contraste, texto de 100% a 200%, reduzir animações, leitura em voz alta, VLibras, tempo adicional nos simulados, atalhos de teclado (podem ser desligados), foco visível, alvos de toque de 44 px ou mais, correção anunciada em texto para leitores de tela, PDF com texto selecionável.
