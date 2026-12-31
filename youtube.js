const YT_API = "https://www.googleapis.com/youtube/v3";
const MAX_RESULTS_PER_PAGE = 100;
const MAX_TOTAL_COMMENTS = 10000;

function extractVideoId(urlOrId) {
  const value = urlOrId.trim();
  let url;
  try {
    url = new URL(value);
  } catch {
    return value || null;
  }
  if (["www.youtube.com", "youtube.com", "m.youtube.com"].includes(url.hostname)) {
    return url.searchParams.get("v");
  }
  if (url.hostname === "youtu.be") return url.pathname.slice(1) || null;
  return value;
}

async function youtubeGet(endpoint, params) {
  const query = new URLSearchParams({ ...params, key: YOUTUBE_API_KEY });
  // The key only accepts this page's full URL (e.g. cacosted.github.io/ruleta-de-nombres/*);
  // by default browsers send just the origin to other sites, which the restriction rejects.
  const res = await fetch(`${YT_API}/${endpoint}?${query}`, { referrerPolicy: "no-referrer-when-downgrade" });
  const data = await res.json();
  if (!res.ok) {
    const error = new Error(`YouTube API (${res.status}): ${data.error?.message || "error desconocido"}`);
    error.reason = data.error?.errors?.[0]?.reason;
    throw error;
  }
  return data;
}

// Accepts "@handle", "handle", a channel ID, or any youtube.com/@handle or /channel/ID URL.
function parseChannel(input) {
  const value = input.trim();
  let path = value;
  try {
    path = new URL(value).pathname.slice(1);
  } catch {
    // not a URL
  }
  const [first, second] = path.split("/");
  if (first === "channel" && second) return { id: second };
  if (/^UC[\w-]{22}$/.test(first)) return { id: first };
  if (!first) return null;
  return { forHandle: first.startsWith("@") ? first : `@${first}` };
}

// YouTube keeps one hidden playlist per upload type: the channel ID with "UC" replaced by
// UULF (long videos), UULV (live streams) or UUSH (Shorts). Undocumented, but the API serves them.
const NON_SHORTS_PLAYLISTS = ["UULF", "UULV"];

async function fetchPlaylistVideos(playlistId, count) {
  const videos = [];
  let pageToken;
  try {
    do {
      const data = await youtubeGet("playlistItems", {
        part: "snippet,contentDetails",
        playlistId,
        maxResults: Math.min(50, count - videos.length),
        ...(pageToken && { pageToken }),
      });
      for (const { snippet, contentDetails } of data.items) {
        videos.push({
          id: contentDetails.videoId,
          date: contentDetails.videoPublishedAt,
          title: snippet.title,
          thumbnail: (snippet.thumbnails.medium || snippet.thumbnails.default)?.url ?? "",
        });
      }
      pageToken = data.nextPageToken;
    } while (pageToken && videos.length < count);
  } catch (error) {
    // The playlist doesn't exist when the channel has no uploads of that type.
    if (error.reason === "playlistNotFound") return [];
    throw error;
  }
  return videos;
}

// The channel's newest videos, without Shorts: [{ id, date, title, thumbnail }].
async function fetchChannelVideos(channelInput, count) {
  const channel = parseChannel(channelInput);
  if (!channel) throw new Error("Escribe el canal (@usuario o URL).");

  const channels = await youtubeGet("channels", { part: "id", ...channel });
  const channelId = channels.items?.[0]?.id;
  if (!channelId) throw new Error(`No se encontró el canal "${channelInput}".`);

  const suffix = channelId.slice(2);
  const lists = await Promise.all(
    NON_SHORTS_PLAYLISTS.map((prefix) => fetchPlaylistVideos(prefix + suffix, count))
  );
  const videos = lists.flat();
  if (videos.length === 0) throw new Error(`"${channelInput}" no tiene videos que no sean shorts.`);

  return videos.sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, count);
}

async function fetchLatestVideoIds(channelInput, count) {
  return (await fetchChannelVideos(channelInput, count)).map((video) => video.id);
}

// Map of video ID -> number of comments; videos with comments turned off are left out.
async function fetchCommentCounts(videoIds) {
  const batches = [];
  for (let i = 0; i < videoIds.length; i += 50) batches.push(videoIds.slice(i, i + 50));
  const pages = await Promise.all(
    batches.map((ids) => youtubeGet("videos", { part: "statistics", id: ids.join(","), maxResults: 50 }))
  );
  return new Map(
    pages
      .flatMap((page) => page.items)
      .filter((video) => video.statistics.commentCount !== undefined)
      .map((video) => [video.id, Number(video.statistics.commentCount)])
  );
}

async function fetchAllComments(videoId) {
  const comments = [];
  let pageToken;
  do {
    const data = await youtubeGet("commentThreads", {
      part: "snippet",
      videoId,
      order: "time",
      maxResults: Math.min(MAX_RESULTS_PER_PAGE, MAX_TOTAL_COMMENTS - comments.length),
      ...(pageToken && { pageToken }),
    });
    for (const item of data.items) {
      const snippet = item.snippet.topLevelComment.snippet;
      comments.push({
        author: snippet.authorDisplayName,
        text: snippet.textOriginal || htmlToText(snippet.textDisplay),
      });
    }
    pageToken = data.nextPageToken;
  } while (pageToken && comments.length < MAX_TOTAL_COMMENTS);
  return comments;
}

// textDisplay comes as HTML (<br>, links, entities); DOMParser never runs its scripts.
function htmlToText(html) {
  const doc = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, "\n"), "text/html");
  return doc.body.textContent.trim();
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// JS `\b` only knows ASCII, so "extrañaba" would never match; use Unicode letter boundaries.
function keywordPattern(keywords) {
  const alternatives = keywords.map((kw) => escapeRegExp(kw.toLowerCase())).join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{N}_])`, "u");
}

// Returns [{ name, comment }], one per author: their newest comment that matched.
async function collectUsernames(videos, keywords) {
  if (keywords.length === 0) return [];
  const pattern = keywordPattern(keywords);
  const usernames = new Map();
  for (const video of videos) {
    const videoId = extractVideoId(video);
    if (!videoId) continue;
    let comments;
    try {
      comments = await fetchAllComments(videoId);
    } catch (error) {
      // A channel's latest uploads can include videos or premieres with comments turned off.
      if (error.reason === "commentsDisabled") continue;
      throw error;
    }
    for (const comment of comments) {
      if (usernames.has(comment.author)) continue;
      if (pattern.test(comment.text.toLowerCase())) usernames.set(comment.author, comment.text);
    }
  }
  return [...usernames].map(([name, comment]) => ({ name, comment }));
}

async function fetchChannelInfo(video) {
  const videoId = extractVideoId(video);
  if (!videoId) return null;

  const videos = await youtubeGet("videos", { part: "snippet", id: videoId });
  if (videos.items.length === 0) return null;
  const { channelId, channelTitle } = videos.items[0].snippet;

  const channels = await youtubeGet("channels", { part: "snippet", id: channelId });
  const thumbs = channels.items[0]?.snippet.thumbnails ?? {};
  const avatar = (thumbs.medium || thumbs.default)?.url ?? "";
  return { title: channelTitle, avatar };
}
