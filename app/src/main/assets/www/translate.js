/*
 * Translation for "مساحة التواصل".
 * - Off by default. When on, text is sent to an online translation service (see Translator.java).
 * - "Two people" screen: each person has a language; a message is shown with its translation
 *   for the other person, and "read last message" reads the translation.
 * - Friends chat: incoming messages are translated into "my language" (each side translates what it receives).
 * - Dictation uses the speaker's language, so one person can speak Arabic and the other English.
 * Loaded after the main script and before social.js; it reuses the page's globals (copy, language, locales, ...).
 */
(function () {
  "use strict";

  const A = window.AndroidAPI;
  const nativeOk = !!(A && typeof A.translate === "function");
  const $ = (id) => document.getElementById(id);

  /* ------------------------------------------------------------------ strings */
  Object.assign(copy.ar, {
    trEnable: "ترجمة الرسائل",
    trMyLanguage: "لغتي",
    trPrivacy: "عند تفعيل الترجمة يُرسل نص الرسالة (دون اسمك أو كودك) إلى خدمة ترجمة عبر الإنترنت. الرسائل الصوتية المسجّلة لا تُترجم.",
    trPairTitle: "الترجمة بين الشخصين",
    trLangOne: "لغة الشخص الأول",
    trLangTwo: "لغة الشخص الثاني",
    trLabel: "ترجمة",
    trWorking: "جارٍ الترجمة…",
    trFailed: "تعذّرت الترجمة. اضغط للمحاولة مرة أخرى.",
  });
  Object.assign(copy.en, {
    trEnable: "Translate messages",
    trMyLanguage: "My language",
    trPrivacy: "When translation is on, the text of a message (without your name or code) is sent to an online translation service. Recorded voice messages aren’t translated.",
    trPairTitle: "Translation between the two people",
    trLangOne: "Person one’s language",
    trLangTwo: "Person two’s language",
    trLabel: "Translation",
    trWorking: "Translating…",
    trFailed: "Couldn’t translate. Tap to try again.",
  });

  /* ------------------------------------------------------------------ preferences */
  const read = (key, fallback) => preferenceStore.read(key, fallback);
  const write = (key, value) => preferenceStore.write(key, value);
  const LANGS = ["ar", "en"];
  const validLang = (v) => (LANGS.includes(v) ? v : "");

  const enabled = () => read("trEnabled", "false") === "true";
  const myLang = () => validLang(read("trMyLang", "")) || language;
  const pairLang = (label) => label === "personTwo"
    ? validLang(read("trLangTwo", "")) || "en"
    : validLang(read("trLangOne", "")) || "ar";
  const otherLabel = (label) => (label === "personTwo" ? "personOne" : "personTwo");

  /* ------------------------------------------------------------------ language detection (offline) */
  function detect(text) {
    let ar = 0, latin = 0;
    for (const ch of String(text || "")) {
      if (/\p{Script=Arabic}/u.test(ch)) ar++;
      else if (/\p{Script=Latin}/u.test(ch)) latin++;
    }
    if (!ar && !latin) return null;   // numbers, emoji, punctuation: nothing to translate
    return ar >= latin ? "ar" : "en";
  }

  /* ------------------------------------------------------------------ cache (keeps the last 200) */
  const CACHE_KEY = "masahat-tr-cache-v1";
  let cache = null;
  const cacheKey = (from, to, text) => `${from}>${to}:${text}`;
  function cacheMap() {
    if (cache) return cache;
    try { cache = new Map(JSON.parse(localStorage.getItem(CACHE_KEY) || "[]")); }
    catch (e) { cache = new Map(); }
    return cache;
  }
  function remember(key, value) {
    const map = cacheMap();
    map.delete(key);
    map.set(key, value);
    while (map.size > 200) map.delete(map.keys().next().value);
    try { localStorage.setItem(CACHE_KEY, JSON.stringify([...map])); } catch (e) { /* storage full: keep memory only */ }
  }
  const cached = (text, to, from) => cacheMap().get(cacheKey(from || detect(text), to, String(text || "").trim())) || null;

  /* ------------------------------------------------------------------ requests */
  let nextId = 1;
  const pending = new Map();
  const inflight = new Map();

  window.__masahatTr = function (r) {
    const p = pending.get(r && r.id);
    if (!p) return;
    pending.delete(r.id);
    clearTimeout(p.timer);
    p.resolve(r.ok ? String(r.text || "") : null);
  };

  function request(text, from, to) {
    return new Promise((resolve) => {
      if (navigator.onLine === false) return resolve(null);
      if (nativeOk) {
        const id = nextId++;
        const timer = setTimeout(() => { pending.delete(id); resolve(null); }, 30000);
        pending.set(id, { resolve, timer });
        try { A.translate(id, text, from, to); }
        catch (e) { pending.delete(id); clearTimeout(timer); resolve(null); }
        return;
      }
      // Outside the app (a normal browser), the page asks the service directly.
      const url = "https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=" + from + "&tl=" + to + "&q=" + encodeURIComponent(text);
      fetch(url)
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => resolve(json && Array.isArray(json[0]) ? json[0].map((s) => (s && s[0]) || "").join("") : null))
        .catch(() => resolve(null));
    });
  }

  /* Resolves to the translation, or null when there is nothing to translate or it failed. */
  function translate(text, to, from) {
    text = String(text || "").trim();
    from = from || detect(text);
    if (!text || !from || !to || from === to) return Promise.resolve(null);
    const key = cacheKey(from, to, text);
    const hit = cacheMap().get(key);
    if (hit) return Promise.resolve(hit);
    if (inflight.has(key)) return inflight.get(key);
    const job = request(text, from, to).then((out) => {
      inflight.delete(key);
      out = out && out.trim();
      if (out) remember(key, out);
      return out || null;
    });
    inflight.set(key, job);
    return job;
  }

  /* ------------------------------------------------------------------ the translated line under a message */
  /*
   * Adds a "Translation: ..." line after `anchor`. With allowNetwork=false only a cached translation is shown
   * (used for old messages). Resolves to the translated text, or null.
   */
  function show(anchor, text, from, to, allowNetwork) {
    const hit = cached(text, to, from);
    if (hit && hit === String(text).trim()) return Promise.resolve(null);   // translation is identical: nothing to show
    if (!hit && !allowNetwork) return Promise.resolve(null);

    const line = document.createElement("span");
    line.className = "tr-line";
    line.dir = "auto";
    const tag = document.createElement("span");
    tag.className = "tr-tag";
    tag.dataset.i18n = "trLabel";
    tag.textContent = copy[language].trLabel;
    const body = document.createElement("span");
    body.className = "tr-text";
    body.dir = "auto";
    line.append(tag, body);
    anchor.after(line);

    const setBody = (key, plain) => {
      if (key) { body.dataset.i18n = key; body.textContent = copy[language][key]; }
      else { delete body.dataset.i18n; body.textContent = plain; }
    };
    const run = () => {
      line.classList.remove("failed");
      line.classList.add("pending");
      line.onclick = null;
      setBody("trWorking");
      return translate(text, to, from).then((out) => {
        line.classList.remove("pending");
        if (out && out !== String(text).trim()) { setBody(null, out); return out; }
        if (out) { line.remove(); return null; }   // same text back (a name, for example)
        line.classList.add("failed");
        setBody("trFailed");
        line.onclick = run;
        return null;
      });
    };
    if (hit) { setBody(null, hit); return Promise.resolve(hit); }
    return run();
  }

  /* ------------------------------------------------------------------ "two people" screen */
  let lastPairEl = null;
  let lastPairTranslation = null;   // promise for the newest message's translation, or null when none is needed

  function onMessage(conversation, messageEl, text, label, persist) {
    if (conversation !== "pair") return;
    lastPairEl = messageEl;
    lastPairTranslation = null;
    if (!enabled()) return;
    const to = pairLang(otherLabel(label));
    const from = detect(text) || pairLang(label);
    if (!from || from === to) return;
    const anchor = messageEl.querySelector(".message-text");
    if (!anchor) return;
    const job = show(anchor, text, from, to, persist);   // restored messages only use cached translations
    if (lastPairEl === messageEl) lastPairTranslation = job;
  }

  /* What "read last message" should say in the pair screen: the translation when there is one. */
  function spokenFor(conversation, original) {
    if (conversation === "pair" && lastPairTranslation) {
      return lastPairTranslation.then((t) => t || original);
    }
    return Promise.resolve(original);
  }

  /* ------------------------------------------------------------------ friends chat */
  const needs = (text) => enabled() && !!detect(text) && detect(text) !== myLang();

  function showIncoming(anchor, text, allowNetwork) {
    if (!needs(text)) return Promise.resolve(null);
    return show(anchor, text, detect(text), myLang(), allowNetwork);
  }

  /* For auto-reading incoming messages: the translation when it applies, otherwise the original. */
  function forSpeech(text) {
    if (!needs(text)) return Promise.resolve(text);
    return translate(text, myLang(), detect(text)).then((t) => t || text);
  }

  /* ------------------------------------------------------------------ dictation language */
  /* Returns a locale to force, or null to keep the app's normal behaviour. */
  function dictationLocale(target, speakerLabel) {
    if (!enabled()) return null;
    if (target === "pair") return locales[pairLang(speakerLabel)] || null;
    const chosen = $("speechLanguage") && $("speechLanguage").value;
    return !chosen || chosen === "auto" ? locales[myLang()] || null : null;
  }

  /* ------------------------------------------------------------------ settings controls */
  function bind() {
    const switches = [$("trEnabled"), $("trEnabledPair")].filter(Boolean);
    for (const box of switches) {
      box.checked = enabled();
      box.addEventListener("change", () => {
        write("trEnabled", box.checked);
        for (const other of switches) other.checked = box.checked;
      });
    }

    const mine = $("trMyLang");
    if (mine) {
      mine.value = myLang();
      mine.addEventListener("change", () => write("trMyLang", mine.value));
      // Until the person picks one explicitly, "my language" follows the interface language.
      const sel = $("languageSelect");
      if (sel) sel.addEventListener("change", () => { if (!validLang(read("trMyLang", ""))) mine.value = myLang(); });
    }

    for (const [id, label] of [["trLangOne", "personOne"], ["trLangTwo", "personTwo"]]) {
      const select = $(id);
      if (!select) continue;
      select.value = pairLang(label);
      select.addEventListener("change", () => write(id, select.value));
    }
  }

  window.Translate = {
    enabled, myLang, detect, translate, cached, needs,
    showIncoming, forSpeech, onMessage, spokenFor, dictationLocale,
  };

  /* Messages restored from storage were drawn before this file loaded: give them their cached translation. */
  function restorePair() {
    const log = $("pairChat");
    if (!log) return;
    for (const el of log.querySelectorAll(".message")) {
      const textEl = el.querySelector(".message-text");
      if (!textEl || el.querySelector(".tr-line")) continue;
      onMessage("pair", el, textEl.textContent, el.classList.contains("second") ? "personTwo" : "personOne", false);
    }
  }

  bind();
  restorePair();
  translatePage();
})();
