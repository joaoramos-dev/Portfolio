import { PROFILE } from '../data/profile.js'

/** Brazilian Portuguese copy. Keep the key set identical to en.js (checked in dev by i18n/index.js). */
export default {
  meta: {
    description:
      'Minha mesa de trabalho em 3D: um computador antigo com terminal que funciona, um mural de detetive com a minha história e os meus projetos.',
  },
  scene: {
    label: 'Cena 3D interativa: uma mesa com um computador antigo, um mural de projetos e um porta-retratos.',
  },
  loading: {
    progress: 'Carregando',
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
  language: {
    label: 'Idioma',
  },
  nav: {
    label: 'Navegar pela cena',
    computer: 'Computador: terminal de projetos',
    mural: 'Mural: sobre mim',
    photo: 'Porta-retratos',
    short: { computer: 'CRT', mural: 'Mural', photo: 'Foto' },
  },
  lite: {
    notice:
      'Modo leve: a aceleração de hardware do navegador está desligada. Ative-a nas configurações (Sistema › Usar aceleração de hardware) para ver a cena completa.',
    dismiss: 'Fechar aviso',
  },
  about: {
    label: 'Resumo do portfólio',
    skillsHeading: 'Competências',
    skills: [
      'Aplicações seguras: C#/.NET, React, Next.js, Node, Python, TypeScript, APIs REST, JWT e Keycloak, com testes automatizados (pytest, integração, Playwright).',
      'Migração de dados: mais de 1 milhão de arquivos em cerca de 5 minutos (eSocial, de Delphi para Python), com PostgreSQL, SQL Server, Firebird, SQLite e ETL.',
      'IA, cloud e mentoria: APIs de LLM, projeto MCP eSocial de código aberto, Docker, CI/CD, AWS, Google Cloud, Fly.io, Grafana, Datadog e mentoria técnica no Alterdata Labs.',
    ],
    contactHeading: 'Contato',
  },
  terminal: {
    greeting: 'Digite help para listar os comandos.',
    inputLabel: 'Comando do terminal',
    outputLabel: 'Saída do terminal',
    condition: 'ESTADO',
    commandNotFound: '{command}: comando não encontrado. Digite help para ver as opções.',
    helpHint: '(tem mais um comando. Esse rasteja.)',
    snake: {
      opened: 'snake: setas ou WASD movem, Esc sai. No celular, deslize o dedo.',
      score: 'Stacks: {score}',
      best: 'Recorde: {best}',
      hint: 'setas ou WASD movem · Esc sai',
      hintTouch: 'deslize para mover · × sai',
      again: 'Enter joga de novo · Esc sai',
      againTouch: 'toque para jogar de novo · × sai',
      result: 'Stacks: {score} · Recorde: {best}',
      eaten: 'Comeu: {stacks}',
    },
    // The CRT wraps at about 50 characters and shows 10 rows: keep whatido within 9.
    whatido: [
      'Escrevo software na Alterdata. Antes eu migrava dados por lá.',
      'O coletor do eSocial em Delphi levava horas, às vezes dias. Refiz em Python: mais de 1 milhão de arquivos em uns 5 minutos.',
      'Fiz um MCP de código aberto para agentes de IA consultarem o eSocial.',
      'Na enfermagem eu queria ajudar gente, mas já era quem resolvia o computador de todos.',
    ],
    roles: [
      'Engenheiro de Software',
      'Desenvolvedor Full Stack',
      'Forward Deployed Engineer',
      'Engenheiro de Dados',
      'Engenheiro de IA',
      'Engenheiro de Agentes de IA',
    ],
    projects: {
      loading: 'Consultando repositórios públicos…',
      empty: 'Nenhum repositório público de projeto foi encontrado.',
      error: 'Não foi possível consultar o GitHub agora. Tente novamente em instantes.',
    },
    stats: {
      usage: 'Uso: {usage}',
      loading: 'Carregando estatísticas atualizadas pelo GitHub Actions…',
      error: 'Não foi possível carregar as estatísticas agora. Tente novamente em instantes.',
      updated: 'Atualizado várias vezes ao dia pelo GitHub Actions.',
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
          ['IDIOMAS', ['Português nativo · Inglês avançado', 'Espanhol intermediário', 'Italiano básico · Alemão básico']],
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
        title: 'Amor à primeira consulta',
        timeline: [
          ['INFÂNCIA', 'Tomb Raider, Quake e manutenção de PCs com o pai'],
          ['ENFERMAGEM', 'Queria ajudar pessoas'],
          ['PANDEMIA', 'Eletrônica e edição de vídeo'],
          ['2022', 'Suporte na Alterdata e o primeiro banco de dados'],
          ['2023', 'Especialista em migração de dados'],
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
        metric: '~94%',
        metricDetail: 'menos tempo por conversão',
        lines: [
          'Hub que põe várias máquinas para converter bancos de dados em paralelo.',
          'A IA vincula sozinha cerca de 93% das rubricas da folha.',
        ],
        source: ['Engenheiro de Software', 'Alterdata · desde 2025'],
      },
      backend: {
        label: 'Backend & APIs',
        kicker: 'FICHA TÉCNICA',
        title: 'BACKEND & APIs',
        groups: [
          ['LINGUAGENS', 'C# · Python · TypeScript · Java · Delphi · PHP · SQL'],
          ['FRAMEWORKS', 'ASP.NET Core · EF Core · FastAPI · Django · NestJS · Spring Boot'],
          ['APIs E ACESSO', 'REST · OpenAPI · OAuth 2.0 · OIDC · JWT · Keycloak'],
          ['MENSAGERIA', 'RabbitMQ · Apache Kafka · AWS SQS'],
          ['ARQUITETURA', 'Clean Architecture · DDD · SOLID · microsserviços'],
        ],
      },
      frontend: {
        label: 'Frontend & 3D',
        kicker: 'FICHA TÉCNICA',
        title: 'FRONTEND & 3D',
        groups: [
          ['WEB', 'React · Next.js · Vue.js · TypeScript · Vite · Tailwind'],
          ['INTERFACE', 'TanStack · Radix UI · React Hook Form · Zod · GSAP'],
          ['3D', 'Three.js · React Three Fiber · WebGL · OpenGL'],
          ['ASSETS', 'Blender + Python · GLB · KTX2'],
        ],
        stamp: 'ESTE QUARTO É A PROVA',
      },
      data: {
        label: 'Dados & ML',
        kicker: 'FICHA TÉCNICA',
        title: 'DADOS & ML',
        groups: [
          ['BANCOS', 'PostgreSQL · SQL Server · Oracle · MySQL · Firebird · SQLite · MongoDB · Redis'],
          ['BANCOS LEGADOS QUE JÁ CONVERTI', 'Btrieve · Paradox · dBase · SQL Anywhere · Access'],
          ['ENGENHARIA', 'ETL · Spark · Databricks · OpenSearch'],
          ['ANÁLISE E ML', 'pandas · NumPy · scikit-learn · PyTorch · TensorFlow'],
        ],
      },
      ai: {
        label: 'IA & Agentes',
        kicker: 'FICHA TÉCNICA',
        title: 'IA & AGENTES',
        groups: [
          ['MODELOS', 'Claude · OpenAI · Gemini · Bedrock · Vertex AI · Ollama · Hugging Face'],
          ['AGENTES', 'MCP · A2A · LangChain · LangGraph · n8n'],
          ['RECUPERAÇÃO', 'RAG · embeddings · reranking · pgvector · Qdrant · ChromaDB'],
          ['OPERAÇÃO', 'MLflow · LangFuse · DeepEval · guardrails'],
        ],
      },
      method: {
        label: 'Modus operandi',
        kicker: 'MODUS OPERANDI',
        groups: [
          ['CLOUD', 'AWS · GCP · Terraform · Vercel · Fly.io'],
          ['ENTREGA', 'Docker · Kubernetes · GitHub Actions'],
          ['QUALIDADE', 'Playwright · pytest · Vitest · JUnit'],
          ['MÉTRICAS', 'Grafana · Prometheus · Datadog · ELK'],
          ['TIME', 'Scrum · squads · mentoria de colegas e QA'],
        ],
        footer: 'Próximo passo: digite contact no CRT.',
      },
    },
  },
}
