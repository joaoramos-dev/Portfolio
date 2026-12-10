import { PROFILE } from '../data/profile.js'

/** English copy. Keep the key set identical to pt-BR.js (checked in dev by i18n/index.js). */
export default {
  meta: {
    description: 'An interactive 3D portfolio — a space to explore work, projects, and ideas.',
  },
  scene: {
    label: 'Interactive 3D scene: a desk with a vintage computer, a project board and a photo frame.',
  },
  loading: {
    progress: 'Loading the scene',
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
    kicker: 'POINT OF INTEREST',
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
  nav: {
    label: 'Navigate the scene',
    computer: 'Computer: project terminal',
    mural: 'Board: about me',
    photo: 'Photo frame: contact',
    short: { computer: 'Terminal', mural: 'About me', photo: 'Contact' },
  },
  lite: {
    notice:
      "Lite mode: the browser's hardware acceleration is off. Turn it on in the settings (System › Use hardware acceleration) to see the full scene.",
    dismiss: 'Dismiss notice',
  },
  sound: {
    label: 'Startup sound',
    on: 'Sound: on',
    off: 'Sound: off',
  },
  about: {
    label: 'Portfolio summary',
    skillsHeading: 'Skills',
    skills: [
      'Secure applications: React, Next.js, Node, Python, TypeScript, REST APIs, JWT and Keycloak, with automated tests (pytest, integration, Playwright).',
      'Data migration: over 1 million files in about 5 minutes (eSocial, Delphi to Python), with PostgreSQL, SQL Server, Firebird, SQLite and ETL.',
      'AI, cloud and mentoring: LLM APIs, the open-source MCP eSocial project, Docker, CI/CD, Google Cloud, Fly.io, Grafana, Datadog and technical mentoring at Alterdata Labs.',
    ],
    contactHeading: 'Contact',
  },
  terminal: {
    greeting: 'Type help to list the commands.',
    inputLabel: 'Terminal command',
    outputLabel: 'Terminal output',
    commandNotFound: '{command}: command not found. Type help to see the available options.',
    whatido: [
      'I turn disorganized business data into software',
      'that runs in production, and apply AI where it truly',
      'saves effort.',
      'Ideas shape worlds; technology improves quality of life.',
    ],
    roles: ['Software Engineer', 'Data Engineer', 'Artificial Intelligence Engineer'],
    projects: {
      loading: 'Fetching public repositories…',
      empty: 'No public project repositories were found.',
      error: 'Could not reach GitHub. Please try again shortly.',
    },
    stats: {
      usage: 'Usage: {usage}',
      loading: 'Loading the latest GitHub Actions statistics…',
      error: 'Could not load statistics. Please try again shortly.',
      updated: 'Updated daily by GitHub Actions.',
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
          ['FROM', 'Teresópolis, RJ, Brazil'],
          ['LANGUAGES', 'Portuguese (native) · English (advanced)'],
          ['SEEKING', 'Software Engineer · Full Stack · Backend .NET · AI Engineer'],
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
        title: "Technology that makes people's lives lighter",
        timeline: [
          ['CHILDHOOD', 'Tomb Raider, Quake and fixing PCs with my father'],
          ['NURSING', "Wanted to help people; already the one fixing everyone's tech"],
          ['PANDEMIC', 'Electronics and video editing'],
          ['ALTERDATA', 'Support and my first database: love at first query'],
          ['TODAY', 'Software Engineer'],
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
        metric: '>1 MILLION',
        metricDetail: 'files in ~5 min',
        lines: [
          'eSocial migration: a Python collector replaced the Delphi process, which took hours or days.',
          'PostgreSQL · SQL Server · Firebird · ETL',
        ],
        source: ['Data Migration Specialist', 'Alterdata · 2023 to 2025'],
      },
      backend: {
        label: 'Backend & APIs',
        kicker: 'TECH SHEET',
        title: 'BACKEND & APIs',
        groups: [
          ['LANGUAGES', 'C#/.NET · Python · Node.js'],
          ['FRAMEWORKS', 'ASP.NET Core · EF Core · FastAPI · Django · NestJS'],
          ['APIs', 'REST · OpenAPI/Swagger'],
          ['ACCESS', 'JWT · OAuth 2.0 · Keycloak'],
          ['ARCHITECTURE', 'Clean Architecture · SOLID'],
        ],
      },
      frontend: {
        label: 'Frontend & 3D',
        kicker: 'TECH SHEET',
        title: 'FRONTEND & 3D',
        groups: [
          ['WEB', 'React · Next.js · TypeScript · Tailwind CSS'],
          ['3D', 'Three.js · WebGL · React Three Fiber'],
          ['ASSETS', 'Blender + Python · GLB · KTX2'],
        ],
        stamp: 'THIS ROOM IS THE EVIDENCE',
      },
      data: {
        label: 'Data & ML',
        kicker: 'TECH SHEET',
        title: 'DATA & ML',
        groups: [
          ['SQL', 'Advanced SQL · PostgreSQL'],
          ['ETL', 'Database conversion and migration · validation'],
          ['ANALYSIS', 'pandas · scikit-learn'],
        ],
      },
      ai: {
        label: 'AI & Agents',
        kicker: 'TECH SHEET',
        title: 'AI & AGENTS',
        groups: [
          ['MODELS', 'Claude/Anthropic API · OpenAI · Ollama'],
          ['AGENTS', 'MCP · LangChain/LangGraph'],
          ['RETRIEVAL', 'RAG · chunking · reranking'],
          ['AUTOMATION', 'n8n'],
        ],
        note: 'MCP eSocial project · open source',
      },
      method: {
        label: 'Modus operandi',
        kicker: 'MODUS OPERANDI',
        groups: [
          ['DELIVERY', 'Docker · GitHub Actions · GCP · AWS'],
          ['QUALITY', 'Playwright · pytest · Vitest'],
          ['TEAM', 'Scrum · squads · mentoring peers and QA'],
        ],
        footer: 'Next step: the photo frame has the contact details.',
      },
    },
  },
}
