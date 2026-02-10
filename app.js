console.log("app.js loaded");

// Firebase (modular) CDN
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc,
  collection, query, where, orderBy, limit, onSnapshot, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getMessaging,
  getToken,
  onMessage
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";


/* =========================
   Firebase config
========================= */
const firebaseConfig = {
  apiKey: "AIzaSyBQClKqUmU5whIRbJBLzOzFpcIo1e7_v_Y",
  authDomain: "schedule-880c7.firebaseapp.com",
  projectId: "schedule-880c7",
  storageBucket: "schedule-880c7.appspot.com",
  messagingSenderId: "344047770391",
  appId: "1:344047770391:web:a791a6ffab2ddcaba4f552",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/firebase-messaging-sw.js")
    .then(() => console.log("✅ SW registered"))
    .catch((e) => console.error("❌ SW register failed", e));
}


// ===== Push通知 =====
let pushEnabled = false;

function sleep(ms){ return new Promise(r => setTimeout(r, ms)); }

async function getDocWithRetry(ref, times = 3){
  let lastErr;
  for (let i=0; i<times; i++){
    try{
      return await getDoc(ref);
    }catch(e){
      lastErr = e;
      // 15系は一時失敗のことが多いので待って再試行
      await sleep(400 * (i+1));
    }
  }
  throw lastErr;
}


