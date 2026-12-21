import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, updatePassword, reauthenticateWithCredential, EmailAuthProvider }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, getDocs, collection, serverTimestamp, deleteDoc }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const CFG = window.APP_CONFIG;
const app = initializeApp(CFG.firebase);
const auth = getAuth(app);
const db = getFirestore(app);
// second app instance so the admin can create logins without being signed out
const app2 = initializeApp(CFG.firebase, "creator");
const auth2 = getAuth(app2);

const DOMAIN = CFG.usernameDomain;
const $ = s => document.querySelector(s);
const toEmail = u => u.trim().toLowerCase() + "@" + DOMAIN;
const validUser = u => /^[a-z0-9._-]{3,30}$/.test(u);
const VIEWS = ["vLoading","vLogin","vNoAccess","vPw","vMenu","vAdmin"];
let me = null, lastView = "vMenu";
function show(v){ VIEWS.forEach(x => $("#"+x).hidden = x !== v); if(v==="vMenu"||v==="vAdmin") lastView=v; window.scrollTo(0,0); }
function msg(el, text, kind){ el.hidden = !text; el.textContent = text||""; el.className = "msg " + (kind||"err"); }
const toast = m => { const t=$("#toast"); t.textContent=m; t.classList.add("show"); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove("show"),1800); };
function errText(e){
  const c = (e && e.code) || "";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found")) return "Wrong username or password.";
  if (c.includes("too-many-requests")) return "Too many tries. Please wait a few minutes and try again.";
  if (c.includes("email-already-in-use")) return "That username is already taken (deleted logins keep their username). Please choose another.";
  if (c.includes("weak-password")) return "Password is too weak. Use at least 8 characters.";
  if (c.includes("permission-denied")) return "You don't have permission for this.";
  if (c.includes("network")) return "No internet connection. Please try again.";
  return "Something went wrong (" + (c || e.message) + ").";
}

/* ---------- auth flow ---------- */
$("#fLogin").addEventListener("submit", async e => {
  e.preventDefault(); msg($("#loginErr"));
  const u = $("#lUser").value.trim().toLowerCase();
  if (!validUser(u)) return msg($("#loginErr"), "Username can use letters, numbers, dot, dash and underscore.");
  $("#lBtn").disabled = true;
  try { await signInWithEmailAndPassword(auth, toEmail(u), $("#lPass").value); $("#lPass").value=""; }
  catch(err){ msg($("#loginErr"), errText(err)); }
  $("#lBtn").disabled = false;
});
const out = () => signOut(auth);
$("#btnOut").onclick = out; $("#noAccessOut").onclick = out;
$("#btnAdmin").onclick = () => { show("vAdmin"); navButtons(); loadUsers(); loadPriceInfo(); };
$("#btnMenu").onclick = () => { show("vMenu"); navButtons(); };
function openPw(first){
  msg($("#pwMsg"));
  $("#pwTitle").textContent = first ? "Set your own password" : "Change password";
  $("#pwSub").textContent = first
    ? "Welcome! For your safety, please replace the password you were given with your own before you continue."
    : "Enter your current password, then the new one.";
  $("#pwBack").hidden = !!first;
  $("#pwOut").hidden = !first;
  show("vPw");
}
$("#btnPw").onclick = () => openPw(false);
$("#pwBack").onclick = () => { show(lastView); navButtons(); };
$("#pwOut").onclick = () => signOut(auth);
$("#fPw").addEventListener("submit", async e => {
  e.preventDefault(); msg($("#pwMsg"));
  if ($("#pNew").value !== $("#pNew2").value) return msg($("#pwMsg"), "The two new passwords are different.");
  if ($("#pNew").value === $("#pOld").value) return msg($("#pwMsg"), "Please choose a new password that is different from the current one.");
  try {
    const u = auth.currentUser;
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, $("#pOld").value));
    await updatePassword(u, $("#pNew").value);
    ["#pOld","#pNew","#pNew2"].forEach(s => $(s).value = "");
    if (me && me.mustChange) {          // first sign-in: continue to the test menu
      await updateDoc(doc(db,"users",me.uid), {mustChange:false});
      me.mustChange = false; toast("Password saved"); await openMenu(); return;
    }
    msg($("#pwMsg"), "Password changed.", "ok");
  } catch(err){ msg($("#pwMsg"), errText(err)); }
});

