import { describe, expect, it } from "vitest";
import { GAMES, GAME_IDS, type GameId } from "../../../src/shared/games";
import { FALLBACK_LANG, LANGS, type Lang } from "../../../src/shared/lang";
import chatConfig from "../../../src/shared/chat-config.json";
import directoryConfig from "../../../src/shared/directory-config.json";
import numbersConfig from "../../../src/shared/numbers-config.json";
import roomConfig from "../../../src/shared/room-config.json";
import { appHead, appNoScript, escapeHtml, gamePath, homePath, inviteFiles, playPath, privacyPath, renderTag, siteAddresses, siteFiles, type Sheets, type SiteFile } from "../../../src/shared/site/pages";
import { NEWS_MARK, newsMark, unreadNews } from "../../../src/shared/site/news-mark";
import { NEWS, NEWS_WORDS } from "../../../src/shared/site/news-words";
import { INVITED_GAME_KEY, LOBBY_GAME_PARAM, gameOfSlug, invitePath, invitePicture, newsPath, slugOf } from "../../../src/shared/site/paths";
import { langOfAddress, missingLang, missingPage } from "../../../src/shared/site/missing";
import { siteStyle } from "../../../src/shared/site/style";
import voiceConfig from "../../../src/shared/voice-config.json";
import { ORIGIN, OWNER_CODES, SITE_NAME, SITE_WORDS } from "../../../src/shared/site/words";

/** The addresses a build gives the font and the style sheet. */
const BUILT = { font: "/assets/font-abc.woff2", style: "/assets/site-abc.css" };

/** The widest a title may be to be shown whole in a search result: Hangul syllables are about twice a Latin letter. */
const TITLE_WIDTH: Record<Lang, number> = { ko: 40, en: 60 };
/** The same for the line under it. */
const DESCRIPTION_WIDTH: Record<Lang, number> = { ko: 110, en: 160 };

/** A sheet for every game: its three lines, a paragraph, then two points, one of which has signs that mean something in markup. */
function sheets(): Sheets {
  const sheet = (game: GameId, lang: Lang) => ({
    title: `${game} ${lang}`,
    brief: { goal: `goal of ${game} in ${lang}`, play: `play of ${game} & <more>`, end: `end of ${game} in ${lang}` },
    parts: [`paragraph of ${game} in ${lang}`, [`point of ${game}`, `a < b & "c" > d`]],
  });
  const written: Partial<Sheets> = {};
  for (const game of GAME_IDS) written[game] = { ko: sheet(game, "ko"), en: sheet(game, "en") };
  return written as Sheets;
}

function files(): SiteFile[] {
  return siteFiles(sheets(), BUILT);
}

/** The pages among the files, each with the address it is served at and its language. */
function pages(): { address: string; lang: Lang; body: string }[] {
  return files()
    .filter((file) => file.path.endsWith("index.html"))
    .map((file) => ({ address: `/${file.path.slice(0, -"index.html".length)}`, lang: file.path.slice(0, 2) as Lang, body: file.body }));
}

function file(path: string): string {
  const found = files().find((one) => one.path === path);
  if (found === undefined) throw new Error(`no file ${path}`);
  return found.body;
}

const one = (body: string, pattern: RegExp): string => pattern.exec(body)?.[1] ?? "";
const all = (body: string, pattern: RegExp): string[] => [...body.matchAll(pattern)].map((match) => match[1] ?? "");
const unescape = (text: string): string => text.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const title = (body: string): string => unescape(one(body, /<title>([^<]*)<\/title>/));
const description = (body: string): string => unescape(one(body, /<meta name="description" content="([^"]*)"/));
const canonical = (body: string): string => one(body, /<link rel="canonical" href="([^"]*)"/);
const alternate = (body: string, lang: string): string => one(body, new RegExp(`<link rel="alternate" hreflang="${lang}" href="([^"]*)"`));

