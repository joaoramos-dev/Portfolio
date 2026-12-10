// Single source of truth for the personal data shown by the 3D scene (mural, terminal),
// the static HTML fallback, the screen-reader summary and the JSON-LD in index.html.
export const GITHUB_USERNAME = 'joaoramos-dev'

/** Shell prompt of the CRT terminal, also used as the browser tab title (same in every language). */
export const TERMINAL_PROMPT = 'joaoramos@dev:~$'

export const PROFILE = {
  name: 'João Ramos',
  fullName: 'João Pedro da Cunha Ramos',
  role: { 'pt-BR': 'Engenheiro de Software', en: 'Software Engineer' },
  employer: 'Alterdata',
  website: 'https://joaoramos-dev.vercel.app/',
  bio: {
    'pt-BR': 'Engenheiro de Software na Alterdata desde 05/2025. Atuo com aplicações seguras, migração de dados em escala e IA aplicada.',
    en: 'Software Engineer at Alterdata since 05/2025. I work on secure applications, large-scale data migration, and applied AI.',
  },
}

export const CONTACT_LINKS = {
  email: { label: 'Email', text: 'j.cunharamos@gmail.com', href: 'mailto:j.cunharamos@gmail.com' },
  github: { label: 'GitHub', text: `github.com/${GITHUB_USERNAME}`, href: `https://github.com/${GITHUB_USERNAME}` },
  linkedin: { label: 'LinkedIn', text: 'linkedin.com/in/joaoramos-dev', href: 'https://linkedin.com/in/joaoramos-dev' },
}

/** schema.org Person for search engines (injected into index.html at build time). */
export function getPersonSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: PROFILE.name,
    alternateName: PROFILE.fullName,
    jobTitle: PROFILE.role.en,
    worksFor: { '@type': 'Organization', name: PROFILE.employer },
    url: PROFILE.website,
    sameAs: [CONTACT_LINKS.github.href, CONTACT_LINKS.linkedin.href],
  }
}