function navButtons(){
  const isAdmin = me && me.role === "admin";
  $("#btnAdmin").hidden = !isAdmin || !$("#vAdmin").hidden;
  $("#btnMenu").hidden = !isAdmin || !$("#vMenu").hidden;
}

onAuthStateChanged(auth, user => { if (user) loadSession(user); else { me = null; $("#who").hidden = true; $("#pillGuest").hidden = false; show("vLogin"); } });

async function loadSession(user){
  show("vLoading");
  try {
    const snap = await getDoc(doc(db,"users",user.uid));
    if (!snap.exists() || !snap.data().active) {
      $("#noAccessMsg").textContent = snap.exists() ? "Your login is switched off. Please contact your CPath Labs admin." : "This login has no access yet. Please contact your CPath Labs admin.";
      $("#who").hidden = true; return show("vNoAccess");
    }
    me = {uid:user.uid, ...snap.data()};
    $("#whoName").textContent = me.name || me.username;
    $("#who").hidden = false; $("#pillGuest").hidden = true;
    if (me.mustChange) { $("#btnPw").hidden = true; return openPw(true); }
    await openMenu();
  } catch(err){ $("#noAccessMsg").textContent = errText(err); $("#who").hidden = true; show("vNoAccess"); }
}

async function openMenu(){
  $("#btnPw").hidden = false;
  await loadPrices();
  show("vMenu"); navButtons();
}

/* ---------- prices ---------- */
let rows = [];
async function loadPrices(){
  const tiers = me.role === "admin" ? ["A","B","C"] : [me.tier];
  const docs = await Promise.all(tiers.map(t => getDoc(doc(db,"prices",t))));
  const lists = {}; let updated = "";
  docs.forEach((d,i) => { if (d.exists()) { lists[tiers[i]] = JSON.parse(d.data().rows); updated = d.data().updated || updated; } });
  const base = lists[tiers.find(t => lists[t])] || [];
  rows = base.map((r,i) => {
    const mrp = {}, price = {};
    tiers.forEach(t => { const x = lists[t] && lists[t][i]; mrp[t] = x ? x[4] : null; price[t] = x ? x[5] : null; });
    return {i, type:r[0], code:r[1], name:r[2], inc:r[3]||"", mrp, price, hay:(r[1]+" "+r[2]+" "+(r[3]||"")).toLowerCase()};
  });
  $("#updated").textContent = updated ? "Prices updated: " + updated : "";
  initMenu(tiers);
}