describe("the pages a search engine reads", () => {
  it("are a page about the games, a page of rules for each game, what changed lately and the notice of what is kept, in every language", () => {
    const addresses = pages().map((page) => page.address);

    expect(addresses).toHaveLength(LANGS.length * (GAME_IDS.length + 3));
    for (const lang of LANGS) {
      expect(addresses).toContain(homePath(lang));
      expect(addresses).toContain(newsPath(lang));
      expect(addresses).toContain(privacyPath(lang));
      for (const game of GAME_IDS) expect(addresses).toContain(gamePath(lang, game));
    }
  });

  it("call 무거운 13 by its name in its address, not by its id", () => {
    expect(gamePath("en", "under-thirteen")).toBe("/en/heavy-13/");
    expect(pages().some((page) => page.address.includes("under-thirteen"))).toBe(false);
  });

  it.each(pages())("$address names itself as the address to index and is written in its language", ({ address, lang, body }) => {
    expect(canonical(body)).toBe(ORIGIN + address);
    expect(body).toContain(`<html lang="${lang}">`);
    expect(alternate(body, lang)).toBe(ORIGIN + address);
  });

  it.each(pages())("$address and the same page in every other language name each other", ({ address, lang, body }) => {
    const byAddress = new Map(pages().map((page) => [ORIGIN + page.address, page]));

    for (const other of LANGS) {
      const there = byAddress.get(alternate(body, other));
      // the page it names exists, is in that language, and names this one back
      expect(there?.lang).toBe(other);
      expect(alternate(there?.body ?? "", lang)).toBe(ORIGIN + address);
    }
    expect(byAddress.has(alternate(body, "x-default")) || alternate(body, "x-default") === `${ORIGIN}/`).toBe(true);
  });

  it.each(pages())("$address has a title and a description a search result shows whole", ({ lang, body }) => {
    expect(title(body).length).toBeGreaterThan(10);
    expect(title(body).length).toBeLessThanOrEqual(TITLE_WIDTH[lang]);
    expect(description(body).length).toBeGreaterThan(40);
    expect(description(body).length).toBeLessThanOrEqual(DESCRIPTION_WIDTH[lang]);
  });

  it("gives no two pages the same title or the same description", () => {
    const titles = pages().map((page) => title(page.body));
    const descriptions = pages().map((page) => description(page.body));

    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });

  it.each(pages())("$address has one main heading, and its structured data is sound", ({ body }) => {
    expect(all(body, /<h1>([^<]*)<\/h1>/g)).toHaveLength(1);
    const data = all(body, /<script type="application\/ld\+json">(.*?)<\/script>/g);
    expect(data).toHaveLength(1);
    expect(JSON.parse(data[0] ?? "")["@graph"].length).toBeGreaterThan(1);
  });

  it.each(GAME_IDS.flatMap((game) => LANGS.map((lang) => ({ game, lang }))))("the page of $game in $lang says its name, how many play and every line of its sheet", ({ game, lang }) => {
    const body = file(`${gamePath(lang, game).slice(1)}index.html`);

    expect(one(body, /<h1>([^<]*)<\/h1>/)).toContain(GAMES[game as GameId].title[lang]);
    expect(body).toContain(SITE_WORDS[lang].count(GAMES[game as GameId].minPlayers, GAMES[game as GameId].maxPlayers));
    expect(body).toContain(`<p>paragraph of ${game} in ${lang}</p>`);
    expect(body).toContain(`<li>point of ${game}</li>`);
    // what a sheet says is words, never markup
    expect(body).toContain("<li>a &lt; b &amp; &quot;c&quot; &gt; d</li>");
  });

  it.each(GAME_IDS.flatMap((game) => LANGS.map((lang) => ({ game, lang }))))("the page of $game in $lang says the rules in three lines before the sheet: goal, play, end", ({ game, lang }) => {
    const body = file(`${gamePath(lang, game).slice(1)}index.html`);
    const words = SITE_WORDS[lang].game.brief;

    const lines = all(body, /<div><dt>([^<]*)<\/dt><dd>[^<]*<\/dd><\/div>/g);
    const told = all(body, /<div><dt>[^<]*<\/dt><dd>([^<]*)<\/dd><\/div>/g);
    // after how many play (and the like), which come first on the page
    expect(lines.slice(-3)).toEqual([words.goal, words.play, words.end]);
    expect(told.slice(-3)).toEqual([`goal of ${game} in ${lang}`, `play of ${game} &amp; &lt;more&gt;`, `end of ${game} in ${lang}`]);
    expect(body.indexOf(`end of ${game} in ${lang}`)).toBeLessThan(body.indexOf(`<p>paragraph of ${game} in ${lang}</p>`));
    expect(body.indexOf(`goal of ${game} in ${lang}`)).toBeGreaterThan(body.indexOf(`<h2>${SITE_WORDS[lang].game.rules}</h2>`));
  });

  it.each(GAME_IDS.flatMap((game) => LANGS.map((lang) => ({ game, lang }))))("the page of $game in $lang links to every other game and to the page about them", ({ game, lang }) => {
    const links = all(file(`${gamePath(lang, game).slice(1)}index.html`), /<a [^>]*href="([^"]*)"/g);

    expect(links).toContain(homePath(lang));
    for (const other of GAME_IDS) if (other !== game) expect(links).toContain(gamePath(lang, other));
  });

  it("links from the page about the games to every game", () => {
    for (const lang of LANGS) {
      const links = all(file(`${lang}/index.html`), /<a [^>]*href="([^"]*)"/g);
      for (const game of GAME_IDS) expect(links).toContain(gamePath(lang, game));
    }
  });

  it.each(LANGS)("the page about the games in %s answers first whether the show's games can be played online, with where", (lang) => {
    const body = file(`${lang}/index.html`);
    const names = GAME_IDS.map((game) => GAMES[game].title[lang]);
    const [asked, answer] = SITE_WORDS[lang].home.online(GAME_IDS.length, names.join(", "));
    const afterQuestions = body.slice(body.indexOf(`<h2>${SITE_WORDS[lang].home.questions}</h2>`));

    // the first question under the heading is this one, and its answer is the next paragraph
    expect(one(afterQuestions, /<h3>([^<]*)<\/h3>/)).toBe(asked);
    expect(unescape(one(afterQuestions, /<h3>[^<]*<\/h3>\n<p>([^<]*)<\/p>/))).toBe(answer);
    // an answer that is quoted alone still says which site, at which address, and which games
    expect(answer).toContain(SITE_WORDS[lang].show.name);
    expect(answer).toContain(ORIGIN.replace("https://", ""));
    for (const name of names) expect(answer).toContain(name);
  });

  it("asks that question in Korean the way the show's name is typed into a search, and says which season", () => {
    const body = file("ko/index.html");

    expect(SITE_WORDS.ko.home.online(GAME_IDS.length, "")[0]).toContain("데블스플랜");
    expect(one(body, /<p class="lead">([^<]*)<\/p>/)).toContain("시즌 3");
    for (const game of GAME_IDS) expect(one(file(`${gamePath("ko", game).slice(1)}index.html`), /<p class="lead">([^<]*)<\/p>/)).toContain("시즌 3");
  });

  it.each(LANGS)("the page about the games in %s answers what to do with nobody in the lobby, with the games one player can start", (lang) => {
    const body = file(`${lang}/index.html`);
    const alone = GAME_IDS.filter((game) => GAMES[game].minPlayers === 1).map((game) => GAMES[game].title[lang]);
    const [asked, answer] = SITE_WORDS[lang].home.nobody(alone.join(", "));

    expect(alone.length).toBeGreaterThan(0);
    expect(body).toContain(`<h3>${escapeHtml(asked)}</h3>\n<p>${escapeHtml(answer)}</p>`);
    for (const name of alone) expect(answer).toContain(name);
  });

  it.each(LANGS)("the page about the games in %s gives its questions as structured data, each as the page shows it", (lang) => {
    const body = file(`${lang}/index.html`);
    const graph = JSON.parse(one(body, /<script type="application\/ld\+json">(.*?)<\/script>/))["@graph"] as { "@type": string; mainEntity?: { name: string; acceptedAnswer: { text: string } }[] }[];
    const asked = graph.find((node) => node["@type"] === "FAQPage")?.mainEntity ?? [];

    expect(asked.length).toBeGreaterThanOrEqual(5);
    for (const question of asked) {
      expect(body).toContain(`<h3>${escapeHtml(question.name)}</h3>\n<p>${escapeHtml(question.acceptedAnswer.text)}</p>`);
    }
  });

  it("takes the font and the style sheet from where the build put them", () => {
    for (const page of pages()) {
      expect(page.body).toContain(`<link rel="stylesheet" href="${BUILT.style}" />`);
      expect(page.body).toContain(`href="${BUILT.font}"`);
    }
    expect(siteStyle(BUILT.font)).toContain(`url("${BUILT.font}")`);
  });
});

