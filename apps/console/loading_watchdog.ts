// Independent, same-origin classic script: it can recover a failed module graph.
(() => {
 const timer=setTimeout(()=>{
  const screen=document.querySelector<HTMLElement>('[data-console-screen]');
  if(!screen || screen.dataset.loadState)return;
  const box=document.createElement('section');box.className='card';box.setAttribute('role','alert');
  const title=document.createElement('h1');title.textContent='Workspace loading is taking too long';
  const note=document.createElement('p');note.textContent='The interface has not finished loading. Reload this screen to retry. No action will be replayed automatically.';
  const retry=document.createElement('button');retry.className='button';retry.textContent='Reload workspace';retry.addEventListener('click',()=>location.reload());
  const choose=document.createElement('a');choose.className='button';choose.href='/platform';choose.textContent='Choose another workspace';
  box.append(title,note,retry,choose);screen.replaceChildren(box);screen.setAttribute('aria-busy','false');
 },30000);
 window.addEventListener('pagehide',()=>clearTimeout(timer),{once:true});
})();
