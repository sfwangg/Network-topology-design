for (const command of document.querySelectorAll('.command code')) {
  if (!navigator.clipboard?.writeText) break;
  const copy = command.nextElementSibling || document.createElement('button');
  copy.type = 'button';
  copy.textContent = '複製指令';
  command.after(copy);
  copy.hidden = false;
  copy.setAttribute('aria-live', 'polite');
  let timer;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(command.textContent);
      copy.textContent = '已複製';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(command);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copy.textContent = '已選取，請手動複製';
    }
    clearTimeout(timer);
    timer = setTimeout(() => { copy.textContent = '複製指令'; }, 2600);
  });
}

const links = [...document.querySelectorAll('nav a:not(.up)')];
const sections = links.map(link => document.querySelector(link.hash));
function highlightSection() {
  const last = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  let current = 0;
  sections.forEach((section, index) => {
    if (last || section.getBoundingClientRect().top <= 90) current = index;
  });
  links.forEach((link, index) => {
    if (index === current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll', highlightSection, { passive: true });
window.addEventListener('resize', highlightSection);
highlightSection();
