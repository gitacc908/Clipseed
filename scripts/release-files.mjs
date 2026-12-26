// Only these plates and camera manifests belong to the built-in What If sets.
// Other drawings under public/whatif belong to the owner's last preview.
function whatIfAsset(file) {
  if (/^public\/whatif\/(?:lead|kitchen|suitcase)\.webp$/.test(file)) return true;
  const prefix = 'public/whatif/v2/';
  if (!file.startsWith(prefix)) return false;
  const name = file.slice(prefix.length);
  if (/^cliff\/(?:line0|coast0|coastlit|vista0|house0|ceiling0)(?:-night)?\.webp$/.test(name)) return true;
  if (/^cliff\/(?:gym|court|stage|corridor|lobby)crane(?:[0-9]|[12][0-9]|3[012])(?:-night)?\.webp$/.test(name)) return true;
  if (/^cliff\/(?:lobby|hall|kitchen|terrace|cabin|station|gym|stage|court|corridor)(?:[012]|high|left|right|rail(?:[0-9]|[12][0-9]|3[012]))(?:-night)?\.webp$/.test(name)) return true;
  return /^(?:marks|wide|face|grip|wheels|door|track|hall|reverse|exchange|hero|sister|landing)\.json$/.test(name)
    || /^(?:wide|face|grip|wheels)-(?:0|20)\.webp$/.test(name)
    || /^(?:hall|reverse|exchange|hero|sister|landing)-0\.webp$/.test(name)
    || /^door-(?:[0-9]|1[0-9]|20)\.webp$/.test(name)
    || /^(?:track|counter)-(?:[0-9]|[12][0-9]|3[01])\.webp$/.test(name);
}

// The writer registers reusable art in these renderer-facing paths. The publisher
// reads only committed files, so users can keep their own art in the same libraries.
export function styleAsset(file) {
  return whatIfAsset(file)
    || file === 'public/ifyou/style.webp'
    || /^public\/anime\/[a-z0-9][a-z0-9_-]{0,47}\/(?:rig\.json|[a-z][a-z0-9-]*\.webp|voice-[a-z0-9-]+\.flac)$/.test(file)
    || /^public\/chalkgym\/[a-z][a-z0-9-]*\.webp$/.test(file)
    || /^public\/gainscan\/[a-z0-9][a-z0-9_-]{0,47}\/[a-z][a-z0-9-]*\.png$/.test(file)
    || /^public\/(?:gymmotion|gymcomic|stickstory)\/[a-z0-9][a-z0-9_-]{0,47}\/(?:pack\.json|[a-z][a-z0-9-]*\.webp)$/.test(file)
    || /^public\/(?:anime\/[a-z0-9][a-z0-9_-]{0,47}|chalkgym)\/moves\/[0-9a-f]{16}\/[a-z][a-z0-9-]{1,53}\/(?:move\.json|strip\.webp)$/.test(file)
    || /^assets\/secondlook\/library\/[0-9a-f]{32}\/(?:art\.json|scene\.webp)$/.test(file)
    || file === 'assets/secondlook/narrator.flac'
    || file === 'assets/gymcomic/goro-voice.flac';
}

export function releaseFile(file) {
  if (file === 'DEVELOPER_NOTES.md') return true;
  // The comparison helpers depend on test fixtures and local reference jobs.
  if (/^scripts\/whatif-(?:compare\.mjs|benchmark\.mjs|screening\.html)$/.test(file)) return false;
  if (/^(?:server|src|shared|ui|scripts|prompts|config|launcher)\//.test(file)) {
    return !file.split('/').some(part => part.startsWith('.') || part === '__pycache__');
  }
  return /^(?:package(?:-lock)?\.json|server\.js|requirements\.txt|start\.(?:cmd|sh)|tsconfig\.json|README\.md|AGENTS\.md)$/.test(file)
    || /^(?:assets\/(?:rig-previews|sfx)|public\/(?:fonts|bundled))\//.test(file)
    || styleAsset(file);
}
