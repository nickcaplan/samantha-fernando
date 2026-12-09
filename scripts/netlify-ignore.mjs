/** Netlify ignore command (configured in netlify.toml). Exit 1 builds, exit 0
 * skips: https://docs.netlify.com/build/configure-builds/ignore-builds/
 *
 * Only a verified open PR against this repository's main branch with the
 * `preview`, `netlify`, and `preview-asked-by-nick` labels opts in to a Netlify
 * deploy preview. All other contexts and anything that cannot be verified fail
 * closed and are skipped.
 */
const repo = 'nickcaplan/samantha-fernando';
const PR_NUMBER = /^[1-9]\d*$/;

export async function shouldBuild(env, request = fetch) {
  const {CONTEXT, PULL_REQUEST, REVIEW_ID} = env;
  if (CONTEXT !== 'deploy-preview' || PULL_REQUEST !== 'true' || !PR_NUMBER.test(REVIEW_ID || '')) return false;

  try {
    const response = await request(`https://api.github.com/repos/${repo}/pulls/${REVIEW_ID}`, {
      headers: {Accept: 'application/vnd.github+json', 'User-Agent': 'netlify-ignore'},
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return false;

    const pr = await response.json();
    if (pr.state !== 'open' || pr.number !== Number(REVIEW_ID) ||
        pr.base?.repo?.full_name !== repo || pr.base.ref !== 'main' ||
        pr.head?.repo?.full_name !== repo || !Array.isArray(pr.labels) ||
        !pr.labels.every(label => typeof label?.name === 'string')) return false;

    const labels = pr.labels.map(label => label.name);
    return labels.includes('preview') && labels.includes('netlify') &&
      labels.includes('preview-asked-by-nick') && !labels.includes('cloudflare') && !labels.includes('render-preview');
  } catch {
    return false;
  }
}

if (import.meta.url === new URL(process.argv[1], 'file:').href) {
  const build = await shouldBuild(process.env);
  console.log(build
    ? 'Verified Netlify preview requested: building.'
    : 'No verified Netlify preview request: skipping.');
  process.exit(build ? 1 : 0);
}
