# João Ramos: portfólio 3D

Minha mesa de trabalho à noite, em uma única cena WebGL: um computador antigo com terminal que funciona e um mural de detetive com a minha história, as minhas stacks e os meus projetos. A luz foi pré-calculada no Blender.

**[Demo ao vivo](https://joaoramos-dev.vercel.app/)** · **[English version](README.en.md)**

[![CI](https://github.com/joaoramos-dev/Portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/joaoramos-dev/Portfolio/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![React 19](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![Three.js r187](https://img.shields.io/badge/Three.js-r187-000000?logo=three.js&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)

![A mesa depois da abertura: luminária acesa, mural de cortiça, porta-retratos, cacto, computador CRT e uma jiboia no alto da parede](docs/media/hero.webp)

## Destaques

- **Terminal no CRT:** desenhado em canvas e mapeado no vidro do monitor. Tem `whoami`, `whatido`, `roles`, `stats`, `contact` e `projects`; `help` mostra a lista. Tab completa o comando e as setas percorrem o histórico.
- **Mural de detetive:** dez papéis presos com alfinetes e barbante. Rolar a página, deslizar o dedo ou usar as setas leva a câmera de um papel ao outro.
- **Navegação:** mural, foto e computador abrem com um clique no objeto ou pelos ícones no rodapé, também por Tab. `Esc` volta à mesa.
- **Abertura:** o quarto escuro, a luminária que pega e o boot do CRT (BIOS, GRUB, kernel), com os tempos em uma tabela de configuração.
- **Janela:** de vez em quando passa um metrô, e a sombra dele corre pela luz da persiana.
- **Luz pré-calculada:** lightmaps do Cycles, com um atlas só para a luminária, que por isso oscila sozinha. Sobra uma luz em tempo real.
- **Português e inglês:** o idioma começa pelo do navegador e muda na chave PT · EN. A escolha fica salva.
- **Acessibilidade:** com `prefers-reduced-motion`, a câmera corta em vez de viajar, a luz não pisca e a cena só renderiza quando algo muda. Leitores de tela recebem um resumo em texto e a saída do terminal.
- **Quando algo falha:** sem WebGL, com erro de renderização ou perda do contexto da GPU, entra uma versão em HTML. Sem aceleração de hardware, entra um modo leve. Um asset que não carrega não trava a abertura.

![O computador de perto, com a resposta do comando whatido no terminal](docs/media/terminal.webp)

![O mural inteiro, com os papéis presos por alfinetes e ligados por barbante vermelho](docs/media/mural.webp)

## Stack

| Camada | Ferramentas |
| --- | --- |
| Runtime | React 19, Three.js r187, React Three Fiber 9, Drei, `@react-three/postprocessing`, GSAP |
| Build | Vite 8, Node 26 LTS |
| Assets 3D | Blender 5.2 (bake no Cycles, scripts `bpy`), glTF Transform, meshoptimizer, KTX-Software 4.4.2 (`toktx`/`ktx`), sharp |
| Qualidade | ESLint, Prettier, Vitest, Playwright (`npm run lint`, `npm test`, `npm run test:e2e`) |
| CI/CD | GitHub Actions, Vercel, Dependabot |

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

| Métrica | Antes da otimização | Hoje |
| --- | --- | --- |
| Memória de textura na GPU | ~180 MB | ~60 MB |
| GLB da sala | 12,6 MB | ~6,3 MB |
| Tamanho de `dist/` | 49 MB | ~16 MB |
| Luzes em tempo real | 6 | 1 |

A memória de textura foi medida em um desktop, só com os assets comprimidos. A cena de hoje também tem mais objetos que a de antes.

Como: KTX2 (ETC1S/UASTC) em vez de JPEG/PNG, meshopt sem perda, lightmaps no lugar das luzes dinâmicas, modelos pré-carregados no HTML e DPR adaptativo. Ver [docs/asset-pipeline.md](docs/asset-pipeline.md).

## Deploy e automação

| Workflow | Gatilho | O que faz |
| --- | --- | --- |
| Vercel (integração Git) | push em `main`; previews em PRs | build e publicação em [joaoramos-dev.vercel.app](https://joaoramos-dev.vercel.app/) |
| [`ci.yml`](.github/workflows/ci.yml) | pull requests, push em `main` | lint, formatação, testes unitários, build e testes e2e |
| [`sync-projects.yml`](.github/workflows/sync-projects.yml) | diário (03:17 UTC), manual | atualiza `public/data/projects.json`; o commit dispara o deploy na Vercel |
| [Dependabot](.github/dependabot.yml) | semanal | dependências npm (three e `@react-three/*` agrupados) e GitHub Actions |

## Licença e créditos

- **Código** (`src/`, `scripts/`, configuração): [MIT](LICENSE).
- **Conteúdo pessoal** (fotografia, textos de apresentação, dados de contato): todos os direitos reservados.
- **Sala de escritório**: derivada do pacote de terceiros `OfficeAssets_free`, usada apenas para exibição no site; os arquivos de origem não são distribuídos.
- **Capa de Resident Evil 2** (quadro na parede, `assets/source/textures/backdrop_wall/re2_cover.webp` e derivados): © CAPCOM CO., LTD. Usada como homenagem de fã; não está coberta pela licença MIT.
- **Textura Wood Table 001**: [Poly Haven](https://polyhaven.com/a/wood_table_001), [CC0](https://polyhaven.com/license).
- **Transcoder Basis** (`public/basis/`): Apache-2.0, distribuído com o three.js.

## Autor

**João Ramos** · [GitHub](https://github.com/joaoramos-dev) · [LinkedIn](https://linkedin.com/in/joaoramos-dev) · [Site](https://joaoramos-dev.vercel.app/)
