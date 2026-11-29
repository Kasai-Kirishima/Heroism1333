const viewport=document.getElementById('viewport');
try {
  const { Game } = await import('./core/game.js');
  new Game(viewport);
} catch (error) {
  console.error('Heroism 1333 failed to start:',error);
  viewport.innerHTML=`<div style="height:100%;display:grid;place-items:center;padding:24px;text-align:center;background:#19262a;color:#e8e2d5;font:14px system-ui"><div><h2 style="font-family:serif;color:#d6bd8c">Не удалось запустить Heroism 1333</h2><p>Проверьте подключение к интернету: библиотека Three.js загружается с CDN.</p><pre style="max-width:720px;white-space:pre-wrap;text-align:left;color:#e29b8d">${String(error?.stack||error)}</pre></div></div>`;
}