async function enablePush() {
  if (!("Notification" in window)) {
    alert("この環境では通知が使えません");
    return false;
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") return false;

  const reg = await navigator.serviceWorker.ready;
  const messaging = getMessaging(app);

  const token = await getToken(messaging, {
    vapidKey: "BC4Qgr3uIH5nikUMWwzYv_dDI5A_4Q0aku6SwRi7KtDguYeaU8qSW4rbTNq08_xsO0Ue1Qy2LbUBmpz4gNSC4QQ",
    serviceWorkerRegistration: reg,
  });

  await setDoc(doc(db, "users", currentUser.uid), {
    fcmToken: token,
    pushEnabled: true,
    updatedAt: serverTimestamp(),
  }, { merge: true });

  return true;
}


async function disablePush() {
  if (!currentUser) return;

  await updateDoc(doc(db, "users", currentUser.uid), {
    fcmToken: null,
    pushEnabled: false,
    updatedAt: serverTimestamp(),
  });
}
async function syncPushToggle() {
  if (!currentUser) return;

  const snap = await getDoc(doc(db, "users", currentUser.uid));
  if (!snap.exists()) return;

  const data = snap.data();
  const toggle = document.getElementById("pushToggle");
  if (toggle) {
    toggle.checked = data.pushEnabled === true;
  }
}


function listenPushForeground() {
  const messaging = getMessaging(app);
  onMessage(messaging, (payload) => {
    console.log("foreground push:", payload);
  });
}


/* =========================
   UI helpers
========================= */
const $ = (id) => document.getElementById(id);
const show = (el) => el && el.classList.remove("hidden");
const hide = (el) => el && el.classList.add("hidden");

/* =========================
   UI elements（★順番修正済み）
========================= */
const loginBtn = $("loginBtn");
const authBtn = $("authBtn");
const logoutBtn = $("logoutBtn");

const profileBtn = $("profileBtn");
const myNameLabel = $("myNameLabel");

const screenAuth = $("screenAuth");
const screenOnboarding = $("screenOnboarding");
const screenApp = $("screenApp");

const clubNameEl = $("clubName");
const roleLabel = $("roleLabel");

const newClubName = $("newClubName");
const createClubBtn = $("createClubBtn");


// 参加（招待コード）
const joinCodeInput = $("joinCodeInput");
const joinClubBtn = $("joinClubBtn");

// メニュー
const menuBtn = $("menuBtn");
const menu = $("menu");
const menuOverlay = $("menuOverlay");
const closeMenuBtn = $("closeMenuBtn");

const joinCodeEl = $("joinCode");
const copyJoinCodeBtn = $("copyJoinCodeBtn");

const leaderOnlyEls = Array.from(document.querySelectorAll(".leaderOnly"));
const clubNameInput = $("clubNameInput");
const updateClubNameBtn = $("updateClubNameBtn");

// 予定追加フォーム（必須）
const newEventCategory = $("newEventCategory");
const newEventTitle = $("newEventTitle");
const newEventDate = $("newEventDate");
const newEventStart = $("newEventStart");
const newEventEnd = $("newEventEnd");
const newEventLocation = $("newEventLocation");
const newEventMemo = $("newEventMemo");
const addEventBtn = $("addEventBtn");

const avatar = $("avatar");

// カレンダー
const prevMonthBtn = $("prevMonthBtn");
const nextMonthBtn = $("nextMonthBtn");
const monthLabel = $("monthLabel");
const calendarGrid = $("calendarGrid");

const selectedDateTitle = $("selectedDateTitle");
const dayEvents = $("dayEvents");
const todayBadge = $("todayBadge");

// 直近予定 / メンバー
const upcomingList = $("upcomingList");
const membersList = $("membersList");
const addMemberBtn = $("addMemberBtn");

const chips = Array.from(document.querySelectorAll(".chip"));
const tabUpcoming = $("tabUpcoming");
const tabMembers = $("tabMembers");

// 未定理由モーダル
const modalOverlay = $("modalOverlay");
const modal = $("modal");
const closeModalBtn = $("closeModalBtn");
const modalEventTitle = $("modalEventTitle");
const maybeReasonInput = $("maybeReasonInput");
const saveMaybeBtn = $("saveMaybeBtn");

/** =========================
 *  状態
 * ========================= */
let currentUser = null;
let userProfile = null;

let clubId = null;
let role = null; // "leader" | "member"
let club = null;

let currentMonth = new Date();
let selectedDate = null;

let unsubClub = null;
let unsubEventsMonth = null;
let unsubUpcoming = null;
let unsubMembers = null;
let unsubDayEvents = null;

let monthEventsMap = new Map(); // date -> events[]
let upcomingEvents = [];
let membersMap = new Map();     // uid -> member

let pendingMaybe = null; // { eventId, eventTitle, date }

/** =========================
 *  Utils
 * ========================= */
function pad2(n){ return String(n).padStart(2, "0"); }
function toDateStr(d){
  const y = d.getFullYear();
  const m = pad2(d.getMonth()+1);
  const day = pad2(d.getDate());
  return `${y}-${m}-${day}`;
}
function firstDayOfMonth(d){ return new Date(d.getFullYear(), d.getMonth(), 1); }
function lastDayOfMonth(d){ return new Date(d.getFullYear(), d.getMonth()+1, 0); }

function setScreens({auth=false, onboarding=false, app=false}){
  auth ? show(screenAuth) : hide(screenAuth);
  onboarding ? show(screenOnboarding) : hide(screenOnboarding);
  app ? show(screenApp) : hide(screenApp);
}
function setLeaderUI(isLeader){
  leaderOnlyEls.forEach(el => isLeader ? show(el) : hide(el));
  if (isLeader) show(addMemberBtn); else hide(addMemberBtn);
}

function openMenu(){
  show(menuOverlay); show(menu);
  menu.setAttribute("aria-hidden", "false");
}
function closeMenu(){
  hide(menuOverlay); hide(menu);
  menu.setAttribute("aria-hidden", "true");
}

function openModal(){
  show(modalOverlay); show(modal);
}
function closeModal(){
  hide(modalOverlay); hide(modal);
  pendingMaybe = null;
  maybeReasonInput.value = "";
}

async function copyText(text){
  try{
    await navigator.clipboard.writeText(text);
    alert("コピーしました");
  }catch{
    prompt("コピーできない場合は手動でコピーしてください:", text);
  }
}

function escapeHtml(str){
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

/** =========================
 *  招待コード生成
 * ========================= */
function randomJoinCode(len=7){
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // I,O,0,1除外
  let s = "";
  for (let i=0;i<len;i++) s += chars[Math.floor(Math.random()*chars.length)];
  return s;
}
async function generateUniqueJoinCode(len=7){
  for (let i=0;i<10;i++){
    const code = randomJoinCode(len);
    const snap = await getDoc(doc(db, "joinCodes", code));
    if (!snap.exists()) return code;
  }
  return randomJoinCode(len + 1);
}

/** =========================
 *  Auth
 * ========================= */
loginBtn.addEventListener("click", async () => {
  await signInWithPopup(auth, provider);
});
authBtn.addEventListener("click", async () => {
  if (!currentUser) await signInWithPopup(auth, provider);
});
logoutBtn.addEventListener("click", async () => {
  await signOut(auth);
});

onAuthStateChanged(auth, async (user) => {
  try {
    cleanupSubscriptions();
    currentUser = user;

    if (!user){
      hide(avatar);
      authBtn.textContent = "ログイン";
      clubNameEl.textContent = "未参加";
      hide(profileBtn);
if (myNameLabel) myNameLabel.textContent = "-";


      setScreens({auth:true});
      return;
    }

    // ログイン済みならまずログイン画面を消す
    setScreens({auth:false, onboarding:false, app:false});

    authBtn.textContent = "ログイン中";
    if (user.photoURL){
      avatar.src = user.photoURL;
      show(avatar);
    }

    const uref = doc(db, "users", user.uid);
    const usnap = await getDocWithRetry(uref, 3);

    if (!usnap.exists()){
      userProfile = null;
      clubId = null;
      role = null;

      // ★初回は users を作ってから onboarding に行く（おすすめ）
      await setDoc(doc(db, "users", user.uid), {
        clubId: null,
        role: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setScreens({onboarding:true});
      return;
    }

    userProfile = usnap.data();
    clubId = userProfile.clubId ?? null;
    role = userProfile.role ?? null;
    // ★表示名（nickname）優先で表示
const myName = (userProfile?.nickname && userProfile.nickname.trim())
  ? userProfile.nickname.trim()
  : (currentUser.displayName ?? "NoName");

myNameLabel.textContent = myName;
show(profileBtn);


    if (!clubId){
      setScreens({onboarding:true});
      return;
    }

    await startApp();
  } catch (e) {
    console.error(e);
    alert(`ログイン後処理でエラー: ${e?.code || e?.message || e}`);
    // いったん安全にオンボーディングへ
    setScreens({onboarding:true});
  }
});


/** =========================
 *  Onboarding
 * ========================= */
createClubBtn.addEventListener("click", async () => {
  const name = newClubName.value.trim();
  if (!name) return alert("部活名を入力してください");
  if (!currentUser) return alert("ログインしてください");

  createClubBtn.disabled = true;

  try {
    const code = await generateUniqueJoinCode(7);

    const clubDocRef = await addDoc(collection(db, "clubs"), {
      name,
      leaderUid: currentUser.uid,
      joinCode: code,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const newClubId = clubDocRef.id;

    await setDoc(doc(db, "joinCodes", code), {
      clubId: newClubId,
      createdAt: serverTimestamp(),
    });

    await setDoc(doc(db, "clubs", newClubId, "members", currentUser.uid), {
      displayName: currentUser.displayName ?? "NoName",
      email: currentUser.email ?? "",
      photoURL: currentUser.photoURL ?? "",
      role: "leader",
      joinedAt: serverTimestamp(),
    });

    // ★ users は merge:true 推奨（createdAt を残す）
    await setDoc(doc(db, "users", currentUser.uid), {
      clubId: newClubId,
      role: "leader",
      updatedAt: serverTimestamp(),
    }, { merge: true });

    // ★ここが重要：状態更新してアプリ起動
    clubId = newClubId;
    role = "leader";

    newClubName.value = ""; // 成功後に消す
    alert(`部活を作成しました！ 招待コード: ${code}`);

    await startApp();

  } catch (e) {
    console.error(e);
    alert(`部活作成に失敗: ${e?.code || e?.message || e}`);
  } finally {
    createClubBtn.disabled = false;
  }
});


joinClubBtn.addEventListener("click", async () => {
  const code = joinCodeInput.value.trim().toUpperCase();
  if (!code) return alert("招待コードを入力してください");
  if (!currentUser) return alert("ログインしてください");

  joinClubBtn.disabled = true;

  try {
    const codeSnap = await getDoc(doc(db, "joinCodes", code));
    if (!codeSnap.exists()) return alert("その招待コードは見つかりませんでした");

    // ★ここは絶対これ（clubId: resolvedClubId）
    const { clubId: resolvedClubId } = codeSnap.data();

    // 部活の存在確認
    const csnap = await getDoc(doc(db, "clubs", resolvedClubId));
    if (!csnap.exists()) return alert("部活が見つかりませんでした（無効なコードの可能性）");

    // members 追加
    await setDoc(doc(db, "clubs", resolvedClubId, "members", currentUser.uid), {
      displayName: (userProfile?.nickname && userProfile.nickname.trim())
        ? userProfile.nickname.trim()
        : (currentUser.displayName ?? "NoName"),
      email: currentUser.email ?? "",
      photoURL: currentUser.photoURL ?? "",
      role: "member",
      joinedAt: serverTimestamp(),
    });

    // users 更新（merge）
    await setDoc(doc(db, "users", currentUser.uid), {
      clubId: resolvedClubId,
      role: "member",
      updatedAt: serverTimestamp(),
    }, { merge: true });

    // ★グローバルへ反映（これが無いと投票保存が clubId 無しになる）
    clubId = resolvedClubId;
    role = "member";

    joinCodeInput.value = "";
    alert("参加しました！");
    await startApp();
  } catch (e) {
    console.error(e);
    alert(`参加に失敗: ${e?.code || e?.message || e}`);
  } finally {
    joinClubBtn.disabled = false;
  }
});



/** =========================
 *  Menu
 * ========================= */
menuBtn.addEventListener("click", () => {
  if (!currentUser) return;
  openMenu();
});
menuOverlay.addEventListener("click", closeMenu);
closeMenuBtn.addEventListener("click", closeMenu);

copyJoinCodeBtn.addEventListener("click", () => {
  const code = club?.joinCode;
  if (!code) return;
  copyText(code);
});

updateClubNameBtn.addEventListener("click", async () => {
  if (role !== "leader") return;
  const name = clubNameInput.value.trim();
  if (!name) return alert("部活名を入力してください");
  await updateDoc(doc(db, "clubs", clubId), { name });
});

/** =========================
 *  Tabs
 * ========================= */
chips.forEach(chip => {
  chip.addEventListener("click", () => {
    chips.forEach(c => c.classList.remove("active"));
    chip.classList.add("active");

    const tab = chip.dataset.tab;
    if (tab === "upcoming"){
      show(tabUpcoming); hide(tabMembers);
    } else {
      hide(tabUpcoming); show(tabMembers);
    }
  });
});

/** =========================
 *  App start
 * ========================= */
async function startApp(){
  setScreens({app:true});
  todayBadge.textContent = `今日: ${toDateStr(new Date())}`;

  unsubClub = onSnapshot(doc(db, "clubs", clubId), (snap) => {
    club = snap.exists() ? snap.data() : null;

    const name = club?.name ?? "部活";
    clubNameEl.textContent = name;
    clubNameInput.value = name;

    const code = club?.joinCode ?? "";
    joinCodeEl.textContent = code;

    roleLabel.textContent = (role === "leader") ? "あなたは部長です（予定編集可）" : "あなたは部員です（閲覧・回答可）";
    setLeaderUI(role === "leader");
  });

  unsubMembers = onSnapshot(collection(db, "clubs", clubId, "members"), (qsnap) => {
    membersMap.clear();
    qsnap.forEach(d => membersMap.set(d.id, d.data()));
    renderMembers();
  });

  renderMonth();
  subscribeMonthEvents();
  subscribeUpcomingEvents();

  selectDate(toDateStr(new Date()));

  // ✅ 通知トグルの状態をFirestoreから復元
  await syncPushToggle();

  // ✅ トグルイベント登録（ここが正解）
  const pushToggle = document.getElementById("pushToggle");
  if (pushToggle && !pushToggle.dataset.bound) {
    pushToggle.dataset.bound = "1";
    pushToggle.addEventListener("change", async () => {
      if (pushToggle.checked) {
        const ok = await enablePush();
        if (!ok) pushToggle.checked = false;
      } else {
        await disablePush();
      }
    });
  }
}


function cleanupSubscriptions(){
  [unsubClub, unsubEventsMonth, unsubUpcoming, unsubMembers, unsubDayEvents]
    .forEach(fn => { try{ fn && fn(); }catch{} });

  unsubClub = unsubEventsMonth = unsubUpcoming = unsubMembers = unsubDayEvents = null;
  monthEventsMap.clear();
  upcomingEvents = [];
  membersMap.clear();
  club = null;
  clubId = null;
  role = null;
  selectedDate = null;
}

/** =========================
 *  Calendar
 * ========================= */
prevMonthBtn.addEventListener("click", () => {
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1);
  renderMonth();
  subscribeMonthEvents();
});
nextMonthBtn.addEventListener("click", () => {
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1);
  renderMonth();
  subscribeMonthEvents();
});

function renderMonth(){
  const y = currentMonth.getFullYear();
  const m = currentMonth.getMonth();
  monthLabel.textContent = `${y}年 ${m+1}月`;

  const first = firstDayOfMonth(currentMonth);
  const last = lastDayOfMonth(currentMonth);

  const startDow = first.getDay();
  const totalDays = last.getDate();

  calendarGrid.innerHTML = "";

  // 前月埋め
  const prevLast = new Date(y, m, 0).getDate();
  for (let i = 0; i < startDow; i++){
    const dayNum = prevLast - (startDow - 1 - i);
    const cell = document.createElement("div");
    cell.className = "day muted";
    cell.innerHTML = `<div class="daynum">${dayNum}</div>`;
    calendarGrid.appendChild(cell);
  }

  // 当月
  for (let d = 1; d <= totalDays; d++){
    const dateObj = new Date(y, m, d);
    const dateStr = toDateStr(dateObj);

    const cell = document.createElement("div");
    cell.className = "day";
    cell.dataset.date = dateStr;
    cell.innerHTML = `
      <div class="daynum">${d}</div>
      <div class="daytitle" data-daytitle></div>
      <div class="dotbar">
        <span class="dot"></span><span class="dot"></span><span class="dot"></span>
      </div>
    `;

    cell.addEventListener("click", () => selectDate(dateStr));
    calendarGrid.appendChild(cell);
  }

  // 次月埋め（42マス）
  while (calendarGrid.children.length < 42){
    const cell = document.createElement("div");
    cell.className = "day muted";
    cell.innerHTML = `<div class="daynum"></div>`;
    calendarGrid.appendChild(cell);
  }

  refreshCalendarDotsAndSelection();
}

function refreshCalendarDotsAndSelection(){
  const cells = Array.from(calendarGrid.querySelectorAll(".day"));
  cells.forEach(cell => {
    const dateStr = cell.dataset.date;
    if (!dateStr) return;

    cell.classList.toggle("selected", dateStr === selectedDate);

    const events = monthEventsMap.get(dateStr) ?? [];

    // dots
    const dots = Array.from(cell.querySelectorAll(".dot"));
    dots.forEach((dot, idx) => dot.classList.toggle("on", idx < Math.min(3, events.length)));

    // title (first event by startTime)
    const titleEl = cell.querySelector("[data-daytitle]");
    if (titleEl){
      if (events.length === 0){
        titleEl.textContent = "";
      } else {
        const sorted = [...events].sort((a,b) => (a.startTime||"").localeCompare(b.startTime||""));
        titleEl.textContent = sorted[0].title ?? "";
      }
    }
  });
}

function selectDate(dateStr){
  selectedDate = dateStr;
  selectedDateTitle.textContent = `${dateStr} の予定`;
  refreshCalendarDotsAndSelection();
  subscribeDayEvents(dateStr);
}

/** =========================
 *  Firestore: month events
 * ========================= */
function subscribeMonthEvents(){
  if (unsubEventsMonth) unsubEventsMonth();

  const y = currentMonth.getFullYear();
  const m = currentMonth.getMonth();
  const first = `${y}-${pad2(m+1)}-01`;
  const last = `${y}-${pad2(m+1)}-${pad2(lastDayOfMonth(currentMonth).getDate())}`;

  // ★ orderByは date のみにする（インデックス要求を減らす）
  const q1 = query(
    collection(db, "clubs", clubId, "events"),
    where("date", ">=", first),
    where("date", "<=", last),
    orderBy("date", "asc")
  );

  unsubEventsMonth = onSnapshot(q1, (qsnap) => {
    monthEventsMap.clear();

    qsnap.forEach(docSnap => {
      const ev = { id: docSnap.id, ...docSnap.data() };
      const arr = monthEventsMap.get(ev.date) ?? [];
      arr.push(ev);
      monthEventsMap.set(ev.date, arr);
    });

    // ★各日付ごとに startTime でソート
    for (const [date, arr] of monthEventsMap.entries()){
      arr.sort((a,b) => (a.startTime||"").localeCompare(b.startTime||""));
      monthEventsMap.set(date, arr);
    }

    refreshCalendarDotsAndSelection();
  }, (err) => {
    console.error(err);
    alert(`月予定の購読エラー: ${err.code || err.message}`);
  });
}


/** =========================
 *  Firestore: upcoming events
 * ========================= */
function subscribeUpcomingEvents(){
  if (unsubUpcoming) unsubUpcoming();

  const today = toDateStr(new Date());

  const q1 = query(
    collection(db, "clubs", clubId, "events"),
    where("date", ">=", today),
    orderBy("date", "asc"),
    limit(50)
  );

  unsubUpcoming = onSnapshot(q1, (qsnap) => {
    upcomingEvents = [];
    qsnap.forEach(d => upcomingEvents.push({ id: d.id, ...d.data() }));

    // ★日付→開始時間でソート
    upcomingEvents.sort((a,b) => {
      const d = (a.date||"").localeCompare(b.date||"");
      if (d !== 0) return d;
      return (a.startTime||"").localeCompare(b.startTime||"");
    });

    upcomingEvents = upcomingEvents.slice(0, 12);
    renderUpcoming();

  }, (err) => {
    console.error(err);
    alert(`直近予定の購読エラー: ${err.code || err.message}`);
  });
}


/** =========================
 *  Day events
 * ========================= */
function subscribeDayEvents(dateStr){
  if (unsubDayEvents) unsubDayEvents();

  // orderByなし（インデックス不要）
  const q1 = query(
    collection(db, "clubs", clubId, "events"),
    where("date", "==", dateStr)
  );

  unsubDayEvents = onSnapshot(q1, (qsnap) => {
    const events = [];
    qsnap.forEach(d => events.push({ id: d.id, ...d.data() }));

    // 開始時間で並べ替え
    events.sort((a,b) => (a.startTime || "").localeCompare(b.startTime || ""));

    dayEvents.innerHTML = "";
    if (events.length === 0){
      dayEvents.innerHTML = `<div class="muted small">この日の予定はありません</div>`;
      return;
    }

    // ★ readOnly を使うならここで渡す
    events.forEach(ev => {
      dayEvents.appendChild(
        buildEventCard(ev, { showDelete: role === "leader", readOnly: true })
      );
    });

  }, (err) => {
    console.error(err);
    alert(`日別予定の購読エラー: ${err.code || err.message}`);
  });
}




/** =========================
 *  Upcoming list
 * ========================= */
function renderUpcoming(){
  if (upcomingEvents.length === 0){
    upcomingList.innerHTML = `<div class="muted small">直近の予定はありません</div>`;
    return;
  }
  upcomingList.innerHTML = "";
  upcomingEvents.forEach(ev => upcomingList.appendChild(buildEventCard(ev, { compact: true })));
}

/** =========================
 *  Members
 * ========================= */
function renderMembers(){
  const arr = Array.from(membersMap.entries()).map(([uid, m]) => ({ uid, ...m }));
  arr.sort((a,b) => (a.role === "leader" ? -1 : 1));

  if (arr.length === 0){
    membersList.innerHTML = `<div class="muted small">メンバーがいません</div>`;
    return;
  }

  membersList.innerHTML = "";
  arr.forEach(mem => {
    const el = document.createElement("div");
    el.className = "item";
    const name = mem.nickname ?? mem.displayName ?? "NoName";

el.innerHTML = `
  <div class="row space">
    <div class="itemTitle">${escapeHtml(name)}${mem.role==="leader" ? "（部長）" : ""}</div>
    ${role==="leader" && mem.uid !== currentUser.uid
      ? `<button class="btn danger" data-del="${mem.uid}">削除</button>`
      : ``}
  </div>
`;


    const btn = el.querySelector("[data-del]");
    if (btn){
      btn.addEventListener("click", async () => {
        if (!confirm("このメンバーを削除しますか？")) return;
        const uid = btn.dataset.del;
        await deleteDoc(doc(db, "clubs", clubId, "members", uid));
        alert("削除しました");
      });
    }
    membersList.appendChild(el);
  });
}

addMemberBtn.addEventListener("click", async () => {
  if (role !== "leader") return;
  alert("部員は右上メニューの「招待コード」を入力して参加します。");
});

/** =========================
 *  Add event (leader only)
 * ========================= */
addEventBtn.addEventListener("click", async () => {
  if (role !== "leader") return;

  const category = newEventCategory.value;
  const title = newEventTitle.value.trim();
  const date = newEventDate.value;
  const startTime = newEventStart.value;
  const endTime = newEventEnd.value;
  const location = newEventLocation.value.trim();
  const memo = newEventMemo.value.trim();

  if (!category) return alert("カテゴリは必須です");
  if (!title) return alert("予定名は必須です");
  if (!date) return alert("日付は必須です");
  if (!startTime) return alert("開始時間は必須です");
  if (!endTime) return alert("終了予定時間は必須です");
  if (!location) return alert("場所は必須です");
  if (!memo) return alert("メモは必須です");
  if (endTime <= startTime) return alert("終了予定時間は開始時間より後にしてください");

  await addDoc(collection(db, "clubs", clubId, "events"), {
    category,
    title,
    date,
    startTime,
    endTime,
    location,
    memo,
    createdAt: serverTimestamp(),
    createdBy: currentUser.uid,
  });

  newEventCategory.value = "";
  newEventTitle.value = "";
  newEventDate.value = "";
  newEventStart.value = "";
  newEventEnd.value = "";
  newEventLocation.value = "";
  newEventMemo.value = "";

  alert("予定を追加しました");
});

/** =========================
 *  Event card (responses realtime)
 * ========================= */
function buildEventCard(ev, opts = {}){
  const { compact=false, showDelete=false, readOnly=false } = opts;

  const categoryLabel = ({
    practice: "練習",
    match: "試合",
    meeting: "ミーティング",
    other: "その他",
  })[ev.category] ?? "未分類";

  const metaHtml = `
    <div class="itemMeta">${escapeHtml(categoryLabel)} / ${escapeHtml(ev.startTime)} - ${escapeHtml(ev.endTime)} / ${escapeHtml(ev.location)}</div>
    <div class="itemMeta">メモ: ${escapeHtml(ev.memo)}</div>
  `;

  const el = document.createElement("div");
  el.className = "item";
  el.innerHTML = `
    <div class="row space">
      <div>
        <div class="itemTitle">${escapeHtml(ev.title)} <span class="badge">${escapeHtml(ev.date)}</span></div>
        ${metaHtml}
      </div>
      ${showDelete ? `<button class="btn danger" data-del="${ev.id}">削除</button>` : ""}
    </div>

    ${readOnly ? "" : `
      <div class="actions">
        <button class="pill" data-status="yes">参加する</button>
        <button class="pill" data-status="no">参加しない</button>
        <button class="pill" data-status="maybe">未定</button>
      </div>
    `}

    <div class="counts" data-counts>
      <span class="badge">参加: -</span>
      <span class="badge">不参加: -</span>
      <span class="badge">未定: -</span>
    </div>

    <div class="list" data-details></div>
  `;

  // delete (leader)
  const delBtn = el.querySelector("[data-del]");
  if (delBtn){
    delBtn.addEventListener("click", async () => {
      if (role !== "leader") return;
      if (!confirm("この予定を削除しますか？")) return;
      await deleteDoc(doc(db, "clubs", clubId, "events", ev.id));
      alert("削除しました");
    });
  }

  const pills = Array.from(el.querySelectorAll(".pill"));
  const countsEl = el.querySelector("[data-counts]");
  const detailsEl = el.querySelector("[data-details]");

  // responses realtime
  const respRef = collection(db, "clubs", clubId, "events", ev.id, "responses");
  onSnapshot(respRef, (qsnap) => {
  const yes = [];
  const no = [];
  const maybe = [];

  const respondedUids = new Set(); // ★追加
  let myStatus = null;

  qsnap.forEach(d => {
    const r = d.data();
    const uid = d.id;

    respondedUids.add(uid); // ★追加

    const userName = r.userName ?? (membersMap.get(uid)?.displayName ?? "NoName");
    const userPhoto = r.userPhoto ?? (membersMap.get(uid)?.photoURL ?? "");

    const item = {
      uid,
      status: r.status,
      reason: r.reason ?? "",
      userName,
      userPhoto,
    };

    if (currentUser && uid === currentUser.uid) myStatus = item.status;

    if (item.status === "yes") yes.push(item);
    else if (item.status === "no") no.push(item);
    else maybe.push(item);
  });

  // ★未回答を計算（membersMap から引く）
  const pending = [];
  for (const [uid, mem] of membersMap.entries()){
    if (!respondedUids.has(uid)){
      pending.push({
        uid,
        userName: mem.displayName ?? "NoName",
        reason: "",
        status: "pending",
      });
    }
  }
  pending.sort((a,b) => (a.userName||"").localeCompare(b.userName||""));

  // ボタンがある時だけ active
  if (!readOnly){
  pills.forEach(p => p.classList.toggle("active", p.dataset.status === myStatus));
}

  countsEl.innerHTML = `
    <span class="badge">参加: ${yes.length}</span>
    <span class="badge">不参加: ${no.length}</span>
    <span class="badge">未定: ${maybe.length}</span>
    <span class="badge">未回答: ${pending.length}</span>
  `;

  if (compact){
    detailsEl.innerHTML = "";
    return;
  }

  detailsEl.innerHTML = `
    ${renderPeople("参加", yes)}
    ${renderPeople("不参加", no)}
    ${renderPeople("未定（理由）", maybe, true)}
    ${renderPeople("未回答", pending)}
  `;
});


  // answer buttons（readOnlyなら一切付けない）
  if (!readOnly){
    pills.forEach(p => {
  p.addEventListener("click", async () => {
    const status = p.dataset.status;

    // 見た目は一旦変える（失敗したら戻す）
    pills.forEach(x => x.classList.toggle("active", x === p));

    try {
      if (status === "maybe"){
        pendingMaybe = { eventId: ev.id, eventTitle: ev.title, date: ev.date };
        modalEventTitle.textContent = `${ev.title}（${ev.date}）`;
        maybeReasonInput.value = "";
        openModal();
        return;
      }

      await saveResponse(ev.id, status, "");
      console.log("saved", ev.id, status);

    } catch (e) {
      console.error("saveResponse failed:", e);
      alert(`保存に失敗: ${e?.code || e?.message || e}`);

      // 失敗したらactiveを全解除（Firestore側が正）
      pills.forEach(x => x.classList.remove("active"));
    }
  });
});


  }

  return el;
}


function renderPeople(label, arr, showReason=false){
  if (arr.length === 0){
    return `<div class="muted small">${label}: なし</div>`;
  }
  const lines = arr.map(p => {
    const reason = showReason ? ` - <span class="muted small">${escapeHtml(p.reason || "（理由未入力）")}</span>` : "";
    return `<div class="row"><span class="badge">${escapeHtml(p.userName)}</span>${reason}</div>`;
  }).join("");
  return `
    <div class="item" style="border-style:dashed;background:#fcfcff">
      <div class="itemTitle">${label}</div>
      <div class="list">${lines}</div>
    </div>
  `;
}


async function saveResponse(eventId, status, reason){
  if (!currentUser) return;

  const nickname =
    (userProfile?.nickname && userProfile.nickname.trim())
      ? userProfile.nickname.trim()
      : (currentUser.displayName ?? "NoName");

  // ★投票（responses）を保存
  const ref = doc(db, "clubs", clubId, "events", eventId, "responses", currentUser.uid);

  await setDoc(ref, {
    status,
    reason,
    updatedAt: serverTimestamp(),
    userName: nickname,
    userPhoto: currentUser.photoURL ?? "",
  }, { merge: true });
}

/** =========================
 *  Maybe modal
 * ========================= */
modalOverlay.addEventListener("click", closeModal);
closeModalBtn.addEventListener("click", closeModal);

saveMaybeBtn.addEventListener("click", async () => {
  if (!pendingMaybe) return;
  const reason = maybeReasonInput.value.trim();
  if (!reason) return alert("未定理由は必須です");
  await saveResponse(pendingMaybe.eventId, "maybe", reason);
  closeModal();
});
if (profileBtn) {
  profileBtn.addEventListener("click", async () => {
    if (!currentUser) return;

    const current = (userProfile?.nickname && userProfile.nickname.trim())
      ? userProfile.nickname.trim()
      : (currentUser.displayName ?? "");

    const next = prompt("表示名（アプリ内で表示する名前）を入力してください", current);
    if (next === null) return;
    const nickname = next.trim();
    if (!nickname) return alert("空は設定できません");

    // ① users に保存
    await setDoc(doc(db, "users", currentUser.uid), {
      nickname,
      updatedAt: serverTimestamp(),
    }, { merge: true });

    // ✅ ② members にも反映（ここを追加）
    if (clubId) {
      await setDoc(doc(db, "clubs", clubId, "members", currentUser.uid), {
        displayName: nickname, // 既存コード互換のため残す
        nickname,              // nickname 優先表示に使う
        updatedAt: serverTimestamp(),
      }, { merge: true });
    }

    // ③ ローカル反映
    userProfile = { ...(userProfile || {}), nickname };
    if (myNameLabel) myNameLabel.textContent = nickname;

    alert("表示名を更新しました");
  });
}

