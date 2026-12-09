import { describe, expect, it } from "vitest";
import { detectPlatform } from "@/lib/platforms";

describe("detectPlatform", () => {
  it("detects from links", () => {
    expect(detectPlatform("https://www.instagram.com/reel/abc").id).toBe("instagram");
    expect(detectPlatform("https://youtu.be/xyz").id).toBe("youtube");
    expect(detectPlatform("https://x.com/user/status/1").id).toBe("x");
    expect(detectPlatform("https://t.me/channel").id).toBe("telegram");
  });
  it("detects from service names", () => {
    expect(detectPlatform("TikTok Views [Fast]").id).toBe("tiktok");
    expect(detectPlatform("Twitter Retweets").id).toBe("x");
    expect(detectPlatform("Spotify Plays").id).toBe("spotify");
  });
  it("does not match partial words", () => {
    expect(detectPlatform("Express delivery").id).toBe("other");
  });
});
