// The phone's page. Everything from a to-do goes in as text, never as HTML.
const STYLE = `
:root{color-scheme:light dark;--bg:light-dark(#f6f4eb,#0b0e12);--card:light-dark(#fff,#1b2229);--soft:light-dark(#ece8db,#12171c);--ink:light-dark(#0e1217,#f6f4eb);--ink2:light-dark(#55585a,#a3a6a3);--line:light-dark(#dedacb,#2b3239);--act:#43e5b9;--bad:light-dark(#b3372c,#f46f64)}
*{box-sizing:border-box;min-width:0}[hidden]{display:none!important}
html,body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.4 -apple-system,system-ui,sans-serif;-webkit-text-size-adjust:100%}
button,input,select{font:inherit;color:inherit}button{background:none;border:0;padding:0;text-align:left}
:focus-visible{outline:2px solid var(--act);outline-offset:2px}
header{position:sticky;top:0;z-index:2;background:var(--bg);padding:calc(env(safe-area-inset-top,0px) + 10px) 16px 0;border-bottom:1px solid var(--line)}
.top{display:flex;align-items:center;gap:10px}.top svg{width:28px;height:28px;flex:none;fill:currentColor}
select{flex:1;height:44px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:var(--card);font-weight:600;text-overflow:ellipsis}
nav{display:flex;gap:6px;overflow-x:auto;margin:10px -16px 0;padding:0 16px 10px;scrollbar-width:none}nav::-webkit-scrollbar{display:none}
nav button{flex:none;height:36px;padding:0 12px;border-radius:18px;background:var(--soft);color:var(--ink2);font-size:15px}
nav button[aria-pressed=true]{background:var(--ink);color:var(--bg);font-weight:600}
main{padding:12px 16px calc(env(safe-area-inset-bottom,0px) + 92px)}
.card{display:block;width:100%;margin-bottom:8px;padding:12px 14px;border-radius:12px;background:var(--card);border:1px solid var(--line)}
.card b{display:block;font-weight:500;overflow-wrap:anywhere}.meta{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:6px;color:var(--ink2);font-size:14px}
.empty{padding:40px 0;text-align:center;color:var(--ink2)}
form{position:fixed;inset:auto 0 0;display:flex;gap:8px;padding:10px 16px calc(env(safe-area-inset-bottom,0px) + 10px);background:var(--bg);border-top:1px solid var(--line)}
input{flex:1;height:48px;padding:0 14px;border:1px solid var(--line);border-radius:12px;background:var(--card)}
.main{height:48px;padding:0 18px;border-radius:12px;background:var(--act);color:#0e1217;font-weight:600;text-align:center}
#note{position:fixed;left:16px;right:16px;bottom:calc(env(safe-area-inset-bottom,0px) + 80px);z-index:5;padding:12px 14px;border-radius:12px;background:var(--ink);color:var(--bg)}
dialog{width:100%;max-width:640px;max-height:88dvh;margin:auto auto 0;padding:18px 16px calc(env(safe-area-inset-bottom,0px) + 18px);border:0;border-radius:18px 18px 0 0;background:var(--bg);color:var(--ink);overflow:auto}
dialog::backdrop{background:#0008}h1{margin:0 0 4px;font-size:20px;line-height:1.3;overflow-wrap:anywhere}
h2{margin:18px 0 8px;font-size:14px;color:var(--ink2);font-weight:600}
.moves{display:flex;flex-wrap:wrap;gap:8px}.moves button{height:44px;padding:0 14px;border-radius:12px;background:var(--soft)}
.moves button[aria-pressed=true]{background:var(--ink);color:var(--bg);font-weight:600}
.text{white-space:pre-wrap;overflow-wrap:anywhere;margin:0}.hint{color:var(--ink2);font-size:14px;margin:8px 0 0}
.row{display:flex;gap:8px;margin-top:20px}.row>*{flex:1;display:grid;place-items:center;height:48px;border-radius:12px;background:var(--soft);color:inherit;text-decoration:none}
`

