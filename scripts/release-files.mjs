// The writer registers reusable art in these renderer-facing paths. The publisher
// reads only committed files, so users can keep their own art in the same libraries.
export function styleAsset(file) {
  return /^public\/anime\/[a-z0-9][a-z0-9_-]{0,47}\/(?:rig\.json|[a-z][a-z0-9-]*\.webp|voice-[a-z0-9-]+\.flac)$/.test(file)
    || /^public\/chalkgym\/[a-z][a-z0-9-]*\.webp$/.test(file)
    || /^public\/gainscan\/[a-z0-9][a-z0-9_-]{0,47}\/[a-z][a-z0-9-]*\.png$/.test(file)
    || /^public\/(?:gymmotion|gymcomic|stickstory)\/[a-z0-9][a-z0-9_-]{0,47}\/(?:pack\.json|[a-z][a-z0-9-]*\.webp)$/.test(file)
    || /^public\/(?:anime\/[a-z0-9][a-z0-9_-]{0,47}|chalkgym)\/moves\/[0-9a-f]{16}\/[a-z][a-z0-9-]{1,53}\/(?:move\.json|strip\.webp)$/.test(file)
    || /^assets\/secondlook\/library\/[0-9a-f]{32}\/(?:art\.json|scene\.webp)$/.test(file)
    || file === 'assets/secondlook/narrator.flac'
    || file === 'assets/gymcomic/goro-voice.flac';
}

export function releaseFile(file) {
  if (/^(?:server|src|shared|ui|scripts|prompts|config|launcher)\//.test(file)) {
    return !file.split('/').some(part => part.startsWith('.') || part === '__pycache__');
  }
  return /^(?:package(?:-lock)?\.json|server\.js|requirements\.txt|start\.(?:cmd|sh)|tsconfig\.json|README\.md|AGENTS\.md)$/.test(file)
    || /^(?:assets\/(?:rig-previews|sfx)|public\/(?:fonts|bundled))\//.test(file)
    || styleAsset(file);
}