/* ---------- test menu ---------- */
const TYPES = {all:"All", T:"Tests", P:"Profiles", K:"Packages"};
const TYPE_TAG = {P:"Profile", K:"Package"};
const PAGE = 60;
const REPORTS = window.SAMPLE_REPORTS || {};
const reportFor = code => REPORTS[code] || window.DEFAULT_REPORT || "";
const state = {q:"", type:"all", tier:"A", sort:"list", shown:PAGE};
const inr = n => n==null ? "—" : "₹" + Number(n).toLocaleString("en-IN");
const esc = s => String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function hl(text, terms){
  let out = esc(text);
  terms.forEach(t=>{ if(t.length<2) return;
    const re = new RegExp("("+t.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+")","ig");
    out = out.replace(/(<[^>]+>)|([^<]+)/g,(m,tag,txt)=> tag ? tag : txt.replace(re,"<mark>$1</mark>"));
  });
  return out;
}
let menuReady = false;
function initMenu(tiers){
  state.tier = tiers[0]; state.q = ""; state.type = "all"; $("#q").value = "";
  const counts = {all:rows.length,T:0,P:0,K:0}; rows.forEach(r=>counts[r.type]++);
  $("#stats").innerHTML = `<div class="stat"><b>${counts.T.toLocaleString("en-IN")}</b>tests</div><div class="stat"><b>${counts.P}</b>profiles</div><div class="stat"><b>${counts.K}</b>packages</div>`;
  $("#types").innerHTML = Object.entries(TYPES).map(([k,v])=>`<button data-type="${k}" class="${k===state.type?"on":""}">${v}<span class="n">${counts[k].toLocaleString("en-IN")}</span></button>`).join("");
  if (tiers.length === 1) $("#tierBox").innerHTML = `<span class="locked">Your price list: Price ${state.tier}</span>`;
  else $("#tierBox").innerHTML = `<span class="tier-label">Price</span><div class="seg tier" id="tiers">`+
    ["A","B","C","ALL"].map(t=>`<button data-tier="${t}" class="${t===state.tier?"on":""}">${t==="ALL"?"Compare":t}</button>`).join("")+`</div>`;
  if (!menuReady) bindMenu();
  menuReady = true; reset();
}
function bindMenu(){
  $("#types").addEventListener("click",e=>{const b=e.target.closest("button"); if(!b) return;
    state.type=b.dataset.type; [...$("#types").children].forEach(x=>x.classList.toggle("on",x===b)); reset();});
  $("#tierBox").addEventListener("click",e=>{const b=e.target.closest("button[data-tier]"); if(!b) return;
    state.tier=b.dataset.tier; [...b.parentElement.children].forEach(x=>x.classList.toggle("on",x===b)); reset();});
  let timer;
  $("#q").addEventListener("input",e=>{clearTimeout(timer); $("#clear").style.display=e.target.value?"block":"none";
    timer=setTimeout(()=>{state.q=e.target.value.trim().toLowerCase(); reset();},120);});
  $("#clear").addEventListener("click",()=>{$("#q").value="";$("#clear").style.display="none";state.q="";reset();$("#q").focus();});
  $("#sort").addEventListener("change",e=>{state.sort=e.target.value; reset();});
  new IntersectionObserver(es=>{ if(es[0].isIntersecting && state.shown < current.list.length){ state.shown += PAGE; render(); } },{rootMargin:"600px"}).observe($("#more"));
  $("#list").addEventListener("click",e=>{
    const inc = e.target.closest("[data-inc]");
    if(inc){ const box=inc.parentElement; box.classList.toggle("open"); inc.textContent = box.classList.contains("open")?"Hide included tests ▴":"What's included ▾"; return; }
    const c = e.target.closest("[data-copy]");
    if(c){
      const r = rows[+c.dataset.copy];
      const tiers = state.tier==="ALL" ? ["A","B","C"] : [state.tier];
      const lines = [`${r.name} (${r.code})`, `MRP: ${inr(r.mrp[tiers[0]])}`].concat(tiers.map(k=> tiers.length>1 ? `Price ${k}: ${inr(r.price[k])}` : `Price: ${inr(r.price[k])}`));
      if(r.inc) lines.push("Includes: "+r.inc);
      navigator.clipboard.writeText(lines.join("\n")).then(()=>toast("Copied — paste it in WhatsApp"),()=>toast("Could not copy"));
    }
  });
}
let current = {list:[],terms:[]};
function filtered(){
  const terms = state.q.split(/\s+/).filter(Boolean);
  let list = rows.filter(r=>(state.type==="all"||r.type===state.type) && terms.every(t=>r.hay.includes(t)));
  const pt = state.tier==="ALL" ? "A" : state.tier;
  if(state.tier!=="ALL") list = list.filter(r=>r.price[pt]!=null);
  if(state.sort==="az") list = list.slice().sort((a,b)=>a.name.localeCompare(b.name));
  if(state.sort==="low") list = list.slice().sort((a,b)=>(a.price[pt]??1e12)-(b.price[pt]??1e12));
  if(state.sort==="high") list = list.slice().sort((a,b)=>(b.price[pt]??-1)-(a.price[pt]??-1));
  return {list,terms};
}
function rowHTML(r,terms){
  const all = state.tier==="ALL", t = all ? "A" : state.tier;
  const tag = TYPE_TAG[r.type] ? `<span class="tag ${r.type}">${TYPE_TAG[r.type]}</span>` : "";
  const inc = r.inc ? `<div class="inc"><button type="button" data-inc>What's included ▾</button><div class="txt">${hl(r.inc,terms)}</div></div>` : "";
  const url = reportFor(r.code);
  const rep = url ? `<a class="btn report" href="${esc(url)}" target="_blank" rel="noopener">Sample report</a>` : `<span class="btn na">On request</span>`;
  const copy = `<button class="btn icon" data-copy="${r.i}" title="Copy test & price" aria-label="Copy test and price"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></button>`;
  let priceCols, mob;
  if(all){
    priceCols = `<div class="num mrp c-mrp">${inr(r.mrp.A)}</div>`+["A","B","C"].map(k=>`<div class="num pcell c-p${k.toLowerCase()}">${inr(r.price[k])}</div>`).join("");
    mob = `<div class="mob-prices"><span><span class="ml">MRP</span>${inr(r.mrp.A)}</span>`+["A","B","C"].map(k=>`<span class="pcell"><span class="ml">${k}</span>${inr(r.price[k])}</span>`).join("")+`</div>`;
  } else {
    priceCols = `<div class="num mrp c-mrp">${inr(r.mrp[t])}</div><div class="num c-price"><span class="price">${inr(r.price[t])}</span></div>`;
    mob = `<div class="mob-prices"><span class="price">${inr(r.price[t])}</span><span class="mrp">MRP ${inr(r.mrp[t])}</span></div>`;
  }
  return `<div class="row ${all?"all":""}"><div class="code c-code">${hl(r.code,terms)}</div>
    <div class="c-name"><div class="name">${hl(r.name,terms)}${tag}</div>${inc}</div>${priceCols}
    <div class="c-prices">${mob}</div><div class="actions c-actions">${copy}${rep}</div></div>`;
}
function headHTML(){
  if(state.tier==="ALL") return `<div class="row head all"><div>Code</div><div>Test name</div><div class="num">MRP</div><div class="num">Price A</div><div class="num">Price B</div><div class="num">Price C</div><div></div></div>`;
  return `<div class="row head"><div>Code</div><div>Test name</div><div class="num">MRP</div><div class="num">${me.role==="admin"?"Price "+state.tier:"Your price"}</div><div></div></div>`;
}
function render(){
  const {list,terms} = current;
  $("#list").innerHTML = list.length ? headHTML() + list.slice(0,state.shown).map(r=>rowHTML(r,terms)).join("")
    : (rows.length ? `<div class="empty"><b>No tests found</b>Try a shorter word, or the test code.</div>` : `<div class="empty"><b>No prices yet</b>The admin has not uploaded the price file.</div>`);
  $("#count").textContent = list.length.toLocaleString("en-IN") + (list.length===1?" result":" results");
  $("#note").textContent = state.tier==="ALL" ? "Comparing Price A, B and C" : "Showing Price " + state.tier;
}
function reset(){ state.shown = PAGE; current = filtered(); render(); }

