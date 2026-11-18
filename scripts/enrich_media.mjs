import fs from 'node:fs';
import path from 'node:path';

const LIFESTYLE_ROOT = '/Users/saotome2/develop/LifeStyle';
const JA_DIR = '/Users/saotome2/develop/MyPage/src/content/generated/ja';
const PROFILE_PATH = path.join(JA_DIR, 'profile.json');
const ARTICLES_PATH = path.join(JA_DIR, 'articles.json');
const MEDIA_PATH = path.join(JA_DIR, 'media.json');
const KURONEKO_PLAYLIST_META_PATH = path.join(
  LIFESTYLE_ROOT,
  'publications/youtube/metadata/playlist_kuroneko_videos.json'
);
const CHANNEL_META_PATH = path.join(
  LIFESTYLE_ROOT,
  'publications/youtube/metadata/channel_videos.json'
);
const STUDIO_CHANNEL_META_PATH = '/Users/saotome2/develop/MyPage/scripts/studio_channel_videos.json';
const DEFAULT_YOUTUBE_CHANNEL_URL = 'https://www.youtube.com/channel/UCoTf7wmTw8tvQ2Bl0qoXp1w';
const STUDIO_CHANNEL_URL = 'https://www.youtube.com/channel/UCovpiwy8xN_PRtZRE77Cigw';
const PODCAST_JA_TITLE = '日本市場概説';
const PODCAST_JA_ALT_TITLE = '日本市況概説';
const PODCAST_EN_TITLE = 'Japan Market Brief';
const KURONEKO_PLAYLIST_EMBED_SI = '4yWuDHW-jbvnrjqw';
const CATEGORY_SKILL_PATH = '/Users/saotome2/develop/MyPage/scripts/category_skill.json';
const FALLBACK_CATEGORY_RULES = [
  {
    key: 'economy',
    patterns: [
      '経済', '投資', '市況', '市場', '株', '株式', '日経', '日経平均', '為替', 'fx',
      '金利', '物価', 'インフレ', 'デフレ', '景気', '金融', '資産', '家計', '給付',
      '社会保障', '税', 'コスト比較', '蓄電池', '原子力コスト',
      'economy', 'economic', 'investment', 'invest', 'market', 'nikkei', 'stock',
      'forex', 'exchange rate', 'finance', 'financial', 'interest rate', 'inflation',
      'bond', 'yen', 'japan market'
    ]
  },
  {
    key: 'politics',
    patterns: [
      '政治', '政党', '選挙', 'マニフェスト', '国会', '行政', '政策', '予算', '政府',
      '国のお金の使い方', '立憲民主党', '公明党', '衆院選', '参院選',
      'politic', 'party', 'election', 'manifesto', 'policy', 'government', 'parliament', 'budget'
    ]
  },
  {
    key: 'robotics',
    patterns: ['gemini robotics', 'robot', 'robotics', 'drone', 'px4', 'hakoniwa', 'ros', 'ロボット', 'ドローン', '自動運転']
  },
  {
    key: 'ai',
    patterns: [
      'ai', 'llm', 'gpt', 'openai', 'gemini', 'prompt', 'machine learning', 'deep learning',
      '生成ai', '画像認識', 'ocr', 'nlp', 'realtime api'
    ]
  },
  {
    key: 'hobby',
    patterns: ['music', 'song', 'guitar', 'piano', 'haiku', '短歌', '俳句', '猫', '黒猫', 'cat', 'shorts', '趣味']
  }
];

const UA = 'Mozilla/5.0 (compatible; MyPageBot/1.0)';

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function readJsonIfExists(filePath, fallback = null) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function loadCategorySkill() {
  const fallback = { default_category: 'other_tech', rules: FALLBACK_CATEGORY_RULES, video_override: { other_tech_to: 'hobby' } };
  try {
    if (!fs.existsSync(CATEGORY_SKILL_PATH)) return fallback;
    const raw = JSON.parse(fs.readFileSync(CATEGORY_SKILL_PATH, 'utf8'));
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.rules)) return fallback;
    return { ...fallback, ...raw };
  } catch {
    return fallback;
  }
}

const CATEGORY_SKILL = loadCategorySkill();

function classifyCategory(text) {
  const src = String(text || '').toLowerCase();
  for (const rule of CATEGORY_SKILL.rules) {
    if (rule.patterns.some((p) => src.includes(String(p).toLowerCase()))) {
      return rule.key;
    }
  }
  return CATEGORY_SKILL.default_category || 'other_tech';
}

