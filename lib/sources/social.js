import { readProject } from '../paths.js';
import { cleanError, getJson } from '../http.js';
import { dateOnly, safeHttpUrl } from '../items.js';
import { sampleSocial } from './sample.js';

function readSocialFile() {
  const text = readProject('data/social.json');
  if (!text) return null;
  const json = JSON.parse(text);
  const accounts = (json.accounts || []).map(normalizeAccount).filter((account) => account.platform && account.followers != null);
  if (json.sample === true) return { mode: 'sample', accounts };
  return { mode: 'live', accounts, note: 'Follower counts come from data/social.json.' };
}

function normalizeAccount(raw) {
  const history = (raw.history || [])
    .map((point) => ({ date: dateOnly(point.date), followers: Number(point.followers) }))
    .filter((point) => point.date && Number.isFinite(point.followers))
    .sort((a, b) => a.date.localeCompare(b.date));
  const followers = Number(raw.followers);
  const previous = history.length >= 2 ? history[history.length - 2].followers : null;
  return {
    platform: String(raw.platform || '').trim(),
    handle: String(raw.handle || '').trim(),
    url: safeHttpUrl(raw.url || ''),
    followers: Number.isFinite(followers) ? Math.round(followers) : null,
    mediaCount: raw.mediaCount == null || raw.mediaCount === '' ? null : Number(raw.mediaCount),
    history,
    delta: previous == null ? null : Math.round(followers - previous),
    mode: 'live',
    note: '',
  };
}

function interpretFollowers(current, values) {
  const points = (values || [])
    .map((row) => ({ date: dateOnly(row.end_time), value: Number(row.value) || 0 }))
    .filter((row) => row.date);
  if (!points.length || !Number.isFinite(current)) return [];
  const max = Math.max(...points.map((point) => point.value));
  if (current > 0 && max > current * 0.5) {
    return points.map((point) => ({ date: point.date, followers: point.value }));
  }
  let running = current;
  const built = [];
  for (const point of [...points].reverse()) {
    built.push({ date: point.date, followers: running });
    running -= point.value;
  }
  return built.reverse();
}

async function fetchInstagram(fetchImpl) {
  const version = process.env.INSTAGRAM_GRAPH_VERSION || 'v21.0';
  const id = encodeURIComponent(process.env.INSTAGRAM_USER_ID);
  const token = encodeURIComponent(process.env.INSTAGRAM_ACCESS_TOKEN);
  const root = `https://graph.facebook.com/${version}/${id}`;
  const profile = await getJson(`${root}?fields=followers_count,media_count,username&access_token=${token}`, { fetchImpl });
  let history = [];
  try {
    const since = Math.floor(Date.now() / 1000) - 30 * 86_400;
    const until = Math.floor(Date.now() / 1000);
    const insights = await getJson(
      `${root}/insights?metric=follower_count&period=day&since=${since}&until=${until}&access_token=${token}`,
      { fetchImpl },
    );
    history = interpretFollowers(Number(profile.followers_count), insights.data?.[0]?.values || []);
  } catch {
    history = [];
  }
  const previous = history.length >= 2 ? history[0].followers : null;
  const followers = Number(profile.followers_count);
  return {
    platform: 'Instagram',
    handle: profile.username ? `@${profile.username}` : '@moonzooom_sc',
    url: profile.username ? `https://www.instagram.com/${profile.username}/` : 'https://www.instagram.com/moonzooom_sc/',
    followers: Number.isFinite(followers) ? followers : null,
    mediaCount: profile.media_count == null ? null : Number(profile.media_count),
    history,
    delta: previous == null ? null : followers - previous,
    mode: 'live',
    note: history.length ? 'Instagram Graph API, with the last 30 days of follower counts.' : 'Instagram Graph API. No follower history was returned.',
  };
}

export async function loadSocial({ fetchImpl = fetch, now = new Date() } = {}) {
  let file = null;
  try {
    file = readSocialFile();
  } catch (error) {
    file = { mode: 'error', accounts: [], note: cleanError(error) };
  }
  const token = process.env.INSTAGRAM_ACCESS_TOKEN;
  const userId = process.env.INSTAGRAM_USER_ID;
  if (token && userId) {
    try {
      const instagram = await fetchInstagram(fetchImpl);
      const others = (file?.mode === 'live' ? file.accounts : []).filter((account) => account.platform.toLowerCase() !== 'instagram');
      return {
        mode: 'live',
        note: instagram.note,
        accounts: [instagram, ...others],
      };
    } catch (error) {
      if (file?.mode === 'live') {
        return { mode: 'live', accounts: file.accounts, note: `Instagram request failed (${cleanError(error)}). Showing data/social.json.` };
      }
      return {
        mode: 'sample',
        note: `Instagram request failed (${cleanError(error)}). Showing sample data.`,
        accounts: sampleSocial(now),
      };
    }
  }
  if (file?.mode === 'live' && file.accounts.length) return file;
  const sample = sampleSocial(now);
  return {
    mode: 'sample',
    note: file?.mode === 'error'
      ? `data/social.json could not be read (${file.note}). Showing sample data.`
      : 'Sample followers until Instagram or data/social.json is connected.',
    accounts: sample,
  };
}

