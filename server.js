// server.ts
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// server/del2.ts
var BASIS = "https://www.del-2.org";
var VEREIN_NAMEN = {
  44: "Rosenheim",
  16: "Regensburg",
  3: "Dresden",
  212: "Weiden",
  213: "D\xFCsseldorf",
  14: "Bietigheim"
};
var UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0 Safari/537.36";
function text(roh) {
  return String(roh ?? "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&auml;/g, "\xE4").replace(/&ouml;/g, "\xF6").replace(/&uuml;/g, "\xFC").replace(/&Auml;/g, "\xC4").replace(/&Ouml;/g, "\xD6").replace(/&Uuml;/g, "\xDC").replace(/&szlig;/g, "\xDF").replace(/\s+/g, " ").trim();
}
async function hole(pfad) {
  const res = await fetch(`${BASIS}${pfad}`, {
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
    signal: AbortSignal.timeout(2e4)
  });
  if (!res.ok) throw new Error(`del-2.org ${pfad}: HTTP ${res.status}`);
  return res.text();
}
async function ladeTabelle() {
  const html = await hole("/tabelle/");
  const tabMatch = html.match(/<table[^>]*>([\s\S]*?)<\/table>/i);
  if (!tabMatch) return [];
  const zeilen = [];
  for (const tr of tabMatch[1].match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) ?? []) {
    const zellen = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => text(m[1]));
    if (zellen.length < 8) continue;
    const rang = Number(zellen[0]);
    if (!Number.isFinite(rang) || rang <= 0) continue;
    const clubName = zellen[2] ?? "";
    if (!clubName) continue;
    const zahl = (i) => {
      const v = Number(String(zellen[i] ?? "").replace(/[^\d-]/g, ""));
      return Number.isFinite(v) ? v : 0;
    };
    const formTeile = zellen.slice(8).join(" ");
    const form = (formTeile.match(/\b[SNU]\b/g) ?? []).join("");
    zeilen.push({
      rang,
      team: clubName,
      kurz: kuerzelAus(clubName, tr),
      spiele: zahl(3),
      tore: zahl(4),
      gegentore: zahl(5),
      punkte: zahl(6),
      diff: zahl(7),
      form
    });
  }
  return zeilen;
}
function kuerzelAus(name, zeile) {
  const spans = [...zeile.matchAll(/<span[^>]*>\s*([A-ZÄÖÜ]{2,4})\s*<\/span>/g)].map((m) => m[1]);
  const treffer = spans.find((k) => k !== name.toUpperCase());
  if (treffer) return treffer;
  return name.split(/\s+/).map((w) => w[0]).join("").toUpperCase().slice(0, 3);
}
async function ladeLiveSpiele() {
  const html = await hole("/live/");
  return parseSpiele(html);
}
async function ladeSpielplan(club, runde) {
  const params = new URLSearchParams();
  if (club) params.set("club", String(club));
  if (runde) params.set("round", String(runde));
  const qs = params.toString();
  const html = await hole(`/spielplan/${qs ? `?${qs}` : ""}`);
  return parseSpiele(html);
}
function parseSpiele(html) {
  const spiele = [];
  const gesehen = /* @__PURE__ */ new Set();
  const karten = html.matchAll(
    /<a[^>]*href="\/spiel\/([a-z0-9-]+)_(\d+)"[^>]*aria-label="([^"]*)"[\s\S]{0,1200}?<\/a>/gi
  );
  for (const m of karten) {
    const [, slug, id, label] = m;
    if (gesehen.has(id)) continue;
    gesehen.add(id);
    const treffer = label.match(/^(.+?)\s+(\d+|-)\s+zu\s+(\d+|-)\s+(.+?),\s*(.+)$/);
    if (!treffer) continue;
    const [, heimName, heimTor, gastTor, gastName, status] = treffer;
    const heimTore = heimTor === "-" ? null : Number(heimTor);
    const gastTore = gastTor === "-" ? null : Number(gastTor);
    const kuerzel = [...m[0].matchAll(/<span class="fw-bold">([A-ZÄÖÜ]{2,4})<\/span>/g)].map((x) => x[1]);
    const beendet = /Beendet/i.test(status);
    const live = !beendet && heimTore != null && gastTore != null;
    const zeitMatch = status.match(/(\d{2})\.(\d{2})\.\s*(\d{2}:\d{2})?\s*Uhr/);
    spiele.push({
      id,
      datum: zeitMatch ? datumAusKurz(`${zeitMatch[1]}.${zeitMatch[2]}`) : null,
      zeit: zeitMatch?.[3] ?? null,
      heim: { name: text(heimName), kurz: kuerzel[0] ?? "" },
      gast: { name: text(gastName), kurz: kuerzel[1] ?? "" },
      heimTore,
      gastTore,
      live,
      beendet,
      spieltag: spieltagAus(html, m.index ?? 0),
      arena: null,
      zuschauer: null
    });
  }
  return spiele;
}
function datumAusKurz(kurz) {
  const m = kurz.match(/^(\d{2})\.(\d{2})$/);
  if (!m) return null;
  const jetzt = /* @__PURE__ */ new Date();
  let jahr = jetzt.getFullYear();
  const monat = Number(m[2]);
  if (monat < 6 && jetzt.getMonth() >= 7) jahr += 1;
  return `${jahr}-${m[2]}-${m[1]}`;
}
function spieltagAus(html, pos) {
  const umgebung = html.slice(Math.max(0, pos - 4e3), pos);
  const treffer = [...umgebung.matchAll(/(\d{1,2})\.\s*Spt/gi)];
  const letzte = treffer[treffer.length - 1];
  return letzte ? Number(letzte[1]) : null;
}
async function ladeNews(club, limit = 12) {
  const html = await hole(club ? `/news/?club=${club}` : "/news");
  if (club && /Keine News gefunden/i.test(html)) {
    const alle = await ladeNews(void 0, 40);
    const verein = VEREIN_NAMEN[club]?.toLowerCase();
    const passend = verein ? alle.filter((n) => n.titel.toLowerCase().includes(verein.split(" ")[0].toLowerCase())) : [];
    return (passend.length ? passend : alle.slice(0, limit)).slice(0, limit);
  }
  const eintraege = /* @__PURE__ */ new Map();
  for (const m of html.matchAll(/href="(\/news\/[a-z0-9-]+_\d+)"/gi)) {
    const url = m[1];
    if (eintraege.has(url)) continue;
    const umgebung = html.slice(m.index ?? 0, (m.index ?? 0) + 1200);
    let titel = "";
    const ueberschrift = umgebung.match(/<h[234][^>]*>([\s\S]{5,200}?)<\/h[234]>/i);
    if (ueberschrift) titel = text(ueberschrift[1]);
    if (!titel) {
      const aria = umgebung.match(/aria-label="([^"]{12,200})"/i);
      if (aria) titel = text(aria[1]);
    }
    if (!titel) {
      const texte = [...umgebung.matchAll(/>([^<>]{20,160})</g)].map((x) => text(x[1])).filter((t) => t.length > 20 && !/^(Weiterlesen|Mehr|Alle|News)$/i.test(t));
      titel = texte[0] ?? "";
    }
    if (!titel || titel.length < 12) continue;
    const datMatch = umgebung.match(/(\d{2})\.(\d{2})\.(\d{4})/);
    eintraege.set(url, {
      titel,
      url: `${BASIS}${url}`,
      datum: datMatch ? `${datMatch[3]}-${datMatch[2]}-${datMatch[1]}` : null,
      teiler: null
    });
    if (eintraege.size >= limit) break;
  }
  return [...eintraege.values()];
}
async function ladeSpielDetail(slug) {
  const [haupt, lineupHtml, boxHtml] = await Promise.all([
    hole(`/spiel/${slug}`).catch(() => ""),
    hole(`/spiel/${slug}/lineup`).catch(() => ""),
    hole(`/spiel/${slug}/boxscore`).catch(() => "")
  ]);
  if (!haupt) return null;
  const detail = parseSpielDetail(haupt, slug);
  if (!detail) return null;
  detail.lineup = parseLineup(lineupHtml);
  detail.stats = parseBoxscore(boxHtml);
  return detail;
}
function parseSpielDetail(html, slug) {
  const idMatch = slug.match(/_(\d+)$/);
  const id = idMatch ? idMatch[1] : slug;
  const drittel = [];
  for (const m of html.matchAll(/<small>(\d)\.<\/small>\s*(\d{1,2})\s*:\s*(\d{1,2})/g)) {
    const nummer = Number(m[1]);
    if (nummer < 1 || nummer > 5) continue;
    if (drittel.some((d) => d.nummer === nummer)) continue;
    drittel.push({ nummer, heim: Number(m[2]), gast: Number(m[3]) });
  }
  drittel.sort((a, b) => a.nummer - b.nummer);
  const heimTore = drittel.length ? drittel.reduce((a, d) => a + d.heim, 0) : null;
  const gastTore = drittel.length ? drittel.reduce((a, d) => a + d.gast, 0) : null;
  const titelMatch = html.match(/<title>[^|]*\|\s*([^<]+)<\/title>/i);
  const titel = titelMatch ? text(titelMatch[1]) : "";
  const teams = titel.split(/\s+vs\.?\s+/i);
  const heimName = teams[0] ? text(teams[0]) : "";
  const gastName = teams[1] ? text(teams[1]) : "";
  const kuerzel = [...html.matchAll(/<span class="[^"]*team-short[^"]*"[^>]*>\s*([A-ZÄÖÜ]{2,4})\s*<\/span>/g)].map((m) => m[1]);
  const zuschauerMatch = html.match(/([\d.]+)\s*Zuschauer/i);
  const arenaMatch = html.match(/([A-ZÄÖÜ][\wäöüß.\-\s]{3,40}(?:Arena|Stadion|Halle|Dome))\s*\|/);
  const spieltagMatch = html.match(/Spieltag:\s*(\d+)/i);
  const datumMatch = html.match(/(\d{2})\.(\d{2})\.(\d{2})\s+(\d{2}:\d{2})/);
  const tore = [];
  const topBlock = html.match(/Top 3 Spieler([\s\S]{0,2500}?)(?:VIDEOS|Spieltagsbericht|SPIELBERICHT|$)/i);
  if (topBlock) {
    for (const m of topBlock[1].matchAll(/#(\d{1,2})[\s\S]{0,40}?>([A-ZÄÖÜ][\wäöüß.\-\s]{2,30})<[\s\S]{0,120}?Tore\s*(\d+)[\s\S]{0,60}?Assists\s*(\d+)/gi)) {
      tore.push({
        zeit: "",
        team: "",
        spieler: text(m[2]),
        assist: `Tore ${m[3]}, Assists ${m[4]}`,
        stand: ""
      });
    }
  }
  return {
    id,
    heim: { name: heimName, kurz: kuerzel[0] ?? "" },
    gast: { name: gastName, kurz: kuerzel[1] ?? "" },
    heimTore,
    gastTore,
    beendet: /Spiel beendet|Beendet/i.test(html),
    datum: datumMatch ? `20${datumMatch[3]}-${datumMatch[2]}-${datumMatch[1]}` : null,
    arena: arenaMatch ? text(arenaMatch[1]) : null,
    zuschauer: zuschauerMatch ? Number(zuschauerMatch[1].replace(/\./g, "")) : null,
    spieltag: spieltagMatch ? Number(spieltagMatch[1]) : null,
    tore,
    drittel,
    lineup: [],
    stats: []
  };
}
function parseLineup(html) {
  if (!html) return [];
  const ergebnis = [];
  const reihenMuster = /(Starting Six|\d\.Reihe|Torh(?:ü|ue)ter)([\s\S]{0,3000}?)(?=Starting Six|\d\.Reihe|Torh(?:ü|ue)ter|$)/gi;
  const reihen = [];
  for (const m of html.matchAll(reihenMuster)) {
    const label = m[1].replace(/\s+/g, " ");
    const block = m[2];
    const spieler = [];
    for (const p of block.matchAll(/#(\d{1,2})[\s\S]{0,40}?>([A-ZÄÖÜ][\wäöüß.\-' ]{2,30})</g)) {
      spieler.push({
        nummer: p[1],
        name: text(p[2]),
        position: ""
      });
    }
    if (spieler.length) reihen.push({ label, spieler: spieler.slice(0, 6) });
  }
  if (reihen.length) ergebnis.push({ team: "Heim", reihen });
  return ergebnis;
}
function parseBoxscore(html) {
  if (!html) return [];
  const ergebnis = [];
  for (const tabelle of html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)) {
    for (const tr of tabelle[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const zellen = [...tr[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => text(c[1]));
      if (zellen.length < 6) continue;
      const nummer = zellen[0];
      if (!/^\d{1,2}$/.test(nummer)) continue;
      const name = zellen[1] ?? "";
      if (!name) continue;
      ergebnis.push({
        label: `#${nummer} ${name}`,
        heim: `T ${zellen[4] ?? 0} \xB7 A ${zellen[5] ?? 0} \xB7 P ${zellen[6] ?? 0}`,
        gast: zellen[3] ?? ""
      });
    }
  }
  return ergebnis.slice(0, 40);
}
function rechneLiveTabelle(tabelle, laufende) {
  const punkte = /* @__PURE__ */ new Map();
  const tore = /* @__PURE__ */ new Map();
  for (const z of tabelle) {
    punkte.set(z.kurz, z.punkte);
    tore.set(z.kurz, { plus: z.tore, minus: z.gegentore });
  }
  for (const spiel of laufende) {
    if (!spiel.live || spiel.heimTore == null || spiel.gastTore == null) continue;
    const h = spiel.heim.kurz;
    const g = spiel.gast.kurz;
    if (!punkte.has(h) || !punkte.has(g)) continue;
    if (spiel.heimTore > spiel.gastTore) punkte.set(h, (punkte.get(h) ?? 0) + 3);
    else if (spiel.gastTore > spiel.heimTore) punkte.set(g, (punkte.get(g) ?? 0) + 3);
    const th = tore.get(h);
    th.plus += spiel.heimTore;
    th.minus += spiel.gastTore;
    const tg = tore.get(g);
    tg.plus += spiel.gastTore;
    tg.minus += spiel.heimTore;
  }
  const neu = tabelle.map((z) => {
    const t = tore.get(z.kurz) ?? { plus: z.tore, minus: z.gegentore };
    return {
      ...z,
      livePunkte: punkte.get(z.kurz) ?? z.punkte,
      liveRang: 0,
      // Tabelle sortiert nach Punkten, dann Tordifferenz
      diff: t.plus - t.minus
    };
  });
  neu.sort((a, b) => b.livePunkte - a.livePunkte || b.diff - a.diff);
  neu.forEach((z, i) => {
    z.liveRang = i + 1;
  });
  return neu;
}

// server/pushover.ts
var API = "https://api.pushover.net/1/messages.json";
function ausUmgebung() {
  const userKey = process.env.PUSHOVER_USER_KEY?.trim();
  const appToken = process.env.PUSHOVER_APP_TOKEN?.trim();
  if (userKey && appToken) return { userKey, appToken };
  return null;
}
var pushClient = {
  istKonfiguriert() {
    return ausUmgebung() != null;
  },
  /**
   * Nachricht senden.
   *
   * Gibt false zurück, wenn kein Zugang vorhanden ist oder Pushover ablehnt —
   * ein fehlgeschlagener Push darf nie die App oder den Datenabruf stören.
   */
  async sende(nachricht, zugang) {
    const z = zugang ?? ausUmgebung();
    if (!z?.userKey || !z?.appToken) return false;
    try {
      const form = new URLSearchParams({
        token: z.appToken,
        user: z.userKey,
        title: nachricht.titel,
        message: nachricht.text,
        priority: String(nachricht.prioritaet ?? 0)
      });
      if (nachricht.url) {
        form.set("url", nachricht.url);
        form.set("url_title", "In der App \xF6ffnen");
      }
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
        signal: AbortSignal.timeout(15e3)
      });
      if (!res.ok) {
        const text2 = await res.text().catch(() => "");
        console.warn("[pushover]", res.status, text2.slice(0, 200));
        return false;
      }
      return true;
    } catch (e) {
      console.warn("[pushover]", e instanceof Error ? e.message : e);
      return false;
    }
  }
};

// server.ts
var HIER = path.dirname(fileURLToPath(import.meta.url));
var app = express();
app.use(express.json());
var cache = {
  tabelle: [],
  tabelleStand: 0,
  spiele: [],
  spieleStand: 0,
  news: [],
  newsStand: 0,
  gemeldet: /* @__PURE__ */ new Set()
};
var laedtTabelle = false;
var laedtSpiele = false;
var laedtNews = false;
async function aktualisiereTabelle() {
  if (laedtTabelle) return;
  laedtTabelle = true;
  try {
    const t = await ladeTabelle();
    if (t.length) {
      cache.tabelle = t;
      cache.tabelleStand = Date.now();
    }
  } catch (e) {
    console.warn("[tabelle]", e instanceof Error ? e.message : e);
  } finally {
    laedtTabelle = false;
  }
}
async function aktualisiereSpiele() {
  if (laedtSpiele) return;
  laedtSpiele = true;
  try {
    const s = await ladeLiveSpiele();
    if (s.length) {
      cache.spiele = s;
      cache.spieleStand = Date.now();
      await pruefePush(s);
    }
  } catch (e) {
    console.warn("[spiele]", e instanceof Error ? e.message : e);
  } finally {
    laedtSpiele = false;
  }
}
async function aktualisiereNews() {
  if (laedtNews) return;
  laedtNews = true;
  try {
    const n = await ladeNews();
    if (n.length) {
      cache.news = n;
      cache.newsStand = Date.now();
    }
  } catch (e) {
    console.warn("[news]", e instanceof Error ? e.message : e);
  } finally {
    laedtNews = false;
  }
}
async function pruefePush(spiele) {
  if (!pushClient.istKonfiguriert()) return;
  for (const spiel of spiele) {
    if (!spiel.beendet || spiel.heimTore == null || spiel.gastTore == null) continue;
    if (cache.gemeldet.has(spiel.id)) continue;
    cache.gemeldet.add(spiel.id);
    const zeit = spiel.datum ? /* @__PURE__ */ new Date(`${spiel.datum}T12:00:00`) : null;
    if (zeit && Date.now() - zeit.getTime() > 3 * 60 * 60 * 1e3) continue;
    await pushClient.sende({
      titel: `${spiel.heim.kurz} ${spiel.heimTore}:${spiel.gastTore} ${spiel.gast.kurz}`,
      text: `${spiel.heim.name} \u2013 ${spiel.gast.name} \xB7 Spiel beendet`,
      url: `https://icehockey.nas-timgreen.com/#/spiel/${spiel.id}`
    });
  }
}
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    tabelle: cache.tabelle.length,
    spiele: cache.spiele.length,
    news: cache.news.length,
    tabelleStand: cache.tabelleStand,
    spieleStand: cache.spieleStand,
    newsStand: cache.newsStand,
    push: pushClient.istKonfiguriert()
  });
});
app.get("/api/tabelle", (req, res) => {
  const live = String(req.query.live ?? "") === "1";
  if (live) {
    res.json({
      zeilen: rechneLiveTabelle(cache.tabelle, cache.spiele),
      stand: cache.tabelleStand,
      liveBerechnet: true
    });
    return;
  }
  res.json({ zeilen: cache.tabelle, stand: cache.tabelleStand, liveBerechnet: false });
});
app.get("/api/spiele", (req, res) => {
  const nurLive = String(req.query.live ?? "") === "1";
  const verein = String(req.query.verein ?? "").toLowerCase();
  let liste = cache.spiele;
  if (nurLive) liste = liste.filter((s) => s.live);
  if (verein) {
    liste = liste.filter(
      (s) => s.heim.name.toLowerCase().includes(verein) || s.gast.name.toLowerCase().includes(verein) || s.heim.kurz.toLowerCase() === verein || s.gast.kurz.toLowerCase() === verein
    );
  }
  res.json({ spiele: liste, stand: cache.spieleStand });
});
app.get("/api/news", async (req, res) => {
  const club = Number(req.query.club);
  if (Number.isFinite(club) && club > 0) {
    try {
      res.json({ news: await ladeNews(club, 12), verein: club });
    } catch (e) {
      res.json({ news: cache.news, fehler: e instanceof Error ? e.message : "Fehler" });
    }
    return;
  }
  res.json({ news: cache.news, stand: cache.newsStand });
});
app.get("/api/spielplan", async (req, res) => {
  const club = Number(req.query.club);
  try {
    res.json({ spiele: await ladeSpielplan(Number.isFinite(club) ? club : void 0) });
  } catch (e) {
    res.status(500).json({ fehler: e instanceof Error ? e.message : "Spielplan nicht lesbar." });
  }
});
app.get("/api/spiel/:slug", async (req, res) => {
  try {
    const detail = await ladeSpielDetail(String(req.params.slug));
    if (!detail) {
      res.status(404).json({ fehler: "Spiel nicht gefunden." });
      return;
    }
    res.json(detail);
  } catch (e) {
    res.status(500).json({ fehler: e instanceof Error ? e.message : "Spiel nicht lesbar." });
  }
});
app.post("/api/push/test", async (req, res) => {
  const zugang = req.body;
  if (!zugang?.userKey || !zugang?.appToken) {
    res.status(400).json({ fehler: "userKey und appToken angeben." });
    return;
  }
  const ok = await pushClient.sende(
    { titel: "Icehockey", text: "Testnachricht \u2014 die Verbindung funktioniert." },
    zugang
  );
  res.json({ ok });
});
var DIST = path.join(HIER, "dist");
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(DIST, "index.html"));
  });
}
var MINUTE = 6e4;
function spielLaeuft() {
  return cache.spiele.some((s) => s.live);
}
setInterval(() => void aktualisiereTabelle(), 10 * MINUTE);
setInterval(() => void aktualisiereSpiele(), 5 * MINUTE);
setInterval(() => {
  if (spielLaeuft()) void aktualisiereSpiele();
}, 15e3);
setInterval(() => void aktualisiereNews(), 10 * MINUTE);
void aktualisiereTabelle();
void aktualisiereSpiele();
void aktualisiereNews();
var PORT = Number(process.env.PORT) || 3e3;
app.listen(PORT, () => {
  console.log(`[icehockey] laeuft auf Port ${PORT}`);
});
