(() => {
  const root = document.documentElement;

  // Dark mode toggle. The choice is remembered; otherwise the OS setting wins.
  const isDark = () =>
    root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.querySelector('.theme-toggle')?.addEventListener('click', () => {
    const next = isDark() ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch (e) { /* private mode */ }
  });

  // Copy buttons on code blocks.
  if (navigator.clipboard) {
    for (const block of document.querySelectorAll('.code-block')) {
      const code = block.querySelector('code');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'copy-btn';
      btn.textContent = 'copy';
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(code.textContent);
          btn.textContent = 'copied';
        } catch (e) {
          btn.textContent = 'failed';
        }
        setTimeout(() => { btn.textContent = 'copy'; }, 1400);
      });
      block.appendChild(btn);
    }
  }

  // Highlight the current section in the table of contents.
  const links = [...document.querySelectorAll('.toc a')];
  if (links.length) {
    const items = links
      .map((a) => ({ a, el: document.getElementById(decodeURIComponent(a.hash.slice(1))) }))
      .filter((x) => x.el);
    let ticking = false;
    const update = () => {
      ticking = false;
      let current = items[0];
      for (const it of items) {
        if (it.el.getBoundingClientRect().top < 140) current = it;
        else break;
      }
      for (const it of items) it.a.classList.toggle('active', it === current);
    };
    addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }
})();
