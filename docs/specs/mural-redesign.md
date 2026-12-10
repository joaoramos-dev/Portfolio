# Spec: mural "Arquivo João Ramos"

Estado: implementada (T1 a T8). Falta aprovar o commit e o PR.

## Objetivo

O mural de cortiça passa a ser um quadro de investigação noir que apresenta quem o João é e
o que sabe fazer, a partir de `Joao-Pedro-Competencias.md`.

Quem usa: recrutadores e engenheiros que chegam pelo LinkedIn ou pelo currículo. Em menos de
um minuto devem ficar a saber o perfil (Full Stack, Backend .NET, IA aplicada), a origem e
as provas.

Experiência pedida:
1. Clique no mural: a câmera mostra o quadro inteiro e a interface avisa que dá para rolar.
2. Rolar para baixo: a câmera vai de papel em papel, um por gesto, com o texto legível.
3. Rolar para cima: volta ao papel anterior; do primeiro, volta ao quadro inteiro.
4. Depois do papel 10, rolar para baixo mostra o quadro inteiro e recomeça no 01.
5. Esc ou "Voltar à mesa": regressa à visão geral, como antes.

Estética: noir e escura, com fichas, fotos, post-its, alfinetes e fio vermelho de quadro de
detetive. Mantém a paleta do site: fundo escuro, papel envelhecido, tinta castanha e
vermelho ferrugem.

## Conteúdo do quadro (10 papéis)

O texto de cada papel está em `src/i18n/{pt-BR,en}.js`, na chave `mural.papers.<id>`.

| # | Papel | Formato | Conteúdo |
|---|-------|---------|----------|
| 01 | Ficha do caso | Ficha grande com carimbo | Nome, cargo, Teresópolis (RJ), português nativo e inglês avançado, vagas procuradas: Software Engineer, Full Stack, Backend .NET, AI Engineer |
| 02 | Origem: Teresópolis | Polaroid a preto e branco | Dedo de Deus, símbolo de Teresópolis, desenhado em canvas. Sem foto do João |
| 03 | Motivo | Linha do tempo | Jogos e manutenção de PCs, enfermagem, eletrônica e vídeo na pandemia, o primeiro banco de dados na Alterdata, engenharia de software. Título: "Tecnologia para tornar a vida das pessoas mais leve" |
| 04 | Testemunhas | Post-it | Colaborativo, comunicativo, ensina e documenta, prestativo, proativo, curioso, enxerga o cliente. Nota: "No dia a dia, leve e bem-humorado." |
| 05 | Prova nº 1 | Recorte de jornal | Migração eSocial: mais de 1 milhão de arquivos em cerca de 5 minutos, onde o processo em Delphi levava horas ou dias |
| 06 | Backend & APIs | Ficha técnica | C#/.NET (ASP.NET Core, EF Core), Python (FastAPI, Django), Node.js (NestJS); REST e OpenAPI; JWT, OAuth 2.0, Keycloak; Clean Architecture, SOLID |
| 07 | Frontend & 3D | Ficha técnica com carimbo "este quarto é a prova" | React, Next.js, TypeScript, Tailwind; Three.js, WebGL, React Three Fiber; Blender com Python, GLB, KTX2 |
| 08 | Dados & ML | Ficha técnica com gráfico pequeno | SQL avançado, PostgreSQL, conversão e migração de bases, pandas, scikit-learn |
| 09 | IA & Agentes | Ficha técnica | Claude/Anthropic API, OpenAI, Ollama; MCP, LangChain/LangGraph; RAG; n8n. Nota: projeto MCP eSocial, código aberto |
| 10 | Modus operandi | Cartão de índice | Docker, GitHub Actions, GCP, AWS; Playwright, pytest, Vitest; Scrum, squads, mentoria de colegas e QA |

No mural entra só o núcleo das competências, o que o João defende numa entrevista. O texto
de todos os papéis também vai para o `ScreenReaderSummary`.

Fio vermelho: ficha do caso com a origem, motivo com a prova, a prova com as quatro fichas
técnicas, testemunhas com o modus operandi.

Ordem do scroll: do papel 01 ao 10, a ordem da tabela.

## Interação

- Ao entrar no mural, a câmera usa `CAMERA_VIEWS.mural` e mostra o quadro inteiro. Em ecrãs
  com menos de 600 px de largura a vista é calculada para o quadro caber acima do painel.
