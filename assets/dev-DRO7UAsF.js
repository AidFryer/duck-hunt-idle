import{M as e,S as t,d as n,f as r,m as i,n as a,o,p as s,v as c}from"./format-BAyqoIZM.js";var l=`duck-hunt-idle.devPassword`,u=document.getElementById(`dev`),d=`seen`,f=[],p=e=>e.replace(/[&<>"']/g,e=>`&#${e.charCodeAt(0)};`),m=t=>e[t-1]?.name??`Lodge ${t}`;function h(e){let t=(Date.now()-new Date(e).getTime())/1e3;return t<90?`just now`:t<3600?`${Math.round(t/60)} min ago`:t<172800?`${Math.round(t/3600)} h ago`:`${Math.round(t/86400)} days ago`}var g=e=>new Date(e).toLocaleDateString(void 0,{month:`short`,day:`numeric`});function _(){try{return localStorage.getItem(l)??``}catch{return``}}function v(e=``){u.innerHTML=`
    <h1>Players</h1>
    <form class="card login">
      <label for="pw">Admin password</label>
      <input id="pw" type="password" autocomplete="current-password" />
      <button class="btn" type="submit">Show players</button>
      ${e?`<p class="bad">${p(e)}</p>`:``}
    </form>`,u.querySelector(`form`).addEventListener(`submit`,e=>{e.preventDefault(),y(u.querySelector(`#pw`).value)})}async function y(e){if(!t())u.innerHTML=`<h1>Players</h1><p class="card">The leaderboard isn't connected yet (no Supabase address in src/config.ts).</p>`;else{u.innerHTML=`<h1>Players</h1><p class="note">Loading…</p>`;try{f=await r(e);try{localStorage.setItem(l,e)}catch{}b()}catch(e){v(c(e))}}}function b(){let e=Date.now(),t=t=>f.filter(n=>e-new Date(n.last_seen).getTime()<t*36e5).length,r=[...f].sort((e,t)=>d===`week`?(t.week_score??0)-(e.week_score??0)||(t.week_birds??0)-(e.week_birds??0):d===`birds`?t.birds-e.birds:d===`joined`?t.created_at.localeCompare(e.created_at):t.last_seen.localeCompare(e.last_seen));u.innerHTML=`
    <h1>Players</h1>
    <section class="stats">
      <div class="card"><strong>${f.length}</strong><span>players</span></div>
      <div class="card"><strong>${t(24)}</strong><span>played today</span></div>
      <div class="card"><strong>${t(168)}</strong><span>this week</span></div>
    </section>
    <div class="bar">
      <div class="seg">
        ${[`seen`,`week`,`birds`,`joined`].map(e=>`<button data-sort="${e}" class="${e===d?`on`:``}">${e===`seen`?`Last played`:e===`week`?`This week`:e===`birds`?`Most birds`:`Newest`}</button>`).join(``)}
      </div>
      <button class="btn small" id="refresh">Refresh</button>
    </div>
    <ul class="list">
      ${r.map(e=>`
        <li class="card player ${e.hidden?`is-hidden`:``}">
          <div class="top"><strong>${p(e.name)}${e.hidden?` <em class="tag">Hidden</em>`:``}</strong><span>${h(e.last_seen)}</span></div>
          <div class="line">${p(m(e.lodge))} · ${a(e.birds,`letters`)} birds · ${e.species} kinds${e.stars?` · ${e.stars} ★`:``}</div>
          <div class="line dim">Day ${e.day} · ${e.play_hours.toFixed(1)} h played · ${a(e.coins,`letters`)} coins${e.seasons?` · ${e.seasons} seasons`:``}</div>
          <div class="line dim">This week: ${a(e.week_birds??0,`letters`)} birds${e.week_theme&&e.week_theme in o?` · ${o[e.week_theme].name}: ${a(e.week_score??0,`letters`)} ${o[e.week_theme].unit}`:``} · Joined ${g(e.created_at)}${e.flyway?` · ${p(e.flyway)} flyway`:``}${e.build?` · v ${p(e.build)}`:``}</div>
          <div class="line dim">${e.saved_at?`Cloud save: ${h(e.saved_at)}`:`No cloud save yet`}</div>
          <div class="tools">
            ${e.saved_at?`<button class="btn small soft" data-save="${e.id}">Copy save code</button>`:``}
            <button class="btn small soft" data-hide="${e.id}" data-to="${e.hidden?`0`:`1`}">${e.hidden?`Show on board`:`Hide from board`}</button>
            <button class="btn small soft danger" data-remove="${e.id}" data-name="${p(e.name)}">Remove</button>
          </div>
        </li>`).join(``)||`<li class="note">No players yet.</li>`}
    </ul>
    <p class="note"><button class="link" id="logout">Forget password on this device</button></p>`,u.querySelectorAll(`[data-sort]`).forEach(e=>e.addEventListener(`click`,()=>{d=e.dataset.sort,b()})),u.querySelector(`#refresh`).addEventListener(`click`,()=>void y(_())),u.querySelectorAll(`[data-hide]`).forEach(e=>e.addEventListener(`click`,async()=>{e.disabled=!0;try{await i(_(),e.dataset.hide,e.dataset.to===`1`),await y(_())}catch(t){alert(c(t)),e.disabled=!1}})),u.querySelectorAll(`[data-save]`).forEach(e=>e.addEventListener(`click`,async()=>{e.disabled=!0;try{let t=await n(_(),e.dataset.save);if(!t)throw Error(`none`);try{await navigator.clipboard.writeText(t),e.textContent=`Copied`}catch{prompt(`Copy this save code:`,t)}}catch(e){alert(e instanceof Error&&e.message===`none`?`No cloud save for this player yet.`:c(e))}e.disabled=!1})),u.querySelectorAll(`[data-remove]`).forEach(e=>e.addEventListener(`click`,async()=>{if(confirm(`Remove ${e.dataset.name} from the leaderboard for good? Their name becomes free. If they play again, they'll join again.`)){e.disabled=!0;try{await s(_(),e.dataset.remove),await y(_())}catch(t){alert(c(t)),e.disabled=!1}}})),u.querySelector(`#logout`).addEventListener(`click`,()=>{try{localStorage.removeItem(l)}catch{}v()})}var x=_();x?y(x):v();