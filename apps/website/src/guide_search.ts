/** Search only the public guide cards already rendered by the site. */
export const GUIDE_QUERY_LIMIT = 120;

function normalize(text: string): string {
  return text.normalize('NFKC').toLowerCase();
}

export function bindPublicGuideSearch(root: HTMLElement): void {
  const form = root.querySelector<HTMLFormElement>('[data-guide-form]');
  const input = root.querySelector<HTMLInputElement>('#guide-query');
  const reset = root.querySelector<HTMLButtonElement>('[data-guide-reset]');
  const status = root.querySelector<HTMLElement>('#guide-search-status');
  const directory = root.querySelector<HTMLDetailsElement>('#guide-directory');
  const summary = directory?.querySelector('summary');
  const empty = root.querySelector<HTMLElement>('[data-guide-empty]');
  if (!form || !input || !reset || !status || !directory || !summary || !empty) return;

  const guides = Array.from(directory.querySelectorAll<HTMLElement>('[data-public-guide]'), card => ({
    card,
    text: normalize(['h3', 'p', '.eyebrow', '.text-link'].map(selector => card.querySelector(selector)?.textContent).join(' '))
  }));
  if (!guides.length) return;

  const filter = (show = false) => {
    const valid = input.value.length <= GUIDE_QUERY_LIMIT;
    const terms = valid ? normalize(input.value).trim().split(/\s+/).filter(Boolean) : [];
    let count = 0;
    for (const guide of guides) {
      const matches = terms.every(term => guide.text.includes(term));
      guide.card.hidden = !matches;
      if (matches) count++;
    }
    empty.hidden = count !== 0;
    summary.textContent = terms.length ? 'Matching guides' : 'Browse all public guides';
    directory.open = show || terms.length > 0;
    if (!valid) {
      input.setAttribute('aria-invalid', 'true');
      status.textContent = `Enter at most ${GUIDE_QUERY_LIMIT} characters. All guides are available below.`;
    } else {
      input.removeAttribute('aria-invalid');
      status.textContent = terms.length ? `${count} of ${guides.length} guides match.` : '';
    }
  };

  const clear = () => {
    input.value = '';
    filter();
    input.focus();
  };
  form.addEventListener('submit', event => {
    event.preventDefault();
    filter(true);
    status.focus();
  });
  input.addEventListener('input', () => filter());
  input.addEventListener('search', () => filter());
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape' && input.value) {
      event.preventDefault();
      clear();
    }
  });
  reset.addEventListener('click', clear);
  form.hidden = false;
  if (input.value) filter();
}

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-guide-search]');
if (root) bindPublicGuideSearch(root);