function classifyVideoCategory(text) {
  const key = classifyCategory(text);
  if (key === 'other_tech') {
    return CATEGORY_SKILL.video_override?.other_tech_to || 'hobby';
  }
  return key;
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: {
      'user-agent': UA,
      'accept-language': 'ja,en-US;q=0.9,en;q=0.8'
    }
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return await res.text();
}

function extractYoutubeChannelId(url) {
  const m = String(url || '').match(/youtube\.com\/channel\/([A-Za-z0-9_-]+)/u);
  return m ? m[1] : null;
}

function isYoutubeChannelLink(link) {
  const url = String(link?.url || '');
  const label = String(link?.label || '');
  return /youtube\.com\/channel\//u.test(url) && /^youtube/iu.test(label);
}

function extractPlaylistId(url) {
  const m = String(url || '').match(/[?&]list=([A-Za-z0-9_-]+)/u);
  return m ? m[1] : null;
}

function parseYoutubeEntries(xml, limit = 12, channelUrl = null) {
  const entries = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/gu)) {
    const body = m[1];
    const title = body.match(/<title>([\s\S]*?)<\/title>/u)?.[1]?.trim() || '';
    const videoId = body.match(/<yt:videoId>([\s\S]*?)<\/yt:videoId>/u)?.[1]?.trim() || '';
    const watchUrl = body.match(/<link[^>]+href="([^"]+)"/u)?.[1]?.trim() || '';
    const publishedAt = body.match(/<published>([\s\S]*?)<\/published>/u)?.[1]?.trim() || '';
    const description = body.match(/<media:description>([\s\S]*?)<\/media:description>/u)?.[1]?.trim() || '';
    if (!videoId) continue;
    entries.push({
      title,
      video_id: videoId,
      watch_url: watchUrl || `https://www.youtube.com/watch?v=${videoId}`,
      embed_url: `https://www.youtube.com/embed/${videoId}`,
      thumbnail_url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      published_at: publishedAt,
      description,
      channel_url: channelUrl,
      category_key: classifyVideoCategory(title)
    });
    if (entries.length >= limit) break;
  }
  return entries;
}

