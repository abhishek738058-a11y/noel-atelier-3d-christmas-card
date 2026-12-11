import { ChristmasScene3D } from "./scene3d.js";
import { HolidayAudio } from "./audio.js";
import { PRESETS, THEMES, parseCardFromLocation, buildShareLink, normalizeTheme } from "./share.js";

const DEFAULT_STATE = {
  to: "Eleanor",
  from: "Julian Vance",
  msg: PRESETS.family,
  prefix: "Specially for",
  tag: "Season's Greetings · 2026",
  theme: "midnight",
  song: "silent"
};

let { state, isRecipientMode } = parseCardFromLocation(DEFAULT_STATE);
let scene3d = null;
const audio = new HolidayAudio();
audio.setSong(state.song);

const els = {
  webglStage: document.getElementById("webgl-stage"),
  soundToggleBtn: document.getElementById("soundToggleBtn"),
  soundLabel: document.getElementById("soundLabel"),
  inspectBtn: document.getElementById("inspectBtn"),
  inspectLabel: document.getElementById("inspectLabel"),
  openStudioBtn: document.getElementById("openStudioBtn"),
  openStudioLabel: document.getElementById("openStudioLabel"),
  closeStudioBtn: document.getElementById("closeStudioBtn"),
  envelopeHud: document.getElementById("envelopeHud"),
  hudRecipient: document.getElementById("hudRecipient"),
  openCardBtn: document.getElementById("openCardBtn"),
  cardHud: document.getElementById("cardHud"),
  cardHudTag: document.getElementById("cardHudTag"),
  cardHudPrefix: document.getElementById("cardHudPrefix"),
  cardHudTo: document.getElementById("cardHudTo"),
  cardHudMsg: document.getElementById("cardHudMsg"),
  cardHudFrom: document.getElementById("cardHudFrom"),
  replayBtn: document.getElementById("replayBtn"),
  createOwnBtn: document.getElementById("createOwnBtn"),
  sparkleBtn: document.getElementById("sparkleBtn"),
  inputRecipient: document.getElementById("inputRecipient"),
  inputSender: document.getElementById("inputSender"),
  inputMessage: document.getElementById("inputMessage"),
  inputPrefix: document.getElementById("inputPrefix"),
  inputTag: document.getElementById("inputTag"),
  inputSong: document.getElementById("inputSong"),
  countTo: document.getElementById("countTo"),
  countMsg: document.getElementById("countMsg"),
  shareLinkBox: document.getElementById("shareLinkBox"),
  copyLinkBtn: document.getElementById("copyLinkBtn"),
  whatsappBtn: document.getElementById("whatsappBtn"),
  previewRecipientBtn: document.getElementById("previewRecipientBtn"),
  goToShareTabBtn: document.getElementById("goToShareTabBtn"),
  toast: document.getElementById("toast")
};

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2600);
}

let textureTimer = null;
function sync3DTextures() {
  if (!scene3d) return;
  clearTimeout(textureTimer);
  textureTimer = setTimeout(() => {
    scene3d.updateCardTextures(state);
  }, 40);
}

function switchTab(tabName) {
  document.querySelectorAll("[data-tab]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll("[data-pane]").forEach(pane => {
    pane.classList.toggle("active", pane.dataset.pane === tabName);
  });
}

function setStudioOpen(open) {
  document.body.classList.toggle("studio-open", open);
  if (scene3d) scene3d.setStudioOpen(open);
}

function renderUI() {
  state.theme = normalizeTheme(state.theme);
  document.body.setAttribute("data-theme", state.theme);

  const cleanTo = (state.to || "").trim() || "Friend";
  const cleanFrom = (state.from || "").trim() || "Warm Wishes";
  const cleanMsg = (state.msg || "").trim() || PRESETS.family;
  const cleanPrefix = (state.prefix || "").trim() || "Specially for";
  const cleanTag = (state.tag || "").trim() || "Season's Greetings · 2026";

  els.hudRecipient.textContent = `${cleanPrefix} ${cleanTo}`;
  els.cardHudTag.textContent = cleanTag;
  els.cardHudPrefix.textContent = cleanPrefix;
  els.cardHudTo.textContent = cleanTo;
  els.cardHudMsg.textContent = cleanMsg;
  els.cardHudFrom.textContent = cleanFrom;

  els.openStudioLabel.textContent = isRecipientMode ? "Create Your Own Card" : "Customize & Share";
  if (isRecipientMode) {
    els.openStudioBtn.classList.remove("primary");
    els.openStudioBtn.classList.add("subtle");
  } else {
    els.openStudioBtn.classList.add("primary");
    els.openStudioBtn.classList.remove("subtle");
  }

  els.inputRecipient.value = state.to;
  els.inputSender.value = state.from;
  els.inputMessage.value = state.msg;
  els.inputPrefix.value = state.prefix;
  els.inputTag.value = state.tag;
  els.inputSong.value = state.song;

  els.countTo.textContent = `${state.to.length}/60`;
  els.countMsg.textContent = `${state.msg.length}/500`;

  document.querySelectorAll("[data-theme-choice]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.themeChoice === state.theme);
  });

  const shareUrl = buildShareLink(state);
  els.shareLinkBox.textContent = shareUrl;
  const waMsg = encodeURIComponent(`🎄 I created a 3D animated Christmas card for ${cleanTo}! Tap to unseal it:\n${shareUrl}`);
  els.whatsappBtn.href = `https://wa.me/?text=${waMsg}`;

  sync3DTextures();
}

