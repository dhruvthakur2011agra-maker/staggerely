import { siInstagram, siYoutube, siTiktok, siFacebook, siX, siTelegram, siSpotify, siThreads, siTwitch, siKick, siDiscord, siSnapchat, siPinterest, siReddit, siQuora, siSoundcloud, siAudiomack, siApplemusic, siDeezer, siTidal, siShazam, siMixcloud, siVimeo, siDailymotion, siRumble, siTumblr, siVk, siWhatsapp, siBluesky, siMedium, siGithub, siSteam, siClubhouse, siGoogle } from "simple-icons";
import { Globe, Linkedin, Sparkles } from "lucide-react";
import type { Platform, PlatformId } from "@/lib/platforms";
import { cn } from "@/lib/utils";

const PATHS: Partial<Record<PlatformId, string>> = {
  instagram: siInstagram.path, youtube: siYoutube.path, tiktok: siTiktok.path, facebook: siFacebook.path, x: siX.path,
  telegram: siTelegram.path, spotify: siSpotify.path, threads: siThreads.path, twitch: siTwitch.path, kick: siKick.path,
  discord: siDiscord.path, snapchat: siSnapchat.path, pinterest: siPinterest.path, reddit: siReddit.path, quora: siQuora.path,
  soundcloud: siSoundcloud.path, audiomack: siAudiomack.path, applemusic: siApplemusic.path, deezer: siDeezer.path,
  tidal: siTidal.path, shazam: siShazam.path, mixcloud: siMixcloud.path, vimeo: siVimeo.path, dailymotion: siDailymotion.path,
  rumble: siRumble.path, tumblr: siTumblr.path, vk: siVk.path, whatsapp: siWhatsapp.path, bluesky: siBluesky.path,
  medium: siMedium.path, github: siGithub.path, steam: siSteam.path, clubhouse: siClubhouse.path, google: siGoogle.path,
};

export function PlatformIcon({ platform, className }: { platform: Platform; className?: string }) {
  const path = PATHS[platform.id];
  return (
    <span className={cn("platform-tile inline-flex size-10 shrink-0 items-center justify-center rounded-xl", className)} style={{ ["--brand" as string]: platform.color }} aria-hidden>
      {path ? <svg viewBox="0 0 24 24" className="size-[52%]" fill="currentColor"><path d={path} /></svg>
        : platform.id === "linkedin" ? <Linkedin className="size-[52%]" />
        : platform.id === "website" ? <Globe className="size-[52%]" /> : <Sparkles className="size-[52%]" />}
    </span>
  );
}
