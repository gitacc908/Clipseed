import { assert } from '../store.js';
import { episodeVoice } from '../../../ui/long-form/commentary.js';
import { throwIfStopped } from '../../operation.js';
import { clean, plain, unique } from './io.js';

export function examples(data) {
  if (typeof data === 'string') {
    if (!data.trim()) return [];
    try {
      data = JSON.parse(data);
    } catch {
      throw Error('Use a JSON array of video titles, channels and views.');
    }
  }
  const rows = !data ? [] : Array.isArray(data) ? data : data.videos;
  assert(Array.isArray(rows) && rows.length <= 2000, 'Use up to 2,000 public video records.');
  const names = new Set(),
    result = [];
  for (const row of rows) {
    const channel = clean(row?.channel, 100),
      title = clean(row?.title, 150);
    const url = clean(row?.url, 240);
    const views = Number(row?.views);
    assert(
      title &&
        channel &&
        Number.isSafeInteger(views) &&
        views >= 0 &&
        (typeof row.views === 'number' || (typeof row.views === 'string' && /^\d+$/.test(row.views.trim()))),
      'Each public example needs a channel, title and nonnegative view count.',
    );
    const key = (channel + '\0' + title).toLowerCase();
    if (names.has(key)) continue;
    names.add(key);
    result.push({
      title,
      channel,
      views,
      url: /^https:\/\/(?:(?:www\.|m\.)?youtube\.com|youtu\.be)\/[^\s]+$/i.test(url) ? url : '',
    });
  }
  return result;
}

export function options(input, w, p) {
  assert(input && typeof input === 'object', 'Select a YouTube action.');
  const mode = input.mode;
  assert(
    ['plan', 'package', 'finish', 'produce', 'short', 'voice'].includes(mode),
    'Unknown YouTube action.',
  );
  const source = w.state.renders.find((r) => r.project === p.id && (!input.source || input.source === r.ref));
  if (mode === 'package' || mode === 'short') assert(source, 'Choose a finished export from this project.');
  // An older client can omit template. An explicit empty selection always
  // means game audio, even if this episode started with the Luke preset.
  const preset =
    ['finish', 'produce'].includes(mode) && !input.transcript && !input.transcribe
      ? episodeVoice(p, w.state.renders)
      : '';
  const template = plain(input.template === undefined ? preset : input.template, 160, 'voice');
  const useLuke = !!preset && template === preset;
  const commentary = input.commentary ?? (useLuke ? 'streamer' : 'classic');
  assert(['classic', 'streamer'].includes(commentary), 'Choose a commentary style.');
  const acting =
    input.acting === true || (input.acting === undefined && useLuke && commentary === 'streamer');
  assert(
    !acting || (template && commentary === 'streamer'),
    'Vocal acting needs Live streamer and a Lumean voice.',
  );
  const rewrite = input.rewrite === true;
  assert(
    !rewrite || (mode === 'voice' && commentary === 'streamer'),
    'Choose Live streamer for a saved script rewrite.',
  );
  if (mode === 'voice') {
    assert(
      template && source && input.source === source.ref,
      'Select an unvoiced cut and a Lumean template.',
    );
    assert(!source.addedVoice, 'Choose the original cut without narration.');
    return {
      mode,
      source: source.ref,
      template,
      commentary,
      acting,
      rewrite,
      reviewVoice: true,
      highlight: input.highlight === true,
      writer: 'local',
      history: false,
      handles: [],
      videos: [],
    };
  }
  assert(!template || ['produce', 'finish'].includes(mode), 'Narration is only available for a new cut.');
  const handles = unique(plain(input.handles, 300, 'channel handles').split(/[\s,]+/));
  assert(
    handles.length <= 5 && handles.every((h) => /^@[\p{L}\p{N}_.-]{2,40}$/u.test(h)),
    'Enter up to five @channel handles.',
  );
  if (handles.length)
    assert(
      process.env.YOUTUBE_API_KEY,
      'Channel lookup needs YOUTUBE_API_KEY. A public examples file also works.',
    );
  const axis = input.axis || 'auto';
  assert(['auto', 'ratio', 'percent', 'seconds'].includes(axis), 'Choose a supported retention time axis.');
  const opt = {
    mode,
    writer: input.writer === 'studio' ? 'studio' : 'local',
    template,
    commentary,
    acting,
    voice: plain(input.voice, 900, 'writing style'),
    handles,
    axis,
    videos: examples(input.videos),
    transcript: plain(input.transcript, 1000000, 'SRT or VTT captions'),
    transcribe: !!input.transcribe,
    csv: plain(input.csv, 500000, 'retention CSV'),
    originalCover: clean(input.originalCover, 60),
    plan: plain(input.plan, 50, 'saved plan'),
    history: input.history !== false,
    graphics: !!input.graphics,
    reviewVoice: !!template && (input.template === undefined || input.reviewVoice !== false),
    highlight: input.highlight === true && ['finish', 'produce', 'package'].includes(mode),
    teaser: input.teaser === true && mode === 'produce',
    idea: input.idea === true,
    capture: input.capture === 'windows' ? 'windows' : 'native',
  };
  assert(!opt.csv || mode === 'package', 'Match the retention CSV to an existing export.');
  assert(!opt.transcript || !template, 'Use existing captions or make new narration.');
  assert(
    !opt.teaser || (!opt.transcript && !p.chapters.some((c) => c.clips.length)),
    'Use the automatic opening only on a new shoot without pre-timed captions.',
  );
  assert(!opt.idea || !opt.plan, 'Choose a new concept or a saved plan.');
  assert(!opt.idea || mode === 'plan' || mode === 'produce', 'Make a new plan before filming a new idea.');
  if (opt.idea)
    assert(!p.chapters.some((c) => c.clips.length), 'Start an empty episode before creating a new concept.');
  if (mode === 'package' || mode === 'short') opt.source = source.ref;
  if (mode === 'short') {
    opt.parent = plain(input.parent, 50, 'package');
    assert(Number.isInteger(input.index) && input.index >= 0 && input.index <= 4, 'Choose a highlight.');
    opt.index = input.index;
    opt.headline = plain(input.headline, 32, 'Short headline').replace(/\s+/g, ' ').toUpperCase();
    assert(
      !opt.headline ||
        (opt.headline.split(' ').length <= 3 &&
          /[\p{L}\p{N}]/u.test(opt.headline) &&
          !/[{}<>]/.test(opt.headline)),
      'Give the Short a headline of up to three words.',
    );
    if (input.leadAt != null) {
      assert(
        Number.isFinite(input.leadAt) && input.leadAt >= 2.4 && input.leadAt <= 52.6,
        'Choose a moment in this Short.',
      );
      opt.leadAt = input.leadAt;
    }
  }
  return opt;
}

