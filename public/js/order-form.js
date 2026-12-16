// Order form: cascading Pancake addresses, inline validation, abandoned-form
// capture, pixel events, and submit to /api/order. No libraries.
(function () {
  const form = document.getElementById("order-form");
  if (!form) return;

  const $ = (name) => form.elements[name];
  const params = new URLSearchParams(location.search);
  const UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id"];
  const store = window.sessionStorage;

  // Keep the ad's UTM tags for the whole visit, even if the URL changes.
  UTM.forEach((k) => {
    if (params.get(k)) store.setItem(k, params.get(k));
  });

  const eventId = store.getItem("gr_event_id") || `gr.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 10)}`;
  store.setItem("gr_event_id", eventId);

  const cookie = (n) => (document.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]*)")) || [])[1] || "";
  const fbc = () => cookie("_fbc") || (params.get("fbclid") ? `fb.1.${Date.now()}.${params.get("fbclid")}` : "");
  const GA_NAME = { InitiateCheckout: "form_start" };
  const track = (name, data, opts) => {
    if (window.gaEvent && GA_NAME[name]) window.gaEvent(GA_NAME[name], data || {});
    return window.fbq && window.fbq("track", name, data || {}, opts || {});
  };
  // Form-step events, so Meta shows where people stop filling the form.
  const stepSent = {};
  const trackStep = (name, data) => {
    if (stepSent[name]) return;
    stepSent[name] = true;
    if (window.fbq) window.fbq("trackCustom", name, data || {});
    if (window.gaEvent) window.gaEvent("form_step", { step: name });
  };

  const trackCustom = (name, data) => { try { window.fbq && window.fbq("trackCustom", name, data || {}); } catch {} };

  // Accepts 9XX XXX XXXX, 09XX..., 639XX... or +639XX...; returns 09XXXXXXXXX or "".
  const normPhone = (v) => {
    let d = String(v || "").replace(/\D/g, "");
    if (d.length > 10 && d.startsWith("63")) d = d.slice(2);
    if (d.startsWith("0")) d = d.slice(1);
    return /^9\d{9}$/.test(d) ? "0" + d : "";
  };
  const phoneOk = (v) => Boolean(normPhone(v));

  // ---- Addresses -------------------------------------------------------
  const sel = { province: $("province_id"), district: $("district_id"), commune: $("commune_id") };

  function fill(select, items, placeholder) {
    select.innerHTML = "";
    const first = new Option(placeholder, "");
    first.disabled = true;
    first.selected = true;
    select.add(first);
    items.forEach((it) => select.add(new Option(it.name, it.id)));
    select.disabled = items.length === 0;
  }

  async function load(level, q, select, placeholder) {
    fill(select, [], "Loading...");
    try {
      const res = await fetch(`/api/geo?level=${level}${q}`);
      const data = await res.json();
      fill(select, data.items || [], placeholder);
    } catch {
      fill(select, [], "Hindi ma-load. I-refresh ang page.");
    }
  }

  load("province", "", sel.province, "Piliin ang province");
  fill(sel.district, [], "Piliin ang city / bayan");
  fill(sel.commune, [], "Barangay");

  sel.province.addEventListener("change", () => {
    fill(sel.commune, [], "Barangay");
    load("district", `&province_id=${encodeURIComponent(sel.province.value)}`, sel.district, "Piliin ang city / bayan");
  });
  sel.district.addEventListener("change", () => {
    trackStep("CitySelected", { province: label(sel.province) });
    updateSummary();
    load(
      "commune",
      `&province_id=${encodeURIComponent(sel.province.value)}&district_id=${encodeURIComponent(sel.district.value)}`,
      sel.commune,
      "Piliin ang barangay"
    );
  });

  // ---- Address search: type a city, pick it, then the barangay list loads.
  // Fills the same province/district selects the order uses (Pancake ids).
  const cityInput = document.getElementById("f-city");
  const cityList = document.getElementById("city-list");
  const cityBox = document.getElementById("city-search");
  const manualBtn = document.getElementById("addr-manual");
  const manualBox = document.getElementById("addr-manual-box");
  let cityRows = null, cityLoading = null, picked = false, shown = [], active = -1;
  const fold = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const pretty = (t) => String(t || "").replace(/-/g, " ").toLowerCase().replace(/(^|[\s(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  function loadCities() {
    if (!cityLoading) {
      cityLoading = fetch("/api/cities").then((r) => r.json()).then((d) => {
        cityRows = (d.rows || []).map((r) => {
          const row = { pid: r[0], pn: pretty(r[1]), did: r[2], dn: pretty(r[3]), k: fold(r[3]), kp: fold(r[1]) };
          row.v = cityNames(row.k, row.kp);
          return row;
        });
      }).catch(() => { cityLoading = null; });
    }
    return cityLoading;
  }
  // Ways a buyer may write a city: "Isabela-alicia" -> "alicia",
  // "Carcar-city" -> "carcar city" / "carcar", "City of Masbate" -> "masbate".
  function cityNames(k, kp) {
    const out = new Set([k]);
    let b = k;
    if (kp && b.startsWith(kp + " ") && b.length > kp.length + 1) b = b.slice(kp.length + 1);
    out.add(b);
    const noCity = b.replace(/^city of /, "").replace(/ city$/, "").trim();
    if (noCity.length >= 3) out.add(noCity);
    return [...out].filter((x) => x.length >= 3);
  }
  // Cities named anywhere inside a longer text (a full address typed in the
  // city box or in the address box). A city whose province is also named
  // ranks first. Returns rows, best first.
  function citiesIn(text) {
    const t = " " + fold(text) + " ";
    if (t.trim().length < 3 || !cityRows) return [];
    const hits = [];
    for (const r of cityRows) {
      let len = 0;
      for (const n of r.v) if (n.length > len && t.includes(" " + n + " ")) len = n.length;
      if (!len) continue;
      const prov = r.kp && (t.includes(" " + r.kp + " ") || t.includes(" " + r.kp.split(" ")[0] + " "));
      hits.push([prov ? 1 : 0, len, r]);
    }
    hits.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    return hits.map((h) => h[2]);
  }
  // One sure city from a text, or null when it could be more than one.
  function sureCity(text) {
    const rows = citiesIn(text);
    if (!rows.length) return null;
    const t = " " + fold(text) + " ";
    const withProv = rows.filter((r) => r.kp && (t.includes(" " + r.kp + " ") || t.includes(" " + r.kp.split(" ")[0] + " ")));
    if (withProv.length === 1) return withProv[0];
    if (!withProv.length && rows.length === 1) return rows[0];
    if (withProv.length > 1) {
      const best = withProv.filter((r) => Math.max(...r.v.map((n) => (t.includes(" " + n + " ") ? n.length : 0))) === Math.max(...withProv[0].v.map((n) => (t.includes(" " + n + " ") ? n.length : 0))));
      if (best.length === 1) return best[0];
    }
    return null;
  }
  function setOne(select, id, text) {
    fill(select, [{ id, name: text }], text);
    select.value = id;
  }
  function render() {
    const q = fold(cityInput.value);
    cityList.innerHTML = "";
    active = -1;
    if (q.length < 2 || !cityRows) { cityList.hidden = true; return; }
    const toks = q.split(" ");
    shown = cityRows
      .map((r) => {
        const hay = r.k + " " + r.kp;
        if (!toks.every((t) => (" " + hay).includes(" " + t))) return null;
        const score = r.k.startsWith(q) ? 0 : (" " + r.k).includes(" " + toks[0]) ? 1 : 2;
        return [score, r.k.length, r];
      })
      .filter(Boolean)
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
      .slice(0, 8)
      .map((x) => x[2]);
    if (!shown.length) shown = citiesIn(cityInput.value).slice(0, 6);
    if (!shown.length) {
      cityList.innerHTML = '<li class="none">Walang tugma. Subukan ang ibang spelling, o <u>i-tap dito para piliin sa listahan</u>.</li>';
      cityList.firstChild.addEventListener("mousedown", (e) => { e.preventDefault(); cityList.hidden = true; manualBtn && manualBtn.click(); });
    } else {
      const head = document.createElement("li");
      head.className = "pick-head";
      head.textContent = "👇 PINDUTIN ang city / bayan mo:";
      cityList.appendChild(head);
      shown.forEach((r, i) => {
        const li = document.createElement("li");
        li.setAttribute("role", "option");
        li.innerHTML = "<b></b><small></small>";
        li.firstChild.textContent = r.dn;
        li.lastChild.textContent = r.pn;
        li.addEventListener("mousedown", (e) => { e.preventDefault(); choose(i); });
        cityList.appendChild(li);
      });
    }
    cityList.hidden = false;
  }
  function choose(i) {
    const r = shown[i];
    if (!r) return;
    picked = true;
    setOne(sel.province, r.pid, r.pn);
    setOne(sel.district, r.did, r.dn);
    cityInput.value = `${r.dn}, ${r.pn}`;
    cityBox.classList.add("picked");
    cityList.hidden = true;
    const slot = form.querySelector('[data-error-for="district_id"]');
    if (slot) slot.textContent = "";
    cityInput.removeAttribute("aria-invalid");
    load("commune", `&province_id=${encodeURIComponent(r.pid)}&district_id=${encodeURIComponent(r.did)}`, sel.commune, "Piliin ang barangay");
    cityInput.blur();
    trackStep("CitySelected", { province: r.pn });
    updateSummary();
  }
  if (cityInput) {
    cityInput.addEventListener("focus", loadCities);
    cityInput.addEventListener("input", async () => {
      if (picked) {
        picked = false;
        cityBox.classList.remove("picked");
        fill(sel.district, [], "Piliin ang city / bayan");
        fill(sel.commune, [], "Barangay");
        sel.province.value = "";
      }
      await loadCities();
      render();
    });
    cityInput.addEventListener("keydown", (e) => {
      const items = cityList.querySelectorAll("li[role=option]");
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        active = Math.max(0, Math.min(items.length - 1, active + (e.key === "ArrowDown" ? 1 : -1)));
        items.forEach((li, i) => li.setAttribute("aria-selected", i === active));
      } else if (e.key === "Enter" && !cityList.hidden) {
        e.preventDefault();
        choose(active >= 0 ? active : 0);
      } else if (e.key === "Escape") cityList.hidden = true;
    });
    // Left the box without tapping a city: pick it if the text names exactly
    // one city, otherwise show a big reminder to tap one in the list.
    const hint = document.getElementById("city-hint");
    cityInput.addEventListener("blur", () => setTimeout(async () => {
      cityList.hidden = true;
      if (picked || !cityInput.value.trim()) { if (hint) hint.hidden = true; return; }
      await loadCities();
      const r = sureCity(cityInput.value);
      if (r) { shown = [r]; choose(0); if (hint) hint.hidden = true; }
      else if (hint) hint.hidden = false;
    }, 180));
    cityInput.addEventListener("focus", () => { if (hint) hint.hidden = true; if (!picked && cityInput.value.trim().length >= 2) loadCities().then(render); });
    if ("requestIdleCallback" in window) requestIdleCallback(loadCities, { timeout: 4000 });
  }
  if (manualBtn) {
    manualBtn.addEventListener("click", () => {
      manualBox.hidden = false;
      manualBtn.hidden = true;
      cityBox.hidden = true;
      cityInput.closest("form").querySelector('label[for="f-city"]').hidden = true;
      load("province", "", sel.province, "Piliin ang province");
      fill(sel.district, [], "Piliin ang city / bayan");
      fill(sel.commune, [], "Barangay");
    });
  }
  // Clear a field's red error as soon as the customer fixes it.
  const clearErr = (e) => {
    const el = e.target;
    if (!el.name || !el.value) return;
    el.removeAttribute("aria-invalid");
    const slot = form.querySelector(`[data-error-for="${el.name}"]`);
    if (slot) slot.textContent = "";
  };
  // While typing too, not only when leaving the field: a red error that stays
  // after the address is filled in looks like the form is broken.
  form.addEventListener("input", clearErr);
  form.addEventListener("change", clearErr);

  // One switch to go back to the old 3 dropdowns: set data-addr="dropdowns" on the form.
  if (form.dataset.addr === "dropdowns" && manualBtn) manualBtn.click();

  sel.commune.addEventListener("change", () => trackStep("BarangaySelected", {}));

  // Rough delivery time by region, for the order summary.
  const MINDANAO = /zamboanga|bukidnon|camiguin|lanao|misamis|davao|cotabato|sarangani|sultan kudarat|agusan|surigao|dinagat|basilan|sulu|tawi|maguindanao|compostela|cotabato/;
  const VISAYAS = /aklan|antique|capiz|guimaras|iloilo|negros|bohol|cebu|siquijor|biliran|leyte|samar/;
  const METRO = /metro manila|ncr|national capital|manila|kalakhang maynila/;
  function eta(province) {
    const p = fold(province);
    if (!p) return "";
    if (MINDANAO.test(p)) return "Mindanao: mga 5–8 araw";
    if (VISAYAS.test(p)) return "Visayas: mga 4–7 araw";
    if (METRO.test(p)) return "Metro Manila: mga 2–4 araw";
    return "Luzon: mga 3–5 araw";
  }
  const summary = document.getElementById("order-summary");
  function updateSummary() {
    if (!summary) return;
    const t = total();
    const pk = form.querySelector('input[name="packs"]:checked');
    const prov = label(sel.province);
    if (!t || !sel.district.value) { summary.hidden = true; return; }
    document.getElementById("sum-total").textContent = "₱" + t.toLocaleString("en-PH");
    document.getElementById("sum-pack").textContent = pk ? pk.dataset.name.replace(/\s*\(.*\)/, "") : "";
    document.getElementById("sum-eta").textContent = "Delivery sa " + eta(prov);
    summary.hidden = false;
  }

  // Running total of the chosen pack, shown on the button.
  const total = () => [...form.querySelectorAll('input[name="packs"]:checked')].reduce((s, c) => s + Number(c.dataset.price || 0), 0);
  const btnPrice = document.getElementById("btn-price");
  form.addEventListener("change", (e) => {
    if (e.target.name !== "packs") return;
    const t = total();
    if (btnPrice) btnPrice.textContent = t ? "₱" + t.toLocaleString("en-PH") : "";
    const slot = form.querySelector('[data-error-for="packs"]');
    if (slot && t) slot.textContent = "";
    trackStep("PackSelected", { currency: "PHP", value: t, content_ids: [e.target.value] });
    stepSent.PackSelected = false; // a changed pack is worth knowing too
    updateSummary();
  });

  // 20 pcs is pre-selected in the page: show its price on the button from the start.
  if (btnPrice && total()) btnPrice.textContent = "₱" + total().toLocaleString("en-PH");

  const label = (s) => (s.selectedIndex > 0 ? s.options[s.selectedIndex].text : "");

  function payload() {
    const p = {
      name: $("name").value,
      phone: normPhone($("phone").value) || $("phone").value,
      province_id: sel.province.value,
      district_id: sel.district.value,
      commune_id: sel.commune.value,
      province_name: label(sel.province),
      district_name: label(sel.district),
      commune_name: label(sel.commune),
      address: $("address").value,
      city_text: cityInput && !sel.district.value ? cityInput.value : "",
      packs: [...form.querySelectorAll('input[name="packs"]:checked')].map((c) => c.value),
      website: $("website") ? $("website").value : "",
      page_url: location.href,
      event_id: eventId,
      fbp: cookie("_fbp"),
      fbc: fbc(),
      draft_order_id: store.getItem("gr_draft_id") || "",
      test: params.get("test") === "1" ? "1" : "",
      exit_offer: window.grExitOffer || "",
    };
    UTM.forEach((k) => (p[k] = store.getItem(k) || ""));
    return p;
  }

  // ---- Tracking: first touch of the form = InitiateCheckout ------------
  let started = false;
  form.addEventListener("focusin", () => {
    if (started) return;
    started = true;
    track("InitiateCheckout", { currency: "PHP", value: total() || Number(form.dataset.price || 0) });
  });

  // ---- Abandoned-form capture -----------------------------------------
  let lastSaved = "";
  let submitted = false;
  async function saveDraft(useBeacon) {
    if (submitted || !phoneOk($("phone").value)) return;
    // This phone already ordered in the last 24 hours (e.g. came back with Back): no abandoned form.
    try {
      const done = JSON.parse(localStorage.getItem("gr_ordered") || "null");
      if (done && done.phone === normPhone($("phone").value) && Date.now() - done.at < 864e5) return;
    } catch {}
    const body = JSON.stringify(payload());
    if (body === lastSaved) return;
    lastSaved = body;
    if (useBeacon && navigator.sendBeacon) {
      navigator.sendBeacon("/api/abandoned", new Blob([body], { type: "application/json" }));
      return;
    }
    try {
      const res = await fetch("/api/abandoned", { method: "POST", headers: { "Content-Type": "application/json" }, body });
      const data = await res.json();
      if (data.draft_order_id) store.setItem("gr_draft_id", data.draft_order_id);
    } catch {}
  }
  let idle;
  form.addEventListener("input", () => {
    clearTimeout(idle);
    idle = setTimeout(() => saveDraft(false), 20000);
  });
  $("phone").addEventListener("blur", () => setTimeout(() => saveDraft(false), 3000));
  // +63 is shown in front, so keep only the 10 digits after it, spaced 3-3-4.
  const phoneWrap = $("phone").closest(".phone-wrap");
  const tidyPhone = () => {
    const el = $("phone");
    let d = el.value.replace(/\D/g, "");
    if (d.length > 10 && d.startsWith("63")) d = d.slice(2);
    if (d.startsWith("0")) d = d.slice(1);
    d = d.slice(0, 10);
    const spaced = [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(" ");
    if (el.value !== spaced) el.value = spaced;
    if (phoneWrap) phoneWrap.classList.toggle("valid", phoneOk(d));
    if (phoneOk(d)) {
      el.removeAttribute("aria-invalid");
      const slot = form.querySelector('[data-error-for="phone"]');
      if (slot) slot.textContent = "";
    }
  };
  $("phone").addEventListener("input", tidyPhone);
  $("phone").addEventListener("blur", tidyPhone);
  // For the exit pop-up: did they start the form, and let them leave just a number.
  window.grFormStarted = () => started && !submitted;
  window.grHasPhone = () => phoneOk($("phone").value);
  window.grLeavePhone = async (ph) => {
    $("phone").value = ph;
    tidyPhone();
    if (!phoneOk($("phone").value)) return false;
    await saveDraft(false);
    trackCustom("ExitPhoneLeft", {});
    try { window.gsTap && window.gsTap("exit:PhoneLeft"); } catch {}
    return true;
  };

  // Quick pack buttons near the top: pick the pack in the form, then go to it.
  document.querySelectorAll("[data-pick]").forEach((a) => {
    a.addEventListener("click", () => {
      const r = form.querySelector(`input[name="packs"][value="${a.dataset.pick}"]`);
      if (r && !r.checked) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }
      trackCustom("QuickPack", { pack: a.dataset.pick });
    });
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveDraft(true);
  });

  // Already ordered from this phone today: say so above the form, so they don't order twice.
  try {
    const done = JSON.parse(localStorage.getItem("gr_ordered") || "null");
    const note = document.getElementById("already-ordered");
    if (note && done && Date.now() - done.at < 864e5) {
      note.hidden = false;
    }
  } catch {}

  // Coming back with the Back button can restore a used form: start fresh.
  window.addEventListener("pageshow", (e) => { if (e.persisted && submitted) location.reload(); });

  // ---- Errors ----------------------------------------------------------
  function showErrors(errors) {
    form.querySelectorAll(".field-error").forEach((el) => (el.textContent = ""));
    form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
    let first = null;
    Object.entries(errors).forEach(([field, msg]) => {
      const input = field === "packs" ? form.querySelector('input[name="packs"]') : $(field);
      const slot = form.querySelector(`[data-error-for="${field}"]`);
      if (slot) slot.textContent = msg;
      const hidden = input && input.offsetParent === null && (field === "province_id" || field === "district_id");
      const target = hidden ? document.getElementById("f-city") : input;
      if (target) {
        target.setAttribute("aria-invalid", "true");
        first = first || target;
      }
    });
    if (first) first.focus();
  }

  function check(p) {
    const e = {};
    if (p.name.trim().length < 2) e.name = "Ilagay ang buong pangalan.";
    if (!phoneOk(p.phone)) e.phone = "Ilagay ang 10-digit mobile number, hal. 917 123 4567.";
    if (!p.district_id || !p.province_id) e.district_id = "I-type ang city o bayan mo at piliin sa listahan.";
    if (!p.commune_id) e.commune_id = "Piliin ang barangay.";
    if (p.address.trim().length < 4) e.address = "Ilagay ang house no., street at landmark.";
    if (!p.packs.length) e.packs = "Pumili ng isang pack (10, 15, 20, 25 o 35 pcs).";
    return e;
  }

  // ---- Submit ----------------------------------------------------------
  const button = form.querySelector("button[type=submit]");
  const status = form.querySelector("[data-form-status]");

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (submitted) return;
    // City typed but not tapped in the list: pick it if the text matches one city.
    if (cityInput && !sel.district.value && (cityInput.value.trim() || $("address").value.trim())) {
      try {
        await loadCities();
        const q = fold(cityInput.value);
        const hits = q ? (cityRows || []).filter((r) => q === r.k || q.startsWith(r.k + " ") || q === r.k + " " + r.kp) : [];
        const byName = hits.filter((r) => q === r.k || q.startsWith(r.k + " " + r.kp));
        // Then a city named inside the city text or the street address.
        const pickRow = (byName.length === 1 ? byName : hits.length === 1 ? hits : [])[0] ||
          sureCity(cityInput.value) || sureCity($("address").value) || sureCity(cityInput.value + " " + $("address").value);
        if (pickRow) {
          shown = [pickRow];
          choose(0);
        }
      } catch {}
    }
    // Barangay box is hidden: find the barangay inside the typed address.
    if (sel.district.value && !sel.commune.value) {
      for (let t = 0; t < 12 && sel.commune.options.length < 2; t++) await new Promise((r) => setTimeout(r, 250));
      const addr = " " + fold($("address").value) + " ";
      let best = null;
      [...sel.commune.options].forEach((o) => {
        const k = fold(o.text).replace(/^(barangay|brgy|bgy|poblacion of) /, "");
        if (o.value && k.length > 2 && addr.includes(" " + k + " ") && (!best || k.length > best.k.length)) best = { v: o.value, k };
      });
      if (best) sel.commune.value = best.v;
    }
    const p = payload();
    const errors = check(p);
    // City/barangay not picked from the list never blocks the order: it goes in
    // with the typed city and a note, and the confirmation call fixes it.
    const addrOnly = Object.keys(errors).every((k) => k === "district_id" || k === "commune_id");
    if (Object.keys(errors).length && !addrOnly) return showErrors(errors);
    if (Object.keys(errors).length) {
      if ((p.address + " " + p.city_text).trim().length < 6) return showErrors({ address: "Ilagay ang buong address (street, barangay, city)." });
      p.addr_unverified = "1";
      trackStep("AddressUnverified", {});
    } else p.addr_unverified = "";
    showErrors({});

    submitted = true;
    clearTimeout(idle);
    button.disabled = true;
    const original = button.innerHTML;
    button.textContent = "Sinesend ang order... huwag i-close";
    if (status) status.textContent = "";

    try {
      const res = await fetch("/api/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.errors) showErrors(data.errors);
        throw new Error(data.error || "Order failed");
      }
      store.removeItem("gr_draft_id");
      // Details for the thank-you page stay in this tab's storage, never in the URL.
      store.setItem("gr_last_order", JSON.stringify({
        name: p.name.trim(),
        phone: p.phone.trim(),
        address: [p.address.trim(), p.commune_name, p.district_name, p.province_name].filter(Boolean).join(", "),
        product: [...form.querySelectorAll('input[name="packs"]:checked')].map((c) => c.dataset.name).join(" + "),
      }));
      try { localStorage.setItem("gr_ordered", JSON.stringify({ phone: normPhone(p.phone), at: Date.now() })); } catch {}
      const q = new URLSearchParams({ oid: data.order_id || "", v: data.value, eid: eventId });
      if (data.duplicate) q.set("dup", "1"); // already counted: no second Purchase
      if (data.test) q.set("test", "1"); // test order: no browser Purchase
      // A second order in the same visit must get its own event id and order.
      store.removeItem("gr_event_id");
      store.removeItem("gr_draft_id");
      if (window.grLeaveOK) window.grLeaveOK();
      location.href = `/thank-you.html?${q}`;
    } catch (err) {
      submitted = false;
      button.disabled = false;
      button.innerHTML = original;
      if (status) status.textContent = err.message && err.message !== "Order failed" ? err.message : "May problema sa pag-save. Paki-try ulit.";
    }
  });
})();