- No quadro inteiro, o painel mostra o aviso "Role para investigar" ("Scroll to
  investigate"), com um rato animado e as alternativas "↑ ↓ ou deslize". O aviso aparece
  quando a câmera para e some no primeiro passo.
- Cada gesto avança ou recua um papel: roda do rato ou trackpad, swipe vertical, ↑/↓,
  PageUp/PageDown, Home/End. A roda tem limiar e tempo de pausa, para um gesto de trackpad
  não saltar vários papéis. Durante a transição o input é ignorado.
- Cada papel tem uma vista de frente, calculada a partir da posição e do tamanho no layout:
  o papel ocupa até 66% da altura e 72% da largura do ecrã. Em ecrãs estreitos fica mais
  acima, para não ficar atrás do painel.
- A transição entre papéis dura 0,9 s (a de foco dura 1,9 s). Com reduced motion, corta.
- Num papel, o painel mostra o nome e "03 / 10", sem o resumo. Uma fila de 10 pontos
  clicáveis leva a qualquer papel; um ponto quadrado, depois do 10, leva ao quadro inteiro.
- Os papéis que não estão a ser lidos ficam 18% mais escuros.
- Esc volta à visão geral a partir de qualquer passo. A entrada seguinte no mural começa no
  quadro inteiro.
- Rolar no mural nunca rola a página nem faz zoom.

## Acessibilidade

- O texto de cada papel está no DOM, no `ScreenReaderSummary`.
- O painel anuncia o papel atual com `aria-live="polite"`.
- Tudo funciona pelo teclado. Os pontos são botões com rótulo ("Papel 3 de 10: Motivo").
- O aviso de scroll menciona as teclas e o swipe, além da roda.

## Abordagem técnica

- Papéis, alfinetes e fio são gerados no Blender por
  `scripts/blender/create_mural_case_props.py` (Blender 5.2.2), que lê o layout de
  `src/data/mural.json`: id, tamanho em metros, centro no quadro, rotação, cor do papel,
  formato e posição dos alfinetes.
  - Os papéis têm espessura e curvatura leve. O fio vermelho faz catenária entre o par de
    alfinetes mais próximo de cada dois papéis.
  - Cada papel tem um material `MuralPaper_<id>_Paper` (borda e verso) e um
    `M_MuralPaper_<id>_Content` (face), que o site pinta em runtime.
  - As folhas são suaves, com arestas vivas acima de 30°. Com sombreamento facetado o
    export separava os vértices de cada face, e o UV do lightmap fazia uma ilha por face:
    de perto, a luz aparecia aos quadrados.
- Bake: `npm run bake:lightmap`, depois `npm run assets:lightmap`. O backup anterior ficou
  fora do repositório.
- Texturas de conteúdo: um canvas por papel em `src/scene/textures/muralPapers.js`, a
  4,2 px/mm, com o lado maior até 1024 px. Total: 19,4 MB de VRAM.
  - Fontes do site: Playfair Display, DM Sans e DM Mono. Os post-its usam Playfair em
    itálico. O canvas é repintado quando as fontes acabam de carregar.
  - Dedo de Deus: silhueta do pico, céu em gradiente, névoa, grão e vinheta, a preto e
    branco.
- Os papéis leem o lightmap com um filtro 3×3 (`softLightmap` em
  `src/lib/lightmap/shaderPatch.js`), para o ruído do bake não aparecer quando o papel
  ocupa o ecrã.
- Alfinetes e fio são fundidos num mesh por material ao carregar: 3 draw calls em vez de 33.
- Câmera: `CameraDirector` lê `muralStep`. As vistas vêm de `src/lib/muralViews.js`.
- Estado: `muralStep` no `SceneContext`, `-1` (`BOARD_STEP`) para o quadro inteiro e de 0 a
  9 para os papéis. As regras de passo e de input estão em funções puras em
  `src/lib/muralSteps.js`; o hook `useMuralSteps` liga-as aos eventos.
- Hotspot: continua a usar a silhueta do PinBoard.

## Comandos

```
npm run dev            # servidor de desenvolvimento
npm run lint           # ESLint
npx vitest run         # testes unitários
npx playwright test    # e2e (chromium + no-webgl)
npm run build          # build de produção
```

## Estrutura

```
src/data/mural.json               # layout e ordem dos papéis (lido pelo site e pelo Blender)
scripts/blender/create_mural_case_props.py  # gera papéis, alfinetes e fio
src/scene/textures/muralPapers.js # pintura de cada papel (substitui caseCards.js)
src/lib/muralSteps.js             # ciclo de passos, roda, swipe, teclas
src/lib/muralViews.js             # vista da câmera por papel e do quadro em ecrã estreito
src/hooks/useMuralSteps.js        # estado do passo e listeners
src/ui/FocusPanel.jsx             # nome do papel, contador, pontos, aviso de scroll
src/i18n/{pt-BR,en}.js            # textos dos papéis (chave mural.papers.*)
tests/unit/muralSteps.test.js     # ciclo e limiar da roda
tests/unit/muralLayout.test.js    # papéis dentro do quadro, ids, chaves i18n
tests/unit/muralViews.test.js     # enquadramento por papel e do quadro
tests/e2e/smoke.spec.js           # fluxo do mural
```

## Estilo de código

O do resto do repositório: componentes R3F pequenos, dados em `src/data`, config em
`src/config/scene.js`, comentários que explicam o porquê, Prettier e ESLint do projeto.

## Testes

- Unitários: ciclo de passos (limites, volta ao quadro); um gesto de trackpad dá um passo;
  papéis dentro do quadro e ids únicos; chaves i18n iguais nas duas línguas; enquadramento.
- e2e: focar o mural, ver o aviso, rodar a roda e ver "01 / 10", seguir com as teclas até
  ao 10, passar pelo quadro inteiro de volta ao 01, clicar num ponto, Esc. Confirma também
  o texto dos papéis no `ScreenReaderSummary`.
- Visual: capturas do quadro inteiro e de cada papel a 1600×900 e 390×844; diff da visão
  geral com a produção.
- Desempenho: FPS e draw calls na visão geral face à produção; VRAM das texturas do mural
  até 24 MB.

## Limites

- Sempre: preservar o resto da cena (câmera geral, luzes, outros objetos); backup dos GLB e
  lightmaps antes de mexer; validar na luz real da cena; pt-BR e en.
- Perguntar antes: novo bake; remover objetos do `mural_case_props.glb`; novas dependências
  ou fontes; foto real.
- Nunca: telefone no mural; assets gratuitos ou baixados (tudo procedural ou feito no
  Blender); reescrever o histórico do git.

## Critérios de sucesso

1. Os 10 papéis estão no quadro com o conteúdo aprovado, em pt-BR e en.
2. Com o mural em foco, o aviso de scroll aparece até 300 ms depois de a câmera parar.
3. Cada gesto avança um papel. Do primeiro, rolar para cima volta ao quadro inteiro. Esc
   volta à visão geral.
4. Em cada passo, o papel fica no centro e o corpo de texto tem pelo menos 12 px de altura
   a 1600×900.
5. Funciona com roda, trackpad, toque e teclado. Com reduced motion, a câmera corta.
6. Lint, unitários, e2e e build passam. Desempenho dentro dos limites.
7. A cortiça não tem sombras dos papéis antigos.

## Resultados

- Lint, 100 testes unitários, 5 e2e e build passam.
- Visão geral (1600×900, GPU): 67 draw calls contra 66 em produção; 60 FPS nas duas.
- VRAM dos canvases dos papéis: 19,4 MB.
- Diff da visão geral com a produção: fora do mural, só o ruído fino de amostragem do bake
  novo. Sem sombras dos papéis antigos.
- Não medido: os perfis `cpu-4x` e `mobile-low` do script de low-end.

## Tarefas

- [x] T1: conteúdo e layout (`src/data/mural.json`, textos, `tests/unit/muralLayout.test.js`).
- [x] T2: passos e input (`src/lib/muralSteps.js`, `src/hooks/useMuralSteps.js`).
- [x] T3: geometria no Blender, com QA de malha (volume positivo, sem faces degeneradas,
  vértices soltos ou arestas não manifold).
- [x] T4: pintura dos papéis (`muralPapers.js`); `caseCards.js` removido.
- [x] T5: bake e pipeline; `npm run check:ktx2` passa.
- [x] T6: câmera por papel e papéis inativos escurecidos.
- [x] T7: aviso de scroll, contador, pontos, `aria-live`, texto no `ScreenReaderSummary`.
- [x] T8: validação e documentação (`docs/architecture.md`, `docs/asset-pipeline.md`).

## Decisões

- Fim do scroll: depois do 10 vem o quadro inteiro e, a seguir, o 01.
- Retrato: nenhuma foto do João. O papel 02 mostra o Dedo de Deus a preto e branco,
  desenhado em código.
- Competências: só o núcleo no mural, com as listas dos papéis 06 a 10 aprovadas.
- Iluminação: novo bake com os papéis novos.
