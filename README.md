# João Pedro Ramos — portfólio 3D

Portfólio interativo em React, Vite, Three.js, React Three Fiber e Drei. A cena carrega os modelos em `public/models/`, incluindo a sala e o computador CRT recriado.

## Executar localmente

```bash
npm install
npm run dev
```

Build de produção: `npm run build`; preview do build: `npm run preview`.

## Deploy no GitHub Pages

O workflow `.github/workflows/deploy.yml` publica o site automaticamente no GitHub Pages a cada push para `main` (ou manualmente pela aba Actions). O endereço do projeto é https://joaoramos-dev.github.io/Portfolio/.

No GitHub, confirme em **Settings → Pages** que a origem está configurada como **GitHub Actions**. O build define a base `/Portfolio/` para que os arquivos da aplicação e modelos GLB funcionem no caminho do Pages.

## Modelos 3D

Os modelos GLB usados pelo site estão versionados em `public/models/`. A cena web carrega `desk_room_web.glb`, uma cópia otimizada de `desk_room_fixed.glb` com texturas limitadas a 1024 px; os GLBs originais permanecem preservados. A foto em `assets/family-photo.jpg` substitui a imagem do porta-retrato na mesa. Para recriar a variante web, instale Pillow no Python e execute:

```powershell
py -m pip install Pillow
py scripts\optimize_glb_for_web.py public\models\desk_room_fixed.glb public\models\desk_room_web.glb --max-dimension 1024 --jpeg-quality 88 --photo-image assets\family-photo.jpg
```

### Versão entregue ao navegador

O site carrega as cópias em `public/models/web/`, geradas a partir dos GLBs acima com:

```bash
npm run optimize:models
```

O script (`scripts/optimize_models.mjs`) recodifica as texturas em WebP (qualidade 90, mesma resolução, alfa sem perda) e comprime a geometria com meshopt sem quantização, sem decimação e sem mesclar nós — os nomes de nós/materiais usados pelo código e a geometria permanecem idênticos. Resultado: ~8,8 MB → ~4,2 MB. Ao alterar um modelo de origem, rode o script novamente e atualize o `rev=` das URLs em `src/components/DeskScene.jsx` e `index.html`.

O script não altera a entrada e recusa sobrescrever a saída existente sem `--force`. O script `scripts/repair_office_model.py` atualiza a sala a partir do arquivo Blender de origem, adicionando flores ao cacto, ajustando as normais da mesa e corrigindo materiais e transparência.

O arquivo `.blend` de origem não está incluído neste repositório. Para executar o script, configure `OFFICE_ASSETS_BLEND` com o caminho local para esse arquivo e use Blender 5.2 ou posterior:

```powershell
$env:OFFICE_ASSETS_BLEND = "C:\caminho\para\OfficeAssets_free.blend"
blender --background $env:OFFICE_ASSETS_BLEND --python scripts\repair_office_model.py -- --blend-output "$env:TEMP\OfficeAssets_portfolio.blend" --glb-output public\models\desk_room_fixed.glb
```

A textura Wood Table 001, do Poly Haven, está disponível sob licença CC0: https://polyhaven.com/a/wood_table_001 · https://polyhaven.com/license

## Interação

A câmera inicial e a iluminação estão em `src/components/DeskScene.jsx`. Clique no CRT, no mural ou na fotografia para aproximar a câmera; use “Voltar à mesa” ou `Esc` para retornar. A cena não possui rotação livre.

A iluminação animada é criada no Three.js; o GLB não contém as luzes da cena. A lâmpada inclui bulbo de vidro, soquete e filamento. O monitor não recebe sombras para evitar artefatos na carcaça.
