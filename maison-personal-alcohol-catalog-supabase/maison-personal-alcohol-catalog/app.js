// Supabase: database cloud condiviso tra tutti i dispositivi.
const SUPABASE_URL = "https://qtfzsalkthpucovcmxls.supabase.co";
const SUPABASE_KEY = "sb_publishable_UFiLUqNM09pjjviUO0YJ5Q_3pgG55ml";
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let products = [];
let currentSession = null;
let cloudChannel = null;
let compareIds = [];
let currentImageData = "";
let toastTimer;

async function loadCloudProducts(){
  const { data, error } = await supabaseClient.from("products").select("data");
  if(error) throw error;
  products = (data || []).map(row => row.data).filter(Boolean);
  renderAll();
}

// Salva lo stato completo del catalogo. Le modifiche sono consentite solo agli utenti autenticati.
async function persist(){
  if(!currentSession){
    toast("Per modificare il catalogo devi prima accedere.");
    await loadCloudProducts().catch(err => console.error(err));
    return;
  }
  renderAll();
  try {
    const { data: existing, error: readError } = await supabaseClient.from("products").select("id");
    if(readError) throw readError;
    if(products.length){
      const rows = products.map(p => ({ id: p.id, data: p }));
      const { error } = await supabaseClient.from("products").upsert(rows, { onConflict: "id" });
      if(error) throw error;
    }
    const keep = new Set(products.map(p => p.id));
    const removed = (existing || []).map(row => row.id).filter(id => !keep.has(id));
    if(removed.length){
      const { error } = await supabaseClient.from("products").delete().in("id", removed);
      if(error) throw error;
    }
    toast("Catalogo sincronizzato con Supabase.");
  } catch(error){
    console.error("Errore Supabase:", error);
    toast("Errore nel salvataggio cloud: " + (error.message || "controlla tabella e permessi"));
    await loadCloudProducts().catch(err => console.error(err));
  }
}

function updateCloudStatus(){
  const badge = document.getElementById("cloud-status");
  const authButton = document.getElementById("auth-button");
  if(currentSession){
    badge.textContent = "Cloud · " + (currentSession.user.email || "Connesso");
    badge.classList.add("cloud-connected");
    authButton.textContent = "Esci";
  } else {
    badge.textContent = "Cloud · sola lettura";
    badge.classList.remove("cloud-connected");
    authButton.textContent = "Accedi";
  }
}

