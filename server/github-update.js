export const repository = 'gitacc908/Clipseed';
export const archiveName = 'Clipseed-update.tar.gz';
const api = 'https://api.github.com/repos/' + repository;

export async function latestRelease(request = fetch) {
  const response = await request(api + '/releases/latest', {
    headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw Error('GitHub release check failed (HTTP ' + response.status + ').');
  const release = await response.json();
  const match = /^v(\d+\.\d+\.\d+)$/.exec(release.tag_name);
  const asset = release.assets?.find(item => item.name === archiveName && item.state === 'uploaded');
  if (!match || release.draft || release.prerelease || !asset || !Number.isSafeInteger(asset.id)
      || !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) {
    throw Error('The latest GitHub release has no verified Clipseed update package.');
  }
  return {
    version: match[1], sha256: asset.digest.slice(7), size: asset.size,
    notes: (release.body || '').split(/\r?\n/).filter(Boolean), date: release.published_at,
    zip: api + '/releases/assets/' + asset.id,
  };
}