function triggerOpenExperience() {
  els.envelopeHud.classList.add("hidden");
  audio.playOpenChime();
  if (scene3d) {
    scene3d.openCard();
  } else {
    els.cardHud.classList.remove("hidden");
  }
}

function showOpenedCardDirect() {
  els.envelopeHud.classList.add("hidden");
  els.cardHud.classList.remove("hidden");
  if (scene3d) scene3d.showCardImmediate();
}

function resetToEnvelope() {
  els.cardHud.classList.add("hidden");
  els.cardHud.classList.remove("inspected");
  els.envelopeHud.classList.remove("hidden");
  if (scene3d) {
    scene3d.setInspectMode(false);
    scene3d.resetEnvelope();
  }
  els.inspectLabel.textContent = "Inspect 3D";
}

function toggleInspectMode() {
  const next = !els.cardHud.classList.contains("inspected");
  els.cardHud.classList.toggle("inspected", next);
  els.inspectLabel.textContent = next ? "Show Message" : "Inspect 3D";
  if (scene3d) scene3d.setInspectMode(next);
}

async function copyShareableLink() {
  const url = buildShareLink(state);
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
      showToast("Shareable 3D card link copied!");
      return;
    }
  } catch {}
  const ta = document.createElement("textarea");
  ta.value = url;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand("copy");
    showToast("Shareable 3D card link copied!");
  } catch {
    showToast("Copy the link from the box above");
  }
  document.body.removeChild(ta);
}

/* Initialize 3D Stage Safely */
try {
  scene3d = new ChristmasScene3D(els.webglStage, {
    onEnvelopeClick: () => triggerOpenExperience(),
    onOpenComplete: () => {
      els.cardHud.classList.remove("hidden");
      els.inspectBtn.style.display = "inline-flex";
    }
  });
  scene3d.applyTheme(state.theme);
} catch (err) {
  console.warn("WebGL unavailable, using glassmorphic fallback:", err);
}

/* Event Listeners */
els.openCardBtn.addEventListener("click", triggerOpenExperience);
els.replayBtn.addEventListener("click", resetToEnvelope);
els.inspectBtn.addEventListener("click", toggleInspectMode);
els.sparkleBtn.addEventListener("click", () => {
  if (scene3d) scene3d.triggerBurst();
  audio.playOpenChime();
});

els.soundToggleBtn.addEventListener("click", () => {
  if (audio.playing) {
    audio.stop();
    els.soundLabel.textContent = "Music: Off";
  } else {
    const started = audio.start();
    if (started) {
      els.soundLabel.textContent = "Music: On";
    } else {
      showToast("Select a melody in Studio Style tab");
    }
  }
});

els.openStudioBtn.addEventListener("click", () => {
  isRecipientMode = false;
  const open = !document.body.classList.contains("studio-open");
  setStudioOpen(open);
  if (open) showOpenedCardDirect();
  renderUI();
});

els.createOwnBtn.addEventListener("click", () => {
  isRecipientMode = false;
  setStudioOpen(true);
  switchTab("content");
  renderUI();
});

els.closeStudioBtn.addEventListener("click", () => setStudioOpen(false));
els.goToShareTabBtn.addEventListener("click", () => switchTab("share"));

document.querySelectorAll("[data-tab]").forEach(btn => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

els.inputRecipient.addEventListener("input", (e) => { state.to = e.target.value; renderUI(); });
els.inputSender.addEventListener("input", (e) => { state.from = e.target.value; renderUI(); });
els.inputMessage.addEventListener("input", (e) => { state.msg = e.target.value; renderUI(); });
els.inputPrefix.addEventListener("input", (e) => { state.prefix = e.target.value; renderUI(); });
els.inputTag.addEventListener("input", (e) => { state.tag = e.target.value; renderUI(); });
els.inputSong.addEventListener("change", (e) => {
  state.song = e.target.value;
  audio.setSong(state.song);
  if (!audio.playing && state.song === "none") els.soundLabel.textContent = "Music: Off";
  renderUI();
});

document.querySelectorAll("[data-preset]").forEach(btn => {
  btn.addEventListener("click", () => {
    const key = btn.dataset.preset;
    if (PRESETS[key]) {
      state.msg = PRESETS[key];
      renderUI();
      showToast("Template applied");
    }
  });
});

document.querySelectorAll("[data-theme-choice]").forEach(btn => {
  btn.addEventListener("click", () => {
    state.theme = btn.dataset.themeChoice;
    if (scene3d) scene3d.applyTheme(state.theme);
    renderUI();
  });
});

els.copyLinkBtn.addEventListener("click", copyShareableLink);

els.previewRecipientBtn.addEventListener("click", () => {
  setStudioOpen(false);
  isRecipientMode = true;
  resetToEnvelope();
  renderUI();
  showToast("Previewing Recipient Mode — Tap Unseal to open");
});

window.addEventListener("hashchange", () => {
  const parsed = parseCardFromLocation(DEFAULT_STATE);
  state = parsed.state;
  isRecipientMode = parsed.isRecipientMode;
  audio.setSong(state.song);
  if (scene3d) scene3d.applyTheme(state.theme);
  setStudioOpen(!isRecipientMode && window.innerWidth > 960);
  if (isRecipientMode) resetToEnvelope();
  else showOpenedCardDirect();
  renderUI();
});

/* Initial Boot */
renderUI();
if (isRecipientMode) {
  setStudioOpen(false);
  resetToEnvelope();
} else {
  showOpenedCardDirect();
  els.inspectBtn.style.display = "inline-flex";
  if (window.innerWidth > 960) setStudioOpen(true);
}
