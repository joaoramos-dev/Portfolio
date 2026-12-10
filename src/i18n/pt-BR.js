import { PROFILE } from '../data/profile.js'

/** Brazilian Portuguese copy. Keep the key set identical to en.js (checked in dev by i18n/index.js). */
export default {
  meta: {
    description: 'Um portfólio interativo em 3D — um espaço para explorar trabalho, projetos e ideias.',
  },
  scene: {
    label: 'Cena 3D interativa: uma mesa com um computador antigo, um mural de projetos e um porta-retratos.',
  },
  loading: {
    progress: 'Carregando a cena',
    ready: 'Cena carregada',
  },
  fallback: {
    reasons: {
      unsupported: 'Seu navegador não oferece WebGL, então a versão interativa em 3D não pode ser exibida.',
      error: 'Não foi possível carregar a cena interativa em 3D.',
      'context-lost': 'O navegador interrompeu a cena interativa em 3D.',
    },
    retry: 'Tentar novamente',
    links: 'Contato e links',
  },
  focus: {
    kicker: 'PONTO DE INVESTIGAÇÃO',
    back: '← Voltar à mesa',
    computer: {
      title: 'Terminal de projetos',
      text: 'Explore o terminal Linux na tela do computador. Digite "help" para ver os comandos disponíveis.',
    },
    mural: {
      title: 'Sobre mim & competências',
      text: PROFILE.bio['pt-BR'],
    },
    photo: {
      title: 'Vamos conversar',
      text: 'Estou aberto a novos desafios e colaborações. Use o terminal do computador para navegar pelos projetos e formas de contato.',
    },
  },
  nav: {
    label: 'Navegar pela cena',
    computer: 'Computador: terminal de projetos',
    mural: 'Mural: sobre mim',
    photo: 'Porta-retratos: contato',
    short: { computer: 'Terminal', mural: 'Sobre mim', photo: 'Contato' },
  },
  lite: {
    notice:
      'Modo leve: a aceleração de hardware do navegador está desligada. Ative-a nas configurações (Sistema › Usar aceleração de hardware) para ver a cena completa.',
    dismiss: 'Fechar aviso',
  },
  sound: {
    label: 'Som de inicialização',
    on: 'Som: ligado',
    off: 'Som: desligado',
  },
  about: {
    label: 'Resumo do portfólio',
    skillsHeading: 'Competências',
    skills: [
      'Aplicações seguras: React, Next.js, Node, Python, TypeScript, APIs REST, JWT e Keycloak, com testes automatizados (pytest, integração, Playwright).',
      'Migração de dados: mais de 1 milhão de arquivos em cerca de 5 minutos (eSocial, de Delphi para Python), com PostgreSQL, SQL Server, Firebird, SQLite e ETL.',
      'IA, cloud e mentoria: APIs de LLM, projeto MCP eSocial de código aberto, Docker, CI/CD, Google Cloud, Fly.io, Grafana, Datadog e mentoria técnica no Alterdata Labs.',
    ],
    contactHeading: 'Contato',
  },
  terminal: {
    greeting: 'Digite help para listar os comandos.',
    inputLabel: 'Comando do terminal',
    outputLabel: 'Saída do terminal',
    commandNotFound: '{command}: comando não encontrado. Digite help para ver as opções.',
    whatido: [
      'Transformo dados empresariais desorganizados em software',
      'capaz de operar em produção e aplico IA onde ela realmente',
      'economiza esforço.',
      'Mundos nascem de ideias; a qualidade de vida nasce da tecnologia.',
    ],
    roles: ['Engenheiro de Software', 'Engenheiro de Dados', 'Engenheiro de Inteligência Artificial'],
    projects: {
      loading: 'Consultando repositórios públicos…',
      empty: 'Nenhum repositório público de projeto foi encontrado.',
      error: 'Não foi possível consultar o GitHub agora. Tente novamente em instantes.',
    },
    stats: {
      usage: 'Uso: {usage}',
      loading: 'Carregando estatísticas atualizadas pelo GitHub Actions…',
      error: 'Não foi possível carregar as estatísticas agora. Tente novamente em instantes.',
      updated: 'Atualização diária pelo GitHub Actions.',
      unavailable: 'não informado',
      ageUnavailable: 'não informada',
      years: 'anos',
      age: 'Idade',
      repositories: 'Repositórios',
      commits: 'Commits',
      stars: 'Estrelas',
      linesAdded: 'Linhas adicionadas',
    },
  },
  // The mural dossier: UI around the scroll-through and the text painted on each paper
  // (layout in src/data/mural.json, painting in src/scene/textures/muralPapers.js).
  mural: {
    hint: 'Role para investigar',
    hintShort: 'ROLE',
    hintSwipe: 'DESLIZE',
    hintKeys: '↑ ↓ ou deslize',
    board: 'Quadro inteiro',
    counter: '{current} / {total}',
    step: 'Papel {current} de {total}: {label}',
    rail: 'Papéis do mural',
    papers: {
      case: {
        label: 'Ficha do caso',
        kicker: 'ARQUIVO Nº 0001',
        title: 'JOÃO PEDRO DA CUNHA RAMOS',
        fields: [
          ['OCUPAÇÃO', 'Engenheiro de Software · Alterdata'],
          ['ORIGEM', 'Teresópolis, RJ, Brasil'],
          ['IDIOMAS', 'Português (nativo) · Inglês (avançado)'],
          ['PROCURA', 'Software Engineer · Full Stack · Backend .NET · AI Engineer'],
        ],
        stamp: 'CASO EM ABERTO',
      },
      origin: {
        label: 'Origem: Teresópolis',
        caption: 'Dedo de Deus · Teresópolis, RJ',
      },
      motive: {
        label: 'Motivo',
        kicker: 'MOTIVO',
        title: 'Tecnologia para tornar a vida das pessoas mais leve',
        timeline: [
          ['INFÂNCIA', 'Tomb Raider, Quake e manutenção de PCs com o pai'],
          ['ENFERMAGEM', 'Queria ajudar pessoas; já era quem resolvia a tecnologia de todos'],
          ['PANDEMIA', 'Eletrônica e edição de vídeo'],
          ['ALTERDATA', 'Suporte e o primeiro banco de dados: amor à primeira consulta'],
          ['HOJE', 'Engenheiro de Software'],
        ],
      },
      witnesses: {
        label: 'Testemunhas',
        kicker: 'TESTEMUNHAS',
        notes: ['colaborativo', 'comunicativo', 'ensina e documenta', 'prestativo', 'proativo', 'curioso', 'enxerga o cliente'],
        aside: 'No dia a dia, leve e bem-humorado.',
      },
      evidence: {
        label: 'Prova nº 1',
        kicker: 'PROVA Nº 1',
        metric: '>1 MILHÃO',
        metricDetail: 'de arquivos em ~5 min',
        lines: [
          'Migração eSocial: o coletor em Python substituiu o processo em Delphi, que levava horas ou dias.',
          'PostgreSQL · SQL Server · Firebird · ETL',
        ],
        source: ['Especialista em Migração de Dados', 'Alterdata · 2023 a 2025'],
      },
      backend: {
        label: 'Backend & APIs',
        kicker: 'FICHA TÉCNICA',
        title: 'BACKEND & APIs',
        groups: [
          ['LINGUAGENS', 'C#/.NET · Python · Node.js'],
          ['FRAMEWORKS', 'ASP.NET Core · EF Core · FastAPI · Django · NestJS'],
          ['APIs', 'REST · OpenAPI/Swagger'],
          ['ACESSO', 'JWT · OAuth 2.0 · Keycloak'],
          ['ARQUITETURA', 'Clean Architecture · SOLID'],
        ],
      },
      frontend: {
        label: 'Frontend & 3D',
        kicker: 'FICHA TÉCNICA',
        title: 'FRONTEND & 3D',
        groups: [
          ['WEB', 'React · Next.js · TypeScript · Tailwind CSS'],
          ['3D', 'Three.js · WebGL · React Three Fiber'],
          ['ASSETS', 'Blender + Python · GLB · KTX2'],
        ],
        stamp: 'ESTE QUARTO É A PROVA',
      },
      data: {
        label: 'Dados & ML',
        kicker: 'FICHA TÉCNICA',
        title: 'DADOS & ML',
        groups: [
          ['SQL', 'SQL avançado · PostgreSQL'],
          ['ETL', 'Conversão e migração de bases · validação'],
          ['ANÁLISE', 'pandas · scikit-learn'],
        ],
      },
      ai: {
        label: 'IA & Agentes',
        kicker: 'FICHA TÉCNICA',
        title: 'IA & AGENTES',
        groups: [
          ['MODELOS', 'Claude/Anthropic API · OpenAI · Ollama'],
          ['AGENTES', 'MCP · LangChain/LangGraph'],
          ['RECUPERAÇÃO', 'RAG · chunking · reranking'],
          ['AUTOMAÇÃO', 'n8n'],
        ],
        note: 'Projeto MCP eSocial · código aberto',
      },
      method: {
        label: 'Modus operandi',
        kicker: 'MODUS OPERANDI',
        groups: [
          ['ENTREGA', 'Docker · GitHub Actions · GCP · AWS'],
          ['QUALIDADE', 'Playwright · pytest · Vitest'],
          ['TIME', 'Scrum · squads · mentoria de colegas e QA'],
        ],
        footer: 'Próximo passo: o porta-retratos tem o contato.',
      },
    },
  },
}
