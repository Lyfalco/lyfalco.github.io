// ?lang=xx ya da tarayıcı dili; yalnız tr ve en var, diğerleri İngilizce.
(function(){var q=new URLSearchParams(location.search).get('lang')||'',n=(navigator.language||'en');
var l=(q||n).toLowerCase().startsWith('tr')?'tr':'en';try{var s=localStorage.getItem('mv-lang');if(s&&!q)l=s}catch(e){}
function set(x){document.documentElement.lang=x;document.querySelectorAll('[data-l]').forEach(function(e){e.style.display=e.dataset.l===x?'':'none'});
var t=document.querySelector('meta[name="t-'+x+'"]');if(t)document.title=t.content;var sel=document.getElementById('lang');if(sel)sel.value=x;try{localStorage.setItem('mv-lang',x)}catch(e){}}
document.addEventListener('DOMContentLoaded',function(){set(l);var sel=document.getElementById('lang');if(sel)sel.onchange=function(){set(sel.value)}})})();
