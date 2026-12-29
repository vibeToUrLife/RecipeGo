import { RECOVERING_KEY, TRIES, WINDOW_MS } from '@/lib/recover'

const LOOK_AGAIN_MS = 3000

// The app is dead without its files: its page shows, but nothing on it does
// anything. The browser asks for each only once, and the service worker a
// couple of times more (public/sw.js). When one still hasn't come, this looks
// every few seconds whether it can be had by now, all of it (the browser keeps
// it for the page anew), and then loads the page again. With the app running,
// it sees to its own (app/error.tsx), and only a stylesheet that didn't come
// still matters: the page looks a mess without it.
//
// Run first thing in the page's body (app/layout.tsx), before any file can have
// failed. It counts its reloads with those of lib/recover.ts, so there are never
// more than that allows, whatever's wrong.
export const MISSING_FILES_SCRIPT = `(function(){
var missing=[];
function look(){setTimeout(function(){
missing=missing.filter(function(file){return !window.__recipegoRunning||/\\.css/.test(file)});
if(!missing.length)return;
if(document.hidden)return look();
Promise.all(missing.map(function(file){return fetch(file,{cache:'reload'}).then(function(r){if(r.status>=500)throw r;return r.text()})})).then(reload).catch(look)
},${LOOK_AGAIN_MS})}
function reload(){
var now=Date.now(),t=JSON.parse(sessionStorage.getItem('${RECOVERING_KEY}'));
if(!t||now-t.first>=${WINDOW_MS})t={first:now,count:0};
if(t.count>=${TRIES})throw t;
sessionStorage.setItem('${RECOVERING_KEY}',JSON.stringify({first:t.first,count:t.count+1}));
location.reload()}
addEventListener('error',function(e){
var el=e.target,file=el&&(el.tagName==='SCRIPT'?el.src:el.rel==='stylesheet'?el.href:'');
if(file&&file.indexOf('/_next/static/')>0&&missing.push(file)===1)look()
},true)
})()`
