import { PROFILE } from '../data/profile.js'

/** English copy. Keep the key set identical to pt-BR.js (checked in dev by i18n/index.js). */
export default {
  meta: {
    description: 'My desk in 3D: an old computer with a working terminal, a detective board that tells my story, and my projects.',
  },
  scene: {
    label: 'Interactive 3D scene: a desk with a vintage computer, a project board and a photo frame.',
  },
  loading: {
    progress: 'Loading',
    ready: 'Scene loaded',
  },
  fallback: {
    reasons: {
      unsupported: 'Your browser does not support WebGL, so the interactive 3D version cannot be shown.',
      error: 'The interactive 3D scene could not be loaded.',
      'context-lost': 'The browser interrupted the interactive 3D scene.',
    },
    retry: 'Try again',
    links: 'Contact & links',
  },
  focus: {
    back: '← Back to desk',
    computer: {
      title: 'Project terminal',
      text: 'Explore the Linux terminal on the computer screen. Type "help" to see the available commands.',
    },
    mural: {
      title: 'About me & skills',
      text: PROFILE.bio.en,
    },
    photo: {
      title: "Let's talk",
      text: 'I am open to new challenges and collaborations. Use the computer terminal to explore projects and ways to get in touch.',
    },
  },
  language: {
    label: 'Language',
  },
  nav: {
    label: 'Navigate the scene',
    computer: 'Computer: project terminal',
    mural: 'Board: about me',
    photo: 'Photo frame',
    short: { computer: 'CRT', mural: 'Board', photo: 'Photo' },
  },
  lite: {
    notice:
      "Lite mode: the browser's hardware acceleration is off. Turn it on in the settings (System › Use hardware acceleration) to see the full scene.",
    dismiss: 'Dismiss notice',
  },
  about: {
    label: 'Portfolio summary',
    skillsHeading: 'Skills',
    skills: [
      'Secure applications: C#/.NET, React, Next.js, Node, Python, TypeScript, REST APIs, JWT and Keycloak, with automated tests (pytest, integration, Playwright).',
      'Data migration: over 1 million files in about 5 minutes (eSocial, Delphi to Python), with PostgreSQL, SQL Server, Firebird, SQLite and ETL.',
      'AI, cloud and mentoring: LLM APIs, the open-source MCP eSocial project, Docker, CI/CD, AWS, Google Cloud, Fly.io, Grafana, Datadog and technical mentoring at Alterdata Labs.',
    ],
    contactHeading: 'Contact',
  },
  terminal: {
    greeting: 'Type help to list the commands.',
    inputLabel: 'Terminal command',
    outputLabel: 'Terminal output',
    condition: 'CONDITION',
    commandNotFound: '{command}: command not found. Type help to see the available options.',
    helpHint: '(there is one more command. It slithers.)',
    snake: {
      opened: 'snake: arrows or WASD move, Esc quits. On a phone, swipe.',
      score: 'Stacks: {score}',
      best: 'Best: {best}',
      hint: 'arrows or WASD move · Esc quits',
      hintTouch: 'swipe to move · × quits',
      again: 'Enter plays again · Esc quits',
      againTouch: 'tap to play again · × quits',
      result: 'Stacks: {score} · Best: {best}',
      eaten: 'Ate: {stacks}',
    },
    // The CRT wraps at about 50 characters and shows 10 rows: keep whatido within 9.
    whatido: [
      'I write software at Alterdata. I used to migrate data there.',
      'The eSocial file collector, in Delphi, took hours or days. I rebuilt it in Python: over 1 million files in about 5 minutes.',
      "I made an open-source MCP so AI agents can look up eSocial, Brazil's payroll reporting system.",
      "In nursing I wanted to help people, but I was already the one fixing everyone's computer.",
    ],
    roles: ['Software Engineer', 'Full Stack Developer', 'Forward Deployed Engineer', 'Data Engineer', 'AI Engineer', 'AI Agent Engineer'],
    projects: {
      loading: 'Fetching public repositories…',
      empty: 'No public project repositories were found.',
      error: 'Could not reach GitHub. Please try again shortly.',
    },
    stats: {
      usage: 'Usage: {usage}',
      loading: 'Loading the latest GitHub Actions statistics…',
      error: 'Could not load statistics. Please try again shortly.',
      updated: 'Updated several times a day by GitHub Actions.',
      unavailable: 'not available',
      ageUnavailable: 'not available',
      years: 'years',
      age: 'Age',
      repositories: 'Repositories',
      commits: 'Commits',
      stars: 'Stars',
      linesAdded: 'Lines added',
    },
  },
  // The mural dossier: UI around the scroll-through and the text painted on each paper
  // (layout in src/data/mural.json, painting in src/scene/textures/muralPapers.js).
  mural: {
    hint: 'Scroll to investigate',
    hintShort: 'SCROLL',
    hintSwipe: 'SWIPE',
    hintKeys: '↑ ↓ or swipe',
    board: 'Whole board',
    counter: '{current} / {total}',
    step: 'Paper {current} of {total}: {label}',
    rail: 'Mural papers',
    papers: {
      case: {
        label: 'Case file',
        kicker: 'FILE NO. 0001',
        title: 'JOÃO PEDRO DA CUNHA RAMOS',
        fields: [
          ['OCCUPATION', 'Software Engineer · Alterdata'],
          ['LANGUAGES', ['Native Portuguese · Advanced English', 'Intermediate Spanish', 'Basic Italian · Basic German']],
        ],
        stamp: 'OPEN CASE',
      },
      origin: {
        label: 'Origin: Teresópolis',
        caption: 'Dedo de Deus · Teresópolis, Brazil',
      },
      motive: {
        label: 'Motive',
        kicker: 'MOTIVE',
        title: 'Love at first query',
        timeline: [
          ['CHILDHOOD', 'Tomb Raider, Quake and fixing PCs with my father'],
          ['NURSING', 'Wanted to help people'],
          ['PANDEMIC', 'Electronics and video editing'],
          ['2022', 'Support at Alterdata and my first database'],
          ['2023', 'Data migration specialist'],
        ],
      },
      witnesses: {
        label: 'Witnesses',
        kicker: 'WITNESSES',
        notes: ['collaborative', 'communicative', 'teaches & documents', 'helpful', 'proactive', 'curious', 'sees the customer'],
        aside: 'Easygoing and funny, day to day.',
      },
      evidence: {
        label: 'Evidence #1',
        kicker: 'EVIDENCE #1',
        metric: '~94%',
        metricDetail: 'less time per conversion',
        lines: [
          'A hub that runs database conversions on several machines in parallel.',
          'AI links about 93% of the payroll items on its own.',
        ],
        source: ['Software Engineer', 'Alterdata · since 2025'],
      },
      backend: {
        label: 'Backend & APIs',
        kicker: 'TECH SHEET',
        title: 'BACKEND & APIs',
        groups: [
          ['LANGUAGES', 'C# · Python · TypeScript · Java · Delphi · PHP · SQL'],
          ['FRAMEWORKS', 'ASP.NET Core · EF Core · FastAPI · Django · NestJS · Spring Boot'],
          ['APIs AND ACCESS', 'REST · OpenAPI · OAuth 2.0 · OIDC · JWT · Keycloak'],
          ['MESSAGING', 'RabbitMQ · Apache Kafka · AWS SQS'],
          ['ARCHITECTURE', 'Clean Architecture · DDD · SOLID · microservices'],
        ],
      },
      frontend: {
        label: 'Frontend & 3D',
        kicker: 'TECH SHEET',
        title: 'FRONTEND & 3D',
        groups: [
          ['WEB', 'React · Next.js · Vue.js · TypeScript · Vite · Tailwind'],
          ['INTERFACE', 'TanStack · Radix UI · React Hook Form · Zod · GSAP'],
          ['3D', 'Three.js · React Three Fiber · WebGL · OpenGL'],
          ['ASSETS', 'Blender + Python · GLB · KTX2'],
        ],
        stamp: 'THIS ROOM IS THE EVIDENCE',
      },
      data: {
        label: 'Data & ML',
        kicker: 'TECH SHEET',
        title: 'DATA & ML',
        groups: [
          ['DATABASES', 'PostgreSQL · SQL Server · Oracle · MySQL · Firebird · SQLite · MongoDB · Redis'],
          ["LEGACY DATABASES I'VE CONVERTED", 'Btrieve · Paradox · dBase · SQL Anywhere · Access'],
          ['ENGINEERING', 'ETL · Spark · Databricks · OpenSearch'],
          ['ANALYSIS AND ML', 'pandas · NumPy · scikit-learn · PyTorch · TensorFlow'],
        ],
      },
      ai: {
        label: 'AI & Agents',
        kicker: 'TECH SHEET',
        title: 'AI & AGENTS',
        groups: [
          ['MODELS', 'Claude · OpenAI · Gemini · Bedrock · Vertex AI · Ollama · Hugging Face'],
          ['AGENTS', 'MCP · A2A · LangChain · LangGraph · n8n'],
          ['RETRIEVAL', 'RAG · embeddings · reranking · pgvector · Qdrant · ChromaDB'],
          ['OPERATIONS', 'MLflow · LangFuse · DeepEval · guardrails'],
        ],
      },
      method: {
        label: 'Modus operandi',
        kicker: 'MODUS OPERANDI',
        groups: [
          ['CLOUD', 'AWS · GCP · Terraform · Vercel · Fly.io'],
          ['DELIVERY', 'Docker · Kubernetes · GitHub Actions'],
          ['QUALITY', 'Playwright · pytest · Vitest · JUnit'],
          ['METRICS', 'Grafana · Prometheus · Datadog · ELK'],
          ['TEAM', 'Scrum · squads · mentoring peers and QA'],
        ],
        footer: 'Next step: type contact on the CRT.',
      },
    },
  },
}