function seconds(iso) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0;
}

// Public metadata only. The destination and parameters are fixed, and the key never enters a URL or report.
export async function publicExamples(handles, task, call = fetch) {
  const request = async (resource, fields) => {
    throwIfStopped(task);
    const signal = AbortSignal.timeout(15000);
    const url = 'https://www.googleapis.com/youtube/v3/' + resource + '?' + new URLSearchParams(fields);
    const res = await call(url, {
      headers: { 'X-Goog-Api-Key': process.env.YOUTUBE_API_KEY },
      signal: task.controller ? AbortSignal.any([signal, task.controller.signal]) : signal,
      redirect: 'error',
    });
    if (!res.ok) throw Error('YouTube public data returned ' + res.status + '. Check quota and API key.');
    return (await res.json()).items || [];
  };
  const found = [];
  for (const handle of handles) {
    const [ch] = await request('channels', { part: 'contentDetails', forHandle: handle });
    const list = ch?.contentDetails?.relatedPlaylists?.uploads;
    assert(list, 'No public uploads found for ' + handle);
    const items = await request('playlistItems', {
      part: 'contentDetails',
      playlistId: list,
      maxResults: '40',
    });
    const ids = unique(items.map((i) => i.contentDetails?.videoId));
    if (!ids.length) continue;
    const vids = await request('videos', { part: 'snippet,statistics,contentDetails', id: ids.join(',') });
    for (const v of vids) {
      if (
        seconds(v.contentDetails?.duration) < 240 ||
        !v.statistics?.viewCount ||
        v.snippet?.liveBroadcastContent !== 'none'
      )
        continue;
      found.push({
        channel: handle,
        title: v.snippet.title,
        views: Number(v.statistics.viewCount),
        url: 'https://www.youtube.com/watch?v=' + v.id,
      });
    }
  }
  return examples(found);
}
