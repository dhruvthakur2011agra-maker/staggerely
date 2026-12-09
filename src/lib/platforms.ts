export type PlatformId =
  | "instagram"
  | "youtube"
  | "tiktok"
  | "facebook"
  | "x"
  | "telegram"
  | "spotify"
  | "threads"
  | "linkedin"
  | "twitch"
  | "kick"
  | "discord"
  | "snapchat"
  | "pinterest"
  | "reddit"
  | "quora"
  | "soundcloud"
  | "audiomack"
  | "applemusic"
  | "deezer"
  | "tidal"
  | "shazam"
  | "mixcloud"
  | "vimeo"
  | "dailymotion"
  | "rumble"
  | "tumblr"
  | "vk"
  | "whatsapp"
  | "bluesky"
  | "medium"
  | "github"
  | "steam"
  | "clubhouse"
  | "google"
  | "website"
  | "other";

export type Platform = { id: PlatformId; name: string; color: string; keywords: RegExp };

const w = (s: string) => new RegExp(`(^|[^a-z0-9])(${s})([^a-z0-9]|$)`, "i");

// Order matters: more specific platforms are checked first.
export const PLATFORMS: Platform[] = [
  {
    id: "instagram",
    name: "Instagram",
    color: "#E4405F",
    keywords: w("instagram|insta|ig|instagr\\.am"),
  },
  { id: "youtube", name: "YouTube", color: "#FF0000", keywords: w("youtube|youtu\\.be|yt|shorts") },
  { id: "tiktok", name: "TikTok", color: "#25F4EE", keywords: w("tiktok|tik tok|tt") },
  { id: "facebook", name: "Facebook", color: "#1877F2", keywords: w("facebook|fb|fb\\.watch") },
  { id: "threads", name: "Threads", color: "#FFFFFF", keywords: w("threads") },
  {
    id: "x",
    name: "X / Twitter",
    color: "#FFFFFF",
    keywords: w("twitter|tweet|tweets|retweets?|x\\.com|x"),
  },
  { id: "telegram", name: "Telegram", color: "#26A5E4", keywords: w("telegram|t\\.me|tg") },
  { id: "spotify", name: "Spotify", color: "#1DB954", keywords: w("spotify") },
  { id: "linkedin", name: "LinkedIn", color: "#0A66C2", keywords: w("linkedin") },
  { id: "twitch", name: "Twitch", color: "#9146FF", keywords: w("twitch") },
  { id: "kick", name: "Kick", color: "#53FC18", keywords: w("kick|kick\\.com") },
  { id: "discord", name: "Discord", color: "#5865F2", keywords: w("discord") },
  { id: "snapchat", name: "Snapchat", color: "#FFFC00", keywords: w("snapchat|snap") },
  { id: "pinterest", name: "Pinterest", color: "#E60023", keywords: w("pinterest|pin\\.it") },
  { id: "reddit", name: "Reddit", color: "#FF4500", keywords: w("reddit") },
  { id: "quora", name: "Quora", color: "#B92B27", keywords: w("quora") },
  { id: "soundcloud", name: "SoundCloud", color: "#FF5500", keywords: w("soundcloud") },
  { id: "audiomack", name: "Audiomack", color: "#FFA200", keywords: w("audiomack") },
  {
    id: "applemusic",
    name: "Apple Music",
    color: "#FA243C",
    keywords: w("apple music|music\\.apple"),
  },
  { id: "deezer", name: "Deezer", color: "#A238FF", keywords: w("deezer") },
  { id: "tidal", name: "Tidal", color: "#FFFFFF", keywords: w("tidal") },
  { id: "shazam", name: "Shazam", color: "#0088FF", keywords: w("shazam") },
  { id: "mixcloud", name: "Mixcloud", color: "#5000FF", keywords: w("mixcloud") },
  { id: "vimeo", name: "Vimeo", color: "#1AB7EA", keywords: w("vimeo") },
  { id: "dailymotion", name: "Dailymotion", color: "#0A9DFF", keywords: w("dailymotion") },
  { id: "rumble", name: "Rumble", color: "#85C742", keywords: w("rumble") },
  { id: "tumblr", name: "Tumblr", color: "#36465D", keywords: w("tumblr") },
  { id: "vk", name: "VK", color: "#0077FF", keywords: w("vk|vkontakte|vk\\.com") },
  { id: "whatsapp", name: "WhatsApp", color: "#25D366", keywords: w("whatsapp") },
  { id: "bluesky", name: "Bluesky", color: "#1185FE", keywords: w("bluesky|bsky") },
  { id: "medium", name: "Medium", color: "#FFFFFF", keywords: w("medium\\.com") },
  { id: "github", name: "GitHub", color: "#FFFFFF", keywords: w("github") },
  { id: "steam", name: "Steam", color: "#66C0F4", keywords: w("steam") },
  { id: "clubhouse", name: "Clubhouse", color: "#F1EFE3", keywords: w("clubhouse") },
  { id: "google", name: "Google", color: "#4285F4", keywords: w("google|gmb|maps") },
  {
    id: "website",
    name: "Website Traffic",
    color: "#22D3EE",
    keywords: w("website|traffic|web traffic|seo"),
  },
];

export const OTHER: Platform = { id: "other", name: "Other", color: "#94A3B8", keywords: /$^/ };

export const CUSTOMER_PLATFORM_IDS = [
  "instagram",
  "facebook",
  "youtube",
  "tiktok",
  "x",
  "snapchat",
  "telegram",
  "twitch",
  "discord",
  "spotify",
] as const;
export type CustomerPlatformId = (typeof CUSTOMER_PLATFORM_IDS)[number];
export const CUSTOMER_PLATFORMS = CUSTOMER_PLATFORM_IDS.map(
  (id) => PLATFORMS.find((p) => p.id === id) ?? OTHER,
);

export function platformById(id: string | undefined): Platform {
  return PLATFORMS.find((p) => p.id === id) ?? OTHER;
}

/** Detect the platform from a link, service name or category. */
export function detectPlatform(...texts: (string | null | undefined)[]): Platform {
  for (const raw of texts) {
    if (!raw) continue;
    const t = raw.toLowerCase();
    for (const p of PLATFORMS) if (p.keywords.test(t)) return p;
  }
  return OTHER;
}
