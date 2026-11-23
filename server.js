// server.ts
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// server/ligen.ts
var UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0 Safari/537.36";
function text(roh) {
  return String(roh ?? "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&auml;/g, "\xE4").replace(/&ouml;/g, "\xF6").replace(/&uuml;/g, "\xFC").replace(/&Auml;/g, "\xC4").replace(/&Ouml;/g, "\xD6").replace(/&Uuml;/g, "\xDC").replace(/&szlig;/g, "\xDF").replace(/\s+/g, " ").trim();
}
async function holeHtml(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
    signal: AbortSignal.timeout(2e4)
  });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}
var DEL2 = "https://www.del-2.org";
var DEL2_CLUBS = {
  "Starbulls Rosenheim": 44,
  "Eisb\xE4ren Regensburg": 16,
  "Dresdner Eisl\xF6wen": 3,
  "Blue Devils Weiden": 212,
  "D\xFCsseldorfer EG": 213,
  "Bietigheim Steelers": 14,
  "EC Kassel Huskies": 1,
  "EV Landshut": 115,
  "Lausitzer F\xFCchse": 20
};
async function del2Tabelle() {
  const html = await holeHtml(`${DEL2}/tabelle/`);
  const tab = html.match(/<table[^>]*>([\s\S]*?)<\/table>/i);
  if (!tab) return [];
  const zeilen = [];
  for (const tr of tab[1].match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) ?? []) {
    const zellen = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => text(m[1]));
    if (zellen.length < 8) continue;
    const rang = Number(zellen[0]);
    if (!Number.isFinite(rang) || rang <= 0) continue;
    const team = zellen[2] ?? "";
    if (!team) continue;
    const logoMatch = tr.match(/<img[^>]+src="(https:\/\/assets\.holema\.de\/core\/image\/[A-Z0-9]+)"/);
    const kuerzel = [...tr.matchAll(/<span[^>]*>\s*([A-ZÄÖÜ]{2,4})\s*<\/span>/g)].map((m) => m[1]);
    const zahl = (i) => {
      const v = Number(String(zellen[i] ?? "").replace(/[^\d-]/g, ""));
      return Number.isFinite(v) ? v : 0;
    };
    const formTeile = zellen.slice(8).join(" ");
    const form = (formTeile.match(/\b[SNU]\b/g) ?? []).join("");
    zeilen.push({
      rang,
      team,
      kurz: kuerzel.find((k) => k !== team.toUpperCase()) ?? team.slice(0, 3).toUpperCase(),
      logo: logoMatch?.[1],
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
async function del2Spiele(pfad = "/live/") {
  const html = await holeHtml(`${DEL2}${pfad}`);
  const spiele = [];
  const gesehen = /* @__PURE__ */ new Set();
  for (const m of html.matchAll(
    /<a[^>]*href="\/spiel\/([a-z0-9-]+)_(\d+)"[^>]*aria-label="([^"]*)"[\s\S]{0,1200}?<\/a>/gi
  )) {
    const [, slug, id, label] = m;
    if (gesehen.has(id)) continue;
    gesehen.add(id);
    const t = label.match(/^(.+?)\s+(\d+|-)\s+zu\s+(\d+|-)\s+(.+?),\s*(.+)$/);
    if (!t) continue;
    const [, heimName, hTor, gTor, gastName, status] = t;
    const heimTore = hTor === "-" ? null : Number(hTor);
    const gastTore = gTor === "-" ? null : Number(gTor);
    const kuerzel = [...m[0].matchAll(/<span class="fw-bold">([A-ZÄÖÜ]{2,4})<\/span>/g)].map((x) => x[1]);
    const logos = [...m[0].matchAll(/src="(https:\/\/assets\.holema\.de\/core\/image\/[A-Z0-9]+)"/g)].map((x) => x[1]);
    const beendet = /Beendet/i.test(status);
    const live = !beendet && heimTore != null && gastTore != null;
    const zeitMatch = status.match(/(\d{2})\.(\d{2})\.\s*(\d{2}:\d{2})?\s*Uhr/);
    spiele.push({
      id,
      datum: zeitMatch ? datumKurz(`${zeitMatch[1]}.${zeitMatch[2]}`) : null,
      zeit: zeitMatch?.[3] ?? null,
      heim: { name: text(heimName), kurz: kuerzel[0] ?? "", logo: logos[0] },
      gast: { name: text(gastName), kurz: kuerzel[1] ?? "", logo: logos[1] },
      heimTore,
      gastTore,
      live,
      beendet,
      spieltag: null
    });
  }
  return spiele;
}
async function del2News(club, limit = 12) {
  const html = await holeHtml(club ? `${DEL2}/news/?club=${club}` : `${DEL2}/news`);
  if (club && /Keine News gefunden/i.test(html)) {
    const alle = await del2News(void 0, 40);
    const vereinName = Object.entries(DEL2_CLUBS).find(([, id]) => id === club)?.[0] ?? "";
    const wort = vereinName.split(" ")[0].toLowerCase();
    const passend = wort ? alle.filter((n) => n.titel.toLowerCase().includes(wort)) : [];
    return (passend.length ? passend : alle.slice(0, limit)).slice(0, limit);
  }
  const eintraege = /* @__PURE__ */ new Map();
  for (const m of html.matchAll(/href="(\/news\/[a-z0-9-]+_\d+)"/gi)) {
    const url = m[1];
    if (eintraege.has(url)) continue;
    const umgebung = html.slice(m.index ?? 0, (m.index ?? 0) + 1500);
    let titel = "";
    const h = umgebung.match(/<h[234][^>]*>([\s\S]{5,200}?)<\/h[234]>/i);
    if (h) titel = text(h[1]);
    if (!titel) {
      const aria = umgebung.match(/aria-label="([^"]{12,200})"/i);
      if (aria) titel = text(aria[1]);
    }
    if (!titel) continue;
    const bild = umgebung.match(/src="(\/media\/news\/\d{3,4}\/[^"]+\.(?:jpg|jpeg|png|webp))"/i)?.[1] ?? umgebung.match(/src="(https:\/\/www\.del-2\.org\/media\/news\/[^"]+)"/i)?.[1];
    const datum = umgebung.match(/(\d{2})\.(\d{2})\.(\d{4})/);
    eintraege.set(url, {
      titel,
      url: `${DEL2}${url}`,
      datum: datum ? `${datum[3]}-${datum[2]}-${datum[1]}` : null,
      bild: bild ? bild.startsWith("http") ? bild : `${DEL2}${bild}` : void 0
    });
    if (eintraege.size >= limit) break;
  }
  return [...eintraege.values()];
}
var DEL = "https://www.penny-del.org";
async function delTabelle() {
  const html = await holeHtml(`${DEL}/tabelle`);
  const tab = html.match(/<table[^>]*>([\s\S]*?)<\/table>/i);
  if (!tab) return [];
  const zeilen = [];
  for (const tr of tab[1].match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) ?? []) {
    const zellen = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => text(m[1]));
    if (zellen.length < 6) continue;
    const rang = Number(zellen[0]);
    if (!Number.isFinite(rang) || rang <= 0) continue;
    const team = zellen[1] ?? "";
    if (!team) continue;
    const zahl = (i) => {
      const v = Number(String(zellen[i] ?? "").replace(/[^\d-]/g, ""));
      return Number.isFinite(v) ? v : 0;
    };
    const logo = tr.match(/<img[^>]+src="([^"]+)"/)?.[1];
    zeilen.push({
      rang,
      team,
      kurz: team.slice(0, 3).toUpperCase(),
      logo: logo ? logo.startsWith("http") ? logo : `${DEL}${logo}` : void 0,
      spiele: zahl(2),
      punkte: zahl(3),
      tore: 0,
      // DEL-Tabelle führt nur die Tordifferenz (TD), keine Einzeltore
      gegentore: 0,
      diff: zahl(5),
      form: ""
    });
  }
  return zeilen;
}
async function delSpiele() {
  const html = await holeHtml(`${DEL}/spiele`);
  const tab = html.match(/<table[^>]*>([\s\S]*?)<\/table>/i);
  if (!tab) return [];
  const spiele = [];
  for (const tr of tab[1].match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) ?? []) {
    const zellen = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => text(m[1]));
    if (zellen.length < 6) continue;
    const datumRoh = zellen[0] ?? "";
    if (!/\d{2}\.\d{2}\.\d{4}/.test(datumRoh)) continue;
    const heim = zellen[3] ?? "";
    const gast = zellen[4] ?? "";
    if (!heim || !gast) continue;
    const ergebnis = zellen.find((z) => /\d+\s*:\s*\d+/.test(z)) ?? "";
    const tore = ergebnis.match(/(\d+)\s*:\s*(\d+)/);
    const drittel = [...ergebnis.matchAll(/\((\d+):(\d+),?\s*(\d+):(\d+),?\s*(\d+):(\d+)\)/g)].flatMap((d) => [
      { heim: Number(d[1]), gast: Number(d[2]) },
      { heim: Number(d[3]), gast: Number(d[4]) },
      { heim: Number(d[5]), gast: Number(d[6]) }
    ]);
    const dm = datumRoh.match(/(\d{2})\.(\d{2})\.(\d{4})/);
    const id = `del_${dm ? `${dm[3]}${dm[2]}${dm[1]}` : "x"}_${heim}_${gast}`.replace(/\s+/g, "_");
    spiele.push({
      id,
      datum: dm ? `${dm[3]}-${dm[2]}-${dm[1]}` : null,
      zeit: /^\d{2}:\d{2}$/.test(zellen[1] ?? "") ? zellen[1] : null,
      heim: { name: heim, kurz: heim.slice(0, 3).toUpperCase() },
      gast: { name: gast, kurz: gast.slice(0, 3).toUpperCase() },
      heimTore: tore ? Number(tore[1]) : null,
      gastTore: tore ? Number(tore[2]) : null,
      live: false,
      beendet: Boolean(tore),
      spieltag: Number(zellen[2]) || null,
      drittel: drittel.length === 3 ? drittel : void 0
    });
  }
  return spiele;
}
async function delNews(limit = 12) {
  const html = await holeHtml(`${DEL}/news`);
  const eintraege = /* @__PURE__ */ new Map();
  for (const m of html.matchAll(/href="(\/news\/detail\/[a-z0-9-]+)"/gi)) {
    const url = m[1];
    if (eintraege.has(url)) continue;
    const umgebung = html.slice(m.index ?? 0, (m.index ?? 0) + 1500);
    let titel = "";
    const h = umgebung.match(/<h[234][^>]*>([\s\S]{5,200}?)<\/h[234]>/i);
    if (h) titel = text(h[1]);
    if (!titel) {
      const aria = umgebung.match(/aria-label="([^"]{12,200})"/i);
      if (aria) titel = text(aria[1]);
    }
    if (!titel) {
      const slug = url.split("/detail/")[1] ?? "";
      const ohneNummer = slug.replace(/^\d+-/, "");
      if (ohneNummer.length > 12) {
        titel = ohneNummer.split("-").map((w, i) => i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w).join(" ");
      }
    }
    if (!titel) continue;
    const bild = umgebung.match(/src="(\/media\/[^"]+\.(?:jpg|jpeg|png|webp))"/i)?.[1] ?? html.match(new RegExp(`src="(/media/[^"]+)"[^>]*[^>]*${url.split("/").pop()?.slice(0, 20)}`, "i"))?.[1];
    eintraege.set(url, {
      titel,
      url: `${DEL}${url}`,
      datum: null,
      bild: bild ? bild.startsWith("http") ? bild : `${DEL}${bild}` : void 0
    });
    if (eintraege.size >= limit) break;
  }
  return [...eintraege.values()];
}
var NHL = "https://api-web.nhle.com";
function nhlLogo(abk) {
  return `https://assets.nhle.com/logos/nhl/svg/${abk}_light.svg`;
}
async function nhlTabelle() {
  const res = await fetch(`${NHL}/v1/standings/now`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(2e4)
  });
  if (!res.ok) throw new Error(`NHL: HTTP ${res.status}`);
  const d = await res.json();
  const liste = d.standings ?? [];
  const zeilen = liste.map((s, i) => {
    const abk = s.teamAbbrev?.default ?? "";
    const name = s.teamName?.default ?? s.teamCommonName?.default ?? abk;
    return {
      rang: i + 1,
      team: name,
      kurz: abk,
      logo: abk ? nhlLogo(abk) : void 0,
      spiele: (s.wins ?? 0) + (s.losses ?? 0) + (s.otLosses ?? 0),
      tore: s.goalFor ?? 0,
      gegentore: s.goalAgainst ?? 0,
      punkte: s.points ?? 0,
      diff: s.goalDifferential ?? 0,
      form: ""
    };
  });
  zeilen.sort((a, b) => b.punkte - a.punkte || b.diff - a.diff);
  zeilen.forEach((z, i) => {
    z.rang = i + 1;
  });
  return zeilen;
}
async function nhlSpiele() {
  const tage = [0, 1].map((i) => {
    const d = /* @__PURE__ */ new Date();
    d.setDate(d.getDate() + i);
    return d.toISOString().slice(0, 10);
  });
  const spiele = [];
  for (const tag of tage) {
    try {
      const res = await fetch(`${NHL}/v1/score/${tag}`, {
        headers: { "User-Agent": UA, Accept: "application/json" },
        signal: AbortSignal.timeout(15e3)
      });
      if (!res.ok) continue;
      const d = await res.json();
      for (const g of d.games ?? []) {
        const heimAbk = g.homeTeam?.abbrev ?? "";
        const gastAbk = g.awayTeam?.abbrev ?? "";
        const zustand = String(g.gameState ?? "");
        const beendet = /OFF|FINAL/i.test(zustand);
        const live = /LIVE|CRIT/i.test(zustand);
        spiele.push({
          id: `nhl_${g.id ?? `${tag}_${heimAbk}`}`,
          datum: tag,
          zeit: g.startTimeUTC ? new Date(g.startTimeUTC).toLocaleTimeString("de-DE", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Europe/Berlin"
          }) : null,
          heim: {
            name: g.homeTeam?.commonName?.default ?? heimAbk,
            kurz: heimAbk,
            logo: heimAbk ? nhlLogo(heimAbk) : void 0
          },
          gast: {
            name: g.awayTeam?.commonName?.default ?? gastAbk,
            kurz: gastAbk,
            logo: gastAbk ? nhlLogo(gastAbk) : void 0
          },
          heimTore: g.homeTeam?.score ?? null,
          gastTore: g.awayTeam?.score ?? null,
          live,
          beendet,
          spieltag: null
        });
      }
    } catch {
    }
  }
  return spiele;
}
async function nhlNews() {
  try {
    const res = await fetch(`${NHL}/v1/news/now?limit=10`, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      signal: AbortSignal.timeout(15e3)
    });
    if (!res.ok) return [];
    const d = await res.json();
    return (d.articles ?? []).map((a) => ({
      titel: String(a.headline ?? ""),
      url: `https://www.nhl.com/news/${a.slug ?? ""}`,
      datum: null,
      bild: a.image?.url
    }));
  } catch {
    return [];
  }
}
function datumKurz(kurz) {
  const m = kurz.match(/^(\d{2})\.(\d{2})$/);
  if (!m) return null;
  const jetzt = /* @__PURE__ */ new Date();
  let jahr = jetzt.getFullYear();
  if (Number(m[2]) < 6 && jetzt.getMonth() >= 7) jahr += 1;
  return `${jahr}-${m[2]}-${m[1]}`;
}
function tabelleFuer(liga) {
  if (liga === "del2") return del2Tabelle();
  if (liga === "del") return delTabelle();
  return nhlTabelle();
}
function spieleFuer(liga) {
  if (liga === "del2") return del2Spiele();
  if (liga === "del") return delSpiele();
  return nhlSpiele();
}
function newsFuer(liga, club, limit = 12) {
  if (liga === "del2") return del2News(club, limit);
  if (liga === "del") return delNews(limit);
  return nhlNews();
}
function rechneLiveTabelle(tabelle, laufende) {
  const punkte = /* @__PURE__ */ new Map();
  for (const z of tabelle) punkte.set(z.kurz, z.punkte);
  for (const s of laufende) {
    if (!s.live || s.heimTore == null || s.gastTore == null) continue;
    if (!punkte.has(s.heim.kurz) || !punkte.has(s.gast.kurz)) continue;
    if (s.heimTore > s.gastTore) punkte.set(s.heim.kurz, (punkte.get(s.heim.kurz) ?? 0) + 3);
    else if (s.gastTore > s.heimTore) punkte.set(s.gast.kurz, (punkte.get(s.gast.kurz) ?? 0) + 3);
  }
  const neu = tabelle.map((z) => ({
    ...z,
    livePunkte: punkte.get(z.kurz) ?? z.punkte,
    liveRang: 0
  }));
  neu.sort((a, b) => b.livePunkte - a.livePunkte || b.diff - a.diff);
  neu.forEach((z, i) => {
    z.liveRang = i + 1;
  });
  return neu;
}
async function ladeArtikel(liga, url) {
  if (liga === "nhl") return ladeNhlArtikel(url);
  return ladeHtmlArtikel(url);
}
async function reicheNewsAn(liga, news, max = 8) {
  const mitBild = news.slice(0, max);
  const ergebnis = [...news];
  const angereichert = await Promise.all(
    mitBild.map(async (n) => {
      if (liga === "nhl") return n;
      try {
        const html = await holeHtml(n.url);
        const t = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i)?.[1];
        const b = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)?.[1];
        return {
          ...n,
          titel: t ? text(t).replace(/^(DEL2|PENNY DEL)\s*\|\s*/i, "").replace(/\s*\|\s*(DEL2|PENNY DEL).*$/i, "") : n.titel,
          bild: b ?? n.bild
        };
      } catch {
        return n;
      }
    })
  );
  for (const a of angereichert) {
    const i = ergebnis.findIndex((x) => x.url === a.url);
    if (i >= 0) ergebnis[i] = a;
  }
  return ergebnis;
}
async function ladeHtmlArtikel(url) {
  try {
    const html = await holeHtml(url);
    const titelMatch = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i) ?? html.match(/<title>([^<]+)<\/title>/i);
    let titel = titelMatch ? text(titelMatch[1]).replace(/\s*\|\s*(DEL2|PENNY DEL).*$/i, "") : "";
    titel = titel.replace(/^(DEL2|PENNY DEL|NHL)\s*\|\s*/i, "");
    const bildMatch = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i);
    const bild = bildMatch?.[1];
    const datumMatch = html.match(/<meta\s+property="article:published_time"\s+content="(\d{4}-\d{2}-\d{2})/i) ?? html.match(/(\d{2})\.(\d{2})\.(\d{4})/);
    let bereich = html;
    const artStart = html.search(/<article[\s>]/i);
    if (artStart >= 0) {
      const artEnde = html.indexOf("</article>", artStart);
      bereich = artEnde > artStart ? html.slice(artStart, artEnde) : html.slice(artStart);
    }
    bereich = bereich.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<nav[\s\S]*?<\/nav>/gi, " ").replace(/<figure[\s\S]*?<\/figure>/gi, " ").replace(/<aside[\s\S]*?<\/aside>/gi, " ");
    const absaetze = [];
    for (const m of bereich.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
      const t = text(m[1]);
      if (t.length < 60) continue;
      if (/^(Darstellung ändern|Zum Hauptinhalt|Leichte Sprache|Suche|Menü)/i.test(t)) continue;
      if (/^\d+\s*:\s*\d+/.test(t)) continue;
      if (absaetze.includes(t)) continue;
      absaetze.push(t);
    }
    if (!titel || absaetze.length === 0) return null;
    let datum = null;
    if (datumMatch) {
      datum = datumMatch[0].includes("-") ? datumMatch[0].slice(0, 10) : `${datumMatch[3]}-${datumMatch[2]}-${datumMatch[1]}`;
    }
    return {
      titel,
      url,
      datum,
      bild,
      absaetze,
      anreisser: absaetze[0].slice(0, 180)
    };
  } catch {
    return null;
  }
}
async function ladeNhlArtikel(url) {
  const slug = url.split("/news/")[1]?.split("?")[0]?.replace(/\/$/, "");
  if (!slug) return null;
  try {
    const res = await fetch(
      `https://forge-dapi.d3.nhle.com/v2/content/en-us/stories?tags.slug=news&q=${encodeURIComponent(slug)}`,
      { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(15e3) }
    );
    if (!res.ok) return null;
    const d = await res.json();
    const treffer = (d.items ?? []).find((x) => x.slug === slug) ?? d.items?.[0];
    if (!treffer) return null;
    const roh = String(treffer.content ?? treffer.summary ?? "");
    const absaetze = roh.split(/<\/p>|<br\s*\/?>/i).map((x) => text(x)).filter((x) => x.length > 40);
    const titel = text(treffer.title ?? treffer.headline ?? "");
    if (!titel) return null;
    return {
      titel,
      url,
      datum: null,
      bild: treffer.image?.url,
      absaetze: absaetze.length ? absaetze : [text(roh)].filter(Boolean),
      anreisser: text(treffer.summary ?? absaetze[0] ?? "").slice(0, 180)
    };
  } catch {
    return null;
  }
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

// server/konten.ts
import crypto from "node:crypto";
import { Router } from "express";
import pg from "pg";
var pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL ?? "postgres://icehockey:icehockey@icehockey-db:5432/icehockey"
});
var JWT_SECRET = process.env.JWT_SECRET ?? "";
var TOKEN_TAGE = 30;
async function initKonten() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS konten (
        id             SERIAL PRIMARY KEY,
        email          TEXT NOT NULL UNIQUE,
        passwort_hash  TEXT NOT NULL,
        name           TEXT NOT NULL DEFAULT '',
        liga           TEXT NOT NULL DEFAULT 'del2',
        verein_name    TEXT NOT NULL DEFAULT 'Starbulls Rosenheim',
        verein_id      INTEGER,
        pushover_user  TEXT,
        pushover_token TEXT,
        push_aktiv     BOOLEAN NOT NULL DEFAULT false,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    console.log("[konten] Tabelle bereit");
  } catch (e) {
    console.error("[konten] Datenbank nicht erreichbar:", e instanceof Error ? e.message : e);
  }
}
function hashe(passwort) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(passwort, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
function pruefeHash(passwort, gespeichert) {
  const [salt, hash] = gespeichert.split(":");
  if (!salt || !hash) return false;
  const versuch = crypto.scryptSync(passwort, salt, 64);
  const original = Buffer.from(hash, "hex");
  return versuch.length === original.length && crypto.timingSafeEqual(versuch, original);
}
function base64url(b) {
  return b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function tokenBauen(kontoId) {
  const kopf = base64url(Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const jetzt = Math.floor(Date.now() / 1e3);
  const inhalt = base64url(
    Buffer.from(JSON.stringify({ sub: kontoId, iat: jetzt, exp: jetzt + TOKEN_TAGE * 86400 }))
  );
  const signatur = base64url(
    crypto.createHmac("sha256", JWT_SECRET).update(`${kopf}.${inhalt}`).digest()
  );
  return `${kopf}.${inhalt}.${signatur}`;
}
function tokenLesen(token) {
  const teile = token.split(".");
  if (teile.length !== 3) return null;
  const [kopf, inhalt, signatur] = teile;
  const erwartet = base64url(
    crypto.createHmac("sha256", JWT_SECRET).update(`${kopf}.${inhalt}`).digest()
  );
  if (signatur !== erwartet) return null;
  try {
    const d = JSON.parse(Buffer.from(inhalt, "base64").toString());
    if (!d.sub || !d.exp || d.exp * 1e3 < Date.now()) return null;
    return Number(d.sub);
  } catch {
    return null;
  }
}
function requireKonto(req, res, next) {
  const kopf = String(req.headers.authorization ?? "");
  const token = kopf.startsWith("Bearer ") ? kopf.slice(7) : "";
  const id = token ? tokenLesen(token) : null;
  if (!id) {
    res.status(401).json({ fehler: "Bitte anmelden." });
    return;
  }
  req.kontoId = id;
  next();
}
async function holeKontoMitFavorit(liga) {
  try {
    const r = await pool.query(
      `SELECT id, email, name, liga, verein_name, verein_id, pushover_user, pushover_token, push_aktiv
         FROM konten WHERE liga = $1 AND push_aktiv = true`,
      [liga]
    );
    return r.rows;
  } catch {
    return [];
  }
}
var kontoRouter = Router();
kontoRouter.post("/registrieren", async (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const passwort = String(req.body?.passwort ?? "");
  const name = String(req.body?.name ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) {
    return res.status(400).json({ fehler: "Bitte eine g\xFCltige E-Mail angeben." });
  }
  if (passwort.length < 8) {
    return res.status(400).json({ fehler: "Das Passwort braucht mindestens 8 Zeichen." });
  }
  try {
    const r = await pool.query(
      `INSERT INTO konten (email, passwort_hash, name) VALUES ($1,$2,$3) RETURNING id`,
      [email, hashe(passwort), name]
    );
    const id = r.rows[0].id;
    res.json({ token: tokenBauen(id), konto: await ladeKonto(id) });
  } catch (e) {
    const doppelt = e && typeof e === "object" && "code" in e && e.code === "23505";
    res.status(doppelt ? 409 : 500).json({
      fehler: doppelt ? "Diese E-Mail ist schon registriert." : "Registrierung fehlgeschlagen."
    });
  }
});
kontoRouter.post("/anmelden", async (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const passwort = String(req.body?.passwort ?? "");
  try {
    const r = await pool.query(
      `SELECT id, passwort_hash FROM konten WHERE email = $1`,
      [email]
    );
    const zeile = r.rows[0];
    if (!zeile || !pruefeHash(passwort, zeile.passwort_hash)) {
      return res.status(401).json({ fehler: "E-Mail oder Passwort stimmt nicht." });
    }
    res.json({ token: tokenBauen(zeile.id), konto: await ladeKonto(zeile.id) });
  } catch {
    res.status(500).json({ fehler: "Anmeldung fehlgeschlagen." });
  }
});
kontoRouter.get("/ich", requireKonto, async (req, res) => {
  res.json({ konto: await ladeKonto(req.kontoId) });
});
kontoRouter.patch("/ich", requireKonto, async (req, res) => {
  const erlaubt = {
    name: "name",
    liga: "liga",
    vereinName: "verein_name",
    vereinId: "verein_id",
    pushoverUser: "pushover_user",
    pushoverToken: "pushover_token",
    pushAktiv: "push_aktiv"
  };
  const felder = [];
  const werte = [];
  for (const [js, spalte] of Object.entries(erlaubt)) {
    if (req.body?.[js] === void 0) continue;
    felder.push(`${spalte} = $${werte.length + 2}`);
    werte.push(req.body[js]);
  }
  if (!felder.length) return res.json({ konto: await ladeKonto(req.kontoId) });
  try {
    await pool.query(
      `UPDATE konten SET ${felder.join(", ")}, updated_at = NOW() WHERE id = $1`,
      [req.kontoId, ...werte]
    );
    res.json({ konto: await ladeKonto(req.kontoId) });
  } catch {
    res.status(500).json({ fehler: "Speichern fehlgeschlagen." });
  }
});
kontoRouter.delete("/ich", requireKonto, async (req, res) => {
  await pool.query("DELETE FROM konten WHERE id = $1", [req.kontoId]);
  res.json({ ok: true });
});
async function ladeKonto(id) {
  const r = await pool.query(
    `SELECT id, email, name, liga, verein_name, verein_id, pushover_user, pushover_token, push_aktiv
       FROM konten WHERE id = $1`,
    [id]
  );
  return r.rows[0] ?? null;
}

// server.ts
var HIER = path.dirname(fileURLToPath(import.meta.url));
var app = express();
app.use(express.json({ limit: "256kb" }));
var CACHE = {
  del2: { tabelle: [], tabelleStand: 0, spiele: [], spieleStand: 0, news: [], newsStand: 0 },
  del: { tabelle: [], tabelleStand: 0, spiele: [], spieleStand: 0, news: [], newsStand: 0 },
  nhl: { tabelle: [], tabelleStand: 0, spiele: [], spieleStand: 0, news: [], newsStand: 0 }
};
var laeuft = {};
async function aktualisiere(liga, was) {
  const key = `${liga}:${was}`;
  if (laeuft[key]) return;
  laeuft[key] = true;
  try {
    if (was === "tabelle") {
      const t = await tabelleFuer(liga);
      if (t.length) {
        CACHE[liga].tabelle = t;
        CACHE[liga].tabelleStand = Date.now();
      }
    } else if (was === "spiele") {
      const s = await spieleFuer(liga);
      if (s.length) {
        CACHE[liga].spiele = s;
        CACHE[liga].spieleStand = Date.now();
        await pruefePush(liga, s);
      }
    } else {
      const n = await newsFuer(liga);
      if (n.length) {
        CACHE[liga].news = await reicheNewsAn(liga, n, 6);
        CACHE[liga].newsStand = Date.now();
      }
    }
  } catch (e) {
    console.warn(`[${key}]`, e instanceof Error ? e.message : e);
  } finally {
    laeuft[key] = false;
  }
}
var gemeldet = /* @__PURE__ */ new Set();
async function pruefePush(liga, spiele) {
  if (!pushClient.istKonfiguriert()) return;
  const fertig = spiele.filter((s) => s.beendet && s.heimTore != null && s.gastTore != null);
  if (!fertig.length) return;
  const konten = await holeKontoMitFavorit(liga).catch(() => []);
  for (const spiel of fertig) {
    const marke = `${liga}:${spiel.id}`;
    if (gemeldet.has(marke)) continue;
    gemeldet.add(marke);
    if (spiel.datum) {
      const zeit = (/* @__PURE__ */ new Date(`${spiel.datum}T20:00:00`)).getTime();
      if (Date.now() - zeit > 3 * 60 * 60 * 1e3) continue;
    }
    for (const k of konten) {
      if (!k.pushover_user || !k.pushover_token || !k.push_aktiv) continue;
      const beteiligt = spiel.heim.name.toLowerCase().includes(k.verein_name.toLowerCase()) || spiel.gast.name.toLowerCase().includes(k.verein_name.toLowerCase());
      if (!beteiligt) continue;
      await pushClient.sende(
        {
          titel: `${spiel.heim.kurz} ${spiel.heimTore}:${spiel.gastTore} ${spiel.gast.kurz}`,
          text: `${spiel.heim.name} \u2013 ${spiel.gast.name} \xB7 Spiel beendet`,
          url: "https://icehockey.nas-timgreen.com/#/spiele"
        },
        { userKey: k.pushover_user, appToken: k.pushover_token }
      );
    }
  }
}
app.get("/api/health", async (_req, res) => {
  res.json({
    ok: true,
    ligen: Object.fromEntries(
      Object.entries(CACHE).map(([l, c]) => [
        l,
        { tabelle: c.tabelle.length, spiele: c.spiele.length, news: c.news.length }
      ])
    ),
    push: pushClient.istKonfiguriert()
  });
});
app.get("/api/:liga/tabelle", (req, res) => {
  const liga = ligaAus(req.params.liga);
  if (!liga) return res.status(400).json({ fehler: "Unbekannte Liga." });
  const live = String(req.query.live ?? "") === "1";
  const c = CACHE[liga];
  res.json({
    zeilen: live ? rechneLiveTabelle(c.tabelle, c.spiele) : c.tabelle,
    stand: c.tabelleStand,
    liveBerechnet: live
  });
});
app.get("/api/:liga/spiele", (req, res) => {
  const liga = ligaAus(req.params.liga);
  if (!liga) return res.status(400).json({ fehler: "Unbekannte Liga." });
  const nurLive = String(req.query.live ?? "") === "1";
  const verein = String(req.query.verein ?? "").toLowerCase();
  let liste = CACHE[liga].spiele;
  if (nurLive) liste = liste.filter((s) => s.live);
  if (verein) {
    liste = liste.filter(
      (s) => s.heim.name.toLowerCase().includes(verein) || s.gast.name.toLowerCase().includes(verein) || s.heim.kurz.toLowerCase() === verein || s.gast.kurz.toLowerCase() === verein
    );
  }
  res.json({ spiele: liste, stand: CACHE[liga].spieleStand });
});
app.get("/api/:liga/news", (req, res) => {
  const liga = ligaAus(req.params.liga);
  if (!liga) return res.status(400).json({ fehler: "Unbekannte Liga." });
  res.json({ news: CACHE[liga].news, stand: CACHE[liga].newsStand });
});
app.get("/api/:liga/artikel", async (req, res) => {
  const liga = ligaAus(req.params.liga);
  if (!liga) return res.status(400).json({ fehler: "Unbekannte Liga." });
  const url = String(req.query.url ?? "");
  if (!/^https:\/\/(www\.(del-2\.org|penny-del\.org)|www\.nhl\.com)\//.test(url)) {
    return res.status(400).json({ fehler: "Nur Quellen der drei Ligen erlaubt." });
  }
  const artikel = await ladeArtikel(liga, url);
  if (!artikel) return res.status(404).json({ fehler: "Artikel nicht lesbar." });
  res.json(artikel);
});
app.post("/api/push/test", async (req, res) => {
  const zugang = req.body;
  if (!zugang?.userKey || !zugang?.appToken) {
    return res.status(400).json({ fehler: "userKey und appToken angeben." });
  }
  const ok = await pushClient.sende(
    { titel: "Icehockey", text: "Testnachricht \u2014 die Verbindung funktioniert." },
    zugang
  );
  res.json({ ok });
});
function ligaAus(roh) {
  return roh === "del2" || roh === "del" || roh === "nhl" ? roh : null;
}
app.use("/api/konto", kontoRouter);
var DIST = path.join(HIER, "dist");
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(DIST, "index.html"));
  });
}
var MINUTE = 6e4;
setInterval(() => {
  for (const l of ["del2", "del", "nhl"]) void aktualisiere(l, "tabelle");
}, 10 * MINUTE);
setInterval(() => {
  for (const l of ["del2", "del", "nhl"]) void aktualisiere(l, "spiele");
}, 5 * MINUTE);
setInterval(() => {
  for (const l of ["del2", "del", "nhl"]) {
    if (CACHE[l].spiele.some((s) => s.live)) void aktualisiere(l, "spiele");
  }
}, 15e3);
setInterval(() => {
  for (const l of ["del2", "del", "nhl"]) void aktualisiere(l, "news");
}, 10 * MINUTE);
var PORT = Number(process.env.PORT) || 3e3;
async function start() {
  await initKonten();
  for (const l of ["del2", "del", "nhl"]) {
    void aktualisiere(l, "tabelle");
    void aktualisiere(l, "spiele");
    void aktualisiere(l, "news");
  }
  app.listen(PORT, () => console.log(`[icehockey] laeuft auf Port ${PORT}`));
}
void start();