/* ---------- admin ---------- */
async function loadUsers(){
  msg($("#usersMsg"));
  try {
    const snap = await getDocs(collection(db,"users"));
    const list = snap.docs.map(d=>({uid:d.id,...d.data()})).sort((a,b)=>(a.role===b.role?0:a.role==="admin"?-1:1)||String(a.username).localeCompare(b.username));
    const st = {total:list.length, on:0, off:0, admin:0, A:0, B:0, C:0};
    list.forEach(u => { u.active ? st.on++ : st.off++; if (u.role==="admin") st.admin++; else if (u.active) st[u.tier]++; });
    $("#userStats").innerHTML = [["Total logins",st.total],["Active",st.on],["Switched off",st.off],["Admins",st.admin],
      ["Price A",st.A],["Price B",st.B],["Price C",st.C]].map(([k,v])=>`<div class="s"><b>${v}</b>${k}</div>`).join("");
    $("#usersTable").innerHTML = `<tr><th>Name</th><th>Username</th><th>Sees</th><th>Status</th><th></th></tr>` + list.map(u=>{
      const self = u.uid === me.uid;
      const sees = u.role==="admin" ? `<span class="pill-s adm">All prices (admin)</span>`
        : `<select data-tier-for="${u.uid}">${["A","B","C"].map(t=>`<option ${t===u.tier?"selected":""}>${t}</option>`).join("")}</select>`;
      const status = u.active ? `<span class="pill-s on">Active</span>` : `<span class="pill-s off">Off</span>`;
      const act = self ? `<span style="color:var(--muted);font-size:12px">You</span>`
        : `<div class="acts"><button class="btn" data-toggle="${u.uid}" data-active="${u.active?1:0}">${u.active?"Switch off":"Switch on"}</button>`+
          `<button class="btn del" data-del="${u.uid}" data-name="${esc(u.username||"")}">Delete</button></div>`;
      return `<tr><td>${esc(u.name||"")}</td><td><code>${esc(u.username||"")}</code></td><td>${sees}</td><td>${status}</td><td style="text-align:right">${act}</td></tr>`;
    }).join("");
  } catch(err){ msg($("#usersMsg"), errText(err)); }
}
$("#usersTable").addEventListener("change", async e => {
  const s = e.target.closest("[data-tier-for]"); if(!s) return;
  try { await updateDoc(doc(db,"users",s.dataset.tierFor), {tier:s.value}); toast("Price list changed to " + s.value); }
  catch(err){ msg($("#usersMsg"), errText(err)); }
});
$("#usersTable").addEventListener("click", async e => {
  const d = e.target.closest("[data-del]");
  if (d) {
    if (!d.classList.contains("confirm")) {   // first click asks, second click deletes
      d.classList.add("confirm"); d.textContent = "Click again to delete";
      clearTimeout(d._t); d._t = setTimeout(()=>{ d.classList.remove("confirm"); d.textContent = "Delete"; }, 4000);
      return;
    }
    try { await deleteDoc(doc(db,"users",d.dataset.del)); toast("Login " + d.dataset.name + " deleted"); loadUsers(); }
    catch(err){ msg($("#usersMsg"), errText(err)); }
    return;
  }
  const b = e.target.closest("[data-toggle]"); if(!b) return;
  try { await updateDoc(doc(db,"users",b.dataset.toggle), {active: b.dataset.active !== "1"}); loadUsers(); }
  catch(err){ msg($("#usersMsg"), errText(err)); }
});
$("#aRole").addEventListener("change", e => $("#aTier").disabled = e.target.value === "admin");
$("#fAdd").addEventListener("submit", async e => {
  e.preventDefault(); msg($("#addMsg"));
  const u = $("#aUser").value.trim().toLowerCase();
  if (!validUser(u)) return msg($("#addMsg"), "Username: 3–30 characters, letters, numbers, dot, dash or underscore. No spaces.");
  if ($("#aPass").value.length < 8) return msg($("#addMsg"), "Password needs at least 8 characters.");
  $("#aBtn").disabled = true;
  try {
    const cred = await createUserWithEmailAndPassword(auth2, toEmail(u), $("#aPass").value);
    const uid = cred.user.uid; await signOut(auth2);
    const role = $("#aRole").value;
    await setDoc(doc(db,"users",uid), {name:$("#aName").value.trim(), username:u, role, tier: role==="admin" ? "A" : $("#aTier").value,
      active:true, mustChange:true, created:serverTimestamp(), createdBy:me.username});
    msg($("#addMsg"), `Login added. Username: ${u}. They will be asked to set their own password the first time they sign in.`, "ok");
    $("#fAdd").reset(); $("#aTier").disabled = false; loadUsers();
  } catch(err){ msg($("#addMsg"), errText(err)); }
  $("#aBtn").disabled = false;
});
async function loadPriceInfo(){
  try { const d = await getDoc(doc(db,"prices","A"));
    $("#priceInfo").textContent = d.exists() ? `Current prices: ${d.data().updated||"—"} · ${JSON.parse(d.data().rows).length.toLocaleString("en-IN")} items. Upload a new price file to replace them.` : "No prices uploaded yet. Upload the price file to start."; }
  catch(err){ msg($("#priceMsg"), errText(err)); }
}
$("#priceFile").addEventListener("change", async e => {
  const f = e.target.files[0]; if(!f) return; msg($("#priceMsg"));
  try {
    const data = JSON.parse(await f.text());
    const ok = ["A","B","C"].every(t => Array.isArray(data[t]) && data[t].length && data[t].length === data.A.length);
    if (!ok) throw {code:"bad-file", message:"This is not a valid price file."};
    for (const t of ["A","B","C"]) await setDoc(doc(db,"prices",t), {rows: JSON.stringify(data[t]), updated: data.updated || new Date().toLocaleDateString("en-IN"), at: serverTimestamp()});
    msg($("#priceMsg"), `Uploaded ${data.A.length.toLocaleString("en-IN")} items for Price A, B and C.`, "ok");
    e.target.value = ""; loadPriceInfo(); await loadPrices();
  } catch(err){ msg($("#priceMsg"), err.code==="bad-file" ? err.message : errText(err)); }
});