describe("the page of what changed lately", () => {
  /** The page in `lang`. */
  const news = (lang: Lang): string => {
    const found = pages().find((page) => page.address === newsPath(lang));
    if (found === undefined) throw new Error(`no news in ${lang}`);
    return found.body;
  };

  it.each(pages())("$address links to it in its own language", ({ lang, body }) => {
    expect(body).toContain(`<a href="${newsPath(lang)}">${NEWS_WORDS[lang].name}</a>`);
  });

  it("has every day once, the newest first, each a real day", () => {
    const dates = NEWS.map((day) => day.date);

    expect(dates.length).toBeGreaterThan(0);
    expect(dates).toEqual([...new Set(dates)].sort().reverse());
    for (const date of dates) expect(new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10)).toBe(date);
  });

  it("says every change of every day in each language, under the day as that language writes it", () => {
    for (const lang of LANGS) {
      const body = unescape(news(lang));

      for (const { date, lines } of NEWS) {
        expect(body).toContain(`<time datetime="${date}">`);
        expect(lines.length).toBeGreaterThan(0);
        for (const line of lines) {
          expect(line[lang].trim()).not.toBe("");
          expect(body).toContain(`<li>${line[lang]}</li>`);
        }
      }
    }
    expect(news("ko")).toContain("2026년 11월 11일");
    expect(news("en")).toContain("November 11, 2026");
  });

  it("leads back to the lobby in the page's language", () => {
    for (const lang of LANGS) expect(news(lang)).toContain(`<p class="act"><a class="button" href="${playPath(lang)}">`);
  });

  it("has a mark that a line under the newest day changes, and a new day, and no day long past", () => {
    const days = [
      { date: "2026-11-25", lines: ["a", "b"] },
      { date: "2026-11-11", lines: ["c"] },
    ];

    expect(newsMark(days)).toBe("2026-11-25#2");
    expect(newsMark([{ date: "2026-11-25", lines: ["z", "a", "b"] }, days[1]!])).not.toBe(newsMark(days));
    expect(newsMark([{ date: "2026-11-26", lines: ["z"] }, ...days])).not.toBe(newsMark(days));
    expect(newsMark(days.slice(0, 1))).toBe(newsMark(days));
    expect(newsMark([])).toBe("");
    expect(newsMark(NEWS)).toBe(`${NEWS[0]!.date}#${NEWS[0]!.lines.length}`);
  });

  it("is unread by a player whose browser keeps another mark, and read once it keeps this one", () => {
    expect(unreadNews("2026-11-25#2", "2026-11-25#1", true)).toBe(true);
    expect(unreadNews("2026-11-25#2", "2026-11-14#3", false)).toBe(true);
    expect(unreadNews("2026-11-25#2", "2026-11-25#2", true)).toBe(false);
  });

  it("is unread by someone who played before a mark was kept, and no news to someone new", () => {
    expect(unreadNews("2026-11-25#2", null, true)).toBe(true);
    expect(unreadNews("2026-11-25#2", null, false)).toBe(false);
  });

  it("is never unread where the build gave no mark, as in a test", () => {
    expect(NEWS_MARK).toBe("");
    expect(unreadNews("", null, true)).toBe(false);
    expect(unreadNews("", "2026-11-25#2", true)).toBe(false);
  });
});

