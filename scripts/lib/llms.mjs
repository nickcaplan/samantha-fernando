import {ORIGIN, routes} from './pages.mjs'

// One line per public route, in the order the site presents them. The build
// fails if a route has no entry here, so a new public page cannot ship without
// being listed in llms.txt.
const pages = {
  '/': ['Home', 'who Samantha Fernando is, with featured operas and major projects, selected milestones and upcoming performances'],
  '/biography/': ['Biography', 'her artistic practice, collaborations, selected milestones, education and fellowship'],
  '/works/': ['Works & Media', 'compositions with instrumentation, commissions, premiere details, recordings and performance films'],
  '/listen/': ['Listen', 'recordings of her compositions, published on SoundCloud and Spotify'],
  '/watch/': ['Watch', 'performance films and composer features'],
  '/writing/': ['Writing', 'essays on creative process, composition and artistic philosophy'],
  '/contact/': ['Contact & Score Hire', 'enquiries about commissions, score hire, performance materials, performance notifications and academic matters'],
  '/privacy/': ['Privacy', 'how the site handles enquiries, optional analytics cookies and display preferences'],
}

const elsewhere = [
  ['SoundCloud', 'https://on.soundcloud.com/Ohbj2UPBnWa5Scw8AB'],
  ['Spotify', 'https://open.spotify.com/artist/1AOLNCJ11mI6ewx8CZ8gvM'],
  ['NMC Recordings composer page', 'https://www.nmcrec.co.uk/composers/samantha-fernando'],
  ['Instagram', 'https://www.instagram.com/_samfernando_/'],
  ['Linktree', 'https://linktr.ee/samanthafernando'],
]

export function renderLlms() {
  const missing = routes.filter(route => !pages[route.path]).map(route => route.path)
  if (missing.length) throw new Error(`llms.txt needs a summary for: ${missing.join(', ')}`)
  return [
    '# Samantha Fernando',
    '',
    '> Official website of the British composer Samantha Fernando: compositions, recordings, performance films, writing and score hire.',
    '',
    `This file lists the public pages of ${ORIGIN}/ for language models and other automated readers. Everything listed is public. The pages themselves are the authoritative source; this file is an index.`,
    '',
    '## Pages',
    '',
    ...routes.map(route => `- [${pages[route.path][0]}](${ORIGIN}${route.path}): ${pages[route.path][1]}`),
    '',
    '## Elsewhere',
    '',
    ...elsewhere.map(([label, url]) => `- [${label}](${url})`),
    '',
    '## Notes',
    '',
    `- Sitemap: ${ORIGIN}/sitemap.xml`,
    '- The site is designed and built by Websites by Nick: https://websitesbynick.co.uk/',
    '',
  ].join('\n')
}
