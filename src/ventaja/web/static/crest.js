// Team monograms: a generated badge (three letters and a fixed colour per team) in place of club
// crests, which are the clubs' trademarks and not part of the SkillCorner data.
const ABBR = {
  "Basquet Girona": "GIR",
  "San Pablo Burgos": "BUR",
  "Coviran Granada": "GRA",
  "Leche Rio Breogan": "BRE",
  "Valencia BC": "VBC",
  "Bitci Baskonia": "BKN",
  "Dreamland Gran Canaria": "GCA",
  "BAXI Manresa": "MAN",
  "Casademont Zaragoza": "ZAR",
  "BC MoraBanc Andorra": "AND",
  "Lenovo Tenerife": "TEN",
  "CB UCAM Murcia": "MUR",
  "Bilbao Basket": "BIL",
  "Club Joventut Badalona": "JOV",
  "Real Madrid": "RMA",
  Malaga: "MAL",
  "BC Barcelona": "BAR",
};
const KNOWN = Object.keys(ABBR);

function hash(s) {
  let x = 0;
  for (const ch of s) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return x;
}

export function abbr(name) {
  return (
    ABBR[name] ||
    (
      name
        .replace(/[^A-Za-z ]/g, "")
        .trim()
        .split(/\s+/)
        .pop() || "?"
    )
      .slice(0, 3)
      .toUpperCase()
  );
}

// Golden-angle hues over the known teams keep neighbours apart; other names hash to a hue.
export function crestColor(name) {
  const i = KNOWN.indexOf(name);
  const hue = i >= 0 ? (i * 137.508 + 12) % 360 : hash(name) % 360;
  return "hsl(" + hue.toFixed(0) + " 58% 40%)";
}

export function crest(name, large) {
  const s = document.createElement("span");
  s.className = large ? "crest lg" : "crest";
  s.textContent = abbr(name);
  s.style.setProperty("--crest", crestColor(name));
  s.setAttribute("aria-hidden", "true");
  return s;
}

// Badge and name; plain text when the team is unknown.
export function teamTag(name, large) {
  if (!name || name === "-") return document.createTextNode("-");
  const w = document.createElement("span");
  w.className = "team";
  w.title = name;
  w.append(crest(name, large), document.createTextNode(name));
  return w;
}