describe("the notice of what is kept of a visitor", () => {
  /** The notice in `lang`, as text: its markup taken off. */
  const notice = (lang: Lang): string => {
    const found = pages().find((page) => page.address === privacyPath(lang));
    if (found === undefined) throw new Error(`no notice in ${lang}`);
    return unescape(found.body.replace(/<[^>]*>/g, " "));
  };

  it.each(pages())("$address links to it in its own language", ({ lang, body }) => {
    expect(body).toContain(`<a href="${privacyPath(lang)}">`);
  });

  it("says how long an empty room is kept, as the room's settings have it", () => {
    const hours = roomConfig.emptyRoomTtlMinutes / 60;

    expect(notice("ko")).toContain(`${hours}시간`);
    expect(notice("en")).toContain(`${hours} hours`);
  });

  it("says how long a browser uses which room it was last in, as long as a room holds an away player's place", () => {
    const minutes = roomConfig.awaySlotSeconds / 60;

    expect(Number.isInteger(minutes)).toBe(true);
    expect(notice("ko")).toContain(`${minutes}분 안에 다시 오면`);
    expect(notice("en")).toContain(`if you return within ${minutes} minutes`);
  });

  it("says the four words a browser tells of whether it came before, with the week as the numbers' settings have it", () => {
    expect(notice("ko")).toContain(`「처음 옴」, 「어제 옴」, 「${numbersConfig.weekDays}일 안에 옴」, 「더 오래전에 옴」`);
    expect(notice("en")).toContain(`"new", "came yesterday", "came within ${numbersConfig.weekDays} days" or "came longer ago"`);
  });

  it("says how many lines a report keeps and how many words to the maker are kept, as the settings have them", () => {
    for (const lang of LANGS) {
      expect(notice(lang)).toMatch(new RegExp(`\\b${chatConfig.flag.lines}\\b`));
      expect(notice(lang)).toMatch(new RegExp(`\\b${directoryConfig.feedback.keep}\\b`));
    }
  });

  it("says how many faults of a page wait in a browser and how many are kept, as the settings have them", () => {
    const { each, keep } = directoryConfig.faults;

    expect(notice("ko")).toContain(`이 브라우저에 최대 ${each}건을 둡니다`);
    expect(notice("ko")).toContain(`최근 ${keep}건까지`);
    expect(notice("en")).toContain(`up to ${each} wait in this browser`);
    expect(notice("en")).toContain(`the latest ${keep} different errors`);
  });

  it("names whose servers a browser asks when voice chat connects", () => {
    // stun:stun.cloudflare.com:3478 is Cloudflare's, stun:stun.l.google.com:19302 Google's: a server added to the settings has to be named here too
    const owners = voiceConfig.stunUrls.map((url) => url.split(":")[1]?.split(".").slice(-2)[0] ?? "");

    expect(owners.every((owner) => owner !== "")).toBe(true);
    for (const lang of LANGS) for (const owner of owners) expect(notice(lang).toLowerCase()).toContain(owner);
  });

  it("says voice chat is for rooms off the list only while that is so", () => {
    expect(voiceConfig.listedRooms).toBe(false);
    expect(notice("ko")).toContain("비공개 방에서만");
    expect(notice("en")).toContain("only in a private room");
  });
});

