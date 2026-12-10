import { PROFILE } from '../data/profile.js'

/** Brazilian Portuguese copy. Keep the key set identical to en.js (checked in dev by i18n/index.js). */
export default {
  meta: {
    title: `${PROFILE.name} — ${PROFILE.role['pt-BR']} | Portfólio`,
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
    overview: 'Voltar à visão geral',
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
  // Text painted on the mural case cards (src/scene/textures/caseCards.js).
  caseCards: {
    header: {
      byline: 'JOÃO RAMOS  /  ENGENHEIRO DE SOFTWARE',
      title: 'DO LEGADO À ESCALA',
      stamp: 'ALTERDATA · DESDE 05/2025',
    },
    secureApps: {
      title: 'APLICAÇÕES SEGURAS',
      subtitle: 'Interfaces, APIs e acesso confiável',
      flow: [
        ['WEB', 'React · Next.js'],
        ['API', 'Node · Python'],
        ['ACESSO', 'JWT · Keycloak'],
      ],
      stack: 'TypeScript · REST · roles',
      testing: ['TESTES AUTOMATIZADOS', 'pytest · integração · Playwright'],
      note: 'Cabeçalhos de segurança no frontend',
      footer: ['ALTERDATA · ENGENHEIRO DE SOFTWARE', 'Desde 05/2025'],
    },
    dataMigration: {
      title: 'MIGRAÇÃO & DADOS',
      subtitle: 'Conversões confiáveis, do legado ao destino',
      metric: '>1 MILHÃO',
      metricDetail: 'DE ARQUIVOS  →  ~5 MIN',
      context: 'eSocial · Delphi Tokyo → Python · de horas/dias',
      flow: [
        ['COLETOR', 'Python'],
        ['PACOTES', 'internos'],
        ['FARM', 'agentes'],
        ['CARGA', 'validada'],
      ],
      stack: ['PostgreSQL · SQL Server', 'Firebird · SQLite · ETL', 'Arquitetura com tech lead'],
      footer: ['Especialista em Migração de Dados', '08/2023 – 07/2025'],
    },
    aiCloud: {
      title: 'IA, CLOUD & MENTORIA',
      subtitle: 'IA e infraestrutura a serviço do negócio',
      flow: [
        ['FOLHA', 'rubricas'],
        ['MATCHING', 'IA + contexto'],
        ['DESTINO', 'PostgreSQL'],
      ],
      pipeline: ['Rubricas e eventos → PostgreSQL', 'Python · APIs de LLM · MCP eSocial'],
      infrastructure: ['Docker · CI/CD · Google Cloud', 'Fly.io · Grafana · Datadog · Git'],
      footer: ['Projeto MCP eSocial · código aberto', 'Mentoria técnica · Alterdata Labs'],
    },
  },
}
