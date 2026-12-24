const $=q=>document.querySelector(q),v=$('video'),detail=$('#detail'),catalog=$('#catalog'),control=$('#control');
const films=[
 ['A Christmas Carol',1910,'J. Searle Dawley','Natale','Cinema muto'],
 ['Santa Claus vs Cupid',1915,'Alan Crosland','Natale','Commedia'],
 ['The Adventure of the Wrong Santa Claus',1914,'Charles M. Seay','Natale','Commedia'],
 ['La signora delle camelie',1915,'Gustavo Serena','Cinema italiano','Drammatico'],
 ['La presa di Roma',1905,'Filoteo Alberini','Cinema italiano','Frammento storico'],
 ['Dollari e fraks',1919,'Emilio Ghione','Cinema italiano','Cinema muto'],
 ['FALLO',2019,'Francesco Finarolli · GAZÈR','Corti e indie','Drammatico'],
 ['EXECUTE',2024,'Vincent Chang Deng','Film IA','Fantascienza']
];
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem('auraTV:'+k))??d}catch{return d}};
const write=(k,x)=>{try{localStorage.setItem('auraTV:'+k,JSON.stringify(x))}catch{}};
let fav=read('favorites',[]),historyTV=read('history',{}),view='Home',playing=-1,position=0;
const festive=()=>{const d=new Date();return d.getMonth()===11&&d.getDate()>=15||d.getMonth()===0&&d.getDate()<=6};
function art(i){return '<span class="picture" style="--x:'+i%3*50+'%;--y:'+Math.floor(i/3)*50+'%"></span>'}
function tile(i){const [title,year,,,genre]=films[i],h=historyTV[i];return '<button class="tile" data-film="'+i+'"><span class="art">'+art(i)+title+'</span>'+(h?'<progress max="1" value="'+Number(h.p)+'"></progress>':'')+'<small>'+year+' · '+genre+'</small></button>'}
function favorite(i){return '<button data-save="'+i+'">'+(fav.includes(i)?'✓ Nella lista':'+ La mia lista')+'</button>'}
function render(){
 const q=$('input').value.trim().toLowerCase(),values=films.map((_,i)=>i),hero=festive()?0:3;
 $('nav').innerHTML=['Home','Esplora','Cinema italiano','Corti e indie','Film IA','La mia lista','Telecomando'].map(n=>'<button data-nav="'+n+'" class="'+(view===n?'active':'')+'">'+n+'</button>').join('');
 const shelf=(name,ids)=>ids.length?'<h2>'+name+'</h2><div class="shelf">'+ids.map(tile).join('')+'</div>':'';
 let content='';
 if(view==='Home'&&!q){
 content='<section class="hero">'+art(hero)+'<small>'+(festive()?'Natale su Aura TV':'Il cinema ritrovato')+'</small><h1>'+films[hero][0]+'</h1><p>'+films[hero][1]+' · '+films[hero][4]+'</p><div class="line"><button class="primary" data-film="'+hero+'">Guarda</button>'+favorite(hero)+'</div></section>';
 content+=shelf('Continua a guardare',Object.keys(historyTV).map(Number).filter(i=>films[i]).sort((a,b)=>historyTV[b].date-historyTV[a].date));
 if(festive())content+=shelf('Natale, sul grande schermo',[0,1,2]);
 content+=shelf('Cinema italiano e indipendente',[3,4,5,6])+shelf('Cinema e intelligenza artificiale',[7]);
 if(!festive())content+=shelf('Classici d’inverno',[0,1,2]);
 }else{const ids=values.filter(i=>q?films[i].join(' ').toLowerCase().includes(q):view==='Esplora'||(view==='La mia lista'?fav.includes(i):films[i][3]===view));
 content=shelf(q?'Risultati':view,ids)||'<p>'+(q?'Nessun film trovato.':'La tua lista è vuota.')+'</p>'}
 catalog.innerHTML=content;position=0
}
function openFilm(i){
 playing=i;const [title,year,director,cat,genre]=films[i];
 $('#info').innerHTML='<h2>'+title+'</h2><p>'+year+' · '+genre+' · '+director+'</p><p><a target="_blank" rel="noopener" href="'+files[i][1]+'">Scheda e attribuzione</a> · '+(i>=6?'<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>':i>=3?'Pubblico dominio':'Edizione storica · verifica territoriale in corso')+'</p><p>'+favorite(i)+'</p>';
 $('#status').textContent='';detail.showModal();v.src=files[i][0];v.onloadedmetadata=()=>{if(historyTV[i])v.currentTime=Math.min(v.duration,historyTV[i].t)};
 v.play().catch(()=>{$('#status').textContent='Premi ▶ per avviare. Se il formato WebM non è supportato, consulta la scheda.'})
}
v.ontimeupdate=()=>{if(playing>=0&&v.currentTime>3&&v.duration){historyTV[playing]={t:v.currentTime,p:v.currentTime/v.duration,date:Date.now()};write('history',historyTV)}};
v.onended=()=>{delete historyTV[playing];write('history',historyTV)};
detail.onclose=()=>{playing=-1;v.pause();v.removeAttribute('src');v.load();render()};
$('input').oninput=render;
function showControl(){control.showModal();if(!window.firebase)$('#state').textContent='Accesso Google non disponibile. Riprova tra poco.'}
$('#connect').onclick=$('#account').onclick=showControl;
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.classList.contains('close'))b.closest('dialog').close();
 if(b.dataset.nav){if(b.dataset.nav==='Telecomando')return showControl();view=b.dataset.nav;$('input').value='';render();scrollTo(0,0)}
 if(b.dataset.film!=null)openFilm(+b.dataset.film);
 if(b.dataset.save!=null){let i=+b.dataset.save;fav=fav.includes(i)?fav.filter(n=>n!==i):[i,...fav];write('favorites',fav);b.outerHTML=favorite(i);render()}
});
function command(c){
 if(c==='back'||c==='home'){if(detail.open)detail.close();if(c==='home')$('nav button').click();return}
 if(!detail.open){
 const list=[...document.querySelectorAll('.tile')];if(!list.length)return;
 if(c==='ok'||c==='toggle')return list[position]?.click();
 const cols=getComputedStyle($('.shelf')).gridTemplateColumns.split(' ').length;
 position=Math.max(0,Math.min(list.length-1,position+({left:-1,right:1,up:-cols,down:cols}[c]||0)));
 list[position].focus();list.forEach((b,i)=>b.classList.toggle('selected',i===position));return}
 if(c==='toggle'||c==='ok')v.paused?v.play().catch(()=>$('#status').textContent='Avvia il video sul televisore.'):v.pause();
 if(c==='ff'||c==='rew')v.currentTime=Math.max(0,v.currentTime+(c==='ff'?10:-10));
 if(c==='plus'||c==='minus')v.volume=Math.max(0,Math.min(1,v.volume+(c==='plus'?.1:-.1)));
 if(c==='mute')v.muted=!v.muted;
 if(c==='full')detail.style.width=detail.style.width?'':'96vw';
}
render();