async function initCloud(){
  try {
    const { data, error } = await supabaseClient.auth.getSession();
    if(error) throw error;
    currentSession = data.session;
    updateCloudStatus();
    await loadCloudProducts();
    supabaseClient.auth.onAuthStateChange(async (_event, session) => {
      currentSession = session;
      updateCloudStatus();
      try { await loadCloudProducts(); } catch(error){ console.error(error); toast("Impossibile caricare i prodotti dal cloud."); }
    });
    if(cloudChannel) await supabaseClient.removeChannel(cloudChannel);
    cloudChannel = supabaseClient.channel("products-live-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "products" }, async () => {
        try { await loadCloudProducts(); } catch(error){ console.error(error); }
      }).subscribe();
  } catch(error){
    console.error("Inizializzazione Supabase:", error);
    toast("Connessione Supabase non riuscita. Verifica la tabella products e la configurazione.");
  }
}
function money(value){ return "CHF " + Number(value || 0).toLocaleString("it-CH",{minimumFractionDigits:2,maximumFractionDigits:2}); }
function esc(s=""){ return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function priceOf(p){ return Number(p.referencePrice ?? (p.vendors||[]).map(v=>Number(v.price)).filter(n=>Number.isFinite(n)&&n>0).sort((a,b)=>a-b)[0] ?? 0); }
function bestVendor(p){ return (p.vendors||[]).filter(v=>v.name && Number(v.price)>0).sort((a,b)=>Number(a.price)-Number(b.price))[0] || null; }
function totalBy(status){ return products.filter(p=>p.status===status).reduce((s,p)=>s+priceOf(p),0); }
function toast(msg){ const el=document.getElementById("toast");el.textContent=msg;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2600); }
function placeholder(name){ return `<div class="image-placeholder">${esc((name||"M").trim().charAt(0).toUpperCase())}</div>`; }
function imageMarkup(p,cls="product-image"){ return `<div class="${cls}">${p.image?`<img src="${esc(p.image)}" alt="${esc(p.name)}" onerror="this.style.display='none';this.parentElement.insertAdjacentHTML('beforeend','${placeholder(p.name).replace(/'/g,"&#39;")}')">`:placeholder(p.name)}</div>`; }

function productCard(p){
 const price=priceOf(p), best=bestVendor(p);
 return `<article class="product-card">
  <div class="product-image">${p.image?`<img src="${esc(p.image)}" alt="${esc(p.name)}" onerror="this.style.display='none'">`:placeholder(p.name)}
   <span class="card-status ${p.status==="bought"?"bought":""}">${p.status==="bought"?"ACQUISTATO":"DA ACQUISTARE"}</span>
   <button class="heart-btn ${p.favorite?"active":""}" data-action="favorite" data-id="${p.id}" title="Preferito">${p.favorite?"♥":"♡"}</button>
  </div>
  <div class="card-content"><div class="card-category">${esc(p.category||"Senza categoria")}</div>
   <div class="card-title" title="${esc(p.name)}">${esc(p.name)}</div><div class="card-brand">${esc(p.brand||"Marca non specificata")}</div>
   <div class="card-meta"><span>${p.volume?esc(p.volume)+" ml":"— ml"}</span><span>${p.abv?esc(p.abv)+"% vol":"— % vol"}</span></div>
   <div class="card-bottom"><div><div class="card-price">${money(price)}</div>${best?`<small style="font-size:8px;color:#8f8b80">${esc(best.name)}</small>`:""}</div>
    <div class="card-actions"><button class="mini-btn" data-action="details" data-id="${p.id}">Dettagli</button><button class="mini-btn" data-action="edit" data-id="${p.id}" title="Modifica">✎</button><button class="mini-btn" data-action="duplicate" data-id="${p.id}" title="Duplica">⧉</button><button class="mini-btn" data-action="delete" data-id="${p.id}" title="Elimina">×</button></div>
   </div>
  </div></article>`;
}
function renderAll(){ renderDashboard();renderCatalog();renderFavorites();renderShopping();renderCompare();renderBudget();document.getElementById("nav-count").textContent=products.length; }
function renderDashboard(){
 const bought=products.filter(p=>p.status==="bought").length,pending=products.length-bought,favs=products.filter(p=>p.favorite).length;
 document.getElementById("stat-total").textContent=products.length;document.getElementById("stat-bought").textContent=bought;document.getElementById("stat-pending").textContent=pending;document.getElementById("stat-favs").textContent=favs;
 document.getElementById("stat-planned").textContent=money(totalBy("pending"));document.getElementById("stat-spent").textContent=money(totalBy("bought"));
 const recent=[...products].sort((a,b)=>b.createdAt-a.createdAt).slice(0,3);
 document.getElementById("recent-grid").innerHTML=recent.map(productCard).join("");
 document.getElementById("recent-empty").classList.toggle("hidden",products.length>0);
}
function renderCatalog(){
 const q=document.getElementById("search").value.toLowerCase().trim(),cat=document.getElementById("filter-category").value,status=document.getElementById("filter-status").value,sort=document.getElementById("sort").value;
 const min=Number(document.getElementById("min-price").value),max=Number(document.getElementById("max-price").value),abv=Number(document.getElementById("min-abv").value),fav=document.getElementById("only-favs").checked;
 let arr=products.filter(p=>(!q||[p.name,p.brand,p.category,p.description,p.country].join(" ").toLowerCase().includes(q))&&(!cat||p.category===cat)&&(!status||p.status===status)&&(!fav||p.favorite)&&(!document.getElementById("min-price").value||priceOf(p)>=min)&&(!document.getElementById("max-price").value||priceOf(p)<=max)&&(!document.getElementById("min-abv").value||Number(p.abv)>=abv));
 arr.sort((a,b)=>sort==="name"?a.name.localeCompare(b.name):sort==="price-asc"?priceOf(a)-priceOf(b):sort==="price-desc"?priceOf(b)-priceOf(a):sort==="abv"?Number(b.abv||0)-Number(a.abv||0):sort==="volume"?Number(b.volume||0)-Number(a.volume||0):b.createdAt-a.createdAt);
 document.getElementById("catalog-grid").innerHTML=arr.map(productCard).join("");document.getElementById("result-count").textContent=`${arr.length} prodotti`;document.getElementById("catalog-empty").classList.toggle("hidden",arr.length>0);
 const categories=[...new Set(products.map(p=>p.category).filter(Boolean))].sort();const select=document.getElementById("filter-category"),old=select.value;select.innerHTML='<option value="">Tutte le categorie</option>'+categories.map(c=>`<option>${esc(c)}</option>`).join("");select.value=categories.includes(old)?old:"";
 const compare=document.getElementById("compare-select"),oldCompare=compare.value;compare.innerHTML='<option value="">Seleziona un prodotto da aggiungere</option>'+products.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join("");compare.value=products.some(p=>p.id===oldCompare)?oldCompare:"";
}
function renderFavorites(){const arr=products.filter(p=>p.favorite);document.getElementById("favorites-grid").innerHTML=arr.map(productCard).join("");document.getElementById("favorites-empty").classList.toggle("hidden",arr.length>0);}
function renderShopping(){const arr=products.filter(p=>p.status==="pending");document.getElementById("shopping-grid").innerHTML=arr.map(productCard).join("");document.getElementById("shopping-empty").classList.toggle("hidden",arr.length>0);document.getElementById("shopping-count").textContent=arr.length;document.getElementById("shopping-total").textContent=money(totalBy("pending"));}
function renderCompare(){
 const arr=compareIds.map(id=>products.find(p=>p.id===id)).filter(Boolean);document.getElementById("compare-body").innerHTML=arr.map(p=>`<tr><td><strong>${esc(p.name)}</strong><br><small>${esc(p.brand||"")}</small></td><td>${money(priceOf(p))}</td><td>${p.volume?esc(p.volume)+" ml":"—"}</td><td>${p.abv?esc(p.abv)+"%":"—"}</td><td>${p.volume?money(priceOf(p)/(Number(p.volume)/1000)):"—"}</td><td><button class="mini-btn" data-action="remove-compare" data-id="${p.id}">Rimuovi</button></td></tr>`).join("");
 document.getElementById("compare-empty").classList.toggle("hidden",arr.length>0);
 const vendors=arr.flatMap(p=>(p.vendors||[]).filter(v=>v.name&&Number(v.price)>0).map(v=>({...v,product:p.name})));
 vendors.sort((a,b)=>Number(a.price)-Number(b.price));
 document.getElementById("vendor-comparison").innerHTML=vendors.length?vendors.map((v,i)=>`<div class="vendor-row ${i===0?"best":""}"><div><b>${esc(v.name)}</b><small>${esc(v.product)} ${i===0?"· Prezzo migliore":""}</small></div><strong>${money(v.price)}</strong></div>`).join(""):'<p class="muted">Aggiungi rivenditori ai prodotti per visualizzare le offerte.</p>';
}
function renderBudget(){
 const bought=products.filter(p=>p.status==="bought").length,pending=products.length-bought,total=products.reduce((s,p)=>s+priceOf(p),0),spent=totalBy("bought"),planned=totalBy("pending");
 document.getElementById("budget-all").textContent=money(total);document.getElementById("budget-pending").textContent=money(planned);document.getElementById("budget-bought").textContent=money(spent);
 const bPct=products.length?bought/products.length*100:0;document.getElementById("budget-bar-bought").style.width=bPct+"%";document.getElementById("budget-bar-pending").style.width=(100-bPct)+"%";
 ["budget-bought-count","budget-bought-count2"].forEach(id=>document.getElementById(id).textContent=bought);["budget-pending-count","budget-pending-count2"].forEach(id=>document.getElementById(id).textContent=pending);
 document.getElementById("budget-total-count").textContent=products.length;document.getElementById("budget-favs-count").textContent=products.filter(p=>p.favorite).length;
}

function showPage(page){
 document.querySelectorAll(".page").forEach(el=>el.classList.toggle("active",el.id==="page-"+page));
 document.querySelectorAll(".nav-link").forEach(el=>el.classList.toggle("active",el.dataset.page===page));
 const labels={dashboard:"Dashboard",catalog:"Catalogo",favorites:"Preferiti",shopping:"Lista acquisti",compare:"Confronto prezzi",budget:"Budget"};
 document.getElementById("crumb").textContent=labels[page]||"Dashboard";document.getElementById("sidebar").classList.remove("open");window.scrollTo(0,0);
}
function openModal(id){document.getElementById(id).classList.remove("hidden");document.body.style.overflow="hidden";}
function closeModals(){document.querySelectorAll(".modal-backdrop").forEach(m=>m.classList.add("hidden"));document.body.style.overflow="";}
function resetForm(){document.getElementById("product-form").reset();document.getElementById("product-id").value="";document.getElementById("modal-title").textContent="Aggiungi prodotto";document.getElementById("modal-eyebrow").textContent="NUOVO ELEMENTO";document.getElementById("vendor-fields").innerHTML="";currentImageData="";addVendorField();document.getElementById("p-upload").value="";}
function addVendorField(v={}){const wrap=document.getElementById("vendor-fields");if(wrap.children.length>=3){toast("Puoi inserire al massimo 3 rivenditori.");return;}const n=wrap.children.length+1;const fs=document.createElement("fieldset");fs.className="vendor-fields";fs.innerHTML=`<legend>RIVENDITORE ${n}</legend><input class="v-name" placeholder="Nome negozio" maxlength="70" value="${esc(v.name||"")}"><input class="v-url" type="url" placeholder="https://link-prodotto..." value="${esc(v.url||"")}"><input class="v-price" type="number" min="0" step=".01" placeholder="CHF" value="${v.price??""}"><button type="button" class="remove-vendor" title="Rimuovi">×</button>`;fs.querySelector(".remove-vendor").onclick=()=>{fs.remove();[...wrap.children].forEach((el,i)=>el.querySelector("legend").textContent="RIVENDITORE "+(i+1));};wrap.appendChild(fs);}
function openProduct(id=null){
 if(!currentSession){toast("Accedi per aggiungere o modificare prodotti.");return;}
 resetForm();if(id){const p=products.find(x=>x.id===id);if(!p)return;document.getElementById("modal-title").textContent="Modifica prodotto";document.getElementById("modal-eyebrow").textContent="MODIFICA ELEMENTO";document.getElementById("product-id").value=p.id;
 const map={name:"p-name",brand:"p-brand",category:"p-category",country:"p-country",description:"p-description",notes:"p-notes",abv:"p-abv",volume:"p-volume",status:"p-status"};Object.entries(map).forEach(([k,v])=>document.getElementById(v).value=p[k]??"");document.getElementById("p-favorite").checked=!!p.favorite;document.getElementById("p-image").value=p.image?.startsWith("data:")?"":p.image||"";currentImageData=p.image?.startsWith("data:")?p.image:"";document.getElementById("vendor-fields").innerHTML="";(p.vendors||[]).forEach(v=>addVendorField(v));}
 openModal("product-modal");
}
document.getElementById("product-form").addEventListener("submit",e=>{
 e.preventDefault();const id=document.getElementById("product-id").value;const vendors=[...document.querySelectorAll("#vendor-fields fieldset")].map(fs=>({name:fs.querySelector(".v-name").value.trim(),url:fs.querySelector(".v-url").value.trim(),price:Number(fs.querySelector(".v-price").value)||0})).filter(v=>v.name||v.url||v.price);
 if(vendors.some(v=>(v.url&&!/^https?:\/\//i.test(v.url)))){toast("I link dei rivenditori devono iniziare con http:// o https://");return;}
 const old=products.find(p=>p.id===id);const p={id:id||crypto.randomUUID(),name:document.getElementById("p-name").value.trim(),brand:document.getElementById("p-brand").value.trim(),category:document.getElementById("p-category").value,country:document.getElementById("p-country").value.trim(),image:currentImageData||document.getElementById("p-image").value.trim(),description:document.getElementById("p-description").value.trim(),notes:document.getElementById("p-notes").value.trim(),abv:Number(document.getElementById("p-abv").value)||null,volume:Number(document.getElementById("p-volume").value)||null,status:document.getElementById("p-status").value,favorite:document.getElementById("p-favorite").checked,vendors,referencePrice:vendors.filter(v=>v.price>0).sort((a,b)=>a.price-b.price)[0]?.price??old?.referencePrice??0,createdAt:old?.createdAt||Date.now()};
 if(old){products=products.map(x=>x.id===id?p:x);toast("Prodotto aggiornato.");}else{products.unshift(p);toast("Prodotto aggiunto al catalogo.");}
 closeModals();persist();
});
document.getElementById("p-upload").addEventListener("change",e=>{const f=e.target.files[0];if(!f)return;if(f.size>1500000){toast("Immagine troppo grande: massimo 1,5 MB.");e.target.value="";return;}const reader=new FileReader();reader.onload=()=>{currentImageData=reader.result;document.getElementById("p-image").value="";};reader.readAsDataURL(f);});
document.getElementById("p-image").addEventListener("input",()=>{if(document.getElementById("p-image").value)currentImageData="";});
document.getElementById("add-vendor").onclick=()=>addVendorField();

function showDetails(id){const p=products.find(x=>x.id===id);if(!p)return;const best=bestVendor(p),prices=(p.vendors||[]).filter(v=>Number(v.price)>0).map(v=>Number(v.price));const diff=prices.length>1?Math.max(...prices)-Math.min(...prices):0;
 document.getElementById("detail-content").innerHTML=`<div class="detail-hero"><div class="detail-image">${p.image?`<img src="${esc(p.image)}" alt="${esc(p.name)}">`:placeholder(p.name)}</div><div><div class="card-category">${esc(p.category||"Senza categoria")}</div><h2 class="detail-title">${esc(p.name)}</h2><div class="card-brand">${esc(p.brand||"")}</div><div class="detail-price">${money(priceOf(p))}</div><div class="detail-specs"><span>${p.volume?esc(p.volume)+" ml":"Volume —"}</span><span>${p.abv?esc(p.abv)+"% vol":"Gradazione —"}</span><span>${esc(p.country||"Origine —")}</span></div><span class="card-status ${p.status==="bought"?"bought":""}">${p.status==="bought"?"ACQUISTATO":"DA ACQUISTARE"}</span></div></div>
 <div class="detail-vendors"><h3>Rivenditori</h3>${(p.vendors||[]).filter(v=>v.name||v.url||v.price).length?(p.vendors||[]).filter(v=>v.name||v.url||v.price).map(v=>`<div class="vendor-row ${best&&v.name===best.name&&Number(v.price)===Number(best.price)?"best":""}"><div><b>${esc(v.name||"Negozio")}</b><small>${best&&v.name===best.name&&Number(v.price)===Number(best.price)?"Prezzo migliore":""} ${v.url?`· <a href="${esc(v.url)}" target="_blank" rel="noopener" style="color:#c9aa70">Apri rivenditore ↗</a>`:""}</small></div><strong>${money(v.price)}</strong></div>`).join(""):'<p class="muted">Nessun rivenditore inserito.</p>'}${diff?`<p class="muted">Differenza tra prezzo più alto e più basso: <b>${money(diff)}</b></p>`:""}</div>
 <div class="detail-vendors"><h3>Descrizione</h3><p class="detail-copy">${esc(p.description||"Nessuna descrizione.")}</p><h3>Note personali</h3><p class="detail-copy">${esc(p.notes||"Nessuna nota.")}</p></div>
 <div class="modal-actions"><button class="subtle-btn" data-action="edit" data-id="${p.id}">Modifica</button><button class="primary-btn" data-action="toggle-status" data-id="${p.id}">${p.status==="bought"?"Segna da acquistare":"Segna acquistato"}</button></div>`;
 openModal("detail-modal");
}
function action(action,id){
 const p=products.find(x=>x.id===id);
 if(["favorite","edit","toggle-status","duplicate","delete"].includes(action) && !currentSession){toast("Accedi per modificare il catalogo.");return;}
 if(action==="favorite"&&p){p.favorite=!p.favorite;persist();}
 if(action==="edit"&&p){closeModals();openProduct(id);}
 if(action==="details")showDetails(id);
 if(action==="toggle-status"&&p){p.status=p.status==="bought"?"pending":"bought";closeModals();persist();toast("Stato del prodotto aggiornato.");}
 if(action==="remove-compare"){compareIds=compareIds.filter(x=>x!==id);renderCompare();}
 if(action==="duplicate"&&p){const copy={...p,id:crypto.randomUUID(),name:p.name+" (copia)",createdAt:Date.now(),vendors:(p.vendors||[]).map(v=>({...v}))};products.unshift(copy);persist();toast("Prodotto duplicato.");}
 if(action==="delete"&&p){if(confirm(`Eliminare “${p.name}” dal catalogo?`)){products=products.filter(x=>x.id!==id);compareIds=compareIds.filter(x=>x!==id);persist();toast("Prodotto eliminato.");}}
}
document.addEventListener("click",e=>{
 const a=e.target.closest("[data-action]");if(a){action(a.dataset.action,a.dataset.id);return;}
 const close=e.target.closest("[data-close]");if(close){closeModals();return;}
 const goto=e.target.closest("[data-goto]");if(goto){showPage(goto.dataset.goto);return;}
 const nav=e.target.closest("[data-page]");if(nav){showPage(nav.dataset.page);return;}
});
document.querySelectorAll(".modal-backdrop").forEach(el=>el.addEventListener("click",e=>{if(e.target===el)closeModals();}));
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeModals();});
["add-top","add-catalog","add-first"].forEach(id=>document.getElementById(id).addEventListener("click",()=>openProduct()));
document.getElementById("mobile-menu").onclick=()=>document.getElementById("sidebar").classList.toggle("open");
["search","filter-category","filter-status","sort","min-price","max-price","min-abv","only-favs"].forEach(id=>document.getElementById(id).addEventListener("input",renderCatalog));
document.getElementById("clear-filters").onclick=()=>{["search","filter-category","filter-status","min-price","max-price","min-abv"].forEach(id=>document.getElementById(id).value="");document.getElementById("sort").value="newest";document.getElementById("only-favs").checked=false;renderCatalog();};
document.getElementById("compare-add").onclick=()=>{const id=document.getElementById("compare-select").value;if(!id){toast("Seleziona un prodotto.");return;}if(compareIds.includes(id)){toast("Prodotto già presente nel confronto.");return;}compareIds.push(id);renderCompare();};
function exportJSON(){const data={app:"Maison Personal Catalog",version:1,exportedAt:new Date().toISOString(),products};const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="maison-catalog-backup.json";a.click();URL.revokeObjectURL(url);toast("Backup JSON esportato.");}
document.getElementById("export-side").onclick=exportJSON;
document.getElementById("import-btn").onclick=()=>{if(!currentSession){toast("Accedi per importare un catalogo.");return;}document.getElementById("import-file").click();};
document.getElementById("import-file").addEventListener("change",async e=>{const file=e.target.files[0];if(!file)return;try{const data=JSON.parse(await file.text());const arr=Array.isArray(data)?data:data.products;if(!Array.isArray(arr))throw new Error("Formato non valido");if(!confirm(`Importare ${arr.length} prodotti? I dati attuali verranno sostituiti.`))return;products=arr.map(p=>({...p,id:p.id||crypto.randomUUID(),vendors:Array.isArray(p.vendors)?p.vendors.slice(0,3):[],createdAt:p.createdAt||Date.now()}));persist();toast("Dati JSON importati.");}catch(err){toast("File JSON non valido.");}e.target.value="";});

// Accesso amministratore (crea prima l'utente in Supabase Authentication > Users).
document.getElementById("auth-button").addEventListener("click", async () => {
  if(currentSession){
    const { error } = await supabaseClient.auth.signOut();
    if(error) toast("Errore durante la disconnessione: " + error.message);
    else toast("Disconnesso.");
  } else {
    document.getElementById("auth-modal").classList.remove("hidden");
    document.body.style.overflow="hidden";
  }
});
document.getElementById("auth-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const email=document.getElementById("auth-email").value.trim();
  const password=document.getElementById("auth-password").value;
  const submit=document.getElementById("auth-submit");
  submit.disabled=true; submit.textContent="Accesso...";
  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  submit.disabled=false; submit.textContent="Accedi";
  if(error){toast("Accesso non riuscito: " + error.message);return;}
  document.getElementById("auth-form").reset();
  closeModals(); toast("Accesso effettuato.");
});

document.getElementById("today").textContent=new Intl.DateTimeFormat("it-CH",{day:"2-digit",month:"long",year:"numeric"}).format(new Date());
initCloud();
