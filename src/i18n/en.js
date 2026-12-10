import { PROFILE } from '../data/profile.js'

/** English copy. Keep the key set identical to pt-BR.js (checked in dev by i18n/index.js). */
export default {
  meta: {
    title: `${PROFILE.name} — ${PROFILE.role.en} | Portfolio`,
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
    overview: 'Back to overview',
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
  // Text painted on the mural case cards (src/scene/textures/caseCards.js).
  caseCards: {
    header: {
      byline: 'JOÃO RAMOS  /  SOFTWARE ENGINEER',
      title: 'FROM LEGACY TO SCALE',
      stamp: 'ALTERDATA · SINCE 05/2025',
    },
    secureApps: {
      title: 'SECURE APPLICATIONS',
      subtitle: 'Interfaces, APIs and trusted access',
      flow: [
        ['WEB', 'React · Next.js'],
        ['API', 'Node · Python'],
        ['ACCESS', 'JWT · Keycloak'],
      ],
      stack: 'TypeScript · REST · roles',
      testing: ['AUTOMATED TESTING', 'pytest · integration · Playwright'],
      note: 'Frontend security headers',
      footer: ['ALTERDATA · SOFTWARE ENGINEER', 'Since 05/2025'],
    },
    dataMigration: {
      title: 'MIGRATION & DATA',
      subtitle: 'Reliable conversions, legacy to target',
      metric: '>1 MILLION',
      metricDetail: 'FILES  →  ~5 MIN',
      context: 'eSocial · Delphi Tokyo → Python · was hours/days',
      flow: [
        ['COLLECTOR', 'Python'],
        ['PACKAGES', 'internal'],
        ['FARM', 'agents'],
        ['LOAD', 'validated'],
      ],
      stack: ['PostgreSQL · SQL Server', 'Firebird · SQLite · ETL', 'Architecture with tech lead'],
      footer: ['Data Migration Specialist', '08/2023 – 07/2025'],
    },
    aiCloud: {
      title: 'AI, CLOUD & MENTORING',
      subtitle: 'AI and infrastructure serving the business',
      flow: [
        ['PAYROLL', 'pay codes'],
        ['MATCHING', 'AI + context'],
        ['TARGET', 'PostgreSQL'],
      ],
      pipeline: ['Pay codes and events → PostgreSQL', 'Python · LLM APIs · MCP eSocial'],
      infrastructure: ['Docker · CI/CD · Google Cloud', 'Fly.io · Grafana · Datadog · Git'],
      footer: ['MCP eSocial project · open source', 'Technical mentoring · Alterdata Labs'],
    },
  },
}
