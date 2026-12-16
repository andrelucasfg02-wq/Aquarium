/* ui.js — DOM screens: shops, breeding, collection, inventory, quests, settings, minigame */
"use strict";

const UI = (() => {
  const $ = (id) => document.getElementById(id);
  let state = null;
  let fishCatalog = null;   // [{species_id,name,group,rarity,price_coins,price_gems,desc}]
  let decorCatalog = null;  // [{id,name,file,price}]
  let eggTimer = null;
  let currentScreen = null; // screen currently open (for refreshScreen)
  let journeyEntrance = false; // play the island entrance once per map open
  let invTab = "fishes";    // inventory tab: "fishes" | "furniture"
  let invFilter = "all";    // fishes filter: "all" | "tank" | "inventory"

  function toast(msg, ms) {
    const t = $("toast");
    t.innerHTML = msg;
    t.hidden = false;
    clearTimeout(t._h);
    t._h = setTimeout(() => { t.hidden = true; }, ms || 2600);
  }

  function updateHUD(st) {
    state = st;
    const w = st.wallets, u = st.user;
    const hp = $("hud-player");
    if (u.avatar_url) {
      hp.innerHTML = `<img class="hud-av" src="${esc(u.avatar_url)}" alt=""> ${esc(u.name || t("hud.player"))}`;
    } else {
      hp.textContent = `😊 ${u.name || t("hud.player")}`;
    }
    hp.onclick = () => open("profile");
    hp.style.cursor = "pointer";
    const hl = $("hud-level");
    hl.innerHTML = `<img class="hud-ic" src="assets/icons/icon_level.png" alt=""> ${w.level || 1}`;
    hl.style.cursor = "pointer";
    hl.title = t("journey.tap_level");
    hl.onclick = () => open("journey");
    const setChip = (id, val) => { const el = $(id); const s = el && el.querySelector("span"); if (s) s.textContent = val; };
    setChip("hud-coins", fmtCoins(w.coins));
    setChip("hud-gems", fmtCoins(w.gems));
    setChip("hud-food", fmtCoins(w.food));
    const hf = $("hud-food");
    if (hf && !hf._foodBound) { hf._foodBound = true; hf.title = t("hud.buy_food"); hf.onclick = openFoodPop; }
    const filt = $("btn-filter");
    if (st.dirt.green) { filt.classList.remove("hidden"); filt.textContent = t("hud.filter_price", { price: DATA.FILTER_PRICE }); }
    else filt.classList.add("hidden");
    updateTankSwitcher();
  }

  /* ---------- tank switcher (table edge) ---------- */
  function updateTankSwitcher() {
    const sw = $("tank-switcher");
    if (!sw) return;
    const instances = (state.tanks && state.tanks.instances) || [{ tier: "small", num: 1 }];
    const active = (state.tanks && state.tanks.active) || "small";
    const activeNum = (state.tanks && state.tanks.activeNum) || 1;
    // Only show on home screen with multiple tanks
    const onHome = !$("screen-home") || !$("screen-home").hidden;
    if (!onHome || instances.length < 2) {
      sw.hidden = true;
      return;
    }
    sw.hidden = false;
    const T = DATA.TANKS[active];
    const name = tankName(active);
    // Show instance number if multiple of same tier (e.g., "Small 2")
    const tierCount = instances.filter((t) => t.tier === active).length;
    $("tank-name").textContent = tierCount > 1 ? `${name} ${activeNum}` : name;
    $("tank-cap").textContent = T ? T.capacity : "?";
  }

  /* ---------- tank names ---------- */
  function tankName(k) { const key = "tank." + k; const v = t(key); return v === key ? (k || "") : v; }
  const TANK_LABELS = { small: t("tank.small"), medium: t("tank.medium"), large: t("tank.large"), xl: t("tank.xl"), nursery: t("tank.nursery") };

  /* ---------- fish tap menu: status, feed, treat, pet / transfer / breed ---------- */
  function openFishMenu(fish) {
    closeFishMenu();
    const listed = fish.location === "market";
    const hunger = Math.max(0, Math.min(100, fish.hunger == null ? 100 : fish.hunger));
    const hColor = hunger >= 50 ? "#6fbf8f" : hunger >= 25 ? "#f2a54e" : "#e05d5d";
    const mood = fish.mood || "happy";
    const moodIcon = mood === "sick" ? `<img class="emo-ic" src="assets/icons/emote_sick.png" alt="">` : mood === "hungry" ? "😟" : "😊";
    const moodLabel = mood === "sick" ? t("fishmenu.sick") : mood === "hungry" ? t("fishmenu.hungry") : t("fishmenu.happy");
    const lvl = fish.level || 1;
    const stageLabel = fish.stage === "baby" ? t("fishmenu.baby") : fish.stage === "juvenile" ? t("fishmenu.teen") : t("fishmenu.adult");
    const growAt = fish.grow_level || 10;
    // coin farming reward text (diamonds for event fish)
    const gemAmt = fish.gem_pending || fish.gem_amount || 0;
    const rewardTxt = `+${fish.coin_amount || 0} ${CUR_GOLD}${gemAmt ? ` +${gemAmt} ${CUR_GEM}` : ""}`;
    const overlay = document.createElement("div");
    overlay.id = "fish-menu-overlay";
    overlay.innerHTML = `
      <div class="fish-menu">
        <div class="fish-menu-head">${fishImg(fish.species_id, 0, fish.gender)}
          <div><b>${esc(fish.nickname || fish.name || speciesName(fish.species_id))}</b>
          <div class="sub">${fish.gender === "male" ? "♂" : "♀"} ${esc(speciesName(fish.species_id))}</div></div>
          <button class="hud-btn" id="fish-menu-x">\u2715</button>
        </div>
        <div class="fish-stats">
          <div class="stat-row"><span>🍗 ${t("fishmenu.hunger")}</span>
            <div class="hbar"><i style="width:${hunger}%;background:${hColor}"></i></div>
            <b>${hunger}%</b></div>
          <div class="stat-row"><span>${moodIcon} ${t("fishmenu.mood")}</span><b>${moodLabel}</b></div>
          <div class="stat-row"><span><img class="ic-inline" src="assets/icons/icon_level.png" alt=""> ${t("fishmenu.level")}</span><b>${t("fishmenu.level_val", { lvl, stage: stageLabel })}</b></div>
          ${fish.stage !== "adult" ? `<div class="stat-row"><span>🌱 ${t("fishmenu.grows_at")}</span><b>${t("fishmenu.grows_val", { lvl: growAt })}</b></div>` : ""}
          ${fish.location === "tank" ? (fish.coin_pending > 0
            ? `<div class="stat-row"><span>${CUR_GOLD} ${t("fishmenu.coins")}</span><b>${t("fishmenu.coins_ready", { reward: rewardTxt })}</b></div>`
            : `<div class="stat-row"><span>${CUR_GOLD} ${t("fishmenu.coins")}</span><b id="fm-coin-cd">${t("fishmenu.coins_in", { reward: rewardTxt, time: fmtCd(fish.coin_in || 0) })}</b></div>`) : ""}
        </div>
        ${listed ? `
        <div class="fm-note">${t("fishmenu.listed_for", { price: fish.listing_price })}</div>
        <div class="fish-menu-btns">
          <button class="pill-btn" id="fm-mkcancel">\u274C ${t("fishmenu.cancel_listing")}</button>
        </div>` : `
        <div class="fish-menu-btns">
          <button class="pill-btn pink" id="fm-feed"><img class="btn-ic" src="assets/icons/icon_food.png" alt="">${t("fishmenu.feed")}</button>
          ${fish.sick ? `<button class="pill-btn gold" id="fm-treat"><img class="btn-ic" src="assets/icons/icon_medicine.png" alt=""> ${t("fishmenu.treat")}</button>` : ""}
        </div>
        <div id="fm-treat-row" class="fish-menu-btns" hidden>
          <button class="pill-btn gold" id="fm-treat-one"><img class="btn-ic" src="assets/icons/icon_medicine.png" alt="">${t("fishmenu.treat_single")} (${state.wallets.medicine || 0})</button>
          ${fish.location === "tank" ? `<button class="pill-btn pink" id="fm-treat-all"><img class="btn-ic" src="assets/icons/icon_cure_all.jpg" alt="" style="border-radius:6px">${t("fishmenu.treat_all")} · 💎 10</button>` : ""}
        </div>
        <div class="fish-menu-btns">
          <button class="pill-btn pink" id="fm-pet"><img class="btn-ic" src="assets/icons/icon_pet.png" alt="">${t("fishmenu.pet")}</button>
          <button class="pill-btn blue" id="fm-transfer">${fish.location === "inventory" ? "\uD83C\uDFE0 " + t("fishmenu.place_in_tank") : "\uD83D\uDD00 " + t("fishmenu.transfer")}</button>
          ${!(fish.lineage && fish.lineage.hybrid) ? `<button class="pill-btn" id="fm-breed"><img class="btn-ic" src="assets/icons/icon_nav_eggs.png" alt="">${t("fishmenu.breed")}</button>` : ""}
        </div>
        ${fish.tradeable ? `
        <div class="fish-menu-btns">
          <button class="pill-btn gold" id="fm-mksell">\uD83D\uDC8E ${t("fishmenu.sell_on_market")}</button>
        </div>
        <div id="fm-mkrow" class="fish-menu-btns" hidden>
          <input id="fm-mkprice" type="number" min="1" max="999999" placeholder="${t("fishmenu.price_ph")}"
            style="flex:2;padding:10px;border-radius:12px;border:2px solid var(--pink-d)" />
          <button class="pill-btn gold" id="fm-mkok">${t("fishmenu.list_btn")}</button>
        </div>` : `
        <div class="fm-note sub">${esc(fish.trade_lock || t("fishmenu.trade_lock"))}</div>`}`}
        <div class="fish-menu-btns">
          <button class="pill-btn gold" id="fm-rename"><img class="btn-ic" src="assets/icons/icon_edit.png" alt=""> ${t("fishmenu.rename", { gems: DATA.RENAME_GEMS })}</button>
        </div>
        <div id="fm-transfer-row" class="fish-menu-btns" hidden></div>
        <div id="fm-rename-row" class="fish-menu-btns" hidden>
          <input id="fm-rename-input" maxlength="20" placeholder="${t("fishmenu.petname_ph")}"
            style="flex:2;padding:10px;border-radius:12px;border:2px solid var(--pink-d)" />
          <button class="pill-btn gold" id="fm-rename-ok">${t("fishmenu.rename_ok", { gems: DATA.RENAME_GEMS })}</button>
        </div>
      </div>`;
    overlay.onclick = (e) => { if (e.target === overlay) closeFishMenu(); };
    document.body.appendChild(overlay);
    $("fish-menu-x").onclick = closeFishMenu;
    // live coin countdown while the menu is open
    if (fish.location === "tank" && !(fish.coin_pending > 0) && (fish.coin_in || 0) > 0) {
      let left = fish.coin_in;
      coinCdTimer = setInterval(() => {
        left -= 1;
        const el = $("fm-coin-cd");
        if (!el) { clearInterval(coinCdTimer); coinCdTimer = null; return; }
        if (left <= 0) {
          clearInterval(coinCdTimer); coinCdTimer = null;
          el.innerHTML = t("fishmenu.coins_ready", { reward: rewardTxt });
        } else {
          el.innerHTML = t("fishmenu.coins_in", { reward: rewardTxt, time: fmtCd(left) });
        }
      }, 1000);
    }
    if (listed) {
      $("fm-mkcancel").onclick = async () => {
        const r = await Api.marketCancel(fish.listing_id);
        if (r.ok) { AudioFX.coin(); toast(t("toast.listing_cancelled")); }
        else { AudioFX.error(); toast(r.error || t("toast.couldnt_cancel")); }
        closeFishMenu(); await App.refresh(); refreshScreen();
      };
    } else {
      const reopen = async () => {
        closeFishMenu(); await App.refresh(); refreshScreen();
        const nf = (state.fish || []).find((x) => x.id === fish.id);
        if (nf) openFishMenu(nf);
      };
      $("fm-feed").onclick = async () => {
        const r = await Api.feedOne(fish.id);
        if (r.ok) { AudioFX.munch(); toast(t("toast.yummy")); }
        else { AudioFX.error(); toast(r.error === "no food" ? t("toast.no_food") : r.error === "no special food" ? t("toast.no_special_food") : (r.error || t("toast.couldnt_feed"))); }
        await reopen();
      };
      const treatBtn = $("fm-treat");
      if (treatBtn) treatBtn.onclick = () => {
        const row = $("fm-treat-row");
        row.hidden = !row.hidden;
      };
      const treatOne = $("fm-treat-one");
      if (treatOne) treatOne.onclick = async () => {
        let r = await Api.treatFish(fish.id);
        if (!r.ok && r.error === "no medicine") {
          if (!confirm(htmlToText(t("fishmenu.no_medicine", { price: fmtCoins(DATA.MEDICINE_PRICE) })))) return;
          const b = await Api.buyMedicine(1);
          if (!b.ok) { AudioFX.error(); toast(b.error || t("toast.couldnt_buy_medicine")); return; }
          r = await Api.treatFish(fish.id);
        }
        if (r.ok) { AudioFX.coin(); toast(t("toast.all_better")); }
        else { AudioFX.error(); toast(r.error || t("toast.couldnt_treat")); }
        await reopen();
      };
      const treatAll = $("fm-treat-all");
      if (treatAll) treatAll.onclick = async () => {
        const r = await Api.cureAll();
        if (r.ok) { AudioFX.coin(); toast(t("toast.cured_all", { n: r.cured })); }
        else {
          AudioFX.error();
          toast(r.error === "no sick fish" ? t("toast.no_sick")
            : r.error === "not enough gems" ? t("toast.no_gems")
            : (r.error || t("toast.couldnt_treat")));
        }
        await reopen();
      };
      $("fm-pet").onclick = async () => { closeFishMenu(); await App.petFish(fish.id); };
      const fmBreed = $("fm-breed");
      if (fmBreed) fmBreed.onclick = () => { closeFishMenu(); openBreedingWith(fish); };
      $("fm-transfer").onclick = () => {
        const row = $("fm-transfer-row");
        const inInv = fish.location === "inventory";
        const instances = (state.tanks.instances || []).filter((t) =>
          inInv || !(t.tier === fish.tank && t.num === (fish.tank_num || 1)));
        if (!instances.length) { toast(inInv ? t("toast.no_tank_yet") : t("toast.no_other_tank")); return; }
        row.hidden = false;
        row.innerHTML = instances.map((t) => {
          const tierCount = instances.filter((x) => x.tier === t.tier).length;
          const label = tierCount > 1 ? `${TANK_LABELS[t.tier] || t.tier} ${t.num}` : (TANK_LABELS[t.tier] || t.tier);
          return `<button class="pill-btn blue" data-fmto="${t.tier}" data-fmnum="${t.num}">\u2192 ${label}</button>`;
        }).join("");
        row.querySelectorAll("[data-fmto]").forEach((b) => b.onclick = async () => {
          b.disabled = true;
          const r = await Api.transferFish(fish.id, b.dataset.fmto, parseInt(b.dataset.fmnum) || 1);
          if (r.ok) { AudioFX.coin(); toast(inInv ? t("toast.placed", { tank: tankName(b.dataset.fmto) }) : t("toast.moved", { tank: tankName(b.dataset.fmto) })); }
          else { AudioFX.error(); toast(r.error || t("toast.couldnt_transfer")); }
          closeFishMenu();
          await App.refresh(); refreshScreen();
        });
      };
      if ($("fm-mksell")) {
        $("fm-mksell").onclick = () => { const row = $("fm-mkrow"); row.hidden = !row.hidden; };
        $("fm-mkok").onclick = async () => {
          const price = Math.floor(Number($("fm-mkprice").value));
          if (!price || price < 1 || price > 999999) { toast(t("toast.enter_price")); return; }
          if (!confirm(htmlToText(t("fishmenu.confirm_list", { price })))) return;
          const r = await Api.marketList(fish.id, price);
          if (r.ok) { AudioFX.coin(); toast(t("toast.listed")); closeFishMenu(); await App.refresh(); refreshScreen(); }
          else { AudioFX.error(); toast(r.error || t("toast.couldnt_list")); }
        };
      }
    }
    $("fm-rename").onclick = () => {
      const row = $("fm-rename-row");
      row.hidden = !row.hidden;
      const inp = $("fm-rename-input");
      inp.value = fish.nickname || "";
      if (!row.hidden) inp.focus();
    };
    $("fm-rename-ok").onclick = async () => {
      const name = $("fm-rename-input").value.trim();
      if (!name) { toast(t("toast.type_name")); return; }
      const r = await Api.renameFish(fish.id, name);
      if (r.ok) {
        AudioFX.coin(); toast(t("toast.cute_name", { name: r.nickname }));
        closeFishMenu(); await App.refresh(); refreshScreen();
      } else {
        AudioFX.error();
        toast(r.error === "not enough gems" ? t("toast.no_diamonds") : (r.error || t("toast.couldnt_rename")));
      }
    };
  }
  let coinCdTimer = null;
  function fmtCd(s) {
    s = Math.max(0, Math.ceil(s));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }
  function closeFishMenu() {
    if (coinCdTimer) { clearInterval(coinCdTimer); coinCdTimer = null; }
    const o = $("fish-menu-overlay"); if (o) o.remove();
  }

  /* ---------- quick food buy from the HUD 🍤 counter ---------- */
  function openFoodPop() {
    closeFoodPop();
    const price = DATA.FOOD_PRICE || 10;
    const overlay = document.createElement("div");
    overlay.id = "food-pop-overlay";
    overlay.innerHTML = `
      <div class="food-pop">
        <div style="text-align:center;font-weight:800;margin-bottom:10px">${t("foodpop.title")} <span class="sub">${t("foodpop.each", { price: fmtCoins(price) })}</span></div>
        <div class="fish-menu-btns">
          ${[1, 5, 10].map((q) => `<button class="pill-btn pink" data-foodq="${q}">+${q}<br>${CUR_GOLD}${fmtCoins(price * q)}</button>`).join("")}
        </div>
      </div>`;
    overlay.onclick = (e) => { if (e.target === overlay) closeFoodPop(); };
    document.body.appendChild(overlay);
    overlay.querySelectorAll("[data-foodq]").forEach((b) => b.onclick = async () => {
      b.disabled = true;
      const r = await Api.buyFood(+b.dataset.foodq);
      if (r.ok) { AudioFX.coin(); toast(t("toast.food_bought", { qty: b.dataset.foodq })); }
      else { AudioFX.error(); toast(r.error || t("toast.couldnt_buy_food")); }
      closeFoodPop();
      await App.refresh();
    });
  }
  function closeFoodPop() { const o = $("food-pop-overlay"); if (o) o.remove(); }

  /* ---------- feed button: choose normal or bottom food ---------- */
  function openFeedChoice(nNormal, nBottom, onPick) {
    closeFeedChoice();
    const overlay = document.createElement("div");
    overlay.id = "feed-choice-overlay";
    overlay.className = "food-pop-overlay";
    overlay.innerHTML = `
      <div class="food-pop">
        <div style="text-align:center;font-weight:800;margin-bottom:10px">${t("feedchoice.title")}</div>
        <div class="fish-menu-btns" style="flex-direction:column;gap:10px">
          <button class="pill-btn" data-feedkind="normal" ${nNormal ? "" : "disabled"}>
            <img src="assets/icons/icon_food.png" alt="" style="width:26px;height:26px;vertical-align:-6px;margin-right:6px">${t("feedchoice.normal")}
            <span class="sub"> · ${t("feedchoice.fish", { n: nNormal })}</span>
          </button>
          <button class="pill-btn" data-feedkind="special" ${nBottom ? "" : "disabled"}>
            <img src="assets/icons/food_bottom_jar.png" alt="" style="width:26px;height:26px;vertical-align:-6px;margin-right:6px">${t("feedchoice.bottom")}
            <span class="sub"> · ${t("feedchoice.fish", { n: nBottom })}</span>
          </button>
        </div>
      </div>`;
    overlay.onclick = (e) => { if (e.target === overlay) closeFeedChoice(); };
    document.body.appendChild(overlay);
    overlay.querySelectorAll("[data-feedkind]").forEach((b) => b.onclick = () => {
      const kind = b.dataset.feedkind;
      closeFeedChoice();
      onPick(kind);
    });
  }
  function closeFeedChoice() { const o = $("feed-choice-overlay"); if (o) o.remove(); }

  /* ---------- tank full: offer extra slot (diamonds) or bigger tank (coins) ---------- */
  function showTankFullPopup({ deco_id, x, y }) {
    closeTankFullPopup();
    const active = state.tanks.active;
    const extra = (state.tanks.extra && state.tanks.extra[active]) || 0;
    const maxExtra = (state.tanks.extraMax && state.tanks.extraMax[active]) || 0;
    const slotCost = state.tanks.extraCost || 10;
    const canBuySlot = extra < maxExtra;
    const owned = state.tanks.owned || [];
    const nextBuy = ["medium", "large", "xl", "nursery"].find((t) => !owned.includes(t));
    const nextPrice = nextBuy ? DATA.TANKS[nextBuy].price : 0;

    const overlay = document.createElement("div");
    overlay.id = "tank-full-overlay";
    overlay.className = "food-pop-overlay";
    overlay.innerHTML = `
      <div class="food-pop">
        <div style="text-align:center;font-weight:800;margin-bottom:4px">${t("tankfull.title")}</div>
        <div class="sub" style="text-align:center;margin-bottom:10px">${t("tankfull.desc")}</div>
        <div class="fish-menu-btns">
          ${canBuySlot
            ? `<button class="pill-btn pink" id="tf-slot">${t("deco.slot_btn", { cost: slotCost })}</button>`
            : `<div class="sub" style="text-align:center;width:100%">${t("tankfull.no_more")}</div>`}
          ${nextBuy ? `<button class="pill-btn blue" id="tf-tank">${t("tankfull.get_tank", { tank: tankName(nextBuy), price: fmtCoins(nextPrice) })}</button>` : ""}
        </div>
      </div>`;
    overlay.onclick = (e) => { if (e.target === overlay) closeTankFullPopup(); };
    document.body.appendChild(overlay);

    if (canBuySlot) $("tf-slot").onclick = async () => {
      const r = await Api.buyExtraSlot(active);
      if (!r.ok) {
        AudioFX.error();
        toast(r.error === "not enough diamonds" ? t("toast.no_diamonds") : (r.error || t("toast.couldnt_buy_slot")));
        return;
      }
      AudioFX.coin();
      // retry the placement now that there's a free slot
      const rp = await Api.placeDecor(deco_id, active, x, y);
      if (rp.ok) toast(t("toast.slot_placed"));
      else toast(t("toast.slot_unlocked"));
      closeTankFullPopup();
      await App.refresh();
    };
    if (nextBuy) $("tf-tank").onclick = async () => {
      if (!confirm(htmlToText(t("tankfull.confirm_tank", { tank: tankName(nextBuy), price: fmtCoins(nextPrice) })))) return;
      const r = await Api.buyTank(nextBuy);
      if (!r.ok) {
        AudioFX.error();
        toast(r.error === "not enough coins" ? t("toast.no_coins") : (r.error || t("toast.couldnt_buy_tank")));
        return;
      }
      AudioFX.coin();
      toast(t("toast.new_tank", { tank: tankName(nextBuy) }));
      closeTankFullPopup();
      await App.refresh();
    };
  }
  function closeTankFullPopup() { const o = $("tank-full-overlay"); if (o) o.remove(); }

  async function openBreedingWith(fish) {
    const tf = (state.fish || []).filter((f) =>
      f.tank === state.tanks.active && (!f.location || f.location === "tank"));
    const f = tf.find((x) => x.id === fish.id) || fish;
    if (f.gender === "male") {
      breedMale = f; breedFemale = null; partners = null; partnersFor = null;
      const r = await Api.breedingPartners(f.id);
      if (r.ok) { partners = r.partners; partnersFor = f.id; }
    } else {
      breedFemale = f; breedMale = null; partners = null; partnersFor = null;
    }
    open("lab", "breeding");
  }

  function open(name, arg) {
    close(true);
    currentScreen = name;
    if (name === "community" && arg) communityTab = arg;
    if (name === "quests" && arg) questsTab = arg === "missions" ? "daily" : arg;
    if (name === "shop" && arg) shopTab = arg;
    if (name === "journey" && arg) journeyRealm = arg;
    if (name === "journey") { journeyEntrance = true; ojView = "map"; ojPick = null; }
    $("screen-overlay").classList.toggle("oj-full", name === "journey");
    $("screen-body").classList.toggle("oj-body", name === "journey");
    if (name === "lab" && arg) labTab = arg;
    if (name === "profile") profileUserId = arg || null;
    $("screen-title").innerHTML = TITLES[name] || esc(name);
    $("screen-overlay").hidden = false;
    RENDER[name]();
  }
  function refreshScreen() {
    if (currentScreen && !$("screen-overlay").hidden && RENDER[currentScreen]) RENDER[currentScreen]();
  }
  function close(silent) {
    killVisitView();
    if (window.EventCrush) EventCrush.unmount();
    $("screen-overlay").hidden = true;
    $("screen-body").innerHTML = "";
    $("screen-body").classList.remove("maze-body");
    $("screen-overlay").classList.remove("oj-full");
    $("screen-body").classList.remove("oj-body");
    document.querySelectorAll(".chat-screen").forEach((e) => e.classList.remove("chat-screen"));
    currentScreen = null;
    if (eggTimer) { clearInterval(eggTimer); eggTimer = null; }
    if (chatTimer) { clearInterval(chatTimer); chatTimer = null; }
    if (!silent && window.App) App.onScreenClosed();
  }
  const ICON = (f) => `<img class="title-ic" src="assets/icons/icon_${f}.png" alt="">`;
  const TITLES = {
    aquariums: ICON("aquariums") + t("nav.aquariums"), shop: ICON("nav_shop") + t("nav.shop"), lab: ICON("lab") + t("nav.lab"),
    collection: ICON("nav_collection") + t("nav.collection"), inventory: ICON("nav_inventory") + t("nav.inventory"), quests: ICON("quests") + t("nav.quests"),
    settings: `<img class="title-ic" src="assets/icons/icon_settings.png" alt=""> ` + t("settings.title"), minigame: "🎮 " + t("mg.title"), event: "🍂 " + t("event.title"), christmas: "🎄 " + t("xmas.title"),
    maze: `<img class="title-ic" src="assets/event/event_maze_icon.png" alt=""> ` + t("maze.title"),
    market: `<img class="title-ic" src="assets/icons/icon_diamond.png" alt="">` + t("market.title"), chat: ICON("chat") + t("chat.title"),
    community: ICON("community") + t("nav.community"),
    profile: ICON("community") + t("profile.title"),
    visit: "🐠 " + t("profile.visit_title"),
    gemshop: ICON("diamond") + t("gemshop.title"),
    coinshop: ICON("gold") + t("coinshop.title"),
    foodshop: ICON("food") + t("foodshop.title"),
    journey: "🐚 " + t("journey.title"),
  };

  /* ---------- helpers ---------- */
  function fishImg(speciesId, frame, gender) {
    return `<img class="fish-prev" src="${esc(spriteURL(speciesId, frame || 0, gender))}" alt="" loading="lazy">`;
  }
  function tankFish() {
    const active = state.tanks.active;
    return (state.fish || []).filter((f) => f.tank === active && (!f.location || f.location === "tank"));
  }
  function priceLabel(item) {
    const gems = item.price_gems || 0, coins = item.price_coins || 0;
    if (gems && coins) return `${CUR_GEM}${gems} <span class="sub">${t("shop.or")}</span> ${CUR_GOLD}${fmtCoins(coins)}`;
    if (gems) return `${CUR_GEM}${gems}`;
    return `${CUR_GOLD} ${fmtCoins(coins)}`;
  }

  /* ================= FISH SHOP ================= */
  /* ================= AQUARIUMS ================= */
  async function renderAquariums() {
    const body = $("screen-body");
    const counts = state.tanks.counts || {}, active = state.tanks.active, activeNum = state.tanks.activeNum || 1;
    const totalTanks = Object.values(counts).reduce((a, b) => a + (b || 0), 0);
    const instances = state.tanks.instances || [];
    let html = `<button class="pill-btn blue" id="btn-view-tank" style="width:100%;padding:13px;margin-bottom:6px">🐠 ${t("aq.view_tank")}</button>
      <h3>${t("shop.tanks")}</h3>`;
    for (const [tier, T] of Object.entries(DATA.TANKS)) {
      const count = counts[tier] || 0;
      const need = (tier === "large" && !(counts.medium > 0)) || (tier === "xl" && !(counts.large > 0));
      const needTank = tier === "xl" ? "large" : "medium";
      const extraT = (state.tanks.extra && state.tanks.extra[tier]) || 0;
      html += `<div class="row-card"><div class="grow">
        <b style="text-transform:capitalize">${tankName(tier)} <span class="sub">(${count}/3)</span></b>
        <div class="sub">${t("shop.tank_info", { fish: T.capacity, decor: T.decorSlots + extraT })}</div>`;
      // Show each owned instance with switch button
      for (let n = 1; n <= count; n++) {
        const isActive = active === tier && activeNum === n;
        const refund = Math.floor((T.price || 0) / 2);
        html += `<div style="margin-top:6px">${isActive ? `<span class="tag">${t("shop.active")}</span>`
          : `<button class="pill-btn blue" data-switch="${tier}" data-num="${n}">${tankName(tier)} ${n} — ${t("shop.use")}</button>`}
          ${totalTanks > 1 ? `<button class="pill-btn" data-sell="${tier}" data-num="${n}" style="margin-left:6px">💰 ${t("shop.sell")}${refund ? ` · ${CUR_GOLD} ${fmtCoins(refund)}` : ""}</button>` : ""}</div>`;
      }
      html += `</div>
        ${count < 3 ? `<button class="pill-btn" data-buytank="${tier}" ${need ? "disabled" : ""}>${CUR_GOLD} ${fmtCoins(T.price)}</button>`
          : `<span class="tag">${t("shop.maxed")}</span>`}
      </div>`;
      if (need) html += `<div class="sub" style="margin:-4px 0 8px">${t("shop.needs_first", { tank: tankName(needTank) })}</div>`;
    }
    body.innerHTML = html;
    $("btn-view-tank").onclick = () => close();
    body.querySelectorAll("[data-buytank]").forEach((b) => b.onclick = async () => {
      const r = await Api.buyTank(b.dataset.buytank);
      if (r.ok) { AudioFX.coin(); toast(t("toast.tank_upgraded")); }
      else { AudioFX.error(); toast(r.error || t("toast.couldnt_buy_tank")); }
      await App.refresh(); renderAquariums();
    });
    body.querySelectorAll("[data-switch]").forEach((b) => b.onclick = () => {
      App.switchTankFast(b.dataset.switch, parseInt(b.dataset.num) || 1); // optimistic: instant switch, server confirms in background
    });
    body.querySelectorAll("[data-sell]").forEach((b) => b.onclick = async () => {
      const tier = b.dataset.sell, n = parseInt(b.dataset.num) || 1;
      const refund = Math.floor(((DATA.TANKS[tier] || {}).price || 0) / 2);
      if (!confirm(htmlToText(t("tank.sell_confirm", { tank: tankName(tier), n, price: fmtCoins(refund) })))) return;
      const r = await Api.sellTank(tier, n);
      if (r.ok) { AudioFX.coin(); toast(r.refund ? t("toast.tank_sold", { price: fmtCoins(r.refund) }) : t("toast.tank_sold_free")); }
      else { AudioFX.error(); toast(r.error || t("toast.couldnt_buy_tank")); }
      await App.refresh(); renderAquariums();
    });
  }

  /* ================= SHOP (fish + decor tabs) ================= */
  let shopTab = "fish";
  async function renderShopScreen() {
    const body = $("screen-body");
    try {
    const banner = (DATA.SCENES && DATA.SCENES.fishstore) ? `<div class="shop-banner"><img src="${DATA.SCENES.fishstore}" alt="Fish Store"></div>` : "";
    body.innerHTML = `${banner}<div class="tabbar comm-tabs">
        <button class="pill-btn${shopTab === "fish" ? " active" : ""}" data-stab="fish"><img src="assets/icons/icon_fish.png" alt=""><span>${t("shop.fish")}</span></button>
        <button class="pill-btn${shopTab === "decor" ? " active" : ""}" data-stab="decor"><img src="assets/icons/icon_decor.png" alt=""><span>${t("deco.title")}</span></button>
        <button class="pill-btn${shopTab === "bgfx" ? " active" : ""}" data-stab="bgfx"><span>✨</span><span>${t("bgfx.title")}</span></button>
      </div>
      <button class="pill-btn blue" id="btn-journey" style="width:100%;padding:11px;margin-bottom:10px">🐚 ${t("journey.title")} · Lv ${(state.wallets && state.wallets.level) || 1}</button>
      <div id="shop-body"></div>`;
    body.querySelectorAll("[data-stab]").forEach((b) => b.onclick = () => { shopTab = b.dataset.stab; renderShopScreen(); });
    $("btn-journey").onclick = () => open("journey");
    const sub = $("shop-body");
    if (shopTab === "decor") renderDecorShop(sub);
    else if (shopTab === "bgfx") renderBgfxShop(sub);
    else renderShopFish(sub);
    } catch (e) {
      body.innerHTML = `<div class="empty">Shop error: ${esc(String(e.message || e))}</div>`;
    }
  }

  /* ================= SHOP: animated background FX ================= */
  async function renderBgfxShop(root) {
    const body = (typeof root === "string" || !root) ? $("screen-body") : root;
    body.innerHTML = `<div class="empty">${t("common.loading")}</div>`;
    const r = await Api.bgfxShop();
    if (!r.ok) { body.innerHTML = `<div class="empty">${esc(r.error || "")}</div>`; return; }
    const active = (state.tanks && state.tanks.active) || "small";
    const equipped = (r.equipped || {})[active] || null;
    let html = `<div class="sub" style="margin-bottom:10px">✨ ${t("bgfx.pick_hint")}</div>`;
    for (const it of (r.items || [])) {
      const meta = ((typeof DATA !== "undefined" && DATA.BGFX) || {})[it.id] || {};
      const name = t("bgfx." + it.id), desc = t("bgfx." + it.id + "_desc");
      let btn;
      if (equipped === it.id) btn = `<span class="tag">✨ ${t("bgfx.equipped")}</span>`;
      else if (it.owned) btn = `<button class="pill-btn pink" data-fxequip="${it.id}">${t("bgfx.equip")}</button>`;
      else if (!it.gems && !it.coins) btn = `<button class="pill-btn gold" data-fxbuy="${it.id}">${t("bgfx.free")}</button>`;
      else if (it.coins) btn = `<button class="pill-btn gold" data-fxbuy="${it.id}">${CUR_GOLD} ${fmtCoins(it.coins)}</button>`;
      else btn = `<button class="pill-btn gold" data-fxbuy="${it.id}">💎 ${it.gems}</button>`;
      html += `<div class="row-card"><span style="font-size:40px;margin-right:10px;flex:none">${meta.icon || "✨"}</span><div class="grow"><b>${name}</b><div class="sub">${desc}</div></div>${btn}</div>`;
    }
    if (equipped) {
      html += `<div class="row-card"><span style="font-size:40px;margin-right:10px;flex:none">🚫</span><div class="grow"><b>${t("bgfx.none")}</b><div class="sub">${t("bgfx.none_desc")}</div></div><button class="pill-btn" data-fxequip="">${t("bgfx.equip")}</button></div>`;
    }
    body.innerHTML = html;
    body.querySelectorAll("[data-fxbuy]").forEach((b) => b.onclick = async () => {
      b.disabled = true;
      const r2 = await Api.buyBgfx(b.dataset.fxbuy);
      if (r2.ok) { AudioFX.coin(); toast(t("toast.bgfx_bought")); }
      else {
        AudioFX.error();
        toast(r2.error === "not enough gems" ? t("toast.no_gems")
          : r2.error === "not enough coins" ? t("toast.no_coins")
          : (r2.error || t("toast.couldnt_buy")));
      }
      await App.refresh(); renderBgfxShop(body);
    });
    body.querySelectorAll("[data-fxequip]").forEach((b) => b.onclick = async () => {
      b.disabled = true;
      const r2 = await Api.equipBgfx(b.dataset.fxequip || null);
      if (r2.ok) { AudioFX.coin(); toast(t("toast.bgfx_equipped")); }
      else { AudioFX.error(); toast(r2.error || t("toast.couldnt_buy")); }
      await App.refresh(); renderBgfxShop(body);
    });
  }

  async function renderShopFish(root) {
    const body = root || $("screen-body");
    if (!fishCatalog) {
      body.innerHTML = `<div class="empty">${t("common.loading")}</div>`;
      const r = await Api.fishCatalog();
      if (r.ok) fishCatalog = r.items;
    }
    const items = fishCatalog || Object.keys(DATA.SPECIES).map((id) => ({
      species_id: id, name: speciesName(id), group: speciesGroup(id),
      price_coins: (DATA.SPECIES[id] || {}).price || 0,
      price_gems: (DATA.SPECIES[id] || {}).priceGems || 0,
      desc: (DATA.SPECIES[id] || {}).desc || "",
    }));
    const tf = tankFish();
    const active = state.tanks.active;
    const ownedSpecies = new Set([...(state.fish || []).map((f) => f.species_id),
      ...(state.collection || []).filter((c) => c.count > 0).map((c) => c.species_id)]);
    items.sort((a, b) => (a.unlock_level || 999) - (b.unlock_level || 999));
    let html = `<h3>${t("shop.fish")} <span class="tag">${t("shop.in_tank", { n: tf.length, cap: DATA.TANKS[active].capacity, tank: tankName(active) })}</span></h3>
      <div class="grid2">`;
    for (const it of items) {
      const locked = journeyLocked(it.unlock_level, ownedSpecies.has(it.species_id));
      const eventOnly = it.price_coins == null && it.price_gems == null;
      html += `<div class="card${locked ? " locked-card" : ""}">${fishImg(it.species_id)}
        <div class="nm">${esc(it.name)}</div>
        <div class="sub">${esc(it.group)}${it.species_id === "female_betta" ? " · " + t("shop.always_female") : ""} · ${t("shop.grows_at", { lvl: it.grow_level || 10 })}</div>
        ${locked ? `<div class="sub journey-lock">${t("journey.unlocks_at", { lvl: it.unlock_level, realm: esc(it.unlock_realm || "") })}</div>`
          : (it.desc ? `<div class="sub" style="color:#2a7a3a;font-weight:600">${esc(it.desc)}</div>` : "")}
        <div class="price">${eventOnly ? t("shop.event_only") : priceLabel(it)}</div>
        ${locked ? `<button class="pill-btn" disabled>${t("journey.locked_btn", { lvl: it.unlock_level })}</button>`
          : eventOnly ? `<button class="pill-btn" disabled>${t("shop.event_only")}</button>`
          : `<button class="pill-btn pink" data-buyfish="${esc(it.species_id)}">${t("shop.buy")}</button>`}
      </div>`;
    }
    html += `</div><div class="empty">${t("shop.sell_hint")}</div>`;
    body.innerHTML = html;
    body.querySelectorAll("[data-buyfish]").forEach((b) => b.onclick = async () => {
      b.disabled = true;
      const r = await Api.buyFish(b.dataset.buyfish);
      if (r.ok) { AudioFX.coin(); toast(t("toast.welcome_fish", { name: esc(r.fish.name || t("toast.little_fish")) })); }
      else { AudioFX.error(); toast(r.error || t("toast.couldnt_buy")); }
      await App.refresh();
      renderShopFish(body);
    });
  }

  /* ================= DIAMOND SHOP (via + on the HUD) ================= */
  async function renderGemShop() {
    const body = $("screen-body");
    // CrazyGames portal build: Stripe packs hidden — rewarded ads only.
    if (typeof CG !== "undefined" && CG.isCGBuild()) { renderGemShopCG(body); return; }
    // Localized prices from the server (geo-priced by country). Falls back
    // to the static list if offline / endpoint unavailable.
    let packs = null;
    try {
      const r = await Api.diamondPrices();
      if (r && r.ok && Array.isArray(r.packs) && r.packs.length) packs = r.packs;
    } catch (e) { /* offline fallback below */ }
    if (!packs) packs = DATA.GEM_PACKS.map((p) => ({ gems: p.gems, display: p.price }));
    let html = `<div class="sub" style="margin:2px 0 12px">${t("gemshop.subtitle")}</div><div class="grid2">`;
    for (const p of packs) {
      html += `<div class="card"><img class="fish-prev" src="assets/icons/icon_diamond.png" alt="" style="width:64px;height:64px">
        <div class="nm">${p.gems} ${t("gemshop.diamonds")}</div>
        <div class="price">${esc(p.display || "")}</div>
        <button class="pill-btn" data-buypack="${p.gems}">${t("shop.buy")}</button>
      </div>`;
    }
    html += `</div>`;
    body.innerHTML = html;
    body.querySelectorAll("[data-buypack]").forEach((b) => b.onclick = () => buyGemPack(b, +b.dataset.buypack));
  }
  async function buyGemPack(btn, gems) {
    btn.disabled = true;
    toast(t("gemshop.redirecting"));
    const r = await Api.diamondCheckout(gems);
    if (r && r.ok && r.url) {
      // Stripe Checkout (same tab); success_url brings the player back.
      window.location.href = r.url;
      return;
    }
    btn.disabled = false;
    toast(t(r && r.error === "payments_not_configured" ? "gemshop.soon" : "gemshop.error"));
  }

  /* CrazyGames portal: diamonds via rewarded ad instead of Stripe. */
  function renderGemShopCG(body) {
    body.innerHTML = `<div class="sub" style="margin:2px 0 12px">${t("gemshop.subtitle")}</div>
      <div class="card" style="text-align:center;padding:24px">
        <img class="fish-prev" src="assets/icons/icon_diamond.png" alt="" style="width:64px;height:64px">
        <div class="nm">10 ${t("gemshop.diamonds")}</div>
        <div class="price">🎬 ${t("gemshop.watch_ad") || "Watch ad"}</div>
        <button class="pill-btn" id="cg-rewarded-btn">▶ ${t("gemshop.watch_ad") || "Watch ad"}</button>
      </div>`;
    const btn = body.querySelector("#cg-rewarded-btn");
    btn.onclick = () => {
      btn.disabled = true;
      if (typeof CG === "undefined") { btn.disabled = false; return; }
      // pause game + mute during ad
      if (typeof CG !== "undefined") CG.gameplayStop();
      const wasMuted = (typeof AudioFX !== "undefined") && AudioFX.muted;
      if (typeof AudioFX !== "undefined" && AudioFX.setMuted) AudioFX.setMuted(true);
      CG.rewarded({
        onFinished: async () => {
          if (typeof AudioFX !== "undefined" && AudioFX.setMuted) AudioFX.setMuted(!!wasMuted);
          if (typeof CG !== "undefined") CG.gameplayStart();
          try {
            const r = await Api.rewardedDiamonds(10);
            if (r && r.ok) { toast(t("gemshop.success")); if (typeof App !== "undefined") App.refresh(); }
            else toast(t("gemshop.error"));
          } catch (e) { toast(t("gemshop.error")); }
          btn.disabled = false;
        },
        onError: () => {
          if (typeof AudioFX !== "undefined" && AudioFX.setMuted) AudioFX.setMuted(!!wasMuted);
          if (typeof CG !== "undefined") CG.gameplayStart();
          toast(t("gemshop.error"));
          btn.disabled = false;
        },
      });
    };
  }

  /* ================= COIN SHOP (via + on the coins HUD chip: diamonds -> coins) ================= */
  async function renderCoinShop() {
    const body = $("screen-body");
    let html = `<div class="sub" style="margin:2px 0 12px">${t("coinshop.subtitle")}</div><div class="grid2">`;
    DATA.COIN_PACKS.forEach((p, i) => {
      html += `<div class="card"><img class="fish-prev" src="assets/icons/icon_gold.png" alt="" style="width:64px;height:64px">
        <div class="nm">+${fmtCoins(p.coins)} ${t("coinshop.coins")}</div>
        <button class="pill-btn" data-coinpack="${i}">${CUR_GEM}${p.gems}</button>
      </div>`;
    });
    html += `</div>`;
    body.innerHTML = html;
    body.querySelectorAll("[data-coinpack]").forEach((b) => b.onclick = async () => {
      b.disabled = true;
      const r = await Api.buyCoins(+b.dataset.coinpack);
      if (r.ok) { AudioFX.coin(); toast(t("coinshop.bought")); }
      else { AudioFX.error(); toast(r.error === "not enough gems" ? t("coinshop.not_enough") : (r.error || t("toast.couldnt_buy_food"))); }
      await App.refresh();
      renderCoinShop();
    });
  }

  /* ================= FOOD SHOP (via + on the food HUD chip: coin packs of food) ================= */
  async function renderFoodShop() {
    const body = $("screen-body");
    const price = DATA.FOOD_PRICE || 10;
    const sprice = DATA.SPECIAL_FOOD_PRICE || 10;
    const w = (App.state && App.state.wallets) || {};
    const packCard = (q, p, kind) => `<div class="card"><img class="fish-prev" src="assets/icons/${kind === "special" ? "food_bottom_jar" : "icon_food"}.png" alt="" style="width:64px;height:64px">
        <div class="nm">+${q} ${t(kind === "special" ? "foodshop.special_food" : "foodshop.food")}</div>
        <button class="pill-btn" data-foodpack="${q}" data-kind="${kind}">${CUR_GOLD}${fmtCoins(p * q)}</button>
      </div>`;
    let html = `<div class="sub" style="margin:2px 0 12px">${t("foodshop.subtitle")}</div>`;
    html += `<div class="sub" style="margin:8px 0 8px"><b>${t("foodshop.have")}:</b> ${w.food || 0} ${t("foodshop.food")}</div><div class="grid2">`;
    for (const q of DATA.FOOD_PACKS) html += packCard(q, price, "normal");
    html += `</div>`;
    html += `<div class="sub" style="margin:14px 0 8px"><b>${t("foodshop.special_title")}</b> — ${t("foodshop.have")}: ${w.food_special || 0}</div><div class="grid2">`;
    for (const q of (DATA.SPECIAL_FOOD_PACKS || [1, 10])) html += packCard(q, sprice, "special");
    html += `</div>`;
    body.innerHTML = html;
    body.querySelectorAll("[data-foodpack]").forEach((b) => b.onclick = async () => {
      b.disabled = true;
      const r = await Api.buyFood(+b.dataset.foodpack, b.dataset.kind);
      if (r.ok) { AudioFX.coin(); toast(t("toast.food_bought", { qty: b.dataset.foodpack })); }
      else { AudioFX.error(); toast(r.error || t("toast.couldnt_buy_food")); }
      await App.refresh();
      renderFoodShop();
    });
  }

  /* ================= LAB (medicine) ================= */
  let labTab = "medicine";
  async function renderLab() {
    const body = $("screen-body");
    body.innerHTML = `<div class="tabbar comm-tabs">
        <button class="pill-btn${labTab === "medicine" ? " active" : ""}" data-ltab="medicine"><img src="assets/icons/icon_medicine.png" alt=""><span>${t("shop.medicine")}</span></button>
        <button class="pill-btn${labTab === "breeding" ? " active" : ""}" data-ltab="breeding"><img src="assets/icons/icon_nav_eggs.png" alt=""><span>${t("breed.title")}</span></button>
      </div><div id="lab-body"></div>`;
    body.querySelectorAll("[data-ltab]").forEach((b) => b.onclick = () => { labTab = b.dataset.ltab; renderLab(); });
    if (labTab === "breeding") renderBreeding(); else renderMedicine($("lab-body"));
  }
  async function renderMedicine(root) {
    const body = root || $("screen-body");
    body.innerHTML = `<div class="row-card"><img src="assets/icons/icon_medicine.png" alt="" style="width:56px;height:56px;object-fit:contain;margin-right:10px;flex:none"><div class="grow"><b>${t("shop.medicine")}</b>
        <div class="sub">${t("shop.medicine_desc", { n: state.wallets.medicine || 0 })}</div></div>
        <button class="pill-btn gold" data-buymed="1">${CUR_GOLD} ${fmtCoins(DATA.MEDICINE_PRICE)}</button>
      </div>
      <div class="row-card"><img src="assets/icons/icon_cure_all.jpg" alt="" style="width:56px;height:56px;object-fit:cover;border-radius:12px;margin-right:10px;flex:none"><div class="grow"><b>${t("lab.cure_all")}</b>
        <div class="sub">${t("lab.cure_all_desc")}</div></div>
        <button class="pill-btn pink" data-cureall="1">💎 10 · ${t("lab.cure_all_use")}</button>
      </div>
      <div class="sub" style="margin-top:10px">${t("lab.hint")}</div>`;
    body.querySelectorAll("[data-buymed]").forEach((b) => b.onclick = async () => {
      b.disabled = true;
      const r = await Api.buyMedicine(+b.dataset.buymed);
      if (r.ok) { AudioFX.coin(); toast(t("toast.medicine_bought", { qty: b.dataset.buymed })); }
      else { AudioFX.error(); toast(r.error || t("toast.couldnt_buy")); }
      await App.refresh();
      renderLab();
    });
    body.querySelectorAll("[data-cureall]").forEach((b) => b.onclick = async () => {
      b.disabled = true;
      const r = await Api.cureAll();
      if (r.ok) { AudioFX.coin(); toast(t("toast.cured_all", { n: r.cured })); }
      else {
        AudioFX.error();
        toast(r.error === "no sick fish" ? t("toast.no_sick")
          : r.error === "not enough gems" ? t("toast.no_gems")
          : (r.error || t("toast.couldnt_buy")));
      }
      await App.refresh();
      renderLab();
    });
  }

  /* ================= DECOR SHOP ================= */
  async function renderDecorShop(root, filter) {
    const body = (typeof root === "string" || !root) ? $("screen-body") : root;
    if (typeof root === "string") filter = root;
    if (!decorCatalog) {
      body.innerHTML = `<div class="empty">${t("common.loading")}</div>`;
      const r = await Api.decorCatalog();
      if (r.ok) { decorCatalog = r.items; App.setDecoCatalog(r.items); }
    }
    const items = decorCatalog || [];
    const ownedMap = {};
    for (const o of (state.decor_owned || [])) ownedMap[o.deco_id] = o.qty;
    const q = (filter || "").toLowerCase();
    const list = items.filter((it) => it.shop !== false && it.event !== "grab" && (!q || it.name.toLowerCase().includes(q)))
      .sort((a, b) => (a.unlock_level || 999) - (b.unlock_level || 999));

    const activeTank = state.tanks.active;
    const baseSlots = DATA.TANKS[activeTank].decorSlots;
    const extraSlots = (state.tanks.extra && state.tanks.extra[activeTank]) || 0;
    const maxExtra = (state.tanks.extraMax && state.tanks.extraMax[activeTank]) || 0;
    const slotCost = state.tanks.extraCost || 10;
    const placedCount = state.placements.filter((p) => p.tank === activeTank).length;
    const buySlotBtn = extraSlots < maxExtra
      ? ` <button class="pill-btn pink" data-buyslot="${esc(activeTank)}">${t("deco.slot_btn", { cost: slotCost })}</button>`
      : "";
    let html = `<input class="search" id="decor-search" placeholder="${t("deco.search_ph")}" value="${esc(filter || "")}">
      <h3>🪸 ${t("deco.title")} <span class="tag">${t("deco.placed", { n: placedCount, total: baseSlots + extraSlots })}</span>${buySlotBtn}</h3>
      <div class="deco-grid">`;
    for (const it of list) {
      const qty = ownedMap[it.id] || 0;
      const locked = journeyLocked(it.unlock_level, qty > 0);
      html += `<div class="deco-card${locked ? " locked-card" : ""}">
        <img src="${esc(it.file)}" alt="" loading="lazy">
        <div class="nm">${esc(it.name)}</div>
        ${locked ? `<div class="sub journey-lock">${t("journey.unlocks_at", { lvl: it.unlock_level, realm: esc(it.unlock_realm || "") })}</div>` : ""}
        <div class="price">${CUR_GOLD} ${fmtCoins(it.price)}</div>
        ${locked ? `<button class="pill-btn" disabled>${t("journey.locked_btn", { lvl: it.unlock_level })}</button>`
          : `<button class="pill-btn pink" data-buydeco="${esc(it.id)}">${t("shop.buy")}</button>`}
        ${qty ? `<button class="pill-btn blue" data-placedeco="${esc(it.id)}">${t("deco.place", { qty })}</button>` : ""}
      </div>`;
    }
    html += `</div>`;
    if (!list.length) html += `<div class="empty">${t("deco.no_match")}</div>`;
    body.innerHTML = html;

    const si = $("decor-search");
    si.oninput = () => renderDecorShop(body, si.value);
    // keep focus after re-render
    si.focus(); si.setSelectionRange(si.value.length, si.value.length);

    body.querySelectorAll("[data-buydeco]").forEach((b) => b.onclick = async () => {
      const r = await Api.buyDecor(b.dataset.buydeco);
      if (r.ok) { AudioFX.coin(); toast(t("toast.deco_bought")); }
      else { AudioFX.error(); toast(r.error || t("toast.couldnt_buy")); }
      await App.refresh(); renderDecorShop(body, $("decor-search") ? $("decor-search").value : "");
    });
    body.querySelectorAll("[data-placedeco]").forEach((b) => b.onclick = () => {
      close(); App.beginPlace(b.dataset.placedeco);
    });
    body.querySelectorAll("[data-buyslot]").forEach((b) => b.onclick = async () => {
      const tank = b.dataset.buyslot;
      if (!confirm(htmlToText(t("tankfull.confirm_slot", { tank: tankName(tank), cost: slotCost })))) return;
      const r = await Api.buyExtraSlot(tank);
      if (r.ok) { AudioFX.coin(); toast(t("toast.slot_unlocked")); }
      else {
        AudioFX.error();
        toast(r.error === "not enough diamonds" ? t("toast.no_diamonds") : (r.error || t("toast.couldnt_buy_slot")));
      }
      await App.refresh(); renderDecorShop(body, $("decor-search") ? $("decor-search").value : "");
    });
  }

  /* ================= OCEAN JOURNEY (level unlocks) ================= */
  let journeyRealm = null;
  let ojView = "map", ojPick = null;
  let journeyData = null;
  const POND_BADGES = [[14.5, 40], [32, 40], [50, 40], [68, 40], [86, 39],
                       [86, 65], [68, 65], [50, 65], [32, 65], [14, 65]];
  function journeyLocked(unlockLevel, owned) {
    return !!(unlockLevel && unlockLevel > 1 && ((state.wallets && state.wallets.level) || 1) < unlockLevel && !owned);
  }

  /* Ocean Journey permanent event: match-3 node game (Candy-Crush style).
     Win the node -> server levels you up and unlocks the reward, shown giant. */
  const OJ_TOK = ["🐚", "⭐", "🍃", "🫧", "💎", "🪸"];
  /* Entrance dive: [species, top%, size px, delay s, duration s, dir, opacity] */
  const OJ_DIVE_FISH = [
    ["azure_plakat_betta", 12, 96, 0, 1.5, 1, 1], ["autumn_fish", 68, 88, .08, 1.45, -1, 1],
    ["opal_guppy", 30, 64, .05, 1.3, 1, .95], ["crystal_tetra", 48, 58, .18, 1.25, -1, .9],
    ["danio_zebra", 82, 72, .12, 1.4, 1, .95], ["golden_veil_betta", 22, 104, .22, 1.55, -1, 1],
    ["prism_rainbowfish", 58, 66, .02, 1.2, 1, .95], ["ember_crown_betta", 40, 92, .3, 1.5, 1, 1],
    ["spring_rasbora", 74, 52, .28, 1.15, -1, .85], ["blackleaf", 8, 58, .35, 1.3, 1, .8],
    ["crowntail_betta", 86, 96, .18, 1.6, -1, 1], ["gourami_pearl", 36, 78, .42, 1.45, -1, .95],
    ["maple_coral_betta", 62, 84, .45, 1.5, 1, .95], ["blue_shrimp", 90, 54, .05, 1.35, 1, .9],
    ["red_shrimp", 16, 50, .5, 1.25, -1, .9], ["azure_plakat_betta", 52, 44, .55, 1.2, -1, .6],
    ["autumn_fish", 28, 46, .6, 1.25, 1, .6],
  ];
  let oj = null;
  function ojShowUnlock(unlock, coins, stars) {
    const ov = $("oj-win");
    if (!ov || !unlock) return;
    const img = unlock.kind === "fish" ? spriteURL(unlock.id, 1) : (unlock.file || "");
    ov.innerHTML = `<div class="card"><img src="${esc(img)}" alt="">
      <div class="oj-win-stars">${"★".repeat(stars || 1)}${"☆".repeat(3 - (stars || 1))}</div><h2>${t("journey.unlocked")}</h2><p>${esc(unlock.name)} · Lv ${unlock.level}</p>
      <p>${CUR_GOLD} +${fmtCoins(coins || 0)}</p>
      <button class="oj-play" id="oj-continue" style="width:auto;padding:13px 34px">${t("journey.continue")}</button></div>`;
    ov.classList.add("show");
    AudioFX.coin();
    $("oj-continue").onclick = async () => {
      ov.classList.remove("show");
      await App.refresh(); renderJourney();
    };
  }
  /* Level design, Candy-Crush style: each island rotates objective types
     (score / order / jelly-bubbles / pearl ingredient / mixed), like their
     episodes. Difficulty grows with island: more colours, fewer moves. */
  function ojLevelInfo(node) {
    const isl = Math.floor((node - 1) / 10), p = (node - 1) % 10;
    const types = ["score", "order", "jelly", "order", "pearl",
                   "jelly", "timed", "mixed", "pearl", "boss"];
    const type = types[p];
    // Their difficulty curve: 4 colours at the very start, then 5, then 6;
    // moves mostly 15-35 (multiples of 5), tighter on later islands.
    const colors = (isl === 0 && p === 0) ? 4 : isl >= 2 ? 6 : 5;
    const moveTable = [10, 20, 25, 20, 25, 25, 0, 25, 30, 30];
    const moves = Math.max(15, moveTable[p] - (isl >= 4 ? 5 : 0));
    const time = type === "timed" ? (isl >= 3 ? 45 : 60) : 0; // their timed levels: 15-90s
    const diff = p === 9 ? (isl >= 2 ? "nightmare" : "superhard")
      : p === 7 || p === 5 ? "hard" : p >= 2 ? "medium" : "easy";
    const info = { type, colors, moves, time, diff, isl, p, orders: [], jelly: 0, pearls: 0, specials: 0 };
    if (type === "order") info.orders = [{ t: node % colors, n: 12 + isl * 2 },
                                         { t: (node + 2) % colors, n: 8 + isl }];
    if (type === "jelly") info.jelly = 10 + isl * 2 + (p === 5 ? 4 : 0);
    if (type === "pearl") info.pearls = p === 8 ? 2 : 1;
    if (type === "mixed") { info.jelly = 10 + isl * 2; info.orders = [{ t: (node + 1) % colors, n: 12 + isl * 2 }]; }
    if (type === "boss") { info.jelly = 14 + isl * 2; info.pearls = 1; }
    // Their star targets: 1 star grows level by level into the tens of
    // thousands; jelly/order/ingredient levels carry higher targets.
    let star1 = type === "timed" ? 2000 + isl * 500 : 500 + node * 400;
    star1 += info.jelly * 800 + info.pearls * 2000 +
      info.orders.reduce((a, o) => a + o.n, 0) * 150;
    star1 = Math.round(star1 / 100) * 100;
    info.stars = [star1, Math.round(star1 * 1.6 / 100) * 100, Math.round(star1 * 2.4 / 100) * 100];
    return info;
  }
  function ojObjectiveText(info) {
    const parts = [];
    if (info.type === "score") parts.push(t("journey.obj_score"));
    if (info.type === "timed") parts.push(`⏱️ ${t("journey.obj_timed", { n: info.time })}`);
    info.orders.forEach((o) => parts.push(`${OJ_TOK[o.t]} ×${o.n}`));
    if (info.jelly) parts.push(`🫧 ${t("journey.obj_jelly", { n: info.jelly })}`);
    if (info.pearls) parts.push(`🦪 ${t("journey.obj_pearl", { n: info.pearls })}`);
    if (info.specials) parts.push(`🌊 ${t("journey.obj_special", { n: info.specials })}`);
    return parts.join(" · ");
  }
  function ojStart(ev) {
    const N = 8, info = ojLevelInfo(ev.node);
    const rnd = () => Math.floor(Math.random() * info.colors);
    oj = { N, g: [], jelly: [], sel: null, score: 0, moves: info.moves, target: info.stars[0], timeLeft: info.time,
           busy: false, over: false, info, node: ev.node,
           orders: info.orders.map((o) => ({ ...o, left: o.n })),
           jellyLeft: 0, pearlsLeft: info.pearls, pearlsOnBoard: 0, specialsLeft: info.specials };
    const cell = (ty) => ({ t: ty, sp: null });
    const newType = (r, c) => {
      let ty;
      do { ty = rnd(); } while ((c > 1 && oj.g[r][c - 1].t === ty && oj.g[r][c - 2].t === ty) ||
                                (r > 1 && oj.g[r - 1][c].t === ty && oj.g[r - 2][c].t === ty));
      return ty;
    };
    for (let r = 0; r < N; r++) { oj.g[r] = []; oj.jelly[r] = new Array(N).fill(0);
      for (let c = 0; c < N; c++) oj.g[r][c] = cell(newType(r, c)); }
    if (info.jelly) { // bubble-jelly patches, double layer on later levels
      let placed = 0, guard = 0;
      while (placed < info.jelly && guard++ < 500) {
        const r = 2 + Math.floor(Math.random() * 6), c = Math.floor(Math.random() * N);
        if (!oj.jelly[r][c]) { oj.jelly[r][c] = (info.p >= 5 && placed % 3 === 0) ? 2 : 1; placed++; }
      }
      oj.jellyLeft = oj.jelly.flat().reduce((a, b) => a + b, 0);
    }
    const spawnPearl = () => {
      if (oj.pearlsLeft <= 0 || oj.pearlsOnBoard >= oj.pearlsLeft) return;
      const c = Math.floor(Math.random() * N);
      oj.g[0][c] = { t: 8, sp: null }; oj.pearlsOnBoard++;
    };
    spawnPearl();
    const wrap = $("oj-game");
    wrap.hidden = false;
    wrap.innerHTML = `<div class="oj-goal">🎯 ${ojObjectiveText(info)} · ${t("journey.diff_" + info.diff)}</div>
      <div class="oj-hud"><span class="oj-stars" id="oj-stars">☆☆☆</span>
      <span>⭐ <span id="oj-score">0</span>/${info.stars[0].toLocaleString()}</span>
      ${info.time ? `<span>⏱️ <span id="oj-moves">${info.time}</span>s</span>` : `<span>👆 <span id="oj-moves">${info.moves}</span></span>`}</div>
      <div class="oj-objs" id="oj-objs"></div>
      <div class="oj-board" id="oj-board"></div>
      <div class="oj-tip">${t("journey.tip_special")}</div>`;
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const key = (r, c) => r + "," + c;
    const runs = () => { // all horizontal/vertical runs of 3+
      const out = [];
      for (let r = 0; r < N; r++) { let c = 0;
        while (c < N) { const ty = oj.g[r][c].t; let e = c;
          while (e + 1 < N && oj.g[r][e + 1].t === ty) e++;
          if (ty >= 0 && ty < 6 && e - c >= 2) out.push({ dir: "h", cells: Array.from({length: e - c + 1}, (_, k) => [r, c + k]) });
          c = e + 1; } }
      for (let c = 0; c < N; c++) { let r = 0;
        while (r < N) { const ty = oj.g[r][c].t; let e = r;
          while (e + 1 < N && oj.g[e + 1][c].t === ty) e++;
          if (ty >= 0 && ty < 6 && e - r >= 2) out.push({ dir: "v", cells: Array.from({length: e - r + 1}, (_, k) => [r + k, c]) });
          r = e + 1; } }
      return out;
    };
    const objectivesDone = () =>
      oj.orders.every((o) => o.left <= 0) && oj.jellyLeft <= 0 &&
      oj.pearlsLeft <= 0 && oj.specialsLeft <= 0 &&
      ((info.type !== "score" && info.type !== "timed") || oj.score >= oj.target);
    const draw = (pop) => {
      pop = pop || new Set();
      const board = $("oj-board"); if (!board) return;
      board.innerHTML = "";
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const cl = oj.g[r][c], d = document.createElement("div");
        d.className = "oj-cell oj-t" + cl.t + (pop.has(key(r, c)) ? " pop" : "") +
          (oj.sel && oj.sel[0] === r && oj.sel[1] === c ? " sel" : "") +
          (oj.jelly[r][c] ? " jelly" + oj.jelly[r][c] : "") +
          (cl.sp ? " sp-" + cl.sp : "");
        d.textContent = cl.t === 8 ? "🦪" : cl.sp === "bomb" ? "🌈" : OJ_TOK[cl.t];
        d.onclick = () => tap(r, c);
        board.appendChild(d);
      }
      const sc = $("oj-score"), mv = $("oj-moves"), st = $("oj-stars"), ob = $("oj-objs");
      if (sc) sc.textContent = oj.score;
      if (mv) mv.textContent = info.time ? Math.max(0, oj.timeLeft) : oj.moves;
      if (st) { const n = oj.score >= info.stars[2] ? 3 : oj.score >= info.stars[1] ? 2 : oj.score >= info.stars[0] ? 1 : 0;
        st.textContent = "★★★".slice(0, n) + "☆☆☆".slice(0, 3 - n); st.classList.toggle("lit", n > 0); }
      if (ob) ob.innerHTML =
        oj.orders.map((o) => `<span class="oj-obj${o.left <= 0 ? " done" : ""}">${OJ_TOK[o.t]} ${Math.max(0, o.left)}</span>`).join("") +
        (info.jelly ? `<span class="oj-obj${oj.jellyLeft <= 0 ? " done" : ""}">🫧 ${oj.jellyLeft}</span>` : "") +
        (info.pearls ? `<span class="oj-obj${oj.pearlsLeft <= 0 ? " done" : ""}">🦪 ${oj.pearlsLeft}</span>` : "") +
        (info.specials ? `<span class="oj-obj${oj.specialsLeft <= 0 ? " done" : ""}">🌊 ${oj.specialsLeft}</span>` : "");
    };
    /* Clear a set of cells, chain-activating specials inside it. */
    const clearCells = (set, cascade) => {
      const queue = [...set], seen = new Set();
      while (queue.length) {
        const k = queue.pop();
        if (seen.has(k)) continue; seen.add(k);
        const [r, c] = k.split(",").map(Number), cl = oj.g[r][c];
        if (!cl || cl.t < 0) continue;
        if (cl.sp === "h") for (let i = 0; i < N; i++) queue.push(key(r, i));
        if (cl.sp === "v") for (let i = 0; i < N; i++) queue.push(key(i, c));
        if (cl.sp === "w") for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++)
          if (r + dr >= 0 && r + dr < N && c + dc >= 0 && c + dc < N) queue.push(key(r + dr, c + dc));
        if (cl.sp === "bomb") { const ty = rnd();
          for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (oj.g[i][j].t === ty) queue.push(key(i, j)); }
      }
      return seen;
    };
    const applyClear = async (set, cascade) => {
      const full = clearCells(set);
      draw(full); if (AudioFX.pop) AudioFX.pop(); await wait(260);
      full.forEach((k) => {
        const [r, c] = k.split(",").map(Number), cl = oj.g[r][c];
        if (cl.t >= 0 && cl.t < 6) {
          oj.score += 20 * cascade;
          oj.orders.forEach((o) => { if (o.t === cl.t && o.left > 0) o.left--; });
        }
        if (oj.jelly[r][c] > 0) { oj.jelly[r][c]--; oj.jellyLeft--; oj.score += 1000; }
        oj.g[r][c] = cell(-1);
      });
      gravity(); draw(); await wait(230);
    };
    const gravity = () => {
      for (let c = 0; c < N; c++) {
        let w = N - 1;
        for (let r = N - 1; r >= 0; r--) if (oj.g[r][c].t >= 0) { oj.g[w][c] = oj.g[r][c]; if (w !== r) oj.g[r][c] = cell(-1); w--; }
        while (w >= 0) oj.g[w--][c] = cell(rnd());
      }
      // pearls reaching the bottom are delivered
      for (let c = 0; c < N; c++) if (oj.g[N - 1][c].t === 8) {
        oj.g[N - 1][c] = cell(rnd()); oj.pearlsLeft--; oj.pearlsOnBoard--; oj.score += 300;
        toast(t("journey.pearl_got"));
      }
      spawnPearl();
    };
    const resolve = async (swapCells) => {
      let cascade = 1, rs = runs();
      while (rs.length) {
        const set = new Set(); rs.forEach((run) => run.cells.forEach(([r, c]) => set.add(key(r, c))));
        // special creation: 5 in line = rainbow bomb, L/T = wrapped, 4 = striped wave
        let made = null;
        const inBoth = [...set].filter((k) => rs.filter((run) => run.cells.some(([r, c]) => key(r, c) === k)).length > 1);
        const pickCell = (run) => (swapCells || []).find(([r, c]) => run.cells.some(([a, b]) => a === r && b === c)) || run.cells[Math.floor(run.cells.length / 2)];
        const five = rs.find((run) => run.cells.length >= 5);
        const four = rs.find((run) => run.cells.length === 4);
        if (five) { const [r, c] = pickCell(five); made = { r, c, sp: "bomb", t: 9 }; }
        else if (inBoth.length) { const [r, c] = inBoth[0].split(",").map(Number); made = { r, c, sp: "w", t: oj.g[r][c].t }; }
        else if (four) { const [r, c] = pickCell(four); made = { r, c, sp: four.dir === "h" ? "v" : "h", t: oj.g[r][c].t }; }
        if (made) { set.delete(key(made.r, made.c)); oj.score += made.sp === "bomb" || made.sp === "w" ? 200 : 120; }
        await applyClear(set, cascade);
        if (made && oj.g[made.r][made.c].t >= 0) { oj.g[made.r][made.c] = { t: made.t, sp: made.sp }; draw(); await wait(160); }
        cascade++; if (info.time && cascade >= 4 && oj.timeLeft > 0) { oj.timeLeft = Math.min(info.time, oj.timeLeft + 5); toast("+5s ⏱️"); } swapCells = null; rs = runs();
      }
      if (oj.over) return;
      if (objectivesDone()) { oj.over = true; await sugarCrush(); }
      else if (!info.time && oj.moves <= 0) { oj.over = true; showFail(); }
    };
    const sugarCrush = async () => { // leftover moves become bonus waves, like Sugar Crush
      if (oj.score < info.stars[0]) oj.score = info.stars[0]; // their rule: finishing the goal guarantees 1 star
      while (oj.moves > 0) {
        oj.moves--; oj.score += 3000;
        const r = Math.floor(Math.random() * N);
        await applyClear(new Set(Array.from({length: N}, (_, c) => key(r, c))), 1);
        draw();
      }
      const stars = oj.score >= info.stars[2] ? 3 : oj.score >= info.stars[1] ? 2 : 1;
      const r = await Api.journeyWin(oj.score);
      if (r.ok) ojShowUnlock(r.unlock, r.coins, stars);
      else { toast(r.error || ""); await App.refresh(); renderJourney(); }
    };
    const showFail = () => {
      const ov = $("oj-win"); if (!ov) return;
      ov.innerHTML = `<div class="card"><h2>🌊 ${t("journey.failed")}</h2>
        <p>${ojObjectiveText(info)}</p>
        <button class="oj-play" id="oj-retry" style="width:auto;padding:13px 34px">${t("journey.retry")}</button></div>`;
      ov.classList.add("show");
      $("oj-retry").onclick = () => { ov.classList.remove("show"); ojStart(ev); };
    };
    const combo = async (a, b) => { // two specials swapped together
      const A = oj.g[a[0]][a[1]], B = oj.g[b[0]][b[1]], set = new Set([key(...a), key(...b)]);
      const addRow = (r) => { for (let c = 0; c < N; c++) set.add(key(r, c)); };
      const addCol = (c) => { for (let r = 0; r < N; r++) set.add(key(r, c)); };
      if (A.sp === "bomb" && B.sp === "bomb") { for (let r = 0; r < N; r++) addRow(r); }
      else if (A.sp === "bomb" || B.sp === "bomb") {
        const other = A.sp === "bomb" ? B : A;
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++)
          if (oj.g[r][c].t === other.t) { set.add(key(r, c)); if (other.sp === "h" || other.sp === "v") { addRow(r); addCol(c); } }
      } else if ((A.sp === "h" || A.sp === "v") && (B.sp === "h" || B.sp === "v")) { addRow(b[0]); addCol(b[1]); }
      else if (A.sp === "w" && B.sp === "w") {
        for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++)
          if (b[0] + dr >= 0 && b[0] + dr < N && b[1] + dc >= 0 && b[1] + dc < N) set.add(key(b[0] + dr, b[1] + dc));
      } else { // striped + wrapped: giant wave, 3 rows + 3 columns
        [-1, 0, 1].forEach((d) => { if (b[0] + d >= 0 && b[0] + d < N) addRow(b[0] + d);
                                    if (b[1] + d >= 0 && b[1] + d < N) addCol(b[1] + d); });
      }
      if (!info.time) oj.moves--;
      await applyClear(set, 1);
      await resolve(null);
    };
    const tap = async (r, c) => {
      if (!oj || oj.busy || oj.over || (!info.time && oj.moves <= 0)) return;
      if (!oj.sel) { oj.sel = [r, c]; draw(); return; }
      const [r2, c2] = oj.sel; oj.sel = null;
      if (Math.abs(r - r2) + Math.abs(c - c2) !== 1) { oj.sel = [r, c]; draw(); return; }
      oj.busy = true;
      const A = oj.g[r2][c2], B = oj.g[r][c];
      if (A.sp && B.sp) { await combo([r2, c2], [r, c]); oj.busy = false; return; }
      if (A.sp === "bomb" || B.sp === "bomb") { await combo([r2, c2], [r, c]); oj.busy = false; return; }
      [oj.g[r][c], oj.g[r2][c2]] = [oj.g[r2][c2], oj.g[r][c]]; draw(); await wait(190);
      if (!runs().length) { [oj.g[r][c], oj.g[r2][c2]] = [oj.g[r2][c2], oj.g[r][c]]; draw(); }
      else { if (!info.time) oj.moves--; await resolve([[r, c], [r2, c2]]); }
      oj.busy = false;
    };
    draw();
    if (info.time) {
      const tick = setInterval(() => {
        if (!oj || oj.over || !$("oj-board")) { clearInterval(tick); return; }
        oj.timeLeft--; draw();
        if (oj.timeLeft <= 0 && !oj.busy) {
          clearInterval(tick);
          if (objectivesDone()) { oj.over = true; sugarCrush(); }
          else { oj.over = true; showFail(); }
        }
      }, 1000);
    }
    wrap.scrollIntoView({ behavior: "smooth" });
  }
  async function renderJourney() {
    const body = $("screen-body");
    body.innerHTML = `<div class="empty">${t("common.loading")}</div>`;
    const r = await Api.journey();
    if (!r.ok) { body.innerHTML = `<div class="empty">${esc(r.error || "")}</div>`; return; }
    journeyData = r;
    const level = r.level || 1;
    const realms = r.realms || [];
    let realm = realms.find((x) => x.id === journeyRealm)
      || realms.find((x) => level >= x.from && level <= x.to)
      || realms[realms.length - 1];
    journeyRealm = realm.id;
    const allUnlocks = realms.flatMap((x) => x.unlocks.map((u) => ({ ...u, realm: x.name })));
    const next = allUnlocks.find((u) => u.level > level);
    const ev = r.event || { node: level + 1, target: 460, moves: 18, skip_gems: 75, unlock: next };
    const fishOf = realm.unlocks.filter((u) => u.kind === "fish");
    const featured = [fishOf[0], fishOf[2], fishOf[4]].filter(Boolean);
    const swimFish = (ev.unlock && ev.unlock.kind === "fish") ? ev.unlock.id
      : (featured[0] ? featured[0].id : "opal_guppy");
    const enter = journeyEntrance; journeyEntrance = false;
    const dive = enter && ojView === "map" ? `<div class="oj-dive" aria-hidden="true"><div class="oj-rays"></div>${
      OJ_DIVE_FISH.map(([id, top, size, delay, dur, dir, op]) =>
        `<span class="oj-dive-fish${dir < 0 ? " left" : ""}" style="top:${top}%;--s:${size}px;animation-delay:${delay}s;animation-duration:${dur}s;opacity:${op}"><img src="${esc(spriteURL(id, 1))}" alt=""></span>`).join("")
      }<div class="oj-dive-title">🐚<span>${t("journey.title")}</span></div></div>` : "";
    const winOv = `<div class="oj-win" id="oj-win"></div>`;
    const pageBg = `<div class="oj-page-bg"></div>`;

    /* ---------- PAGE 1: world map, all islands in one image ---------- */
    if (ojView === "map") {
      const saltIds = ["coral_garden", "jelly_abyss", "volcanic_vents", "sunken_ruins",
        "crystal_trench", "frozen_depths", "abyssal_bloom", "ocean_nexus"];
      const lands = realms.map((x) => ({ id: x.id, name: x.name, from: x.from, to: x.to, open: true }))
        .concat((r.saltwater || []).map((name, i) => ({ id: saltIds[i], name, from: 51 + i * 10, to: 60 + i * 10, open: false })));
      const landPos = [[18,15.5,29],[50,15.5,29],[82,15.5,29],[27,29.5,38],[73,29.5,38],
        [27,44,38],[73,44,38],[27,58.5,38],[73,58.5,38],[27,73,38],[73,73,38],[27,87.5,38],[73,87.5,38]];
      body.innerHTML = dive + `<div class="oj-world"><div class="oj-world-bg"></div><div class="oj-world-shade"></div>
        <svg class="oj-path" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="${landPos.map((pt) => pt.join(",")).join(" ")}"/></svg>
        ${lands.map((x, i) => {
          const done = level > x.to, current = x.open && level >= x.from && level <= x.to;
          return `<button class="oj-land${x.open ? "" : " locked"}${current ? " current" : ""}"
            data-land="${esc(x.id)}" data-open="${x.open ? 1 : 0}"
            style="left:${landPos[i][0]}%;top:${landPos[i][1]}%;width:${landPos[i][2]}%">
            <img src="assets/journey/islands/${esc(x.id)}.png" alt="" style="animation-delay:${(i % 5) * 0.7}s">
            <span class="oj-land-name">${done ? "✓ " : x.open ? "" : "🔒 "}${esc(x.name)}</span></button>`;
        }).join("")}</div>` + winOv;
      body.querySelectorAll("[data-land]").forEach((b) => b.onclick = () => {
        if (!Number(b.dataset.open)) { toast(t("journey.saltwater_soon")); return; }
        journeyRealm = b.dataset.land; ojPick = null;
        b.classList.add("oj-land-zoom");
        setTimeout(() => { ojView = "island"; renderJourney(); }, 480);
      });
      return;
    }

    /* ---------- PAGE 3: rewards of this island ---------- */
    if (ojView === "rewards") {
      let html = pageBg + `<div class="oj-page">
        <button class="oj-back" id="oj-back">‹ ${esc(realm.name)}</button>
        <h3 class="oj-page-title">🎁 ${t("journey.rewards")}</h3>`;
      for (const u of realm.unlocks) {
        const unlocked = u.level <= level;
        const icon = u.kind === "fish"
          ? `<img class="journey-ic" src="${esc(spriteURL(u.id, 1))}" alt="" loading="lazy">`
          : `<img class="journey-ic" src="${esc(u.file || "")}" alt="" loading="lazy">`;
        html += `<div class="row-card journey-row${unlocked ? "" : " locked"}" ${unlocked ? `data-goshop="${u.kind}"` : ""}>
          <div class="journey-lv ${unlocked ? "done" : ""}">${unlocked ? "✓" : u.level}</div>
          ${icon}
          <div class="grow"><b>${esc(u.name)}</b>
          <div class="sub">${u.kind === "fish" ? "🐟" : "🪸"} ${unlocked ? "Lv " + u.level : t("journey.unlocks_at", { lvl: u.level, realm: esc(realm.name) })}</div></div>
          ${unlocked ? `<span class="tag">Lv ${u.level}</span>` : `<span class="tag">🔒</span>`}
        </div>`;
      }
      const canClaim = level >= realm.to && !realm.chest_claimed;
      html += `<div class="row-card journey-chest"><span style="font-size:34px;margin-right:10px">🎁</span>
        <div class="grow"><b>${t("journey.chest")} — ${esc(realm.name)}</b>
        <div class="sub">${CUR_GOLD} ${fmtCoins(realm.chest.coins)} · ${CUR_GEM} ${realm.chest.gems}</div></div>
        ${realm.chest_claimed ? `<span class="tag">${t("journey.claimed")}</span>`
          : `<button class="pill-btn gold" data-chest="${esc(realm.id)}" ${canClaim ? "" : "disabled"}>${canClaim ? t("journey.claim") : "🔒 Lv " + realm.to}</button>`}
        </div></div>` + winOv;
      body.innerHTML = html;
      $("oj-back").onclick = () => { ojView = "island"; renderJourney(); };
      body.querySelectorAll("[data-goshop]").forEach((el) => el.onclick = () => open("shop", el.dataset.goshop === "fish" ? "fish" : "decor"));
      body.querySelectorAll("[data-chest]").forEach((b) => b.onclick = async () => {
        b.disabled = true;
        const r2 = await Api.claimChest(b.dataset.chest);
        if (r2.ok) { AudioFX.coin(); toast(t("journey.chest_got", { coins: fmtCoins(r2.chest.coins), gems: r2.chest.gems })); }
        else { AudioFX.error(); toast(r2.error || t("toast.couldnt_buy")); }
        await App.refresh(); renderJourney();
      });
      return;
    }

    /* ---------- PAGE 2: island levels, fish stands where you pick ---------- */
    const currentNode = Math.max(realm.from, Math.min(realm.to, level + 1));
    if (!ojPick || ojPick < realm.from || ojPick > realm.to) ojPick = currentNode;
    const pickUnlock = realm.unlocks.find((u) => u.level === ojPick);
    const pickIdx = ojPick - realm.from;
    body.innerHTML = pageBg + `<div class="oj-page oj-island-page">
      <button class="oj-back" id="oj-back">‹ ${t("journey.title")}</button>
      <h3 class="oj-page-title">🏝️ ${esc(realm.name)}</h3>
      <div class="oj-fishrow oj-featured">${featured.map((u) =>
        `<div class="oj-slot${u.level <= level ? "" : " locked"}"><img src="${esc(spriteURL(u.id, 1))}" alt=""></div>`).join("")}
        <div><b>${t("journey.island_fish")}</b></div></div>
      <div class="oj-map oj-levels"><img class="bg" src="assets/journey/${realm.id === "pond_meadow" ? "pond-meadow" : "world-map"}.jpg" alt="">
        <img class="oj-swimmer" id="oj-swimmer" src="${esc(spriteURL(swimFish, 2))}" alt="">
        ${realm.unlocks.map((u, i) => {
          const cls = u.level <= level ? "done" : (u.level === level + 1 ? "now" : "");
          const label = u.level <= level ? "✓" : (i === 9 ? "🎁" : u.level);
          return `<button class="oj-node ${cls}${u.level === ojPick ? " pick" : ""}" data-node="${u.level}"
            style="left:${POND_BADGES[i][0]}%;top:${POND_BADGES[i][1]}%">${label}</button>`;
        }).join("")}</div>
      <div class="oj-pick-card" id="oj-pick-card"></div>
      <button class="oj-play" id="oj-play"></button>
      <button class="oj-rewards-btn" id="oj-rewards">🎁 ${t("journey.rewards")}</button>
      ${ev.done ? "" : `<button class="oj-skip" id="oj-skip">${t("journey.skip", { gems: ev.skip_gems })}</button>`}
      </div>` + winOv;
    const swimmer = $("oj-swimmer");
    const placeFish = (idx) => {
      swimmer.style.left = POND_BADGES[idx][0] + "%";
      swimmer.style.top = POND_BADGES[idx][1] + "%";
    };
    placeFish(Math.max(0, pickIdx - 1));
    requestAnimationFrame(() => requestAnimationFrame(() => placeFish(pickIdx)));
    const refreshPick = () => {
      const u = realm.unlocks.find((x) => x.level === ojPick);
      const icon = u.kind === "fish" ? spriteURL(u.id, 1) : (u.file || "");
      $("oj-pick-card").innerHTML = `<img src="${esc(icon)}" alt="">
        <div><b>Lv ${u.level} — ${esc(u.name)}</b>
        <div class="sub">🎯 ${ojObjectiveText(ojLevelInfo(u.level))}</div><div class="sub">${u.level <= level ? "✓" : u.level === level + 1 ? t("journey.next_unlock", { lvl: u.level, name: esc(u.name) }) : "🔒 " + t("journey.unlocks_at", { lvl: u.level, realm: esc(realm.name) })}</div></div>`;
      const playBtn = $("oj-play");
      const playable = !ev.done && ojPick === ev.node;
      playBtn.textContent = ev.done ? t("journey.complete") : t("journey.play_node", { n: ojPick });
      playBtn.disabled = !playable;
      playBtn.style.opacity = playable ? "" : ".55";
      body.querySelectorAll("[data-node]").forEach((b) =>
        b.classList.toggle("pick", Number(b.dataset.node) === ojPick));
    };
    refreshPick();
    body.querySelectorAll("[data-node]").forEach((b) => b.onclick = () => {
      ojPick = Number(b.dataset.node);
      placeFish(ojPick - realm.from);
      refreshPick();
    });
    $("oj-back").onclick = () => { ojView = "map"; renderJourney(); };
    $("oj-rewards").onclick = () => { ojView = "rewards"; renderJourney(); };
    $("oj-play").onclick = () => {
      /* PAGE 4: the game, on its own page */
      body.innerHTML = pageBg + `<div class="oj-page">
        <button class="oj-back" id="oj-back">‹ ${esc(realm.name)}</button>
        <h3 class="oj-page-title">${t("journey.play_node", { n: ev.node })}</h3>
        <div id="oj-game"></div></div>` + winOv;
      $("oj-back").onclick = () => { oj = null; ojView = "island"; renderJourney(); };
      ojStart(ev);
    };
    const skipBtn = $("oj-skip");
    if (skipBtn) skipBtn.onclick = async () => {
      skipBtn.disabled = true;
      const r2 = await Api.journeySkip();
      if (r2.ok) ojShowUnlock(r2.unlock, r2.coins);
      else { AudioFX.error(); toast(r2.error || ""); skipBtn.disabled = false; }
    };
  }

  /* ================= BREEDING ================= */
  let breedMale = null, breedFemale = null, partners = null, partnersFor = null;
  async function renderBreeding() {
    const body = $("lab-body") || $("screen-body");
    // hybrids cannot breed: keep them out of the pick lists entirely
    // show all fish in any tank (not just the active aquarium)
    const tf = (state.fish || []).filter((f) => (!f.location || f.location === "tank") && !(f.lineage && f.lineage.hybrid));
    breedMale = breedMale && tf.find((f) => f.id === breedMale.id) ? breedMale : null;
    breedFemale = breedFemale && tf.find((f) => f.id === breedFemale.id) ? breedFemale : null;

    const pickRow = (list, sel, cls, title) => `
      <h3>${title}</h3><div class="fish-pick">
      ${list.map((f) => `
        <div class="pick ${sel && sel.id === f.id ? "sel" : ""}" data-pick="${cls}" data-id="${f.id}">
          ${fishImg(f.species_id, 0, f.gender)}
          <div><b>${esc(f.name || speciesName(f.species_id))}</b></div>
          <div class="sub">${f.gender === "male" ? "♂" : "♀"} ${esc(speciesName(f.species_id))}</div>
        </div>`).join("") || `<div class="empty">${t("breed.no_fish")}</div>`}
      </div>`;

    let html = `
      <div class="sub" style="margin-bottom:6px">${t("breed.intro", { gems: DATA.BREED_GEMS })}</div>
      ${pickRow(tf.filter((f) => f.gender === "male"), breedMale, "m", "♂ " + t("breed.choose_father"))}
      ${pickRow(partners || tf.filter((f) => f.gender === "female"), breedFemale, "f", "♀ " + t("breed.choose_mother"))}
      <div id="breed-msg" class="sub" style="margin:6px 0"></div>
      <button class="pill-btn pink" id="btn-do-breed" style="width:100%;padding:13px"
        ${breedMale && breedFemale ? "" : "disabled"}>${t("breed.breed_btn", { gems: DATA.BREED_GEMS })}</button>
      <h3>🥚 ${t("breed.egg_nursery")}</h3>
      <div id="egg-list">${eggListHtml()}</div>`;
    body.innerHTML = html;

    body.querySelectorAll("[data-pick]").forEach((el) => el.onclick = async () => {
      const id = +el.dataset.id;
      const f = tf.find((x) => x.id === id);
      if (el.dataset.pick === "m") {
        breedMale = f; partners = null;
        if (f) {
          const r = await Api.breedingPartners(f.id);
          if (r.ok) {
            partners = r.partners; partnersFor = f.id;
            // keep the chosen mother if she's still a valid partner for this male
            if (breedFemale && !partners.some((p) => p.id === breedFemale.id)) breedFemale = null;
          } else breedFemale = null;
        } else breedFemale = null;
      } else breedFemale = f;
      renderBreeding();
    });

    $("btn-do-breed").onclick = async () => {
      if (!breedMale || !breedFemale) return;
      const btn = $("btn-do-breed"); btn.disabled = true;
      const r = await Api.breed(breedMale.id, breedFemale.id);
      if (r.ok) {
        AudioFX.coin(); toast(r.queued ? t("app.breed_queued") : t("toast.egg_laid"));
        breedMale = breedFemale = null; partners = null;
      } else {
        AudioFX.error();
        $("breed-msg").textContent = r.error || t("toast.cant_breed");
        toast(r.error || t("toast.cant_breed"));
      }
      await App.refresh(); renderBreeding();
    };

    startEggTimer();
  }
  function eggListHtml() {
    const eggs = state.eggs || [];
    if (!eggs.length) return `<div class="empty">${t("breed.no_eggs")}</div>`;
    return eggs.map((e) => {
      const sp = e.species || null;
      const icon = (typeof eggIcon === "function") ? eggIcon(sp) : null;
      const name = esc(speciesName(sp) || speciesName(e.variant_a) || e.group);
      return `<div class="row-card egg-card">
        <div class="egg-ic">${icon ? `<img src="${icon}" alt="">` : `🥚`}</div>
        <div class="grow">
          <div class="lineage">${t("tag.gen", { n: e.generation || 1 })} · ${esc(speciesName(e.variant_a) || "")} × ${esc(speciesName(e.variant_b) || "")} ${e.hybrid ? '<span class="tag hybrid">' + t("tag.hybrid") + "</span>" : ""}</div>
        </div>
        <div class="egg-right"><div class="egg-name">${name}</div><div class="countdown" data-hatch="${e.hatch_at * 1000}">…</div></div>
      </div>`;
    }).join("");
  }
  function startEggTimer() {
    if (eggTimer) clearInterval(eggTimer);
    const tick = () => {
      let anyExpired = false;
      document.querySelectorAll("[data-hatch]").forEach((el) => {
        const left = +el.dataset.hatch - Date.now();
        el.textContent = "⏰ " + fmtCountdown(left);
        if (left <= 0) anyExpired = true;
      });
      if (anyExpired) {
        clearInterval(eggTimer); eggTimer = null;
        setTimeout(async () => { await App.refresh(); renderBreeding(); toast(t("toast.egg_hatched")); if (typeof CG !== "undefined") CG.happytime(); }, 2500);
      }
    };
    tick();
    eggTimer = setInterval(tick, 1000);
  }

  /* ================= COLLECTION ================= */
  function renderCollection() {
    const body = $("screen-body");
    const seen = {};
    for (const c of (state.collection || [])) seen[c.species_id] = c;
    let html = `<h3>📖 ${t("coll.species_log")}</h3><div class="grid2">`;
    for (const [id, sp] of Object.entries(DATA.SPECIES)) {
      const c = seen[id];
      html += `<div class="card" style="${c ? "" : "opacity:.45;filter:grayscale(.8)"}">
        ${c ? fishImg(id) : `<div style="font-size:40px">❓</div>`}
        <div class="nm">${c ? esc(sp.name) : "???"}</div>
        <div class="sub">${esc(sp.group)}${c ? t("coll.seen", { n: c.count }) : t("coll.not_seen")}</div>
      </div>`;
    }
    html += `</div><h3>🧬 ${t("coll.lineage")}</h3>`;
    const bred = (state.fish || []).filter((f) => f.lineage && (f.lineage.mother || f.lineage.father || f.lineage.hybrid));
    html += bred.length ? bred.map((f) => {
      const L = f.lineage;
      return `<div class="row-card"><span style="display:flex;align-items:center">${fishImg(f.species_id, 0, f.gender)}</span><div class="grow">
        <b>${esc(f.nickname || f.name || speciesName(f.species_id))}</b>
        ${L.hybrid ? ' <span class="tag hybrid">' + t("tag.hybrid") + "</span>" : ""}
        <div class="lineage">♂ ${esc(speciesName(L.father) || "?")} × ♀ ${esc(speciesName(L.mother) || "?")} · gen ${L.generation || 1}</div>
      </div></div>`;
    }).join("") : `<div class="empty">${t("coll.no_lineage")}</div>`;
    body.innerHTML = html;
  }

  /* ================= INVENTORY ================= */
  function renderInventory() {
    const body = $("screen-body");
    let html = `<div class="tabbar">
      <button class="pill-btn${invTab === "fishes" ? " active" : ""}" data-invtab="fishes">🐠 ${t("inv.fishes")}</button>
      <button class="pill-btn${invTab === "furniture" ? " active" : ""}" data-invtab="furniture">🪑 ${t("inv.furniture")}</button>
    </div>`;
    html += invTab === "fishes" ? invFishesHtml() : invFurnitureHtml();
    body.innerHTML = html;
    body.querySelectorAll("[data-invtab]").forEach((b) => b.onclick = () => { invTab = b.dataset.invtab; renderInventory(); });
    if (invTab === "fishes") bindInvFishes(body);
    else bindInvFurniture(body);
  }

  function invFishesHtml() {
    const all = state.fish || [];
    const inTank = all.filter((f) => (!f.location || f.location === "tank")).length;
    const inInv = all.filter((f) => f.location === "inventory").length;
    let html = `<div class="tabbar">
      <button class="pill-btn${invFilter === "all" ? " active" : ""}" data-invfilter="all">${t("inv.filter_all", { n: all.length })}</button>
      <button class="pill-btn${invFilter === "tank" ? " active" : ""}" data-invfilter="tank">🏠 ${t("inv.filter_tank", { n: inTank })}</button>
      <button class="pill-btn${invFilter === "inventory" ? " active" : ""}" data-invfilter="inventory">🎒 ${t("inv.filter_stored", { n: inInv })}</button>
    </div>`;
    let list = all;
    if (invFilter === "tank") list = all.filter((f) => !f.location || f.location === "tank");
    if (invFilter === "inventory") list = all.filter((f) => f.location === "inventory");
    if (!list.length) html += `<div class="empty">${invFilter === "inventory" ? t("inv.no_stored") : t("inv.no_fish")}</div>`;
    html += list.map((f) => {
      const locSub = f.location === "market"
        ? t("inv.on_market", { price: f.listing_price })
        : f.location === "inventory" ? t("inv.in_storage") : "🏠 " + t("inv.in_tank", { tank: tankName(f.tank) });
      return `
      <div class="row-card"><span data-fishmenu="${f.id}" style="cursor:pointer;display:flex;align-items:center">${fishImg(f.species_id, 0, f.gender)}</span><div class="grow">
        <b>${esc(f.nickname || f.name || speciesName(f.species_id))}</b>
        ${f.tradeable && f.location !== "market" ? ' <span class="tag">' + CUR_GEM + ' ' + t("inv.tradeable") + "</span>" : ""}
        <div class="sub">${f.gender === "male" ? "♂" : "♀"} · ${esc(f.stage || "adult")} · ${locSub}</div>
      </div>${f.location === "market" ? "" : `<button class="pill-btn" data-sell="${f.id}">${t("inv.sell")}</button>`}</div>`;
    }).join("");
    return html;
  }

  function bindInvFishes(body) {
    body.querySelectorAll("[data-invfilter]").forEach((b) => b.onclick = () => { invFilter = b.dataset.invfilter; renderInventory(); });
    body.querySelectorAll("[data-fishmenu]").forEach((el) => el.onclick = () => {
      const f = (state.fish || []).find((x) => x.id === +el.dataset.fishmenu);
      if (f) openFishMenu(f);
    });
    body.querySelectorAll("[data-sell]").forEach((b) => b.onclick = async () => {
      if (!confirm(t("inv.confirm_sell"))) return;
      const r = await Api.sellFish(+b.dataset.sell);
      if (r.ok) { AudioFX.coin(); toast(t("toast.sold", { coins: fmtCoins(r.coins) })); }
      else toast(r.error || t("toast.couldnt_sell"));
      await App.refresh(); renderInventory();
    });
  }

  function invFurnitureHtml() {
    const w = state.wallets;
    const owned = state.decor_owned || [];
    let html = `
      <h3>🍤 ${t("inv.food")} <span class="tag">${fmtCoins(w.food)}</span></h3>
      <div class="row-card"><div class="grow"><b>${t("inv.fish_food")}</b>
        <div class="sub">${t("inv.food_desc", { price: DATA.FOOD_PRICE })}</div></div>
        <button class="pill-btn" data-food="1">+1</button>
        <button class="pill-btn" data-food="5">+5</button>
        <button class="pill-btn" data-food="10">+10</button>
      </div>
      <h3>🪸 ${t("inv.deco_owned")}</h3>`;
    if (!owned.length) html += `<div class="empty">${t("inv.no_deco")}</div>`;
    for (const o of owned) {
      const it = (decorCatalog || []).find((d) => d.id === o.deco_id);
      const nm = it ? it.name : o.deco_id, file = it ? it.file : "";
      html += `<div class="row-card">
        ${file ? `<img src="${esc(file)}" style="width:56px;height:44px;object-fit:contain" alt="">` : ""}
        <div class="grow"><b>${esc(nm)}</b><div class="sub">×${o.qty}</div></div>
        <button class="pill-btn blue" data-placeinv="${esc(o.deco_id)}">${t("fishmenu.place_in_tank")}</button>
      </div>`;
    }
    return html;
  }

  function bindInvFurniture(body) {
    body.querySelectorAll("[data-food]").forEach((b) => b.onclick = async () => {
      const r = await Api.buyFood(+b.dataset.food);
      if (r.ok) { AudioFX.coin(); toast(t("toast.food_bought", { qty: b.dataset.food })); }
      else { AudioFX.error(); toast(r.error || t("toast.couldnt_buy_food")); }
      await App.refresh(); renderInventory();
    });
    body.querySelectorAll("[data-placeinv]").forEach((b) => b.onclick = () => {
      close(); App.beginPlace(b.dataset.placeinv);
    });
  }

  /* ================= QUESTS ================= */
  /* ================= QUESTS + GAMES ================= */
  // 7-day login reward track (on top of the quests screen)
  function loginTrackHtml() {
    const lg = state.login;
    if (!lg || !lg.rewards) return "";
    const nodes = lg.rewards.map((rw) => {
      const claimed = lg.claimed_days.includes(rw.day);
      const current = rw.day === lg.day && !lg.claimed_today;
      let icon;
      if (rw.gems) icon = `<span class="lg-gems">💎 ${rw.gems}</span>`;
      else if (rw.deco_file) icon = `<img class="lg-thumb" src="${esc(rw.deco_file)}" alt="">`;
      else icon = `<img class="lg-thumb" src="assets/new_critters/oldflower_betta_01.png" alt="">`;
      return `<div class="lg-node ${claimed ? "lg-done" : ""} ${current ? "lg-current" : ""}">
        <div class="lg-icon">${claimed ? "✅" : icon}</div>
        <div class="lg-day">${t("login.day", { n: rw.day })}</div>
      </div>`;
    }).join("");
    const fill = Math.round((lg.claimed_days.length / 7) * 100);
    return `<div class="qs-panel lg-track">
      <div class="lg-head"><b>🎁 ${t("login.title")}</b>
        ${lg.claimed_today ? `<span class="tag">${t("login.back_tomorrow")}</span>`
          : `<button class="qs-collect" id="lg-claim">${t("login.claim")}</button>`}
      </div>
      <div class="lg-nodes">${nodes}</div>
      <div class="lg-bar"><i style="width:${fill}%"></i></div>
    </div>`;
  }
  let questsTab = "daily";
  function renderQuestsScreen() {
    const body = $("screen-body");
    clearTimeout(MG.timer); MG.shellGen = (MG.shellGen || 0) + 1;
    const qs = state.quests || [];
    const claimable = (period) => qs.filter((q) => q.period === period && !q.claimed && q.progress >= q.target).length;
    const badge = (n) => n ? `<span class="qs-badge">${n}</span>` : "";
    body.innerHTML = `<div class="qs-tabs">
        <button class="qs-tab${questsTab === "daily" ? " active" : ""}" data-qtab="daily">☀️ ${t("quest.daily")}${badge(claimable("daily"))}</button>
        <button class="qs-tab${questsTab === "weekly" ? " active" : ""}" data-qtab="weekly">📅 ${t("quest.weekly")}${badge(claimable("weekly"))}</button>
        <button class="qs-tab${questsTab === "games" ? " active" : ""}" data-qtab="games">🎮 ${t("mg.title")}</button>
      </div><div class="oj-event-card"><h3>🐚 ${t("journey.title")}</h3>
        <div class="sub">${t("journey.event")} · Lv ${(state.wallets && state.wallets.level) || 1}</div>
        <button class="oj-play" id="oj-open">${t("journey.open")}</button></div>
      ${loginTrackHtml()}<div id="quests-body"></div>`;
    body.querySelectorAll("[data-qtab]").forEach((b) => b.onclick = () => { questsTab = b.dataset.qtab; renderQuestsScreen(); });
    const ojOpen = $("oj-open");
    if (ojOpen) ojOpen.onclick = () => open("journey");
    const lgBtn = $("lg-claim");
    if (lgBtn) lgBtn.onclick = async () => {
      lgBtn.disabled = true;
      const r = await Api.loginClaim();
      if (r.ok) { AudioFX.coin(); toast(t("toast.login_claimed")); await App.refresh(); renderQuestsScreen(); }
      else { AudioFX.error(); toast(r.error || t("toast.couldnt_claim")); lgBtn.disabled = false; }
    };
    const sub = $("quests-body");
    if (questsTab === "games") renderMinigame(sub); else renderQuests(sub, questsTab);
  }

  // quest id -> where the "Ir" button goes (tank = close the overlay)
  const QUEST_GO = { feed_3: "tank", wipe_5: "tank", minigame_1: "games", breed_1: "lab", buy_decor_1: "shop", own_8_fish: "inventory" };
  function renderQuests(root, period) {
    const body = root || $("screen-body");
    const qs = (state.quests || []).filter((q) => q.period === period);
    let html = `<div class="qs-panel"><div class="sub" style="margin-bottom:10px">${t("quest.reset_info")}</div>`;
    if (!qs.length) html += `<div class="empty">${period === "daily" ? t("quest.no_daily") : t("quest.no_weekly")}</div>`;
    for (const q of qs) {
      const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
      const done = q.progress >= q.target;
      const qtk = "quest." + q.id + ".title";
      const qtitle = t(qtk) === qtk ? q.title : t(qtk);
      const qdk = "quest." + q.id + ".desc";
      const qdesc = t(qdk) === qdk ? (q.desc || "") : t(qdk);
      html += `<div class="qs-row ${q.claimed ? "qs-claimed" : ""}"><div class="grow">
          <b>${esc(qtitle)}</b>
          <div class="sub">${esc(qdesc)}</div>
          <div class="qs-progress"><i style="width:${pct}%"></i></div>
          <div class="qs-rewards">${q.reward_coins ? `${CUR_GOLD} ×${q.reward_coins}` : ""}${q.reward_gems ? ` ${CUR_GEM} ×${q.reward_gems}` : ""}<span class="sub" style="margin-left:8px">${q.progress}/${q.target}</span></div>
        </div>
        ${q.claimed ? `<span class="tag">✓ ${t("quest.claimed")}</span>`
          : done ? `<button class="qs-collect" data-claim="${esc(q.id)}">${t("quest.claim")}</button>`
          : QUEST_GO[q.id] ? `<button class="qs-go" data-go="${QUEST_GO[q.id]}">${t("quest.go")}</button>`
          : `<span class="tag">${pct}%</span>`}
        </div>`;
    }
    html += `</div>`;
    body.innerHTML = html;
    body.querySelectorAll("[data-claim]").forEach((b) => b.onclick = async () => {
      const r = await Api.claimQuest(b.dataset.claim);
      if (r.ok) { AudioFX.coin(); toast(t("toast.quest_done", { coins: fmtCoins(r.coins || 0) }) + (r.gems ? t("toast.quest_done_gems", { gems: r.gems }) : "")); }
      else toast(r.error || t("toast.couldnt_claim"));
      await App.refresh(); renderQuests(body, period);
    });
    body.querySelectorAll("[data-go]").forEach((b) => b.onclick = () => {
      const dest = b.dataset.go;
      if (dest === "tank") close();
      else if (dest === "games") { questsTab = "games"; renderQuestsScreen(); }
      else if (dest === "lab") open("lab", "breeding");
      else if (dest === "shop") open("shop", "decor");
      else if (dest === "inventory") open("inventory");
    });
  }

  /* ================= SETTINGS ================= */
  function renderSettings() {
    const body = $("screen-body");
    const s = state.settings || { music: false, sfx: true, quality: "high" };
    body.innerHTML = `
      <div class="toggle-row"><div><b>🎵 ${t("settings.music")}</b><div class="sub">${t("settings.music_desc")}</div></div>
        <button class="switch ${s.music ? "on" : ""}" data-set="music"></button></div>
      <div class="toggle-row"><div><b>🔔 ${t("settings.sfx")}</b><div class="sub">${t("settings.sfx_desc")}</div></div>
        <button class="switch ${s.sfx ? "on" : ""}" data-set="sfx"></button></div>
      <div class="toggle-row" style="border:none"><div><b>✨ ${t("settings.quality")}</b><div class="sub">${t("settings.quality_desc")}</div></div></div>
      <select class="sel" id="set-quality">
        <option value="high" ${s.quality === "high" ? "selected" : ""}>${t("settings.q_high")}</option>
        <option value="medium" ${s.quality === "medium" ? "selected" : ""}>${t("settings.q_medium")}</option>
        <option value="low" ${s.quality === "low" ? "selected" : ""}>${t("settings.q_low")}</option>
      </select>
      <div class="toggle-row"><div><b>🌐 ${t("settings.language")}</b></div>
        <div style="display:flex;gap:6px">
          <button class="pill-btn${I18N.lang === "pt" ? " active" : ""}" data-setlang="pt">${t("lang.pt")}</button>
          <button class="pill-btn${I18N.lang === "en" ? " active" : ""}" data-setlang="en">${t("lang.en")}</button>
          <button class="pill-btn${I18N.lang === "es" ? " active" : ""}" data-setlang="es">${t("lang.es")}</button>
        </div></div>
      <h3>👤 ${t("settings.account")}</h3>
      ${state.user.is_guest ? `
      <div class="guest-banner">
        <div><b>🎮 ${t("settings.guest_title")}</b><div class="sub">${t("settings.guest_desc")}</div></div>
        <button class="pill-btn blue" id="btn-claim" style="width:100%;padding:12px;margin-top:8px">💾 ${t("settings.save_progress")}</button>
        <div id="claim-form" hidden style="margin-top:10px">
          <label class="auth-field"><span class="auth-ico">👤</span><input type="text" id="claim-name" placeholder="${t("auth.name")}" autocomplete="name"></label>
          <label class="auth-field"><span class="auth-ico">✉️</span><input type="email" id="claim-email" placeholder="${t("auth.email")}" autocomplete="email"></label>
          <label class="auth-field"><span class="auth-ico">🔒</span><input type="password" id="claim-pass" placeholder="${t("auth.newpass_min")}" autocomplete="new-password" minlength="6"></label>
          <button class="pill-btn blue" id="btn-save-claim" style="width:100%;padding:12px">${t("settings.create_account")}</button>
          <p class="auth-error" id="claim-error" hidden></p>
          <p class="auth-ok" id="claim-ok" hidden></p>
        </div>
      </div>` : ""}
      <div class="row-card"><div class="grow"><b>${esc(state.user.name)}</b><div class="sub">${esc(state.user.email)}</div></div></div>
      <button class="pill-btn" id="btn-change-pass" style="width:100%;padding:13px;margin-bottom:10px">🔑 ${t("settings.change_password")}</button>
      <div id="change-pass-form" hidden style="margin-bottom:10px">
        <label class="auth-field"><span class="auth-ico">🔒</span><input type="password" id="cp-current" placeholder="${t("settings.current_password")}" autocomplete="current-password"></label>
        <label class="auth-field"><span class="auth-ico">🔒</span><input type="password" id="cp-new" placeholder="${t("settings.new_password")}" autocomplete="new-password" minlength="6"></label>
        <label class="auth-field"><span class="auth-ico">🔒</span><input type="password" id="cp-new2" placeholder="${t("settings.repeat_password")}" autocomplete="new-password" minlength="6"></label>
        <button class="pill-btn blue" id="btn-save-pass" style="width:100%;padding:12px">${t("settings.save_password")}</button>
        <p class="auth-error" id="cp-error" hidden></p>
        <p class="auth-ok" id="cp-ok" hidden></p>
      </div>
      <button class="pill-btn" id="btn-tutorial" style="width:100%;padding:13px;background:linear-gradient(135deg,#7fb8e8,#4a7fc9);margin-bottom:10px">🎓 ${t("settings.replay_tutorial")}</button>
      ${typeof InstallPromo !== "undefined" && !InstallPromo.isStandalone() ? `<button class="pill-btn" id="btn-install-app" style="width:100%;padding:13px;background:linear-gradient(135deg,#5ccb52,#2f9e44);margin-bottom:10px">📲 ${t("settings.install_app")}</button>` : ""}
      <button class="pill-btn" id="btn-logout" style="width:100%;padding:13px;background:linear-gradient(135deg,#e08a9b,#c05a7a)">🚪 ${t("settings.logout")}</button>
      <div class="empty">${t("settings.footer")}</div>
    `;
    const save = async () => {
      const music = body.querySelector('[data-set="music"]').classList.contains("on");
      const sfx = body.querySelector('[data-set="sfx"]').classList.contains("on");
      const quality = $("set-quality").value;
      await Api.saveSettings(music, sfx, quality);
      App.applySettings({ music, sfx, quality });
      await App.refresh();
    };
    body.querySelectorAll("[data-set]").forEach((sw) => sw.onclick = async () => {
      sw.classList.toggle("on"); AudioFX.unlock(); await save();
    });
    body.querySelectorAll("[data-setlang]").forEach((b) => b.onclick = () => I18N.setLang(b.dataset.setlang));
    $("set-quality").onchange = save;
    // Change password
    $("btn-change-pass").onclick = () => {
      const f = $("change-pass-form");
      f.hidden = !f.hidden;
    };
    $("btn-save-pass").onclick = async () => {
      const err = $("cp-error"), ok = $("cp-ok");
      err.hidden = true; ok.hidden = true;
      const current = $("cp-current").value, np = $("cp-new").value, np2 = $("cp-new2").value;
      if (np.length < 6) { err.textContent = t("settings.pass_min"); err.hidden = false; return; }
      if (np !== np2) { err.textContent = t("settings.pass_mismatch"); err.hidden = false; return; }
      const r = await Api.changePassword(current, np);
      if (r.ok) {
        ok.textContent = t("settings.pass_changed"); ok.hidden = false;
        $("cp-current").value = ""; $("cp-new").value = ""; $("cp-new2").value = "";
        setTimeout(() => { $("change-pass-form").hidden = true; ok.hidden = true; }, 2000);
      } else {
        err.textContent = r.error || t("settings.pass_failed"); err.hidden = false;
      }
    };
    $("btn-logout").onclick = async () => {
      // Guests get a dialog: create account to save, stay, or leave (loses progress)
      if (state.user.is_guest) {
        const choice = await UI.guestLeaveDialog();
        if (choice === "stay") return;
        if (choice === "create") {
          // scroll to the claim form in settings
          const cf = $("claim-form");
          if (cf) { cf.hidden = false; cf.scrollIntoView({ behavior: "smooth", block: "center" }); }
          return;
        }
        localStorage.removeItem("aquanim_guest_token");
      }
      await Api.logout();
      if (typeof Offline !== "undefined") Offline.clearAll();
      location.reload();
    };
    // Guest -> real account
    if ($("btn-claim")) {
      $("btn-claim").onclick = () => { $("claim-form").hidden = !$("claim-form").hidden; };
      $("btn-save-claim").onclick = async () => {
        const err = $("claim-error"), ok = $("claim-ok");
        err.hidden = true; ok.hidden = true;
        const name = $("claim-name").value.trim(), email = $("claim-email").value.trim(), pass = $("claim-pass").value;
        if (!name) { err.textContent = t("auth.err.name"); err.hidden = false; return; }
        if (pass.length < 6) { err.textContent = t("settings.pass_min"); err.hidden = false; return; }
        const r = await Api.claim(name, email, pass);
        if (r.ok) {
          localStorage.removeItem("aquanim_guest_token");
          ok.textContent = t("settings.claim_done"); ok.hidden = false;
          setTimeout(() => App.refresh(), 1500);
        } else {
          err.textContent = r.error || t("settings.claim_failed"); err.hidden = false;
        }
      };
    }
    $("btn-tutorial").onclick = () => {
      if (typeof Tutorial !== "undefined") Tutorial.start();
    };
    const btnInstall = $("btn-install-app");
    if (btnInstall) btnInstall.onclick = () => {
      if (typeof InstallPromo !== "undefined") InstallPromo.show(true);
    };
  }

  /* ================= MINIGAME ================= */
  const MG = { round: 0, times: [], shownAt: 0, timer: null, active: false };
  /* ---------- daily shell game: find the pearl, win 10 diamonds ---------- */
  async function renderShellGame(area) {
    if (!area) return;
    const st = await Api.shellStatus();
    if (!st.ok) { area.innerHTML = `<div class="sub">${st.error || st.message || t("mg.couldnt_load")}</div>`; return; }
    if (!st.canPlay) {
      const ms = Math.max(0, (st.nextAt * 1000) - Date.now());
      const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
      area.innerHTML = `<div class="sub">${t("mg.next_in", { h, m })}</div>`;
      return;
    }
    area.innerHTML = `<button class="pill-btn blue" id="shell-start" style="width:100%;padding:12px">${t("mg.play_today")}</button>`;
    $("shell-start").onclick = () => {
      area.innerHTML = `
        <div class="sub" style="text-align:center">${t("mg.watch")}</div>
        <div id="shell-row"></div>
        <div class="shell-result" id="shell-msg"></div>`;
      const row = $("shell-row"), msg = $("shell-msg");
      row.innerHTML = [0, 1, 2].map((i) =>
        `<button class="shell shuffling" data-i="${i}" disabled><img src="assets/minigame/shell_closed.png" alt="🐚"></button>`).join("");
      const shells = [...row.querySelectorAll(".shell")];
      AudioFX.pop();
      // pure theater: the pearl's hiding spot is decided server-side on tap
      setTimeout(() => {
        shells.forEach((s) => { s.classList.remove("shuffling"); s.disabled = false; });
        msg.textContent = t("mg.tap_shell");
        AudioFX.pop();
      }, 1500);
      shells.forEach((s) => s.onclick = async () => {
        const pick = Number(s.dataset.i);
        shells.forEach((x) => { x.disabled = true; x.classList.remove("picked"); });
        s.classList.add("picked");
        msg.textContent = t("mg.opening");
        AudioFX.munch();
        const r = await Api.shellPlay(pick);
        if (!r.ok) {
          msg.textContent = r.error || r.message || t("mg.couldnt_play");
          if (r.nextAt) { const g = MG.shellGen; setTimeout(() => { if (MG.shellGen === g) renderShellGame(area); }, 1500); }
          return;
        }
        shells.forEach((x, i) => {
          x.classList.remove("picked");
          const img = x.querySelector("img");
          if (i === r.winning) {
            if (img) img.src = "assets/minigame/shell_open_pearl.png";
            x.classList.add("reveal");
          } else {
            if (img) img.src = "assets/minigame/shell_open_empty.png";
            x.classList.add("dim");
          }
        });
        if (r.win) {
          AudioFX.coin();
          msg.innerHTML = t("mg.found_pearl", { gems: r.gems });
          toast(t("toast.pearl_found", { gems: r.gems }));
        } else {
          AudioFX.error();
          msg.textContent = t("mg.no_pearl");
        }
        if (window.App && App.refresh) await App.refresh();
      });
    };
  }

  /* ================= WEEKLY EVENT: AUTUMN CRUSH ================= */
  function renderEvent(eventKey) {
    // Nao reconstruir no meio da partida: App.refresh() (poll de 30s + volta pra aba)
    // chama refreshCurrent(), que remontaria o jogo e mostraria a tela de
    // "Continuar" do nada. Se o jogo ja esta montado, mantem como esta.
    if (window.EventCrush && EventCrush.isMounted && EventCrush.isMounted(eventKey)) return;
    const body = $("screen-body");
    body.innerHTML = `<div id="ev-root"></div>`;
    if (window.EventCrush) EventCrush.mount(body.querySelector("#ev-root"), eventKey);
    else body.innerHTML = `<div class="empty">${t("event.couldnt_load")}</div>`;
  }

  /* ================= STARLIGHT FESTIVAL SHOP ================= */
  async function renderStarlightShop() {
    const body = $("screen-body");
    body.innerHTML = `<div class="empty">${t("common.loading")}</div>`;
    const s = await Api.starlightStatus();
    if (!s.ok) { body.innerHTML = `<div class="empty">${esc(s.error || "")}</div>`; return; }
    const price = s.fish_price || 500;
    const pct = Math.min(100, Math.round((s.fragments / price) * 100));
    const canBuy = s.can_play && s.fragments >= price;
    body.innerHTML = `
    <div style="border-radius:22px;overflow:hidden;background:linear-gradient(rgba(3,32,52,.72),rgba(3,32,52,.88)),url('assets/event/christmas_bg.jpg') center/cover;padding:18px 16px 20px;color:#fff;text-align:center;box-shadow:0 10px 30px rgba(0,40,70,.35)">
      <div style="font-size:26px;font-weight:900;text-shadow:0 2px 10px rgba(0,0,0,.6)">${t("xmas.shop_title")}</div>
      <div style="font-size:14px;opacity:.92;margin-top:4px">${t("xmas.shop_sub")}</div>
      <div style="display:inline-block;margin-top:12px;background:rgba(255,255,255,.16);border:1px solid rgba(255,220,130,.65);border-radius:999px;padding:7px 16px;font-weight:900;font-size:18px">${t("xmas.fragments", { n: s.fragments })}</div>
      <div style="background:rgba(255,255,255,.94);color:#34234d;border-radius:20px;padding:16px;margin-top:16px;box-shadow:0 8px 24px rgba(0,0,0,.28)">
        <img src="assets/new_critters/stardust_veilfish_02.png" alt="" style="width:min(72vw,300px);max-height:190px;object-fit:contain;filter:drop-shadow(0 8px 16px rgba(120,80,220,.35))">
        <div style="font-size:24px;font-weight:900;margin-top:4px">Stardust Veilfish</div>
        <div class="sub">gourami · legendary · ${t("shop.grows_at", { lvl: 8 })}</div>
        <div style="font-size:20px;font-weight:900;color:#8a5a00;margin-top:8px">${t("xmas.fish_price")}</div>
        <div style="height:14px;background:#e8e2f5;border-radius:999px;overflow:hidden;margin:12px 4px 6px">
          <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,#ffb62e,#ffe27a);border-radius:999px"></div>
        </div>
        <div style="font-size:13px;font-weight:700;color:#6a5a8a">⭐ ${s.fragments} / ${price}${canBuy ? "" : ` · ${t("xmas.need_more", { n: price - s.fragments })}`}</div>
        ${s.fish_owned ? `<div style="font-size:13px;margin-top:6px">🐠 ${t("xmas.owned", { n: s.fish_owned })}</div>` : ``}
        <button class="pill-btn pink" id="starlight-buy" ${canBuy ? "" : "disabled"} style="margin-top:14px;padding:13px 28px;font-size:17px;${canBuy ? "" : "opacity:.45"}">${t("xmas.buy_fish")}</button>
        <div id="starlight-msg" style="font-size:14px;font-weight:800;min-height:20px;margin-top:10px"></div>
      </div>
      <p style="font-size:14px;line-height:1.45;margin:16px 6px 0">${t("xmas.farm_hint")}</p>
      <p style="font-size:13px;opacity:.9;margin:8px 6px 0">${s.can_play ? t("xmas.starfall_left", { n: s.banked_stars }) : t("xmas.starfall_done")}</p>
      ${s.can_play ? `<button class="pill-btn gold" id="starlight-start" style="margin-top:14px;padding:12px 24px;font-size:16px">${t("xmas.start_starfall")}</button>` : ``}
    </div>`;
    const startBtn = body.querySelector("#starlight-start");
    if (startBtn) startBtn.onclick = () => document.dispatchEvent(new CustomEvent("aquanim:start-starfall"));
    const buyBtn = body.querySelector("#starlight-buy");
    if (buyBtn) buyBtn.onclick = async () => {
      buyBtn.disabled = true;
      const r = await Api.starlightBuyFish();
      const msg = body.querySelector("#starlight-msg");
      if (r.ok) {
        AudioFX.coin();
        toast(t("xmas.bought"));
        if (window.App && App.refresh) await App.refresh();
        renderStarlightShop();
      } else {
        AudioFX.error();
        if (msg) msg.textContent = t("xmas.buy_fail", { err: r.error || "" });
        buyBtn.disabled = false;
      }
    };
  }

  /* ================= MAZE EVENT: HELP THE BABY DARKLEAF SCAPE ================= */
  function renderMaze() {
    const body = $("screen-body");
    // Nao reconstruir no meio da partida: App.refresh() (poll de 30s) chama
    // refreshCurrent(), que remontaria o iframe e resetaria o jogo do nada.
    if (body.querySelector("iframe.maze-frame")) return;
    body.classList.add("maze-body");
    body.innerHTML = `<iframe class="maze-frame" src="event-maze/index.html" title="maze" allow="fullscreen"></iframe>`;
  }

  function renderMinigame(root) {
    const body = root || $("screen-body");
    MG.round = 0; MG.times = []; MG.active = false;
    body.innerHTML = `
      <div class="shell-box">
        <div class="shell-title">🐚 ${t("mg.shell_title")}</div>
        <div class="sub">${t("mg.shell_desc")}</div>
        <div id="shell-area" style="margin-top:8px"></div>
      </div>
      <div class="sub" style="margin:10px 0 8px;font-weight:800">🎮 ${t("mg.title")}</div>
      <div class="sub" style="margin-bottom:8px">${t("mg.tapfish_desc")}</div>
      <div class="mg-hud"><span>${t("mg.round")} <b id="mg-round">0</b>/8</span><span id="mg-last"></span></div>
      <div id="mg-stage"><img id="mg-fish" alt="🐟"></div>
      <div class="big-score" id="mg-result"></div>
      <button class="pill-btn pink" id="mg-start" style="width:100%;padding:13px">▶ ${t("mg.start")}</button>`;
    renderShellGame($("shell-area"));
    const stage = $("mg-stage"), fish = $("mg-fish");
    const species = ["sakura_goldfish", "azure_tang", "ember_clownfish", "fullmoon_betta", "red_shrimp"];

    function nextRound() {
      if (MG.round >= 8) return finish();
      MG.round++;
      $("mg-round").textContent = MG.round;
      fish.src = spriteURL(species[Math.floor(Math.random() * species.length)], 2);
      const r = stage.getBoundingClientRect();
      fish.style.left = (12 + Math.random() * 76) + "%";
      fish.style.top = (14 + Math.random() * 72) + "%";
      fish.style.display = "block";
      // random delay before it becomes tappable (reaction!)
      fish.style.opacity = ".35"; fish.style.pointerEvents = "none";
      clearTimeout(MG.timer);
      MG.timer = setTimeout(() => {
        fish.style.opacity = "1"; fish.style.pointerEvents = "auto";
        MG.shownAt = performance.now(); AudioFX.pop();
      }, 400 + Math.random() * 1200);
    }
    fish.onclick = () => {
      if (!MG.active || fish.style.pointerEvents !== "auto") return;
      const ms = performance.now() - MG.shownAt;
      MG.times.push(ms);
      $("mg-last").textContent = `${Math.round(ms)}ms ⚡`;
      AudioFX.munch();
      fish.style.display = "none";
      setTimeout(nextRound, 350);
    };
    async function finish() {
      MG.active = false;
      const avg = MG.times.reduce((a, b) => a + b, 0) / Math.max(1, MG.times.length);
      const score = Math.max(5, Math.min(100, Math.round(110 - avg / 12)));
      $("mg-result").innerHTML = t("mg.result", { avg: Math.round(avg), score });
      $("mg-start").textContent = "↻ " + t("mg.play_again");
      const r = await Api.minigameFinish(score);
      if (r.ok) {
        AudioFX.coin();
        $("mg-result").innerHTML += t("mg.coins_won", { coins: fmtCoins(r.coins) });
        toast(t("toast.mg_coins", { coins: fmtCoins(r.coins) }));
      } else toast(r.error || t("toast.score_not_saved"));
      await App.refresh();
    }
    $("mg-start").onclick = () => {
      MG.active = true; MG.round = 0; MG.times = [];
      $("mg-result").innerHTML = ""; $("mg-last").textContent = "";
      $("mg-start").style.display = "none";
      nextRound();
    };
  }

  /* ================= COMMUNITY (chat + user market tabs) ================= */
  let communityTab = "chat";
  function renderCommunity() {
    const body = $("screen-body");
    if (chatTimer) { clearInterval(chatTimer); chatTimer = null; }
    body.classList.toggle("chat-screen", communityTab === "chat");
    body.innerHTML = `<div class="tabbar comm-tabs">
        <button class="pill-btn${communityTab === "chat" ? " active" : ""}" data-ctab="chat">${ICON("chat")}<span>${t("chat.title")}</span></button>
        <button class="pill-btn${communityTab === "friends" ? " active" : ""}" data-ctab="friends">${ICON("community")}<span>${t("friends.title")}</span></button>
        <button class="pill-btn${communityTab === "market" ? " active" : ""}" data-ctab="market"><img src="assets/icons/icon_diamond.png" alt=""><span>${t("market.title")}</span></button>
      </div><div id="comm-body"></div>`;
    body.querySelectorAll("[data-ctab]").forEach((b) => b.onclick = () => { communityTab = b.dataset.ctab; renderCommunity(); });
    const sub = $("comm-body");
    if (communityTab === "chat") renderChat(sub);
    else if (communityTab === "friends") renderFriends(sub);
    else renderMarket(sub);
  }

  /* ================= FRIENDS ================= */
  async function renderFriends(root) {
    const body = root || $("screen-body");
    if (state.user && state.user.is_guest) {
      body.innerHTML = `<div class="empty">${t("friends.guest_only")}</div>`;
      return;
    }
    body.innerHTML = `<div class="empty">${t("friends.loading")}</div>`;
    const r = await Api.friends();
    if (!r.ok) { body.innerHTML = `<div class="empty">${t("friends.couldnt_load")}</div>`; return; }
    const incoming = r.incoming || [], friends = r.friends || [];
    let html = `
      <div class="friend-search">
        <input id="fq" maxlength="24" placeholder="${t("friends.search_ph")}" autocomplete="off">
        <button class="pill-btn" id="fq-go">${t("friends.search")}</button>
      </div>
      <div id="fq-results"></div>`;
    if (incoming.length) {
      html += `<div class="sec-title">${t("friends.requests")} (${incoming.length})</div>` +
        incoming.map((u) => `<div class="row-card"><button class="prof-link grow" data-prof="${u.id}">${esc(u.name)}</button>
          <button class="pill-btn" data-acc="${u.id}">${t("friends.accept")}</button>
          <button class="pill-btn" data-dec="${u.id}">${t("friends.decline")}</button></div>`).join("");
    }
    html += `<div class="sec-title">${t("friends.title")} (${friends.length})</div>`;
    html += friends.length
      ? friends.map((u) => `<div class="row-card"><button class="prof-link grow" data-prof="${u.id}">${esc(u.name)}</button>
          <button class="pill-btn" data-rm="${u.id}">${t("friends.remove")}</button></div>`).join("")
      : `<div class="empty">${t("friends.empty")}</div>`;
    body.innerHTML = html;

    const doSearch = async () => {
      const q = $("fq").value.trim();
      const box = $("fq-results");
      if (q.length < 2) { box.innerHTML = ""; return; }
      const s = await Api.friendsSearch(q);
      if (!s.ok || !s.users.length) {
        box.innerHTML = `<div class="empty">${t("friends.no_results")}</div>`; return;
      }
      box.innerHTML = s.users.map((u) => {
        const st = u.my_status || u.their_status;
        let right;
        if (st === "accepted") right = `<span class="muted">${t("friends.is_friend")}</span>`;
        else if (u.my_status === "pending") right = `<button class="pill-btn" data-cancel="${u.id}">${t("friends.cancel")}</button>`;
        else if (u.their_status === "pending") right = `<span class="muted">${t("friends.requested_you")}</span>`;
        else right = `<button class="pill-btn" data-add="${u.id}">${t("friends.add")}</button>`;
        return `<div class="row-card"><button class="prof-link grow" data-prof="${u.id}">${esc(u.name)}</button>${right}</div>`;
      }).join("");
      box.querySelectorAll("[data-add]").forEach((b) => b.onclick = async () => {
        b.disabled = true;
        const rr = await Api.friendRequest(+b.dataset.add);
        if (rr.ok) { toast(t("friends.req_sent")); doSearch(); }
        else { b.disabled = false; toast(rr.error || t("friends.error")); }
      });
      box.querySelectorAll("[data-cancel]").forEach((b) => b.onclick = async () => {
        await Api.friendRemove(+b.dataset.cancel); doSearch();
      });
      box.querySelectorAll("[data-prof]").forEach((b) => b.onclick = () => open("profile", +b.dataset.prof));
    };
    $("fq-go").onclick = doSearch;
    $("fq").onkeydown = (e) => { if (e.key === "Enter") doSearch(); };
    body.querySelectorAll("[data-prof]").forEach((b) => b.onclick = () => open("profile", +b.dataset.prof));
    body.querySelectorAll("[data-acc]").forEach((b) => b.onclick = async () => {
      b.disabled = true;
      const rr = await Api.friendRespond(+b.dataset.acc, true);
      if (rr.ok) { toast(t("friends.now_friends")); renderFriends(body); }
      else { b.disabled = false; toast(rr.error || t("friends.error")); }
    });
    body.querySelectorAll("[data-dec]").forEach((b) => b.onclick = async () => {
      await Api.friendRespond(+b.dataset.dec, false); renderFriends(body);
    });
    body.querySelectorAll("[data-rm]").forEach((b) => b.onclick = async () => {
      b.disabled = true;
      await Api.friendRemove(+b.dataset.rm);
      toast(t("friends.removed")); renderFriends(body);
    });
  }

  /* ================= PROFILE ================= */
  let profileUserId = null; // null = my own profile
  let visitId = null, visitName = "";
  function memberSince(ts) {
    try {
      return new Date(ts * 1000).toLocaleDateString(undefined, { year: "numeric", month: "short" });
    } catch (e) { return ""; }
  }
  function timeAgo(ts) {
    const s = Math.max(1, Math.floor(Date.now() / 1000) - (ts || 0));
    if (s < 60) return t("time.now");
    const m = Math.floor(s / 60);
    if (m < 60) return t("time.min", { n: m });
    const h = Math.floor(m / 60);
    if (h < 24) return t("time.hour", { n: h });
    const d = Math.floor(h / 24);
    if (d < 30) return t("time.day", { n: d });
    return memberSince(ts);
  }
  function downscaleImage(file, maxSize) {
    // profile photos: shrink to <=maxSize px, JPEG — keeps uploads tiny
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const sc = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * sc));
        const h = Math.max(1, Math.round(img.height * sc));
        const cv = document.createElement("canvas");
        cv.width = w; cv.height = h;
        cv.getContext("2d").drawImage(img, 0, 0, w, h);
        resolve(cv.toDataURL("image/jpeg", .82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }
  function avatarHtml(p, cls) {
    if (p.avatar_url) return `<img class="${cls || "prof-avatar"}" src="${esc(p.avatar_url)}" alt="">`;
    if (p.avatar && typeof AvatarSystem !== "undefined") return AvatarSystem.portraitHTML(p.avatar, cls || "prof-avatar");
    return `<div class="${cls || "prof-avatar"}">${esc((p.name || "?").trim().charAt(0).toUpperCase())}</div>`;
  }
  /* Chibi avatar editor modal (shared AvatarSystem editor; same modal as
     the house). Changes preview live; Done saves via POST /api/me/avatar
     and the profile re-renders with the new portrait. */
  let avatarEditor = null;
  function ensureAvatarModal() {
    if (document.getElementById("avatar-modal")) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = `
    <div class="avatar-modal" id="avatar-modal" hidden role="dialog" aria-modal="true" aria-labelledby="av-title">
      <div class="avatar-card">
        <div class="avatar-head">
          <strong id="av-title">${esc(t("avatar.title"))}</strong>
          <button class="pill-btn" id="avatar-random" type="button">🎲 ${esc(t("avatar.random"))}</button>
          <button class="pill-btn" id="avatar-close" type="button" aria-label="×">×</button>
        </div>
        <div class="avatar-stage" id="avatar-stage"></div>
        <div class="av-tabs" role="tablist" aria-label="Avatar">
          ${AvatarSystem.TABS.map((tb) => `<button class="av-tab" data-avtab="${tb.id}" role="tab" aria-selected="false" type="button"></button>`).join("")}
        </div>
        <div id="avatar-panels"></div>
        <div class="avatar-actions"><button class="pill-btn" id="avatar-done" type="button">${esc(t("avatar.done"))}</button></div>
      </div>
    </div>`;
    document.body.appendChild(wrap.firstElementChild);
    const modal = document.getElementById("avatar-modal");
    avatarEditor = AvatarSystem.createEditor({
      stageEl: document.getElementById("avatar-stage"),
      panelsEl: document.getElementById("avatar-panels"),
      tabEls: Array.from(modal.querySelectorAll(".av-tab")),
      lang: () => (window.I18N ? I18N.lang : "en"),
      cfg: AvatarSystem.DEFAULT,
      onChange: () => {}
    });
    document.getElementById("avatar-random").onclick = () => avatarEditor.randomize();
    document.getElementById("avatar-close").onclick = () => { modal.hidden = true; };
    modal.addEventListener("click", (ev) => { if (ev.target === modal) modal.hidden = true; });
    document.getElementById("avatar-done").onclick = async () => {
      const rr = await Api.setAvatar(avatarEditor.getConfig());
      modal.hidden = true;
      if (rr.ok) { toast(t("profile.avatar_saved")); await App.refresh(); renderProfile(); }
      else toast(rr.error || t("profile.error"));
    };
  }
  function openAvatarModal(cfg) {
    ensureAvatarModal();
    document.getElementById("av-title").textContent = t("avatar.title");
    document.getElementById("avatar-random").textContent = "🎲 " + t("avatar.random");
    document.getElementById("avatar-done").textContent = t("avatar.done");
    avatarEditor.setConfig(cfg || AvatarSystem.DEFAULT);
    document.getElementById("avatar-modal").hidden = false;
  }
  async function renderProfile() {
    const body = $("screen-body");
    body.innerHTML = `<div class="empty">${t("profile.loading")}</div>`;
    const r = profileUserId ? await Api.profileOf(profileUserId) : await Api.profile();
    if (!r.ok || !r.profile) {
      body.innerHTML = `<div class="empty">${t("profile.couldnt_load")}</div>`; return;
    }
    const p = r.profile;
    const stats = [
      { ic: "🐠", v: p.fish, l: t("profile.fish") },
      { ic: "👥", v: p.friends, l: t("profile.friends") },
      { ic: "❤️", v: p.hearts || 0, l: t("profile.hearts") },
    ];
    if (p.mine) {
      stats.push({ ic: "🪑", v: p.tanks, l: t("profile.tanks") });
      stats.push({ ic: "🪙", v: fmtCoins(p.coins), l: t("profile.coins") });
      stats.push({ ic: "💎", v: fmtCoins(p.gems), l: t("profile.gems") });
      stats.push({ ic: "✨", v: fmtCoins(p.xp), l: t("profile.xp") });
    }
    const coll = (p.collection || []).slice(0, 24);
    let html = `
      <div class="prof-head">
        <div class="prof-avwrap">${avatarHtml(p)}
          ${p.mine ? `<button class="prof-cam" id="prof-photo" title="${t("profile.photo")}">📷</button>
          <input type="file" id="prof-file" accept="image/png,image/jpeg,image/webp" hidden>` : ``}
        </div>
        <div class="prof-id">
          <div class="prof-name">${esc(p.name)}</div>
          <div class="prof-sub"><span class="lvl-chip">${t("profile.level")} ${p.level}</span>
            <span class="muted"> · ${t("profile.since")} ${memberSince(p.created_at)}</span></div>
        </div>
      </div>
      ${p.bio ? `<div class="prof-bio">${esc(p.bio)}</div>` : ``}
      ${p.mine ? `<div class="prof-edit">
          <input id="prof-bio" maxlength="160" value="${esc(p.bio || "")}" placeholder="${t("profile.bio_ph")}" autocomplete="off">
          <button class="pill-btn" id="prof-biosave">${t("profile.save")}</button>
        </div>
        <div class="sec-title" hidden>🧍 ${t("profile.avatar")}</div>
        <div class="prof-avatar-edit" hidden>
          ${p.avatar_url ? `` : avatarHtml(p, "prof-avatar prof-avatar-mini")}
          <button class="pill-btn" id="prof-avatar-edit" type="button">🧍 ${t("profile.customize")}</button>
        </div>` : ``}
      <div class="prof-grid">` +
      stats.map((s) => `<div class="card prof-stat"><div class="pv-ic">${s.ic}</div><div class="pv">${s.v}</div><div class="sub">${s.l}</div></div>`).join("") +
      `</div>
      <div class="sec-title">🐟 ${t("profile.collection")} (${(p.collection || []).length})</div>
      <div class="prof-coll">` +
      (coll.length ? coll.map((c) => `<div class="prof-fish">${fishImg(c.species_id)}<span>${c.count > 1 ? "×" + c.count : ""}</span></div>`).join("")
        : `<div class="empty">${t("profile.no_collection")}</div>`) +
      `</div>`;
    if (p.mine) {
      html += `<div class="prof-edit">
          <input id="prof-name" maxlength="24" value="${esc(p.name)}" autocomplete="off">
          <button class="pill-btn" id="prof-save">${t("profile.save_name")}</button>
        </div>
        <div class="prof-actions">
          <button class="pill-btn" id="prof-my-meadow" hidden>🌾 ${t("profile.my_meadow")}</button>
        </div>
        <div class="sec-title">💬 ${t("guestbook.title")}</div>
        <div id="prof-guestbook"><div class="empty">${t("common.loading")}</div></div>`;
    } else {
      html += `<div class="prof-actions">
          <button class="pill-btn" id="prof-visit">🐠 ${t("profile.visit")}</button>
          <button class="pill-btn" id="prof-visit-house" hidden>🏠 ${t("profile.visit_house")}</button>
          <button class="pill-btn" id="prof-visit-meadow" hidden>🌾 ${t("profile.visit_meadow")}</button>`;
      if (p.relation === "accepted") html += `<button class="pill-btn" id="prof-rm">${t("friends.remove")}</button>`;
      html += `</div>`;
    }
    body.innerHTML = html;
    // Meadow entry (gated server-side too): own profile gets "My meadow",
    // another allowed profile gets "Visit meadow". Anyone else never sees
    // either button — the server enforces the same rule on every endpoint.
    Api.meadowAccess().then((ac) => {
      if (!ac.ok || !ac.allowed) return;
      const myBtn = $("prof-my-meadow");
      if (myBtn && p.mine) { myBtn.hidden = false; myBtn.onclick = () => { location.href = "/meadow/"; }; }
      const vBtn = $("prof-visit-meadow");
      if (vBtn && !p.mine && (p.id === 2 || p.id === 6) && p.id !== ac.user_id) {
        vBtn.hidden = false;
        vBtn.onclick = () => { location.href = `/meadow/?visit=${p.id}`; };
      }
    }).catch(() => {});
    if (p.mine) {
      Api.guestbook().then((gr) => {
        const gb = $("prof-guestbook");
        if (!gb) return;
        if (!gr.ok) { gb.innerHTML = `<div class="empty">${esc(gr.error || "")}</div>`; return; }
        const notes = gr.notes || [];
        gb.innerHTML = notes.length
          ? notes.map((n) => `<div class="row-card">${avatarHtml(n, "gb-avatar")}<div class="grow"><b>${esc(n.name)}</b> <span class="sub">· ${timeAgo(n.created_at)}</span><div>${esc(n.message)}</div></div></div>`).join("")
          : `<div class="empty">${t("guestbook.empty")}</div>`;
      });
      $("prof-save").onclick = async () => {
        const nm = $("prof-name").value.trim();
        const rr = await Api.profileRename(nm);
        if (rr.ok) { toast(t("profile.name_saved")); await App.refresh(); renderProfile(); }
        else toast(rr.error || t("profile.error"));
      };
      $("prof-biosave").onclick = async () => {
        const b = $("prof-bio").value.trim();
        const rr = await Api.profileBio(b);
        if (rr.ok) { toast(t("profile.bio_saved")); renderProfile(); }
        else toast(rr.error || t("profile.error"));
      };
      $("prof-avatar-edit").onclick = () => openAvatarModal(p.avatar);
      $("prof-photo").onclick = () => $("prof-file").click();
      $("prof-file").onchange = async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const dataUrl = await downscaleImage(f, 256);
        if (!dataUrl) { toast(t("profile.error")); return; }
        toast(t("profile.uploading"));
        const rr = await Api.profileAvatar(dataUrl);
        if (rr.ok) { toast(t("profile.photo_saved")); await App.refresh(); renderProfile(); }
        else toast(rr.error || t("profile.error"));
      };
    } else {
      $("prof-visit").onclick = () => { visitId = p.id; visitName = p.name; open("visit"); };
      $("prof-visit-house").onclick = () => { location.href = `/house/?visit=${p.id}`; };
      const b = $("prof-rm");
      if (b) b.onclick = async () => {
        b.disabled = true;
        await Api.friendRemove(p.id);
        toast(t("friends.removed"));
        open("community", "friends");
      };
    }
  }

  /* ================= VISIT A FRIEND'S AQUARIUM (read-only) ================= */
  let visitView = null;
  function killVisitView() {
    if (visitView) { try { visitView.destroy(); } catch (e) { /* ignore */ } visitView = null; }
  }
  async function renderVisit() {
    killVisitView();
    const body = $("screen-body");
    body.innerHTML = `<div class="visit-bar">
        <button class="pill-btn" id="visit-back">← ${esc(visitName)}</button>
      </div><div class="empty">${t("profile.visit_loading")}</div>`;
    $("visit-back").onclick = () => open("profile", visitId);
    const r = await Api.visitTank(visitId);
    if (!r.ok || !r.visit) {
      body.querySelector(".empty").textContent = t("profile.couldnt_load"); return;
    }
    body.innerHTML = `<div class="visit-bar">
        <button class="pill-btn" id="visit-back">← ${esc(visitName)}</button>
        <span class="muted">${t("profile.visit_hint")}</span>
        <span style="flex:1"></span>
        <button class="pill-btn" id="visit-heart" title="${t("guestbook.heart")}" style="${r.visit.liked ? "border-color:#e0508a" : ""}">${r.visit.liked ? "❤️" : "🤍"} <span id="visit-hearts">${r.visit.hearts || 0}</span></button>
        <button class="pill-btn" id="visit-note" title="${t("guestbook.note")}">✏️</button>
      </div>
      <div class="visit-bar" id="visit-note-row" hidden>
        <input id="visit-note-input" maxlength="80" placeholder="${t("guestbook.note_ph")}" autocomplete="off"
          style="flex:1;padding:9px 12px;border-radius:12px;border:2px solid var(--pink-d);font-size:14px">
        <button class="pill-btn pink" id="visit-note-send">${t("guestbook.send")}</button>
      </div>
      <canvas id="visit-canvas" class="visit-canvas"></canvas>`;
    $("visit-back").onclick = () => open("profile", visitId);
    $("visit-heart").onclick = async () => {
      const b = $("visit-heart");
      b.disabled = true;
      const hr = await Api.heartTank(visitId);
      b.disabled = false;
      if (hr.ok) {
        AudioFX.coin();
        b.innerHTML = `${hr.liked ? "❤️" : "🤍"} <span id="visit-hearts">${hr.hearts}</span>`;
        b.style.borderColor = hr.liked ? "#e0508a" : "";
        toast(hr.liked ? t("toast.hearted") : t("toast.unhearted"));
      } else { AudioFX.error(); toast(hr.error || t("toast.couldnt_heart")); }
    };
    $("visit-note").onclick = () => {
      const row = $("visit-note-row");
      row.hidden = !row.hidden;
      if (!row.hidden) $("visit-note-input").focus();
    };
    $("visit-note-send").onclick = async () => {
      const inp = $("visit-note-input");
      const msg = inp.value.trim();
      if (!msg) return;
      const b = $("visit-note-send");
      b.disabled = true;
      const nr = await Api.guestNote(visitId, msg);
      b.disabled = false;
      if (nr.ok) {
        AudioFX.coin(); toast(t("toast.note_sent"));
        inp.value = ""; $("visit-note-row").hidden = true;
      } else {
        AudioFX.error();
        toast(nr.error === "too many notes" ? t("toast.too_many_notes") : (nr.error || t("toast.couldnt_note")));
      }
    };
    visitView = new TankView($("visit-canvas"));
    visitView.setReadOnly(true);
    const dc = await Api.decorCatalog();
    if (dc.ok && dc.items) visitView.setDecoCatalog(dc.items);
    visitView.syncState({
      tanks: { active: r.visit.tier, activeNum: r.visit.tank_num },
      fish: r.visit.fish || [],
      placements: r.visit.placements || [],
      dirt: { spots: [], green: false },
      bgfx: { equipped: r.visit.bgfx ? { [r.visit.tier]: r.visit.bgfx } : {} },
    });
  }

  async function renderMarket(root) {
    const body = root || $("screen-body");
    body.innerHTML = `<div class="empty">${t("market.loading")}</div>`;
    const r = await Api.marketListings();
    if (!r.ok) { body.innerHTML = `<div class="empty">${t("market.couldnt_load")}</div>`; return; }
    const me = state.user && state.user.id;
    let tab = "explore", filter = "all";
    // listing kind drives the tile color + badge
    const kindOf = (l) => {
      const f = l.fish, lin = f.lineage || {};
      if (lin.hybrid) return "hybrid";
      if (f.origin === "event") return "event";
      if (f.origin === "bred") return "bred";
      return "normal";
    };
    const badge = (k) => ({ hybrid: "✨", event: "🏆", bred: "🧬", normal: "" })[k];
    function gridHtml() {
      const list = r.listings
        .filter((l) => tab === "mine" ? l.seller_id === me : true)
        .filter((l) => filter === "all" || kindOf(l) === filter);
      if (!list.length) return `<div class="empty">${t("market.empty")}</div>`;
      return `<div class="mk-grid">` + list.map((l) => {
        const f = l.fish, k = kindOf(l), own = l.seller_id === me;
        return `<div class="mk-card${own ? " mk-own" : ""}">
          <div class="mk-tile mk-${k}">${fishImg(f.species_id, 0, f.gender)}${badge(k) ? `<span class="mk-badge">${badge(k)}</span>` : ""}</div>
          <div class="mk-foot">
            <div class="mk-name">${esc(f.nickname || f.name)} <span style="opacity:.7">${f.gender === "male" ? "♂" : "♀"}</span></div>
            <div class="mk-seller">${esc(l.seller_name || t("market.player"))}</div>
            <div class="mk-price-row"><span class="mk-price">💎 ${l.price_diamonds}</span>
              ${own
                ? `<button class="mk-cancel" data-mkcancel="${l.listing_id}">${t("market.cancel")}</button>`
                : `<button class="mk-buy" data-mkbuy="${l.listing_id}">${t("shop.buy")}</button>`}
            </div>
          </div></div>`;
      }).join("") + `</div>`;
    }
    function paint() {
      body.innerHTML = `<div class="mk-dark">
        <div class="mk-tabs">
          <button class="mk-tab${tab === "explore" ? " active" : ""}" data-tab="explore">${t("market.explore")}</button>
          <button class="mk-tab${tab === "mine" ? " active" : ""}" data-tab="mine">${t("market.my_listings")}</button>
          <span style="flex:1"></span>
          <button class="pill-btn gold" id="mk-add">${t("market.add_fish")}</button>
        </div>
        <div class="mk-filters">
          <button class="mk-tab mk-filter${filter === "all" ? " active" : ""}" data-filter="all">${t("market.filter_all")}</button>
          <button class="mk-tab mk-filter${filter === "hybrid" ? " active" : ""}" data-filter="hybrid">✨ ${t("tag.hybrid")}</button>
          <button class="mk-tab mk-filter${filter === "event" ? " active" : ""}" data-filter="event">🏆 ${t("tag.event")}</button>
          <button class="mk-tab mk-filter${filter === "bred" ? " active" : ""}" data-filter="bred">🧬 ${t("tag.bred")}</button>
        </div>
        <div class="sub" style="margin-bottom:10px">${t("market.intro")}</div>
        ${gridHtml()}
      </div>`;
      $("mk-add").onclick = () => renderMarketAdd(body);
      body.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => { tab = b.dataset.tab; paint(); });
      body.querySelectorAll("[data-filter]").forEach((b) => b.onclick = () => { filter = b.dataset.filter; paint(); });
      body.querySelectorAll("[data-mkbuy]").forEach((b) => b.onclick = async () => {
        const id = Number(b.dataset.mkbuy);
        if (!confirm(htmlToText(t("market.confirm_buy")))) return;
        b.disabled = true;
        const r2 = await Api.marketBuy(id);
        if (r2.ok) { AudioFX.coin(); toast(t("toast.fish_bought")); await App.refresh(); renderMarket(body); }
        else { AudioFX.error(); toast(r2.error || t("toast.buy_failed")); b.disabled = false; }
      });
      body.querySelectorAll("[data-mkcancel]").forEach((b) => b.onclick = async () => {
        const r2 = await Api.marketCancel(Number(b.dataset.mkcancel));
        if (r2.ok) { toast(t("toast.listing_cancelled")); await App.refresh(); renderMarket(body); }
        else toast(r2.error || t("toast.cancel_failed"));
      });
    }
    paint();
  }

  /* ---------- market: add fish (event + hybrid only) ---------- */
  function renderMarketAdd(root) {
    const body = root || $("screen-body");
    const cands = (state.fish || []).filter((f) =>
      f.tradeable && f.location !== "market" &&
      (f.origin === "event" || (f.lineage && f.lineage.hybrid)));
    let html = `<button class="pill-btn" id="mk-back">← ${t("market.back")}</button>
      <div class="fm-note" style="margin:8px 0">${t("market.only_tradable")}</div>`;
    if (!cands.length) {
      html += `<div class="empty">${t("market.no_tradable")}</div>`;
    }
    for (const f of cands) {
      const tags = [];
      if (f.origin === "event") tags.push("🏆 " + t("tag.event"));
      if (f.lineage && f.lineage.hybrid) tags.push("✨ " + t("tag.hybrid"));
      html += `<div class="row-card">${fishImg(f.species_id, 0, f.gender)}<div class="grow">
        <b>${esc(f.nickname || f.name)}</b>
        <span class="tag">${f.gender === "male" ? "♂" : "♀"}</span>${tags.map((t) => ` <span class="tag">${t}</span>`).join("")}
        <div class="sub">${esc(speciesName(f.species_id))}</div></div>
        <div style="display:flex;gap:6px;align-items:center;flex-shrink:0">
          <input id="mkp-${f.id}" type="number" min="1" max="999999" placeholder="💎"
            style="width:90px;padding:10px;border-radius:12px;border:2px solid var(--pink-d)" />
          <button class="pill-btn gold" data-mkadd="${f.id}">${t("market.list")}</button>
        </div></div>`;
    }
    body.innerHTML = html;
    $("mk-back").onclick = () => renderMarket(body);
    body.querySelectorAll("[data-mkadd]").forEach((b) => b.onclick = async () => {
      const id = Number(b.dataset.mkadd);
      const price = Math.floor(Number($(`mkp-${id}`).value));
      if (!price || price < 1 || price > 999999) { toast(t("toast.enter_price")); return; }
      if (!confirm(htmlToText(t("fishmenu.confirm_list", { price })))) return;
      b.disabled = true;
      const r = await Api.marketList(id, price);
      if (r.ok) { AudioFX.coin(); toast(t("toast.listed")); await App.refresh(); renderMarketAdd(body); }
      else { AudioFX.error(); toast(r.error || t("toast.couldnt_list")); b.disabled = false; }
    });
  }

  // ---------- public chat ----------
  let chatTimer = null, chatLastId = 0, chatBusy = false;
  function chatMsgHtml(m) {
    const mine = state.user && m.user_id === state.user.id;
    const time = new Date(m.created_at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return `<div class="chat-msg${mine ? " mine" : ""}"><div class="chat-bubble">` +
      `<div class="chat-name">${esc(m.name)}</div>` +
      `<div class="chat-text">${esc(m.text)}</div>` +
      `<div class="chat-time">${time}</div></div></div>`;
  }
  async function renderChat(root) {
    const body = root || $("screen-body");
    if (body === $("screen-body")) body.classList.add("chat-screen");
    body.innerHTML = `<div id="chat-list" class="chat-list"><div class="empty">${t("chat.loading")}</div></div>
      <div class="chat-input-row">
        <input id="chat-input" maxlength="200" placeholder="${esc(t("chat.placeholder"))}" autocomplete="off" />
        <button class="pill-btn pink" id="chat-send">➤</button>
      </div>`;
    const list = $("chat-list"), input = $("chat-input");
    chatLastId = 0;
    const scrollDown = () => { list.scrollTop = list.scrollHeight; };
    const load = async (after) => {
      if (chatBusy || $("screen-overlay").hidden) return;
      chatBusy = true;
      try {
        const r = await Api.chatMessages(after);
        if (r.ok && r.messages) {
          if (!after) list.innerHTML = "";
          let added = false;
          for (const m of r.messages) {
            if (m.id <= chatLastId) continue;
            chatLastId = Math.max(chatLastId, m.id);
            list.insertAdjacentHTML("beforeend", chatMsgHtml(m));
            added = true;
          }
          if (!after && !added) list.innerHTML = `<div class="empty">${t("chat.empty")}</div>`;
          if (added) scrollDown();
        }
      } catch (e) { /* keep polling */ }
      chatBusy = false;
    };
    const send = async () => {
      const text = input.value.trim();
      if (!text) return;
      input.value = "";
      const r = await Api.chatSend(text);
      if (r.ok) load(chatLastId);
      else {
        toast(r.error === "slow down" ? t("chat.slow_down") : (r.error || t("toast.error")));
        input.value = text;
      }
    };
    $("chat-send").onclick = send;
    input.onkeydown = (e) => { if (e.key === "Enter") send(); };
    await load(0);
    if (chatTimer) clearInterval(chatTimer);
    chatTimer = setInterval(() => load(chatLastId), 10000);
  }

  const RENDER = {
    aquariums: renderAquariums, shop: renderShopScreen, lab: renderLab,
    collection: renderCollection, inventory: renderInventory, quests: renderQuestsScreen,
    settings: renderSettings, minigame: renderMinigame, event: () => renderEvent("autumn"),
    christmas: renderStarlightShop,
    maze: renderMaze,
    market: renderMarket, chat: renderChat, community: renderCommunity,
    gemshop: renderGemShop,
    coinshop: renderCoinShop,
    foodshop: renderFoodShop,
    profile: renderProfile,
    visit: renderVisit,
    journey: renderJourney,
  };

  function guestLeaveDialog() {
    return new Promise((resolve) => {
      const ov = document.createElement("div");
      ov.className = "guest-leave-overlay";
      ov.innerHTML = `
        <div class="guest-leave-card">
          <div class="guest-leave-title">⚠️ ${t("settings.guest_leave_title")}</div>
          <p>${t("settings.guest_leave_warn")}</p>
          <button class="pill-btn blue" data-choice="create" style="width:100%;padding:13px;margin-bottom:8px">💾 ${t("settings.guest_leave_create")}</button>
          <button class="pill-btn" data-choice="stay" style="width:100%;padding:13px;margin-bottom:8px;background:linear-gradient(135deg,#5ccb52,#2f9e44)">▶️ ${t("settings.guest_leave_stay")}</button>
          <button class="pill-btn" data-choice="leave" style="width:100%;padding:13px;background:linear-gradient(135deg,#e08a9b,#c05a7a)">🚪 ${t("settings.guest_leave_yes")}</button>
        </div>`;
      const done = (choice) => { ov.remove(); resolve(choice); };
      ov.querySelectorAll("[data-choice]").forEach((b) => b.onclick = () => done(b.dataset.choice));
      ov.onclick = (e) => { if (e.target === ov) done("stay"); };
      document.body.appendChild(ov);
    });
  }

  // Gentle non-blocking nudge for guests: small banner, dismissible.
  // onCreate: called when the user taps "save progress".
  function guestNudge(onCreate) {
    document.querySelector(".guest-nudge")?.remove();
    const el = document.createElement("div");
    el.className = "guest-nudge";
    el.innerHTML = `
      <div class="guest-nudge-text">💾 ${t("settings.guest_nudge")}</div>
      <button class="pill-btn blue guest-nudge-btn">${t("settings.guest_nudge_btn")}</button>
      <button class="guest-nudge-x" aria-label="×">×</button>`;
    el.querySelector(".guest-nudge-x").onclick = () => el.remove();
    el.querySelector(".guest-nudge-btn").onclick = () => { el.remove(); onCreate && onCreate(); };
    // auto-dismiss after 30s
    setTimeout(() => el.remove(), 30000);
    document.body.appendChild(el);
  }

  // One-time "YOU GOT 100 DIAMONDS!" welcome ad for new accounts.
  // The bonus is granted server-side at account creation; this just shows the
  // promo art once and marks it seen.
  function showWelcome100() {
    if ($("welcome100-overlay")) return; // already showing
    const overlay = document.createElement("div");
    overlay.id = "welcome100-overlay";
    overlay.innerHTML = `
      <div class="welcome100-card">
        <img class="welcome100-art" src="assets/promo/welcome100.jpg" alt="You got 100 diamonds!">
        <button class="pill-btn gold welcome100-btn" id="welcome100-collect">💎 ${t("welcome100.collect")}</button>
      </div>`;
    document.body.appendChild(overlay);
    $("welcome100-collect").onclick = async () => {
      try { await Api.welcomeSeen(); } catch (e) { /* non-fatal */ }
      overlay.remove();
    };
  }

  return {
    toast, updateHUD, updateTankSwitcher, open, close, showTankFullPopup, closeTankFullPopup,
    openFishMenu, closeFishMenu, openBreedingWith, openFeedChoice, closeFeedChoice, guestLeaveDialog,
    guestNudge, showWelcome100,
    setCatalogs(f, d) { fishCatalog = f; decorCatalog = d; },
    get decorCatalog() { return decorCatalog; },
    refreshCurrent() {
      if (currentScreen && !$("screen-overlay").hidden && RENDER[currentScreen]) RENDER[currentScreen]();
    },
  };
})();