describe("what tells a crawler where the pages are", () => {
  it("lists every page and the game's own page in the sitemap, once each", () => {
    const listed = all(file("sitemap.xml"), /<loc>([^<]*)<\/loc>/g);

    expect([...listed].sort()).toEqual([`${ORIGIN}/`, ...pages().map((page) => ORIGIN + page.address)].sort());
    expect(siteAddresses()).toHaveLength(listed.length);
  });

  it("gives each address in the sitemap the same other languages its page names", () => {
    const sitemap = file("sitemap.xml");

    for (const page of pages()) {
      const entry = one(sitemap, new RegExp(`<loc>${ORIGIN}${page.address}</loc>([\\s\\S]*?)</url>`));
      for (const lang of [...LANGS, "x-default"]) expect(entry).toContain(`hreflang="${lang}" href="${alternate(page.body, lang)}"`);
    }
  });

  it("lets every crawler read everything, and says where the sitemap is", () => {
    expect(file("robots.txt")).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
  });

  it("names every page in llms.txt", () => {
    for (const page of pages()) expect(file("llms.txt")).toContain(`(${ORIGIN}${page.address})`);
  });
});

describe("the head of the game's own page", () => {
  const head = appHead().map(renderTag).join("\n");

  it("names / as the address to index and as the page for a reader of neither language", () => {
    expect(canonical(head)).toBe(`${ORIGIN}/`);
    expect(alternate(head, "x-default")).toBe(`${ORIGIN}/`);
  });

  it("names the page about the games in every language, which names it back", () => {
    for (const lang of LANGS) {
      expect(alternate(head, lang)).toBe(ORIGIN + homePath(lang));
      expect(alternate(file(`${lang}/index.html`), "x-default")).toBe(`${ORIGIN}/`);
    }
  });

  it("has a title of its own and says how many games there are", () => {
    expect(pages().map((page) => title(page.body))).not.toContain(title(head));
    expect(description(head)).toContain(String(GAME_IDS.length));
    expect(JSON.parse(one(head, /<script type="application\/ld\+json">(.*?)<\/script>/))["@graph"]).toHaveLength(2);
  });

  it("carries each code a search engine's console looks for to know the site's owner", () => {
    expect(Object.keys(OWNER_CODES)).toEqual(["google-site-verification", "naver-site-verification", "msvalidate.01"]);
    for (const [name, code] of Object.entries(OWNER_CODES)) expect(head).toContain(`<meta name="${name}" content="${code}" />`);
  });

  it("links a reader without the script to the page about the games, in every language", () => {
    for (const lang of LANGS) expect(appNoScript()).toContain(`<a href="${homePath(lang)}">`);
  });
});

