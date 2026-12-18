/*
 * Personal information screen: photo, name, a family member's phone, home address, language, city, street.
 * Everything is kept in this device's localStorage only (key "masahat-profile"); nothing is sent anywhere.
 * Loaded after social.js; reuses globals (copy, language, screens, showScreen, translatePage, get).
 */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const KEY = "masahat-profile";

  Object.assign(copy.ar, {
    profTitle: "المعلومات الشخصية",
    profKicker: "ملفي",
    profDescription: "معلوماتك الخاصة، محفوظة على جهازك فقط.",
    profPhotoChoose: "اختيار صورة",
    profPhotoRemove: "إزالة الصورة",
    profName: "الاسم",
    profNamePh: "اسمك",
    profFamilyPhone: "رقم هاتف شخص من العائلة",
    profLanguage: "اللغة",
    profCity: "مدينتي",
    profStreet: "الشارع",
    profAddress: "عنوان السكن",
    profAddressPh: "الحي، رقم البناية، الطابق…",
    profSave: "حفظ",
    profSaved: "تم الحفظ.",
    profBadPhone: "رقم الهاتف غير صحيح.",
    profPhotoFailed: "تعذّر استخدام هذه الصورة.",
    profPrivacy: "تُحفظ هذه المعلومات على جهازك فقط ولا تُرسل إلى أحد.",
  });
  Object.assign(copy.en, {
    profTitle: "Personal information",
    profKicker: "My profile",
    profDescription: "Your private details, stored on this device only.",
    profPhotoChoose: "Choose a photo",
    profPhotoRemove: "Remove photo",
    profName: "Name",
    profNamePh: "Your name",
    profFamilyPhone: "A family member’s phone number",
    profLanguage: "Language",
    profCity: "My city",
    profStreet: "Street",
    profAddress: "Home address",
    profAddressPh: "Neighborhood, building number, floor…",
    profSave: "Save",
    profSaved: "Saved.",
    profBadPhone: "The phone number isn’t valid.",
    profPhotoFailed: "Couldn’t use that photo.",
    profPrivacy: "This information stays on your device and isn’t sent to anyone.",
  });
  screens.profile = { title: "profTitle", kicker: "profKicker", description: "profDescription" };
  const T = (key) => copy[language][key] || key;

  const empty = { photo: "", name: "", familyPhone: "", city: "", street: "", address: "" };
  let data = Object.assign({}, empty);
  try { data = Object.assign({}, empty, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* ignore */ }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; } };

  const svgPerson = () => {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS(ns, "use");
    use.setAttribute("href", "#icon-people");
    svg.appendChild(use);
    return svg;
  };
  function paintAvatar(el) {
    el.replaceChildren();
    if (data.photo) {
      const img = document.createElement("img");
      img.alt = "";
      img.src = data.photo;
      el.appendChild(img);
    } else if (data.name.trim()) {
      el.textContent = (data.name.trim()[0] || "").toUpperCase();
    } else {
      el.appendChild(svgPerson());
    }
  }
  function paint() {
    paintAvatar($("profAvatar"));
    paintAvatar($("openProfile"));
    $("profRemovePhoto").hidden = !data.photo;
  }
  function fill() {
    $("profNameInput").value = data.name;
    $("profFamilyPhone").value = data.familyPhone;
    $("profCity").value = data.city;
    $("profStreet").value = data.street;
    $("profAddress").value = data.address;
    $("profLanguage").value = language;
    paint();
  }

  const fixDigits = (v) => String(v || "")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));
  const cleanPhone = (v) => fixDigits(v).replace(/[\s\-().]/g, "");
  const phoneOk = (v) => v === "" || /^\+?[0-9]{5,15}$/.test(v);
  const status = (key) => { $("profStatus").textContent = key ? T(key) : ""; };

  function resizePhoto(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const S = 256;
          const c = document.createElement("canvas");
          c.width = c.height = S;
          const m = Math.min(img.naturalWidth, img.naturalHeight);
          c.getContext("2d").drawImage(img, (img.naturalWidth - m) / 2, (img.naturalHeight - m) / 2, m, m, 0, 0, S, S);
          resolve(c.toDataURL("image/jpeg", 0.82));
        } catch (e) { reject(e); }
        finally { URL.revokeObjectURL(url); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("img")); };
      img.src = url;
    });
  }

  $("openProfile").addEventListener("click", () => showScreen("profile"));
  $("profPick").addEventListener("click", () => $("profFile").click());
  $("profFile").addEventListener("change", async () => {
    const f = $("profFile").files && $("profFile").files[0];
    $("profFile").value = "";
    if (!f) return;
    try {
      data.photo = await resizePhoto(f);
      if (!persist()) throw new Error("store");
      paint();
      status("profSaved");
    } catch (e) { status("profPhotoFailed"); }
  });
  $("profRemovePhoto").addEventListener("click", () => { data.photo = ""; persist(); paint(); status(""); });
  $("profNameInput").addEventListener("input", () => { data.name = $("profNameInput").value; paint(); });

  $("profLanguage").addEventListener("change", () => {
    const sel = get("languageSelect");
    sel.value = $("profLanguage").value;
    sel.dispatchEvent(new Event("change"));
  });
  get("languageSelect").addEventListener("change", () => { $("profLanguage").value = language; });

  $("profForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const phone = cleanPhone($("profFamilyPhone").value);
    if (!phoneOk(phone)) return status("profBadPhone");
    data.name = $("profNameInput").value.trim();
    data.familyPhone = phone;
    data.city = $("profCity").value.trim();
    data.street = $("profStreet").value.trim();
    data.address = $("profAddress").value.trim();
    status(persist() ? "profSaved" : "profPhotoFailed");
    paint();
  });

  // Keep the header chip highlight in sync, and refresh the form when the screen opens.
  const origShow = window.showScreen;
  window.showScreen = function (screen) {
    origShow(screen);
    if (screen === "profile") $("openProfile").setAttribute("aria-current", "page");
    else $("openProfile").removeAttribute("aria-current");
    if (screen === "profile") { fill(); status(""); }
  };

  fill();
  translatePage();
})();
