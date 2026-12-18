/*
 * Friends + remote chat for "مساحة التواصل".
 * - No account and no server of our own: messages travel through https://ntfy.sh (topic "mstw-<friend code>").
 * - Messages are end-to-end encrypted (ECDH P-256 + AES-GCM); history is kept on the device only.
 * Loaded after the main script; it reuses its globals (copy, language, screens, notify, speak, ...).
 */
(function () {
  "use strict";

  const A = window.AndroidAPI;
  const hasNative = !!(A && typeof A.recStart === "function" && window.crypto && window.crypto.subtle);
  const $ = (id) => document.getElementById(id);

  /* ------------------------------------------------------------------ strings */
  Object.assign(copy.ar, {
    friends: "الأصدقاء",
    friendsKicker: "التواصل عن بعد",
    friendsDescription: "أضف أصدقاءك بكود صغير وتحدثوا كتابةً أو صوتًا.",
    navFriends: "الأصدقاء",
    socUnavailableTitle: "الميزة غير متاحة",
    socUnavailableApp: "هذه الميزة تعمل داخل تطبيق أندرويد فقط.",
    socCountry: "رمز الدولة",
    socPhoneLabel: "رقم الهاتف",
    socPhonePlaceholder: "59 123 4567",
    socCopyCode: "نسخ الكود",
    socMyCode: "كودك:",
    socCopied: "تم نسخ الكود.",
    socErrBadCode: "الكود غير صحيح. يتكون من 12 رمزًا.",
    socCodeLabel: "كود الصديق",
    socConfirm: "تأكيد",
    socResend: "إعادة إرسال الرمز",
    socChangeNumber: "تغيير الرقم",
    socNameTitle: "ما اسمك؟",
    socNameHint: "يظهر اسمك لأصدقائك.",
    socNamePlaceholder: "اسمك",
    socSaveName: "حفظ ومتابعة",
    socSending: "جارٍ الإرسال…",
    socCodeSent: "تم إرسال الرمز إلى",
    socChecking: "جارٍ التحقق…",
    socErrInvalidPhone: "رقم الهاتف غير صحيح. اكتب رمز الدولة ثم الرقم.",
    socErrInvalidCode: "رمز التحقق غير صحيح.",
    socErrTooMany: "وصلت حد الإرسال في ntfy.sh. حاول لاحقًا.",
    socErrFailed: "تعذّر إكمال العملية. تحقق من الإنترنت وحاول مرة أخرى.",
    socSignOut: "تسجيل الخروج",
    socAddTitle: "إضافة صديق",
    socAddHint: "اكتب كود صديقك (12 رمزًا).",
    socAddButton: "إرسال طلب",
    socRequests: "طلبات الصداقة",
    socAccept: "قبول",
    socDecline: "رفض",
    socCancelRequest: "إلغاء الطلب",
    socFriendsTitle: "أصدقائي",
    socNoFriends: "لا يوجد أصدقاء بعد",
    socNoFriendsHint: "أضف صديقك بكوده لتبدأوا المحادثة.",
    socPending: "بانتظار القبول",
    socSelf: "هذا كودك أنت.",
    socAlready: "أنتما صديقان بالفعل.",
    socRequestSent: "تم إرسال الطلب. يصل لصاحبك إذا فتح التطبيق خلال 12 ساعة.",
    socRequestExists: "أرسلت طلبًا لهذا الشخص من قبل.",
    socAccepted: "تمت إضافة الصديق.",
    socVoiceMsg: "رسالة صوتية",
    socBackLabel: "رجوع إلى الأصدقاء",
    socRemove: "حذف الصديق",
    socRemoveAgain: "اضغط مرة أخرى للتأكيد",
    socTypeMessage: "اكتب رسالة…",
    socDictate: "إملاء",
    socRecord: "تسجيل رسالة صوتية",
    socRecording: "جارٍ التسجيل…",
    socCancel: "إلغاء",
    socPlay: "تشغيل",
    socPause: "إيقاف مؤقت",
    socReadLast: "قراءة آخر رسالة وصلت",
    socSpeakMessage: "قراءة الرسالة",
    socNoMessages: "لا توجد رسائل بعد. ابدأ المحادثة.",
    socMicDenied: "لم يُسمح باستخدام الميكروفون.",
    socTooShort: "التسجيل قصير جدًا.",
    socRecFailed: "تعذّر التسجيل.",
    socSendFailed: "تعذّر الإرسال. تحقق من الإنترنت.",
    socLoadFailed: "تعذّر التحديث. تحقق من الإنترنت.",
    socAutoRead: "قراءة الرسائل الواردة تلقائيًا",
  });
  Object.assign(copy.en, {
    friends: "Friends",
    friendsKicker: "Remote chat",
    friendsDescription: "Add friends with a short code and talk by text or voice.",
    navFriends: "Friends",
    socUnavailableTitle: "Feature unavailable",
    socUnavailableApp: "This feature works only inside the Android app.",
    socCountry: "Country code",
    socPhoneLabel: "Phone number",
    socPhonePlaceholder: "59 123 4567",
    socCopyCode: "Copy code",
    socMyCode: "Your code:",
    socCopied: "Code copied.",
    socErrBadCode: "That code isn’t valid. It has 12 characters.",
    socCodeLabel: "Friend code",
    socConfirm: "Confirm",
    socResend: "Resend code",
    socChangeNumber: "Change number",
    socNameTitle: "What’s your name?",
    socNameHint: "Your friends will see this name.",
    socNamePlaceholder: "Your name",
    socSaveName: "Save and continue",
    socSending: "Sending…",
    socCodeSent: "Code sent to",
    socChecking: "Checking…",
    socErrInvalidPhone: "The phone number isn’t valid. Enter the country code, then the number.",
    socErrInvalidCode: "The verification code is wrong.",
    socErrTooMany: "ntfy.sh sending limit reached. Try again later.",
    socErrFailed: "Something went wrong. Check your connection and try again.",
    socSignOut: "Sign out",
    socAddTitle: "Add a friend",
    socAddHint: "Enter your friend’s code (12 characters).",
    socAddButton: "Send request",
    socRequests: "Friend requests",
    socAccept: "Accept",
    socDecline: "Decline",
    socCancelRequest: "Cancel request",
    socFriendsTitle: "My friends",
    socNoFriends: "No friends yet",
    socNoFriendsHint: "Add a friend with their code to start chatting.",
    socPending: "Waiting for approval",
    socSelf: "That’s your own code.",
    socAlready: "You’re already friends.",
    socRequestSent: "Request sent. Your friend needs to open the app within 12 hours.",
    socRequestExists: "You already sent this person a request.",
    socAccepted: "Friend added.",
    socVoiceMsg: "Voice message",
    socBackLabel: "Back to friends",
    socRemove: "Remove friend",
    socRemoveAgain: "Tap again to confirm",
    socTypeMessage: "Write a message…",
    socDictate: "Dictate",
    socRecord: "Record a voice message",
    socRecording: "Recording…",
    socCancel: "Cancel",
    socPlay: "Play",
    socPause: "Pause",
    socReadLast: "Read the last received message",
    socSpeakMessage: "Read this message",
    socNoMessages: "No messages yet. Start the conversation.",
    socMicDenied: "Microphone access was denied.",
    socTooShort: "The recording is too short.",
    socRecFailed: "Couldn’t record.",
    socSendFailed: "Couldn’t send. Check your connection.",
    socLoadFailed: "Couldn’t refresh. Check your connection.",
    socAutoRead: "Read incoming messages automatically",
  });
  screens.friends = { title: "friends", kicker: "friendsKicker", description: "friendsDescription" };
  const T = (key) => copy[language][key] || key;

  /* ------------------------------------------------------------------ storage + crypto */
  const NTFY = "https://ntfy.sh";
  const topic = (code) => `mstw-${code}`;
  const ACCOUNT = "masahat-ntfy", FRIENDS = "masahat-friends";
  const logKey = (code) => `masahat-msgs-${code}`;
  const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; } };
  const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const nowSec = () => Math.floor(Date.now() / 1000);

  const b64 = (buf) => { let s = ""; for (const x of new Uint8Array(buf)) s += String.fromCharCode(x); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const enc = new TextEncoder(), dec = new TextDecoder();
  const EC = { name: "ECDH", namedCurve: "P-256" };

  async function sharedKey(pub) {
    const mine = await crypto.subtle.importKey("jwk", me.priv, EC, false, ["deriveKey"]);
    const theirs = await crypto.subtle.importKey("raw", unb64(pub), EC, false, []);
    return crypto.subtle.deriveKey({ name: "ECDH", public: theirs }, mine, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  /* Returns iv (12 bytes) + ciphertext. The direction is authenticated so a message can't be bounced back. */
  async function seal(friend, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(me.code) },
      await sharedKey(friend.pub), enc.encode(JSON.stringify(obj)));
    const out = new Uint8Array(12 + data.byteLength);
    out.set(iv); out.set(new Uint8Array(data), 12);
    return out;
  }
  async function unseal(friend, bytes) {
    const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12), additionalData: enc.encode(friend.code) },
      await sharedKey(friend.pub), bytes.slice(12));
    return JSON.parse(dec.decode(data));
  }

  /* ------------------------------------------------------------------ ntfy.sh */
  async function publish(code, body, query) {
    let res;
    try { res = await fetch(`${NTFY}/${topic(code)}${query || ""}`, { method: query ? "PUT" : "POST", body }); }
    catch (e) { throw Object.assign(new Error("network"), { status: 0 }); }
    if (!res.ok) throw Object.assign(new Error("ntfy"), { status: res.status });
  }
  const hello = (code, t) => publish(code, JSON.stringify({ t, from: me.code, name: me.name, pub: me.pub }));
  async function sendSealed(friend, payload) {
    const body = JSON.stringify({ t: "e", from: me.code, d: b64(await seal(friend, payload)) });
    if (enc.encode(body).length > 4000) throw new Error("too long"); // ntfy would turn it into a file
    await publish(friend.code, body);
  }

  let source = null, generation = 0, retry = null, chain = Promise.resolve();
  function stopStream() {
    generation++;
    clearTimeout(retry);
    if (source) source.close();
    source = null;
  }
  function startStream() {
    stopStream();
    if (!me) return;
    const gen = generation;
    const since = me.since ? me.since - 1 : "all";
    source = new EventSource(`${NTFY}/${topic(me.code)}/sse?since=${since}`);
    const later = (ms) => { stopStream(); retry = setTimeout(startStream, ms); };
    source.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      chain = chain.then(async () => {
        if (gen !== generation || !me || me.seen.includes(m.id)) return;
        try { await receive(m); }
        catch (e) {
          if (e && e.status === 0) { later(10000); return; } // offline during a download: fetch it again
          console.warn("ignored message", e);                // forged or damaged
        }
        if (!me) return;
        me.seen = [...me.seen, m.id].slice(-300);
        me.since = Math.max(me.since || 0, m.time || 0);
        save(ACCOUNT, me);
      }).catch((e) => console.warn(e));
    };
    source.onerror = () => { if (source && source.readyState === 2) later(30000); };
  }

  const validPub = (p) => typeof p === "string" && p.length === 88;
  const friendOf = (code) => chats.find((c) => c.code === code);
  const saveFriends = () => { save(FRIENDS, chats); renderList(); renderBadge(); };

  async function receive(m) {
    if (m.attachment) {
      const code = String(m.attachment.name || "").replace(/\.bin$/, "");
      const friend = friendOf(code);
      if (!friend || friend.status !== "accepted" || !String(m.attachment.url).startsWith(NTFY + "/file/")) return;
      let bytes;
      try {
        const res = await fetch(m.attachment.url);
        if (res.status === 404) return; // expired
        if (!res.ok) throw new Error("download");
        bytes = new Uint8Array(await res.arrayBuffer());
      } catch (e) { throw Object.assign(e, { status: 0 }); }
      return incoming(friend, await unseal(friend, bytes));
    }
    const p = JSON.parse(m.message);
    if (!p || !validCode(p.from) || p.from === me.code) return;
    let friend = friendOf(p.from);
    if (p.t === "e") {
      if (friend && friend.pub) return incoming(friend, await unseal(friend, unb64(p.d)));
      return;
    }
    if (!validPub(p.pub) || (friend && friend.pub && friend.pub !== p.pub)) return; // never swap a known key
    const name = String(p.name || p.from).slice(0, 40);
    if (p.t === "req") {
      if (!friend) chats.push({ code: p.from, name, pub: p.pub, status: "incoming" });
      else if (friend.status !== "incoming") {
        await hello(p.from, "acc"); // we asked each other, or our earlier answer got lost
        Object.assign(friend, { name, pub: p.pub, status: "accepted" });
      }
    } else if (p.t === "acc" && friend && friend.status === "outgoing") {
      Object.assign(friend, { name, pub: p.pub, status: "accepted" });
    } else return;
    saveFriends();
  }

  function incoming(friend, p) {
    if (friend.status === "outgoing") friend.status = "accepted";
    if (friend.status !== "accepted") return;
    if (p.k === "bye") {
      chats = chats.filter((c) => c !== friend);
      localStorage.removeItem(logKey(friend.code));
      if (chat && chat.code === friend.code) closeChat();
      return saveFriends();
    }
    const msg = { id: String(p.id), mine: false, text: String(p.text || ""), audio: p.audio || "", dur: Number(p.dur) || 0, at: Number(p.at) || Date.now() };
    if (!store(friend, msg)) return;
    if (chat && chat.code === friend.code && activeScreen === "friends" && !document.hidden) {
      drawMessages([msg], true);
      markRead(friend.code);
    }
    saveFriends();
  }

  /* Keeps the last 100 messages per friend and only the newest 6 recordings overall (storage is small). */
  function store(friend, msg) {
    const list = load(logKey(friend.code), []);
    if (list.some((x) => x.id === msg.id)) return false;
    list.push(msg);
    save(logKey(friend.code), list.slice(-100));
    friend.lastAt = msg.at;
    friend.lastFrom = msg.mine ? "me" : friend.code;
    friend.lastText = (msg.audio ? "🎤 " + T("socVoiceMsg") : msg.text).slice(0, 60);
    if (msg.audio) trimAudio();
    return true;
  }
  function trimAudio() {
    const logs = chats.map((c) => [c.code, load(logKey(c.code), [])]);
    const voices = logs.flatMap(([, l]) => l.filter((x) => x.audio)).sort((a, b) => b.at - a.at).slice(6);
    if (!voices.length) return;
    for (const [code, list] of logs) {
      let changed = false;
      for (const x of list) if (voices.some((v) => v.id === x.id && x.audio)) { x.audio = ""; x.text = "🎤 " + T("socVoiceMsg"); changed = true; }
      if (changed) save(logKey(code), list);
    }
  }

  /* ------------------------------------------------------------------ state */
  let me = null;               // { code, name, priv, pub, since, seen }
  let chats = [];              // friends and pending requests
  let chat = null;             // friend whose chat is open
  let removeArmed = null;
  let player = null, playerButton = null;

  const view = (name) => {
    for (const id of ["socUnavailable", "socLogin", "socList", "socChat"]) $(id).hidden = id !== name;
    updateHead();
  };
  function updateHead() {
    const head = document.querySelector(".page-head");
    if (head) head.hidden = activeScreen === "friends" && !$("socChat").hidden;
  }
  const setStatus = (el, key) => { el.textContent = key ? T(key) : ""; };

  const nameOf = (c) => c.name || c.code;
  const initial = (name) => (String(name || "؟").trim()[0] || "؟").toUpperCase();
  const readKey = (id) => `masahat-read-${id}`;
  const readAt = (id) => { try { return Number(localStorage.getItem(readKey(id))) || 0; } catch (e) { return 0; } };
  const markRead = (id) => { try { localStorage.setItem(readKey(id), String(Date.now())); } catch (e) { /* ignore */ } };
  const timeText = (d) => { try { return d.toLocaleTimeString(language === "ar" ? "ar" : "en", { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
  const isUnread = (c) => c.status === "accepted" && c.lastFrom === c.code && c.lastAt > readAt(c.code);
  const errKey = (e) => (e && e.status === 429 ? "socErrTooMany" : "socErrFailed");

  /* ------------------------------------------------------------------ first run: just a name */
  const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const normalizeCode = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const validCode = (c) => typeof c === "string" && c.length === 12 && [...c].every((ch) => CODE_ALPHABET.includes(ch));
  const newCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => CODE_ALPHABET[b % 32]).join("");

  $("socNameForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("socName").value.trim().slice(0, 40);
    if (!name) return;
    $("socSaveName").disabled = true;
    try {
      const pair = await crypto.subtle.generateKey(EC, true, ["deriveKey"]);
      const account = {
        code: newCode(), name, seen: [], since: 0,
        priv: await crypto.subtle.exportKey("jwk", pair.privateKey),
        pub: b64(await crypto.subtle.exportKey("raw", pair.publicKey)),
      };
      save(ACCOUNT, account);
      me = account;
      startStream();
      enterList();
    } catch (err) { setStatus($("socAuthStatus"), "socErrFailed"); }
    finally { $("socSaveName").disabled = false; }
  });

  $("socCopyCode").addEventListener("click", async () => {
    if (!me || !me.code) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(me.code);
      else {
        const t = document.createElement("textarea");
        t.value = me.code; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove();
      }
      setStatus($("socAddStatus"), "socCopied");
    } catch (err) { setStatus($("socAddStatus"), "socErrFailed"); }
  });

  /* ------------------------------------------------------------------ friends list */
  function enterList() {
    chat = null;
    view("socList");
    $("socMyName").textContent = me.name;
    $("socMyPhone").textContent = T("socMyCode") + " " + me.code;
    $("socAvatar").textContent = initial(me.name);
    renderList();
    renderBadge();
  }

  function row(c, opts) {
    const li = document.createElement("li");
    li.className = "soc-row";
    const av = document.createElement("span");
    av.className = "soc-avatar";
    av.textContent = initial(nameOf(c));
    const body = document.createElement(opts.open ? "button" : "div");
    if (opts.open) { body.type = "button"; body.addEventListener("click", opts.open); }
    body.className = "soc-row-body";
    const name = document.createElement("strong");
    name.textContent = nameOf(c);
    const sub = document.createElement("small");
    sub.dir = "auto";
    sub.textContent = opts.sub || "";
    body.append(name, sub);
    li.append(av, body);
    if (opts.unread) {
      const dot = document.createElement("span");
      dot.className = "soc-dot";
      dot.setAttribute("aria-hidden", "true");
      li.append(dot);
    }
    for (const b of opts.buttons || []) li.append(b);
    return li;
  }
  function smallButton(key, cls, fn) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.dataset.i18n = key;
    b.textContent = T(key);
    b.addEventListener("click", fn);
    return b;
  }

  function renderList() {
    if (!me) return;
    const incomingReqs = chats.filter((c) => c.status === "incoming");
    const outgoing = chats.filter((c) => c.status === "outgoing");
    const friends = chats.filter((c) => c.status === "accepted").sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));

    $("socReqBox").hidden = incomingReqs.length === 0;
    $("socReqList").replaceChildren(...incomingReqs.map((c) => row(c, {
      sub: c.code,
      buttons: [
        smallButton("socAccept", "soc-btn accept", () => answer(c, true)),
        smallButton("socDecline", "soc-btn", () => answer(c, false)),
      ],
    })));

    const items = friends.map((c) => row(c, { open: () => openChat(c), unread: isUnread(c), sub: c.lastText || "" }));
    for (const c of outgoing) {
      items.push(row(c, { sub: T("socPending"), buttons: [smallButton("socCancelRequest", "soc-btn", () => answer(c, false))] }));
    }
    $("socFriendList").replaceChildren(...items);
    $("socEmpty").hidden = items.length > 0;
  }

  async function answer(c, accept) {
    try {
      if (accept) {
        await hello(c.code, "acc");
        c.status = "accepted";
        notify("socAccepted");
      } else chats = chats.filter((x) => x !== c);
      saveFriends();
    } catch (e) { notify(errKey(e)); }
  }

  function renderBadge() {
    const count = me ? chats.filter((c) => c.status === "incoming" || isUnread(c)).length : 0;
    const badge = $("socBadge");
    if (badge) badge.hidden = count === 0;
  }

  $("socAddForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const status = $("socAddStatus");
    const code = normalizeCode($("socAddCode").value);
    if (!validCode(code)) return setStatus(status, "socErrBadCode");
    if (code === me.code) return setStatus(status, "socSelf");
    const existing = friendOf(code);
    if (existing && existing.status === "accepted") return setStatus(status, "socAlready");
    if (existing && existing.status === "incoming") { await answer(existing, true); return setStatus(status, ""); }
    $("socAddButton").disabled = true;
    setStatus(status, "socSending");
    try {
      if (!existing) chats.push({ code, name: code, pub: "", status: "outgoing", sentAt: 0 });
      await hello(code, "req");
      friendOf(code).sentAt = nowSec();
      saveFriends();
      setStatus(status, "socRequestSent");
      $("socAddCode").value = "";
    } catch (err) {
      if (!existing) chats = chats.filter((c) => c.code !== code);
      setStatus(status, errKey(err));
    } finally { $("socAddButton").disabled = false; }
  });

  /* ntfy.sh forgets after 12 hours, so unanswered requests are sent again when the app is opened later. */
  async function resendRequests() {
    for (const c of chats.filter((x) => x.status === "outgoing" && nowSec() - x.sentAt > 11 * 3600)) {
      try { await hello(c.code, "req"); c.sentAt = nowSec(); save(FRIENDS, chats); } catch (e) { return; }
    }
  }

  /* ------------------------------------------------------------------ chat */
  function openChat(c) {
    chat = c;
    removeArmed = null;
    disarmRemove();
    $("socChatName").textContent = nameOf(c);
    $("socChatAvatar").textContent = initial(nameOf(c));
    $("socLog").replaceChildren();
    view("socChat");
    setRecording(false);
    loadInitial();
  }
  function closeChat() {
    stopPlayer();
    cancelRecording();
    if (chat) markRead(chat.code);
    chat = null;
    if (me) { view("socList"); renderList(); renderBadge(); }
  }

  function loadInitial() {
    drawMessages(load(logKey(chat.code), []), false);
    markRead(chat.code);
    renderBadge();
  }

  function drawMessages(docs, announce) {
    const log = $("socLog");
    const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    const emptyEl = log.querySelector(".empty");
    if (emptyEl) emptyEl.remove();
    let lastIncomingText = "";
    // Older history only shows translations it already has; the newest 20 incoming texts are translated now.
    const fresh = new Set(docs.filter((m) => !m.mine && m.text).slice(-20).map((m) => m.id));
    for (const m of docs) {
      log.append(bubble(m, fresh.has(m.id)));
      if (!m.mine && m.text) lastIncomingText = m.text;
    }
    if (!log.children.length) {
      const e = document.createElement("div");
      e.className = "empty";
      e.dataset.i18n = "socNoMessages";
      e.textContent = T("socNoMessages");
      log.append(e);
    }
    if (nearBottom || !announce) log.scrollTop = log.scrollHeight;
    if (announce && lastIncomingText && autoReadOn()) {
      if (window.Translate) Translate.forSpeech(lastIncomingText).then(speak);
      else speak(lastIncomingText);
    }
  }
  const autoReadOn = () => $("autoRead").checked && $("voiceEnabled").checked;

  function bubble(m, translateNow) {
    const mine = m.mine;
    const el = document.createElement("div");
    el.className = "soc-msg " + (mine ? "mine" : "theirs");
    el.dataset.id = m.id;
    if (m.audio) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "soc-play";
      b.setAttribute("aria-label", T("socPlay"));
      b.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#icon-play"/></svg>';
      b.addEventListener("click", () => togglePlay(b, m.audio));
      const bar = document.createElement("span");
      bar.className = "soc-wavebar";
      bar.setAttribute("aria-hidden", "true");
      const dur = document.createElement("span");
      dur.className = "soc-dur";
      dur.textContent = `0:${String(Math.min(59, m.dur || 0)).padStart(2, "0")}`;
      const wrap = document.createElement("span");
      wrap.className = "soc-voice";
      wrap.append(b, bar, dur);
      el.append(wrap);
    } else {
      const t = document.createElement("span");
      t.className = "soc-text";
      t.dir = "auto";
      t.textContent = m.text || "";
      el.append(t);
      // Incoming text in another language: show it in my language too (and read that one aloud).
      if (!mine && m.text && window.Translate) {
        Translate.showIncoming(t, m.text, translateNow).then((out) => { if (out) el.dataset.spoken = out; });
      }
    }
    const meta = document.createElement("span");
    meta.className = "soc-meta";
    meta.textContent = m.at ? timeText(new Date(m.at)) : "";
    if (!mine && m.text) {
      const s = document.createElement("button");
      s.type = "button";
      s.className = "soc-speak";
      s.setAttribute("aria-label", T("socSpeakMessage"));
      s.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#icon-volume"/></svg>';
      s.addEventListener("click", () => speak(el.dataset.spoken || m.text));
      meta.prepend(s);
    }
    el.append(meta);
    return el;
  }

  function stopPlayer() {
    if (player) { try { player.pause(); } catch (e) { /* ignore */ } }
    if (playerButton) playerButton.classList.remove("playing");
    player = null; playerButton = null;
  }
  function togglePlay(button, b64) {
    if (playerButton === button) { stopPlayer(); return; }
    stopPlayer();
    stopSpeaking();
    const a = new Audio("data:audio/mp4;base64," + b64);
    player = a; playerButton = button;
    button.classList.add("playing");
    a.addEventListener("ended", () => { if (player === a) stopPlayer(); });
    a.addEventListener("error", () => { if (player === a) stopPlayer(); });
    a.play().catch(() => stopPlayer());
  }

  async function sendMessage(fields) {
    const friend = friendOf(chat.code);
    const msg = { id: crypto.randomUUID ? crypto.randomUUID() : newCode(), mine: true, text: fields.text || "", audio: fields.audio || "", dur: fields.dur || 0, at: Date.now() };
    const payload = { k: "msg", id: msg.id, text: msg.text, audio: msg.audio, dur: msg.dur, at: msg.at };
    if (msg.audio) await publish(friend.code, await seal(friend, payload), `?filename=${me.code}.bin`);
    else await sendSealed(friend, payload);
    store(friend, msg);
    saveFriends();
    if (chat && chat.code === friend.code) drawMessages([msg], false);
  }

  $("socForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = $("socInput");
    const text = input.value.trim().slice(0, 1000);
    if (!text || !chat) return;
    $("socSend").disabled = true;
    try { await sendMessage({ text }); input.value = ""; }
    catch (err) { notify(err.status === 429 ? "socErrTooMany" : "socSendFailed"); }
    finally { $("socSend").disabled = false; input.focus({ preventScroll: true }); }
  });

  $("socBack").addEventListener("click", closeChat);
  $("socReadLast").addEventListener("click", () => {
    const incoming = [...$("socLog").querySelectorAll(".soc-msg.theirs")].filter((n) => n.querySelector(".soc-text"));
    const last = incoming[incoming.length - 1];
    speak(last ? (last.dataset.spoken || last.querySelector(".soc-text").textContent) : "");
  });
  $("socStopRead").addEventListener("click", () => { stopSpeaking(); stopPlayer(); });
  $("socRemove").addEventListener("click", async () => {
    if (!chat) return;
    if (removeArmed !== chat.code) {
      removeArmed = chat.code;
      armRemove();
      setTimeout(() => { if (removeArmed === (chat && chat.code)) { removeArmed = null; disarmRemove(); } }, 4000);
      return;
    }
    const friend = friendOf(chat.code);
    removeArmed = null;
    closeChat();
    if (!friend) return;
    sendSealed(friend, { k: "bye" }).catch(() => {});
    chats = chats.filter((c) => c !== friend);
    localStorage.removeItem(logKey(friend.code));
    saveFriends();
  });

  function armRemove() {
    $("socRemove").classList.add("armed");
    $("socRemoveLabel").textContent = T("socRemoveAgain");
    $("socRemoveLabel").removeAttribute("data-i18n");
  }
  function disarmRemove() {
    $("socRemove").classList.remove("armed");
    $("socRemoveLabel").dataset.i18n = "socRemove";
    $("socRemoveLabel").textContent = T("socRemove");
  }

  /* Dictation reuses the main app's speech recognizer (target "remote"). */
  $("socMic").addEventListener("click", () => toggleDictation("remote"));

  /* ------------------------------------------------------------------ voice messages */
  let recTimer = null, recStarted = 0, recActive = false;
  function setRecording(on) {
    recActive = on;
    $("socRecBar").hidden = !on;
    $("socForm").hidden = on;
    clearInterval(recTimer);
    if (on) {
      recStarted = Date.now();
      const draw = () => {
        const s = Math.floor((Date.now() - recStarted) / 1000);
        $("socRecTime").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      };
      draw();
      recTimer = setInterval(draw, 250);
    }
  }
  function cancelRecording() {
    if (recActive) { try { A.recCancel(); } catch (e) { /* ignore */ } setRecording(false); }
  }
  window.__masahatRec = {
    dispatch(m) {
      if (m.type === "started") { setRecording(true); return; }
      setRecording(false);
      if (m.type === "done") {
        const recorded = A.recTake();
        if (!recorded || !chat) return;
        const dur = Math.max(1, Math.round((m.ms || 0) / 1000));
        sendMessage({ audio: recorded, dur }).catch((e) => notify(e.status === 429 ? "socErrTooMany" : "socSendFailed"));
      } else if (m.type === "error") {
        notify(m.code === "permission" ? "socMicDenied" : m.code === "too_short" ? "socTooShort" : "socRecFailed");
      }
    },
  };
  $("socRecBtn").addEventListener("click", () => {
    if (recActive || !chat) return;
    stopRecording(true);   // stop dictation if it is running
    stopSpeaking();
    stopPlayer();
    A.recStart();
  });
  $("socRecSend").addEventListener("click", () => A.recStop());
  $("socRecCancel").addEventListener("click", () => A.recCancel());
  document.addEventListener("visibilitychange", () => { if (document.hidden) cancelRecording(); });

  /* ------------------------------------------------------------------ reconnect when the app comes back */
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopStream();
    else { startStream(); resendRequests(); if (chat) loadInitialAgain(); }
  });
  window.addEventListener("online", () => { startStream(); resendRequests(); });
  function loadInitialAgain() { $("socLog").replaceChildren(); loadInitial(); }

  /* ------------------------------------------------------------------ integration with the main app */
  const baseShowScreen = showScreen;
  showScreen = function (screen) {
    baseShowScreen(screen);
    if (screen !== "friends") cancelRecording();
    updateHead();
  };

  window.Social = {
    // Android back button: close the open chat first.
    back() {
      if (activeScreen === "friends" && chat) { closeChat(); return true; }
      return false;
    },
    dictated(text) {
      const input = $("socInput");
      input.value = (input.value ? input.value + " " : "") + text;
      input.focus();
    },
    syncMic(active) { $("socMic").setAttribute("aria-pressed", String(active)); },
    _test: { normalizeCode },
  };

  /* ------------------------------------------------------------------ start */
  function init() {
    if (!hasNative) { view("socUnavailable"); translatePage(); return; }
    me = load(ACCOUNT, null);
    chats = load(FRIENDS, []);
    translatePage();
    if (!me) return view("socLogin");
    startStream();
    enterList();
    resendRequests();
  }
  init();
})();