function parseMetaTags(html) {
  const tags = html.match(/<meta\s+[^>]*>/giu) || [];
  const out = [];

  for (const tag of tags) {
    const attrs = {};
    for (const m of tag.matchAll(/([:\w-]+)\s*=\s*(["'])(.*?)\2/gu)) {
      attrs[m[1].toLowerCase()] = m[3];
    }
    out.push(attrs);
  }
  return out;
}

function pickMeta(metaTags, keys, nameKinds = ['property', 'name']) {
  const normalized = new Set(keys.map((x) => x.toLowerCase()));
  for (const tag of metaTags) {
    for (const kind of nameKinds) {
      const key = String(tag[kind] || '').toLowerCase();
      if (normalized.has(key)) {
        const content = tag.content;
        if (typeof content === 'string' && content.trim()) {
          return content.trim();
        }
      }
    }
  }
  return null;
}

async function fetchArticleOgp(url) {
  try {
    const html = await fetchText(url);
    const metaTags = parseMetaTags(html);
    return {
      og_title: pickMeta(metaTags, ['og:title', 'twitter:title']),
      og_description: pickMeta(metaTags, ['og:description', 'description', 'twitter:description']),
      og_image: pickMeta(metaTags, ['og:image', 'twitter:image', 'twitter:image:src']),
      og_url: pickMeta(metaTags, ['og:url'])
    };
  } catch {
    return {
      og_title: null,
      og_description: null,
      og_image: null,
      og_url: null
    };
  }
}

function normalizeKuronekoPlaylist(meta) {
  if (!meta || typeof meta !== 'object') return null;
  const source = String(meta.source || '');
  const playlistId = extractPlaylistId(source);
  if (!playlistId) return null;

  const rows = Array.isArray(meta.videos) ? meta.videos : [];
  const videos = rows.slice(0, 50).map((v, idx) => ({
    index: idx,
    title: String(v.title || ''),
    video_id: String(v.id || ''),
    watch_url: String(v.url || (v.id ? `https://www.youtube.com/watch?v=${v.id}` : '')),
    embed_url: v.id ? `https://www.youtube.com/embed/${v.id}?list=${playlistId}&index=${idx}&rel=0` : '',
    thumbnail_url: v.id ? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` : '',
    uploaded_at: String(v.upload_date || ''),
    category_key: 'hobby'
  })).filter((x) => x.video_id);

  return {
    title: '黒猫の大冒険',
    playlist_id: playlistId,
    playlist_url: source,
    embed_url: `https://www.youtube.com/embed/videoseries?si=${KURONEKO_PLAYLIST_EMBED_SI}&list=${playlistId}`,
    videos
  };
}

function normalizeChannelMeta(meta, channelUrl = null) {
  if (!meta || typeof meta !== 'object') return [];
  const rows = Array.isArray(meta.videos) ? meta.videos : [];
  return rows.slice(0, 100).map((v) => {
    const videoId = String(v.id || '');
    return {
      title: String(v.title || ''),
      video_id: videoId,
      watch_url: String(v.url || (videoId ? `https://www.youtube.com/watch?v=${videoId}` : '')),
      embed_url: videoId ? `https://www.youtube.com/embed/${videoId}` : '',
      thumbnail_url: videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '',
      published_at: String(v.upload_date || ''),
      channel_url: channelUrl,
      category_key: classifyVideoCategory(`${v.title || ''} ${v.description || ''}`)
    };
  }).filter((x) => x.video_id);
}

function hasJapanese(text) {
  return /[ぁ-んァ-ヶ一-龠々]/u.test(String(text || ''));
}

function isPodcastTitle(title) {
  const value = String(title || '');
  return value.includes(PODCAST_JA_TITLE) || value.includes(PODCAST_JA_ALT_TITLE) || value.includes(PODCAST_EN_TITLE);
}

function isKuronekoTitle(title) {
  return String(title || '').includes('黒猫の大冒険');
}

function extractPlaylistUrl(text) {
  const match = String(text || '').match(/https:\/\/www\.youtube\.com\/playlist\?list=[A-Za-z0-9_-]+/u);
  return match ? match[0] : null;
}

function sortVideos(videos) {
  return [...videos].sort((a, b) => normalizeDateForSort(b.published_at || b.uploaded_at).localeCompare(normalizeDateForSort(a.published_at || a.uploaded_at)));
}

function normalizeDateForSort(value) {
  const text = String(value || '');
  const compact = text.match(/^(\d{4})(\d{2})(\d{2})$/u);
  if (compact) return `${compact[1]}-${compact[2]}-${compact[3]}T00:00:00Z`;
  return text;
}

function uniqueByVideoId(videos) {
  const seen = new Set();
  const out = [];
  for (const video of videos) {
    const id = String(video?.video_id || '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(video);
  }
  return out;
}

function uniqueStrings(values) {
  return [...new Set(values.filter(Boolean).map((value) => String(value)))];
}

function buildPodcastCollection(title, videos) {
  const items = sortVideos(uniqueByVideoId(videos));
  const playlistUrl = items.map((item) => extractPlaylistUrl(item.description)).find(Boolean) || null;
  return {
    title,
    playlist_url: playlistUrl,
    videos: items
  };
}

async function main() {
  const profile = readJson(PROFILE_PATH);
  const articlesData = readJson(ARTICLES_PATH);
  const prevMedia = readJsonIfExists(MEDIA_PATH, {});

  const youtubeChannelLinks = (profile.links || []).filter(isYoutubeChannelLink);
  const youtubeChannelUrls = uniqueStrings(youtubeChannelLinks.map((item) => item.url));
  const channelUrl = youtubeChannelUrls[0] || DEFAULT_YOUTUBE_CHANNEL_URL;
  const studioChannelUrl = youtubeChannelUrls.find((url) => url !== channelUrl) || STUDIO_CHANNEL_URL;
  const channelId = extractYoutubeChannelId(channelUrl);
  const studioChannelId = extractYoutubeChannelId(studioChannelUrl);

  let latestVideo = null;
  let channelVideos = [];
  if (channelId) {
    try {
      const xml = await fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`);
      channelVideos = parseYoutubeEntries(xml, 20, channelUrl);
      latestVideo = channelVideos[0] || null;
    } catch (error) {
      if (process.env.MYPAGE_STRICT_REFRESH) throw error;
      latestVideo = null;
      channelVideos = [];
    }
  }

  if (process.env.MYPAGE_STRICT_REFRESH && !channelVideos.length) throw new Error("Empty main YouTube feed");
  const playlistMeta = readJsonIfExists(KURONEKO_PLAYLIST_META_PATH, null);
  const kuronekoPlaylist = normalizeKuronekoPlaylist(playlistMeta) || prevMedia.playlist_kuroneko || null;
  const kuronekoIds = new Set((kuronekoPlaylist?.videos || []).map((v) => v.video_id).filter(Boolean));
  const channelMetaVideos = normalizeChannelMeta(readJsonIfExists(CHANNEL_META_PATH, null), channelUrl);
  channelVideos = uniqueByVideoId([
    ...channelVideos,
    ...channelMetaVideos,
    ...(prevMedia.channel_videos_ja || []).filter((video) => video.channel_url === channelUrl)
  ]).filter((v) => !kuronekoIds.has(v.video_id));
  latestVideo = channelVideos[0] || null;

  let studioVideos = [];
  if (studioChannelId) {
    try {
      const xml = await fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${studioChannelId}`);
      studioVideos = parseYoutubeEntries(xml, 30, studioChannelUrl);
    } catch (error) {
      if (process.env.MYPAGE_STRICT_REFRESH) throw error;
      studioVideos = [];
    }
  }
  if (process.env.MYPAGE_STRICT_REFRESH && !studioVideos.length) throw new Error("Empty studio YouTube feed");
  const studioMetaVideos = normalizeChannelMeta(readJsonIfExists(STUDIO_CHANNEL_META_PATH, null), studioChannelUrl);
  studioVideos = uniqueByVideoId([
    ...studioVideos,
    ...studioMetaVideos,
    ...[...(prevMedia.channel_videos_ja || []), ...(prevMedia.channel_videos_en || [])].filter((video) => video.channel_url === studioChannelUrl)
  ]);

  const studioPodcastJa = studioVideos.filter((video) => {
    const title = String(video.title || '');
    return title.includes(PODCAST_JA_TITLE) || title.includes(PODCAST_JA_ALT_TITLE);
  });
  const studioPodcastEn = studioVideos.filter((video) => String(video.title || '').includes(PODCAST_EN_TITLE));
  const studioRegularVideos = studioVideos.filter((video) => !isPodcastTitle(video.title));
  const studioJaVideos = studioRegularVideos.filter((video) => hasJapanese(video.title));
  const studioEnVideos = studioRegularVideos.filter((video) => !hasJapanese(video.title));

  const channelVideosJa = sortVideos(uniqueByVideoId([...channelVideos, ...studioJaVideos]))
    .filter((video) => !isKuronekoTitle(video.title));
  const channelVideosEn = sortVideos(uniqueByVideoId([...channelVideos, ...studioEnVideos]))
    .filter((video) => !isKuronekoTitle(video.title));
  const latestVideoJa = channelVideosJa[0] || null;
  const latestVideoEn = channelVideosEn[0] || null;

  const podcastsJa = buildPodcastCollection(PODCAST_JA_TITLE, studioPodcastJa);
  const podcastsEn = buildPodcastCollection(PODCAST_EN_TITLE, studioPodcastEn);

  const items = Array.isArray(articlesData.items) ? articlesData.items : [];
  const targets = items.slice(0, 24);

  for (const item of targets) {
    const ogp = await fetchArticleOgp(item.url);
    item.thumbnail_url = ogp.og_image || item.thumbnail_url || null;
    item.og_title = ogp.og_title || item.og_title || null;
    item.og_description = ogp.og_description || item.og_description || null;
    item.og_url = ogp.og_url || item.og_url || null;
  }

  writeJson(ARTICLES_PATH, { items });

  const media = {
    youtube_channel_url: channelUrl,
    youtube_channel_urls: youtubeChannelUrls,
    youtube_studio_channel_url: studioChannelUrl,
    latest_video: latestVideoJa,
    latest_video_ja: latestVideoJa,
    latest_video_en: latestVideoEn,
    channel_videos: channelVideosJa,
    channel_videos_ja: channelVideosJa,
    channel_videos_en: channelVideosEn,
    videos: channelVideosJa,
    videos_ja: channelVideosJa,
    videos_en: channelVideosEn,
    podcasts_ja: podcastsJa,
    podcasts_en: podcastsEn,
    playlist_kuroneko: kuronekoPlaylist
  };
  writeJson(MEDIA_PATH, media);

  console.log('enrich:media success');
  console.log(
    `youtube_channel: ${latestVideo ? 'fetched' : 'not-found'}, channel_videos_ja: ${channelVideosJa.length}, channel_videos_en: ${channelVideosEn.length}, podcast_ja: ${podcastsJa.videos.length}, podcast_en: ${podcastsEn.videos.length}, playlist_videos: ${kuronekoPlaylist?.videos?.length || 0}, article_thumbnails_checked: ${targets.length}`
  );
}

main();