const SCRIPT = `
const $=(id)=>document.getElementById(id)
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
const keep=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch{return null}}
let data=null,last='',open=null,project=keep('project')||'',column=keep('column')||'',noteTimer
function note(text){clearTimeout(noteTimer);$('note').textContent=text;$('note').hidden=false;noteTimer=setTimeout(()=>{$('note').hidden=true},4000)}
function take(text){if(text===last)return;last=text;data=JSON.parse(text);draw()}
async function load(){try{const r=await fetch('board');if(!r.ok)throw 0;take(await r.text());$('off').hidden=true}catch{$('off').hidden=false}}
async function send(path,value){try{const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(value)});const text=await r.text();if(!r.ok){let m='';try{m=JSON.parse(text).error}catch{}note(m||'That did not work.');return false}take(text);return true}catch{note('Your computer did not answer. Is it awake, with Orca open?');return false}}
const inProject=()=>data.todos.filter(t=>!project||(t.project||'').toLowerCase()===project.toLowerCase())
function draw(){
  const names=data.projects.map(p=>p.name)
  if(project&&!names.some(n=>n.toLowerCase()===project.toLowerCase()))project=''
  if(!data.columns.some(c=>c.status===column)){const mine=inProject();column=(data.columns.find(c=>c.status!=='done'&&mine.some(t=>t.status===c.status))||data.columns[0]).status}
  const pick=$('project');pick.replaceChildren(...['',...names].map(n=>{const o=el('option','',n||'All work');o.value=n;o.selected=n===project;return o}))
  const todos=inProject()
  $('columns').replaceChildren(...data.columns.map(c=>{const b=el('button','',c.name+'  '+todos.filter(t=>t.status===c.status).length);b.setAttribute('aria-pressed',String(c.status===column));b.onclick=()=>{column=c.status;keep('column',column);draw()};return b}))
  const shown=todos.filter(t=>t.status===column).sort((a,b)=>a.order-b.order)
  $('list').replaceChildren(...shown.map(t=>{const b=el('button','card');b.append(el('b','',t.title));const m=el('div','meta');const bits=[t.ref,project?'':t.project,t.priority,t.size,...t.tags,...t.assignees].filter(Boolean);m.append(...bits.map(x=>el('span','',x)));b.append(m);b.onclick=()=>show(t.id);return b}))
  if(!shown.length)$('list').append(el('p','empty','Nothing here.'))
  if(open)show(open)
}
function show(id){
  const t=data.todos.find(x=>x.id===id),d=$('sheet')
  if(!t){open=null;d.close();return}
  open=id
  const link=t.links.find(h=>/^https?:\\/\\//.test(h)&&/\\/(issues|work_items)\\/\\d+/.test(h))
  const moves=el('div','moves')
  moves.append(...data.columns.filter(c=>!c.locked||c.status===t.status).map(c=>{const b=el('button','',c.name);b.setAttribute('aria-pressed',String(c.status===t.status));b.onclick=()=>{if(c.status!==t.status)send('move',{id,status:c.status})};return b}))
  const parts=[el('h1','',t.title),el('div','meta',[t.ref,t.project,t.priority,t.size,...t.tags,...t.assignees].filter(Boolean).join(' · ')),el('h2','','Column'),moves]
  if(link)parts.push(el('p','hint','This moves it on your board. The issue itself stays as it is.'))
  if(t.description.trim())parts.push(el('h2','','Description'),el('p','text',t.description))
  const row=el('div','row')
  if(link){const a=el('a','','Open issue');a.href=link;a.target='_blank';a.rel='noreferrer noopener';row.append(a)}
  const close=el('button','','Close');close.onclick=()=>d.close();row.append(close);parts.push(row)
  d.replaceChildren(...parts);if(!d.open)d.showModal()
}
$('sheet').addEventListener('close',()=>{open=null})
$('sheet').addEventListener('click',e=>{if(e.target===$('sheet'))$('sheet').close()})
$('project').onchange=e=>{project=e.target.value;keep('project',project);draw()}
$('add').addEventListener('submit',async e=>{e.preventDefault();const text=$('text').value.trim();if(!text||!data)return;if(await send('add',{text,project:project||null})){$('text').value='';note('Added')}})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()})
setInterval(()=>{if(!document.hidden)load()},5000)
load()
`

const MARK = '<svg viewBox="0 0 64 64" aria-hidden="true"><path fill-rule="evenodd" d="M14 0H50A14 14 0 0 1 64 14V50A14 14 0 0 1 50 64H14A14 14 0 0 1 0 50V14A14 14 0 0 1 14 0ZM45.76 10.5V36.3H38.45L33.03 45.33H23.57L28.99 36.3H19.1ZM4.48 44.04L13.94 53.5H50.06L59.52 44.04Z"/></svg>'

/** `nonce` is hex; `computer` is shown when the page cannot reach it. */
export const phonePage = (nonce: string, computer: string): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="robots" content="noindex"><title>Captain Kanban</title><style nonce="${nonce}">${STYLE}</style></head>
<body><header><div class="top">${MARK}<select id="project" aria-label="Project"></select></div><nav id="columns" aria-label="Columns"></nav></header>
<main><p id="off" class="empty" role="status" hidden>${computer.replace(/[&<>"]/g, '')} is not answering. It has to be awake, with Orca open, and your phone connected to Tailscale.</p><div id="list"></div></main>
<form id="add"><input id="text" aria-label="New to-do" placeholder="Add a to-do" maxlength="300" autocomplete="off" enterkeyhint="done"><button class="main">Add</button></form>
<p id="note" role="status" hidden></p><dialog id="sheet"></dialog>
<script nonce="${nonce}">${SCRIPT}</script></body></html>`