describe("what a phone reads to keep the game on its home screen", () => {
  const manifest = (): Record<string, unknown> => JSON.parse(file("manifest.webmanifest")) as Record<string, unknown>;
  const LINK = '<link rel="manifest" href="/manifest.webmanifest" />';

  it("opens the game's own page under the site's name, sideways and over the whole screen", () => {
    expect(manifest()).toMatchObject({ name: SITE_NAME, start_url: "/", scope: "/", display: "fullscreen", orientation: "landscape" });
  });

  it("has a picture at each size a home screen asks for, and one a phone may cut to its own shape", () => {
    const icons = manifest().icons as { src: string; sizes: string; type: string; purpose?: string }[];

    expect(icons.filter((icon) => icon.purpose !== "maskable").map((icon) => icon.sizes)).toEqual(["192x192", "512x512"]);
    expect(icons.filter((icon) => icon.purpose === "maskable").map((icon) => icon.sizes)).toEqual(["512x512"]);
    for (const icon of icons) expect(icon).toMatchObject({ src: expect.stringMatching(/^\/icon-[a-z0-9-]+\.png$/), type: "image/png" });
    expect(new Set(icons.map((icon) => icon.src)).size).toBe(icons.length);
  });

  it("is named in the head of the game's own page and of every page", () => {
    expect(appHead().map(renderTag).join("\n")).toContain(LINK);
    for (const page of pages()) expect(page.body).toContain(LINK);
  });

  it("does not name the show: its name is what stands under the picture on a home screen", () => {
    expect(file("manifest.webmanifest")).not.toMatch(/데블스|Devil/);
  });
});

describe("the pages links of invitation go through", () => {
  const meta = (body: string, property: string): string => unescape(one(body, new RegExp(`<meta property="${property}" content="([^"]*)"`)));
  /** Each such page with the game and the language it is for. */
  const invites = LANGS.flatMap((lang) => GAME_IDS.map((game) => ({ lang, game, body: inviteFiles().find((made) => `/${made.path}` === `${invitePath(lang, game)}index.html`)?.body ?? "" })));

  it("are one for each game in each language, at the address a link is made with", () => {
    expect(inviteFiles()).toHaveLength(LANGS.length * GAME_IDS.length);
    for (const invite of invites) expect(invite.body, invitePath(invite.lang, invite.game)).not.toBe("");
  });

  it("name the game in an address as its page of rules does", () => {
    for (const game of GAME_IDS) expect(invitePath("ko", game)).toBe(`/i/ko/${slugOf(game)}/`);
    expect(invitePath("en", "under-thirteen")).not.toContain("under-thirteen");
  });

  it("give a messenger the game's name, what it is about and a picture of its own", () => {
    for (const { lang, game, body } of invites) {
      expect(meta(body, "og:title")).toContain(GAMES[game].title[lang]);
      expect(meta(body, "og:description")).toContain(GAMES[game].summary[lang]);
      expect(meta(body, "og:image")).toBe(ORIGIN + invitePicture(lang, game));
      expect(meta(body, "og:url")).toBe(ORIGIN + invitePath(lang, game));
      expect(body).toContain(`<html lang="${lang}">`);
    }
  });

  it("have a picture each, no two the same", () => {
    const pictures = invites.map(({ lang, game }) => invitePicture(lang, game));

    expect(new Set(pictures).size).toBe(pictures.length);
  });

  it("go on to the game's own page with whatever follows the #, and keep nothing of themselves to come back to", () => {
    for (const { body } of invites) expect(body).toContain('location.replace("/" + location.hash);</script>');
  });

  it("leave which game they are for where the game's page reads it, and go on even where nothing can be left", () => {
    for (const { game, body } of invites) {
      expect(body).toContain(`<script>try{sessionStorage.setItem("${INVITED_GAME_KEY}","${game}")}catch(e){}location.replace(`);
    }
  });

  it("ask a search engine to leave them out, and are not in the sitemap", () => {
    for (const { lang, game, body } of invites) {
      expect(body).toContain('<meta name="robots" content="noindex" />');
      expect(file("sitemap.xml")).not.toContain(invitePath(lang, game));
    }
  });

  it("do not name the show: they are the card a shared link shows", () => {
    for (const { body } of invites) {
      expect(body).not.toMatch(/데블스|Devil/);
    }
  });

  it("write a game's name and summary as text, not as markup", () => {
    for (const { body } of invites) expect(body).not.toMatch(/content="[^"]*[<>][^"]*"/);
  });
});

