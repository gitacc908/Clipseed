// The renderer reports timing spans for real work, including stages that run in parallel.
const renderStages = {
  voice: 'Preparing narration', props: 'Preparing scenes', visual: 'Composing frames',
  blender: 'Rendering animation', browser: 'Preparing renderer', build: 'Building the scene',
  frames: 'Rendering frames', audio: 'Mixing audio', checks: 'Checking the video',
  sheets: 'Building contact sheets', framecheck: 'Checking frames', publish: 'Publishing video',
  'artwork selection': 'Checking shot selection', 'artwork review': 'Checking artwork', 'story frame review': 'Checking artwork',
  typecheck: 'Checking scene code', stock: 'Preparing footage',
};

function writerStage(detail) {
  if (/image generation · /i.test(detail)) return 'Generating scene artwork';
  if (/matching artwork/i.test(detail)) return 'Matching artwork to scenes';
  if (/inspecting the artwork library/i.test(detail)) return 'Reviewing the artwork library';
  if (/artwork|image generation|illustrating|registered opening/i.test(detail)) return 'Preparing artwork';
  if (/hook audition|spoken edit/i.test(detail)) return 'Writing narration';
  if (/сюжет|storyboard|writing the three shots/i.test(detail)) return 'Planning scenes';
  return 'Composing video';
}

export function activity(state, job) {
  const counters = [];
  const parts = state.parts, editions = state.outputs;
  if (parts?.length) counters.push('Parts ready ' + parts.filter(p => p.video).length + '/' + parts.length);
  if (editions?.length) counters.push('Editions ready ' + editions.filter(e => e.status === 'done').length + '/' + editions.length);
  let title, percent, scope;
  if (state.waiting) title = 'Waiting for artwork';
  else if (state.phase === 'montage') {
    title = 'Joining video parts';
    percent = state.montagePct;
    scope = 'Assembly';
  } else if (job?.status === 'running') {
    const spans = job.metrics?.stages || [];
    const running = spans.filter(s => s.status === 'running' && renderStages[s.key]);
    const span = running.findLast(s => !s.parallel) || running.at(-1);
    title = renderStages[span?.key] || 'Rendering video';
    if (!span && /artwork|encoded reveal/i.test(job.stage)) title = 'Checking artwork';
    percent = job.progress;
    scope = 'Render';
    if (job.totalFrames > 0 && Number.isFinite(job.rendered)) counters.push('Frames ' + job.rendered + '/' + job.totalFrames);
  } else if (job?.status === 'queued') {
    title = 'In the render queue';
  } else if (!job && (state.phase === 'render' || Number.isFinite(state.progress))) {
    title = 'Rendering video';
    percent = state.progress ?? state.jobPct;
    scope = 'Render';
  } else if (editions?.some(e => e.status === 'translating')) {
    title = 'Translating narration';
  } else {
    title = writerStage(state.stage || '');
  }
  if (Number.isFinite(percent)) counters.push(scope + ' ' + Math.round(percent) + '%');
  return { title, reading: counters.join(' · '), percent };
}

export function compositionViews(task) {
  const views = [];
  const context = task.brief || task.previewContext || {};
  if (task.preview) views.push({ url: task.preview, label: 'Rendered frame' });
  if (task.artworkPreview?.url) views.push({ ...task.artworkPreview, label: 'Storyboard artwork' });
  const theme = context.theme || task.previewTheme;
  const line = task.previewLine || context.text || '';
  if (theme === 'anime' || theme === 'chalkgym') {
    const cast = encodeURIComponent(context.cast || 'ren');
    const url = theme === 'anime' ? '/motion-lab/public/anime/' + cast + '/host.webp'
      : '/motion-lab/public/chalkgym/coach-neutral.webp';
    views.push({ url, line, label: 'Character reference' });
  }
  const coach = { gymmotion: 'gymmotion/dex/point.webp', gymcomic: 'gymcomic/goro/crossed.webp', stickstory: 'stickstory/tally/hero.webp', gainscan: 'gainscan/scan/sheet.png', gainscan1: 'gainscan/kilo/sheet.png', gainscan2: 'gainscan/poppy/sheet.png', gainscan3: 'gainscan/aiko/sheet.png', gainscan4: 'gainscan/ricky/sheet.png', gainscan5: 'gainscan/bit/sheet.png', gainscan6: 'gainscan/maya/sheet.png', gainscan7: 'gainscan/bruno/sheet.png', gainscan8: 'gainscan/dash/sheet.png', gainscan9: 'gainscan/nova/sheet.png' }[theme];
  if (coach) views.push({ url: '/motion-lab/public/' + coach, line, label: 'Character reference' });
  if (theme) views.push({ url: '/examples/' + encodeURIComponent(theme) + '.jpg', line, label: 'Style reference' });
  views.push({ line, label: 'Awaiting scene artwork' });
  return views;
}
