import { describe, expect, it } from "vitest";
import directoryConfig from "../../../src/shared/directory-config.json";
import { lobbyLine, paceSay, speakerOf, type LobbyChatConfig } from "../../../src/shared/lobby-chat";
import type { MaskConfig } from "../../../src/shared/mask";
import roomConfig from "../../../src/shared/room-config.json";

/**
 * What is said in the lobby, to whoever is looking at the list of rooms
 * (design/lobby-chat.md). The directory passes a line on and keeps none.
 */
const config: LobbyChatConfig = directoryConfig.chat;
const mask: MaskConfig = { anywhere: ["badword"], whole: [], spared: [] };
const NOW = 1_000_000;

describe("a line said in the lobby", () => {
  it("is the speaker's name and what they said, each cleaned and cut", () => {
    expect(lobbyLine("  반짝이는   판다 ", " 오목  하실 분?\n", config, roomConfig, mask)).toEqual({ nick: "반짝이는 판다", text: "오목 하실 분?" });
    const long = lobbyLine("가".repeat(40), "나".repeat(500), config, roomConfig, mask);
    expect(Array.from(long?.nick ?? "")).toHaveLength(roomConfig.nickMaxLength);
    expect(Array.from(long?.text ?? "")).toHaveLength(config.maxLength);
  });

  it("is nothing without a name or without words, or where either is not text", () => {
    expect(lobbyLine("", "안녕", config, roomConfig, mask)).toBeNull();
    expect(lobbyLine("판다", "   ", config, roomConfig, mask)).toBeNull();
    expect(lobbyLine(3, "안녕", config, roomConfig, mask)).toBeNull();
    expect(lobbyLine("판다", { text: "안녕" }, config, roomConfig, mask)).toBeNull();
  });

  it("has the words strangers are not shown covered, in the name as in the line", () => {
    // whoever reads the lobby did not choose who is in it, as in a room on the list
    expect(lobbyLine("BadWord king", "you badword", config, roomConfig, mask)).toEqual({ nick: "******* king", text: "you *******" });
  });
});

describe("how fast one speaker may talk in the lobby", () => {
  it("is slower than in a room, where everyone was asked in or came to play", () => {
    expect(config.burst).toBeLessThan(5);
    expect(config.maxLength).toBeLessThanOrEqual(120);
  });

  it("takes so many lines in a short while and no more, and gives the room back when the while is over", () => {
    let pace = undefined;
    for (let i = 0; i < config.burst; i++) {
      const said = paceSay(pace, NOW + i, config);
      expect(said.ok).toBe(true);
      pace = said.pace;
    }
    const refused = paceSay(pace, NOW + config.burst, config);
    expect(refused.ok).toBe(false);
    // a line that is refused counts against nobody
    expect(refused.pace).toEqual(pace);
    expect(paceSay(pace, NOW + config.windowSeconds * 1000, config).ok).toBe(true);
  });

  it("stops a speaker who keeps to the short allowance window after window", () => {
    let pace = undefined;
    let said = 0;
    // a line every second and a half, for as long as the long window lasts
    for (let at = NOW; at < NOW + config.sustained.windowSeconds * 1000; at += 1500) {
      const next = paceSay(pace, at, config);
      if (next.ok) said += 1;
      pace = next.pace;
    }
    expect(said).toBe(config.sustained.burst);
  });
});

describe("the number a speaker is known by on the pages that hear them", () => {
  it("is taken from a digest, the same for the same one and no secret of it", () => {
    const one = speakerOf("00ff10a2b3c4d5e6f7");
    expect(one).toBe(speakerOf("00ff10a2ffffffffff"));
    expect(one).not.toBe(speakerOf("10ff10a2b3c4d5e6f7"));
    expect(Number.isInteger(one) && one >= 0).toBe(true);
    // the highest digits: still a number a page can hold exactly and send back
    expect(Number.isSafeInteger(speakerOf("ffffffffffff"))).toBe(true);
    // what is no digest gives a number all the same
    expect(speakerOf("")).toBe(0);
    expect(speakerOf("zz")).toBe(0);
  });
});