describe("the way from a page of rules to the lobby", () => {
  it("opens the lobby on the rooms of the game the page is about, in the page's language", () => {
    for (const lang of LANGS) {
      for (const game of GAME_IDS) {
        const body = file(`${gamePath(lang, game).slice(1)}index.html`);
        const links = all(body, /<a class="button" href="([^"]*)"/g).map(unescape);

        expect(links, gamePath(lang, game)).toContain(playPath(lang, game));
        expect(body).toContain(escapeHtml(SITE_WORDS[lang].game.play(GAMES[game].title[lang])));
      }
    }
  });

  it("names the game after the ? as its page of rules is named, and the lobby reads that name back", () => {
    for (const game of GAME_IDS) {
      const asked = new URL(playPath("ko", game), ORIGIN).searchParams;

      expect(asked.get("lang")).toBe("ko");
      expect(asked.get(LOBBY_GAME_PARAM)).toBe(slugOf(game));
      expect(gameOfSlug(asked.get(LOBBY_GAME_PARAM))).toBe(game);
    }
    expect(playPath("en", "under-thirteen")).not.toContain("under-thirteen");
  });

  it("opens the lobby on every game where the address names none, or a game there is not", () => {
    expect(new URL(playPath("en"), ORIGIN).searchParams.has(LOBBY_GAME_PARAM)).toBe(false);
    expect(gameOfSlug(null)).toBeNull();
    expect(gameOfSlug("")).toBeNull();
    expect(gameOfSlug("chess")).toBeNull();
    // the id of 무거운 13 is not what an address calls it
    expect(gameOfSlug("under-thirteen")).toBeNull();
  });
});

describe("the page for an address that has none", () => {
  it("reads the language off an address that leads with one, a page of invitation's included", () => {
    expect(langOfAddress("/en/nope/")).toBe("en");
    expect(langOfAddress("/ko")).toBe("ko");
    expect(langOfAddress("/i/ko/count-cu")).toBe("ko");
    expect(langOfAddress("/i/en/")).toBe("en");
    expect(langOfAddress("/nope")).toBeNull();
    expect(langOfAddress("/")).toBeNull();
    expect(langOfAddress("/i/")).toBeNull();
    expect(langOfAddress("/nope/en/")).toBeNull();
  });

  it("leads with the address's language, else the browser's first that there are words for, else the one for a reader of none", () => {
    expect(missingLang("/en/nope/", "ko-KR,ko;q=0.9")).toBe("en");
    expect(missingLang("/nope", "ko-KR,ko;q=0.9,en-US;q=0.8")).toBe("ko");
    expect(missingLang("/nope", "fr-FR, en;q=0.5, ko;q=0.4")).toBe("en");
    expect(missingLang("/nope", "fr-FR,de;q=0.9")).toBe(FALLBACK_LANG);
    expect(missingLang("/nope", null)).toBe(FALLBACK_LANG);
    expect(missingLang("/nope", "")).toBe(FALLBACK_LANG);
  });

  it("says it in every language, the reader's first, each with its way to the games and to the lobby", () => {
    for (const first of LANGS) {
      const body = missingPage(first);
      const sections = all(body, /<section lang="([a-z]+)">/g);

      expect(body).toContain(`<html lang="${first}">`);
      expect(sections[0]).toBe(first);
      expect([...sections].sort()).toEqual([...LANGS].sort());
      expect(body).toContain(`<title>${escapeHtml(SITE_WORDS[first].missing.heading)} | ${SITE_NAME}</title>`);
      for (const lang of LANGS) {
        const section = body.slice(body.indexOf(`<section lang="${lang}">`)).split("</section>")[0];
        const links = all(section, /href="([^"]*)"/g).map(unescape);

        expect(section).toContain(escapeHtml(SITE_WORDS[lang].missing.heading));
        expect(section).toContain(escapeHtml(SITE_WORDS[lang].missing.lead));
        expect(links).toEqual([playPath(lang), homePath(lang)]);
      }
    }
  });

  it("is not a page to index, and asks for no file a build names", () => {
    const body = missingPage("ko");

    expect(body).toContain('<meta name="robots" content="noindex" />');
    expect(body).not.toMatch(/(?:src|href)="\/assets\//);
    expect(body).not.toContain("<script");
    expect(body).not.toContain("url(");
  });
});
