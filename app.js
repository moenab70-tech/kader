'use strict';
const view = document.querySelector('#view');
const states = ['جديد','قيد التنفيذ','بانتظار ملاحظات','تعديلات','مسلّم','متوقف'];
const colors = ['#8EC5FF','#3B82C4','#C8A45D','#E3B972','#6FCF97','#EB8A8A'];
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const badge = status => `<span class="badge" style="--color:${colors[states.indexOf(status)] || "#bec4b8"}">${escape(status || "غير موثقة")}</span>`;
const options = values => values.map(v => `<option value="${escape(v)}">${escape(v)}</option>`).join('');
const unique = values => [...new Set(values)].sort((a,b)=>a.localeCompare(b,'ar'));
const empty = '<p>لا توجد نتائج مطابقة.</p>';
function safeURL(value) {
  try {
    const url = new URL(value);
    if (['http:','https:'].includes(url.protocol)) return url;
  } catch {}
  return null;
}
function requireFields(record, keys) {
  for (const key of keys.split(' ')) {
    if (typeof record?.[key] !== 'string') throw Error('تحقق من الحقل '+key+' في data.json.');
  }
}
function validate(data) {
  if (!Array.isArray(data.projects) || !Array.isArray(data.portfolio) || !Number.isFinite(Date.parse(data.updated_at))) throw Error('تحقق من projects وportfolio وupdated_at في data.json.');
  const tokens = new Set();
  for (const p of data.projects) {
    requireFields(p,'id token title requester requester_email type status priority start_date due_date current_version notes');
    if (!p.token.trim() || tokens.has(p.token) || (p.status && !states.includes(p.status))) throw Error('تحقق من حالة المشروع وتفرّد رمز الرابط في '+p.id);
    tokens.add(p.token);
    for (const r of p.revisions) {
      requireFields(r,'version date requested_by');
      for (const i of r.items) requireFields(i,'timecode change status');
    }
    for (const l of p.links) requireFields(l,'label url added from');
  }
  for (const w of data.portfolio) {
    requireFields(w,'title year category');
    if (typeof (w.video_url ?? w.youtube_url) !== 'string') throw Error('تحقق من الحقل video_url في data.json.');
  }
}
function dashboard(projects) {
  const active = projects.filter(p=> p.status && !['مسلّم','متوقف'].includes(p.status));
  const now = new Date();
  const today = Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
  const soon = active.filter(p=>{
    const days = (Date.parse(p.due_date)-today)/86400000;
    return days>=0 && days<=7;
  });
  const pending = projects.flatMap(p=>p.revisions.flatMap(r=>r.items)).filter(i=>i.status==='باقي').length;
  view.innerHTML = `<div class="stats">${[[active.length,'مشاريع شغّالة'],[pending,'تعديلات متبقية'],[soon.length,'تسليم خلال أسبوع']].map(([n,label])=>`<div class="stat"><strong>${n}</strong>${label}</div>`).join('')}</div>
    <h2>المشاريع</h2><div class="tools"><input type="search" aria-label="بحث في المشاريع" placeholder="ابحث باسم المشروع أو رقمه أو الجهة…"><select aria-label="الحالة"><option value="">كل الحالات</option>${options(states)}</select><select aria-label="صاحب الطلب"><option value="">كل الجهات</option>${options(unique(projects.map(p=>p.requester)))}</select></div><div class="grid"></div>`;
  const [query,status,owner] = view.querySelectorAll('input,select');
  function draw() {
    const matches = projects.filter(p=>(!status.value || p.status===status.value) && (!owner.value || p.requester===owner.value) && [p.title,p.id,p.requester].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()));
    view.querySelector('.grid').innerHTML = matches.map(p=>`<article><div class="row">${badge(p.status)}<small dir="ltr">${escape(p.id)}</small></div><h3>${escape(p.title)}</h3><div class="meta">${escape(p.type)} · ${escape(p.requester || "—")}</div><footer class="row"><small>التسليم <bdi>${escape(p.due_date || "—")}</bdi></small><a href="project.html?t=${encodeURIComponent(p.token)}">تفاصيل المشروع ←</a></footer></article>`).join('') || empty;
  }
  query.oninput = status.onchange = owner.onchange = draw;
  draw();
}
function project(projects) {
  const token = new URLSearchParams(location.search).get('t');
  const p = projects.find(p=>p.token===token);
  if (!p) {view.textContent='تعذّر العثور على المشروع. تحقق من رابط المتابعة المرسل إليك.';return;}
  document.querySelector('h1').textContent=p.title;
  const progress=[5,40,75,85,100,null][states.indexOf(p.status)];
  const revisions=[...p.revisions].sort((a,b)=>b.version.localeCompare(a.version,'en',{numeric:true}) || b.date.localeCompare(a.date));
  view.innerHTML=`<div class="panel"><div class="row">${badge(p.status)}<small>${escape(p.id)}</small></div><p>${escape(p.requester || "—")} · ${escape(p.type)} · الأولوية ${escape(p.priority || "—")}</p><p>البدء <bdi>${escape(p.start_date || "—")}</bdi>　 التسليم <bdi>${escape(p.due_date || "—")}</bdi>　 النسخة <bdi>${escape(p.current_version || "—")}</bdi></p><label ${p.status ? "" : "hidden"}>تقدم تقديري حسب الحالة ${progress===null?'• متوقف':progress+'٪'}<progress max="100" ${progress===null?'':'value="'+progress+'"'}></progress></label><p>${escape(p.notes)}</p></div><h2>سجل التعديلات</h2>${revisions.map(r=>`<article class="panel"><div class="row"><b>${escape(r.version)}</b><small>${escape(r.date)} · ${escape(r.requested_by)}</small></div><ul>${r.items.map(i=>`<li><bdi>${escape(i.timecode)}</bdi> ${escape(i.change)} · <strong>${escape(i.status)}</strong></li>`).join('')}</ul></article>`).join('') || '<p>لا توجد تعديلات مسجلة.</p>'}<h2>روابط المشروع</h2>${p.links.map(l=>`<div class="panel row">${safeURL(l.url)?`<a href="${escape(l.url)}" target="_blank" rel="noopener noreferrer">${escape(l.label)} ↗</a>`:escape(l.label)+' (رابط غير صالح)'}<small>${escape(l.added)} · ${escape(l.from)}</small></div>`).join('') || '<p>لا توجد روابط مضافة.</p>'}`;
}
function videoID(raw) {
  const u=safeURL(raw);
  if (!u) return '';
  const parts=u.pathname.split('/');
  const id=u.hostname==='youtu.be'?parts[1]:['www.youtube.com','youtube.com','m.youtube.com'].includes(u.hostname)?(u.searchParams.get('v') || (['embed','shorts','live'].includes(parts[1]) && parts[2])):'';
  return /^[A-Za-z0-9_-]{11}$/.test(id || '')?id:'';
}
function portfolio(works) {
  view.innerHTML=`<h2>الأعمال المنشورة</h2><select aria-label="تصنيف العمل"><option value="">كل التصنيفات</option>${options(unique(works.map(w=>w.category)))}</select><div class="grid"></div>`;
  const category=view.querySelector('select');
  function draw() {
    view.querySelector('.grid').innerHTML=works.filter(w=>!category.value || category.value===w.category).map(w=>{
      const raw=w.video_url ?? w.youtube_url;
      const link=safeURL(raw);
      const id=videoID(raw);
      const thumb=safeURL(w.thumbnail || '')?.href || (id && 'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg');
      const host=link?link.hostname:'';
      const where=id?'يوتيوب':/1drv\.ms|onedrive|sharepoint/i.test(host)?'OneDrive':'الرابط';
      const media=thumb?`<img loading="lazy" alt="" src="${escape(thumb)}">`:'<div class="poster" aria-hidden="true">▶</div>';
      return `<article>${media}<small>${escape(w.category)} · <bdi>${escape(w.year)}</bdi></small><h3>${escape(w.title)}</h3>${link?`<a class="btn" href="${escape(link.href)}" target="_blank" rel="noopener noreferrer">مشاهدة على ${where} ↗</a>`:'رابط الفيديو غير صالح'}</article>`;
    }).join('') || empty;
  }
  category.onchange=draw;
  draw();
}
async function load() {
  try {
    const response=await fetch('./data.json',{cache:'no-store'});
    if (!response.ok) throw Error('تعذّر تحميل ملف data.json ('+response.status+').');
    const data=await response.json();
    validate(data);
    document.querySelector('#updated').textContent='آخر تحديث · '+new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Riyadh'}).format(new Date(data.updated_at))+' بتوقيت الرياض';
    switch(document.body.dataset.page) {
      case 'project': project(data.projects);break;
      case 'portfolio': portfolio(data.portfolio);break;
      default: dashboard(data.projects);
    }
  } catch(error) {
    view.setAttribute('role','alert');
    view.textContent=error instanceof SyntaxError?'تعذّرت قراءة data.json. تحقق من الفواصل وعلامات الاقتباس.':error instanceof TypeError?'تعذّر عرض البيانات. تحقق من الاتصال وبنية القوائم في data.json وافتح الموقع عبر HTTP.':error.message;
  }
}
load();
