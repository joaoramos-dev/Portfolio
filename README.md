# João Ramos — portfólio 3D

Portfólio interativo em uma única cena WebGL: uma mesa de trabalho à noite, com terminal CRT funcional, mural e iluminação pré-calculada no Blender.

**[Demo ao vivo](https://joaoramos-dev.github.io/Portfolio/)** · **[English version](README.en.md)**

[![Deploy](https://github.com/joaoramos-dev/Portfolio/actions/workflows/deploy.yml/badge.svg)](https://github.com/joaoramos-dev/Portfolio/actions/workflows/deploy.yml)
[![CI](https://github.com/joaoramos-dev/Portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/joaoramos-dev/Portfolio/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![React 18](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=white)
![Three.js r171](https://img.shields.io/badge/Three.js-r171-000000?logo=three.js&logoColor=white)
![Vite 6](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)

![Cena da mesa após o boot: luminária acesa, mural, porta-retrato e o computador CRT](docs/media/hero.webp)

## Destaques

- **Terminal CRT interativo** — desenhado em canvas e mapeado na tela do monitor; comandos (`help`, `whoami`, `projects`, `stats`, `contact`…) vêm de um registro único que alimenta ajuda, autocompletar (Tab) e histórico.
- **Vistas de foco** — computador, mural e foto, por clique ou teclado (menu de navegação acessível por Tab, `Esc` volta); resumo em texto para leitores de tela.
- **Sequência de boot** — disjuntor, oscilação da luminária e boot do CRT (BIOS → GRUB → kernel), dirigidos por tabelas de configuração.
- **Iluminação pré-calculada** — lightmaps do Cycles (sala + atlas separado só da luminária, para ela oscilar de forma independente); apenas 1 luz em tempo real.
- **Assets otimizados** — texturas KTX2/Basis comprimidas na GPU + geometria meshopt; ver [Performance](#performance).
- **Resiliência** — sem WebGL, erro de renderização ou perda do contexto da GPU levam a uma versão HTML estática; falha de um asset isolado não trava o boot.
- **Lista de projetos sincronizada** com a API do GitHub todas as noites.
- **Acessível e bilíngue** — `prefers-reduced-motion` (sem tweens, sem flicker, renderização sob demanda) e interface em pt-BR/en conforme o navegador.

![Vista do computador após digitar help no terminal](docs/media/terminal.webp)

## Stack

| Camada | Ferramentas |
| --- | --- |
| Runtime | React 18, Three.js r171, React Three Fiber 8, Drei, `@react-three/postprocessing`, GSAP |
| Build | Vite 6, Node 26 LTS |
| Assets 3D | Blender 5.2 (bake no Cycles, scripts `bpy`), glTF Transform, meshoptimizer, KTX-Software 4.4.2 (`toktx`/`ktx`), sharp |
| Qualidade | ESLint, Prettier, Vitest, Playwright (`npm run lint`, `npm test`, `npm run test:e2e`) |
| CI/CD | GitHub Actions, GitHub Pages, Dependabot |

## Arquitetura

```
src/
├── config/   dados estáticos: URLs dos assets, linha do tempo do boot, câmeras e layout da cena
├── data/     perfil, revisões dos assets e metadados dos lightmaps (gerados pelo pipeline)
├── i18n/     dicionários pt-BR/en e tradutor
├── hooks/    estado da experiência: boot, foco da câmera, movimento reduzido, DPR adaptativo
├── lib/      código sem UI: loader KTX2 compartilhado, registro de lightmaps, GitHub, áudio, WebGL
├── scene/    grafo R3F: modelos, cenário, iluminação, efeitos, câmera, pós-processamento
├── terminal/ terminal do CRT: registro de comandos, estado, renderização em canvas
├── ui/       overlays HTML: navegação, painel de foco, carregamento, fallback, resumo acessível
└── styles/   CSS por componente
```

Fluxo dos assets: **pipeline offline** (`scripts/`) → arquivos versionados em `public/` + hashes em `src/data/assetRevisions.json` → URLs em `src/config/assets.js` → **cena** (`src/scene/`). Detalhes em [docs/architecture.md](docs/architecture.md).

## Executar localmente

Requer Node 26 LTS (`.nvmrc`; mínimo 22.12).

```bash
npm ci
npm run dev        # servidor de desenvolvimento
npm run build      # build de produção em dist/
npm run preview    # serve o build
npm run lint       # ESLint
npm test           # testes unitários (Vitest)
npm run test:e2e   # testes end-to-end (Playwright)
```

O site usa os assets já versionados em `public/`; o pipeline abaixo só é necessário para alterá-los.

## Pipeline de assets

1. A sala é corrigida no Blender a partir de um pacote de terceiros e reduzida para web.
2. `npm run bake:lightmap` faz o bake no Cycles (Blender headless) dos atlas da sala e da luminária.
3. `npm run assets:lightmap` copia a UV do lightmap para os modelos, codifica os lightmaps em KTX2 e gera os GLBs web (KTX2 + meshopt).
4. `npm run bake:wall`, `npm run compose:poster` e `npm run encode:textures` geram as texturas da parede, do quadro e do piso.
5. `npm run check:ktx2` confere o PSNR de cada textura; os hashes de cache são atualizados automaticamente.

Os scripts recusam entradas desatualizadas (bake e modelos divergentes, bake rápido). As pastas `bake/` e `artifacts/` e as fontes da sala derivadas do pacote de terceiros **não são versionadas**.

Diagrama e tabela por script: [scripts/README.md](scripts/README.md). Parâmetros de codificação e como refazer cada etapa: [docs/asset-pipeline.md](docs/asset-pipeline.md).

## Performance

| Métrica | Antes | Depois |
| --- | --- | --- |
| Memória de textura na GPU | ~180 MB | ~30 MB |
| GLB da sala | 12,6 MB | ~6,3 MB |
| Tamanho de `dist/` | 49 MB | ~13 MB |
| Luzes em tempo real | 6 | 1 |

Como: KTX2 (ETC1S/UASTC) em vez de JPEG/PNG, meshopt sem perda, lightmaps no lugar das luzes dinâmicas, modelos pré-carregados no HTML e DPR adaptativo. Ver [docs/asset-pipeline.md](docs/asset-pipeline.md).

## Deploy e automação

| Workflow | Gatilho | O que faz |
| --- | --- | --- |
| [`deploy.yml`](.github/workflows/deploy.yml) | push em `main`, manual | build com base `/Portfolio/` e publicação no GitHub Pages |
| [`ci.yml`](.github/workflows/ci.yml) | pull requests, push fora de `main` | lint, formatação, testes unitários, build e testes e2e |
| [`sync-projects.yml`](.github/workflows/sync-projects.yml) | diário (03:17 UTC), manual | atualiza `public/data/projects.json`; dispara o deploy só se houve mudança |
| [Dependabot](.github/dependabot.yml) | semanal | dependências npm (three e `@react-three/*` agrupados) e GitHub Actions |

## Licença e créditos

- **Código** (`src/`, `scripts/`, configuração): [MIT](LICENSE).
- **Conteúdo pessoal** (fotografia, textos de apresentação, dados de contato): todos os direitos reservados.
- **Sala de escritório**: derivada do pacote de terceiros `OfficeAssets_free`, usada apenas para exibição no site; os arquivos de origem não são distribuídos.
- **Capa de Resident Evil 2** (quadro na parede, `assets/source/textures/backdrop_wall/re2_cover.webp` e derivados): © CAPCOM CO., LTD. Usada como homenagem de fã; não está coberta pela licença MIT.
- **Textura Wood Table 001**: [Poly Haven](https://polyhaven.com/a/wood_table_001), [CC0](https://polyhaven.com/license).
- **Transcoder Basis** (`public/basis/`): Apache-2.0, distribuído com o three.js.

## Autor

**João Ramos** — [GitHub](https://github.com/joaoramos-dev) · [LinkedIn](https://linkedin.com/in/joaoramos-dev) · [Site](https://joaoramos-dev.github.io/Portfolio/)
