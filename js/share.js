export const PRESETS = {
  family: "No matter how many miles lie between us, you are always closest to my heart. Wishing you cozy evenings, joyful laughter, and endless blessings this Christmas.",
  romantic: "Of all the gifts under the tree, having you in my life remains my greatest treasure. Merry Christmas, my love—here is to many more magical winters together.",
  corporate: "Thank you for an extraordinary year of trust and partnership. Wishing you and your team a luminous Christmas and a remarkably prosperous New Year.",
  friendly: "May your holidays sparkle with warmth, great music, unforgettable moments, and plenty of cheer. Merry Christmas and a fantastic year ahead!"
};

export const THEMES = {
  midnight: {
    label: "Royal Midnight Gold",
    swatch: "linear-gradient(135deg, #06131c, #e8c468)",
    bgColor: 0x051018,
    cardPrimary: "#0a1c26",
    cardSecondary: "#040b10",
    accentHex: "#e8c468",
    accentBrightHex: "#fff3cc",
    sealColor: 0xb01e31,
    lightMain: 0xffdf9a,
    lightAccent: 0x3ba89e,
    treeTint: 0x0f4d3f
  },
  crimson: {
    label: "Classic Velvet Crimson",
    swatch: "linear-gradient(135deg, #4b0917, #e5be67)",
    bgColor: 0x160308,
    cardPrimary: "#2b0711",
    cardSecondary: "#120206",
    accentHex: "#e5be67",
    accentBrightHex: "#fff1c2",
    sealColor: 0xc21d34,
    lightMain: 0xffd57e,
    lightAccent: 0xff5e78,
    treeTint: 0x0e4430
  },
  aurora: {
    label: "Frosted Winter Aurora",
    swatch: "linear-gradient(135deg, #07222b, #a6f2e4)",
    bgColor: 0x030e14,
    cardPrimary: "#08222c",
    cardSecondary: "#030d12",
    accentHex: "#a6f2e4",
    accentBrightHex: "#f2fffd",
    sealColor: 0x1e6078,
    lightMain: 0xb6fff2,
    lightAccent: 0x70b8ff,
    treeTint: 0x145963
  }
};

export function encodePayload(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodePayload(str) {
  let b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4) b64 += "=";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function normalizeTheme(theme) {
  if (theme && THEMES[theme]) return theme;
  if (theme === "emerald") return "midnight";
  if (theme === "rosegold") return "crimson";
  return "midnight";
}

export function parseCardFromLocation(defaults) {
  const next = { ...defaults };
  let isRecipientMode = false;

  try {
    const hash = window.location.hash || "";
    if (hash.startsWith("#c=")) {
      const data = decodePayload(hash.slice(3));
      if (data.to) next.to = String(data.to);
      if (data.from) next.from = String(data.from);
      if (data.msg) next.msg = String(data.msg);
      if (data.prefix) next.prefix = String(data.prefix);
      if (data.tag) next.tag = String(data.tag);
      next.theme = normalizeTheme(data.theme);
      if (data.song) next.song = String(data.song);
      isRecipientMode = true;
      return { state: next, isRecipientMode };
    }

    const params = new URLSearchParams(window.location.search);
    if (params.has("to") || params.has("from") || params.has("msg")) {
      if (params.get("to")) next.to = params.get("to");
      if (params.get("from")) next.from = params.get("from");
      if (params.get("msg")) next.msg = params.get("msg");
      if (params.get("prefix")) next.prefix = params.get("prefix");
      if (params.get("tag")) next.tag = params.get("tag");
      next.theme = normalizeTheme(params.get("theme"));
      if (params.get("song")) next.song = params.get("song");
      isRecipientMode = true;
    }
  } catch (err) {
    console.warn("Unable to decode URL card data:", err);
  }

  return { state: next, isRecipientMode };
}

export function buildShareLink(state) {
  const payload = {
    to: (state.to || "").trim() || "Friend",
    from: (state.from || "").trim() || "Warm Wishes",
    msg: (state.msg || "").trim() || PRESETS.family,
    prefix: (state.prefix || "").trim() || "Specially for",
    tag: (state.tag || "").trim() || "Season's Greetings · 2026",
    theme: normalizeTheme(state.theme),
    song: state.song || "silent"
  };

  const encoded = encodePayload(payload);
  const loc = window.location;
  const origin = loc.origin && loc.origin !== "null" ? loc.origin : "";
  const base = origin ? `${origin}${loc.pathname}` : `${loc.pathname || "./"}`;
  return `${base}#c=${encoded}`;
}
