(() => {
  if (!('IntersectionObserver' in window)) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const print = window.matchMedia('print');
  const numbers = document.querySelector('.numbers');

  function animateTotals() {
    const totals = Array.from(numbers.querySelectorAll('.digits'), digits => {
      const value = Number(digits.textContent);
      const overlay = document.createElement('span');
      overlay.className = 'rolling';
      overlay.setAttribute('aria-hidden', 'true');
      digits.append(overlay);
      digits.classList.add('counting');
      return {digits, overlay, value};
    });
    const start = performance.now();

    function frame(now) {
      const progress = Math.min(1, Math.max(0, (now - start) / 760));
      if (progress === 1 || reducedMotion.matches || print.matches) {
        for (const {digits, overlay} of totals) {
          digits.classList.remove('counting');
          overlay.remove();
        }
        return;
      }
      const eased = 1 - (1 - progress) ** 3;
      for (const {overlay, value} of totals) overlay.textContent = String(Math.round(value * eased));
      requestAnimationFrame(frame);
    }

    frame(start);
  }

  const onView = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      onView.unobserve(entry.target);
      if (reducedMotion.matches || print.matches) continue;
      if (entry.target === numbers) animateTotals();
      else entry.target.classList.add('in-view');
    }
  }, {threshold: 0.2});

  onView.observe(numbers);
  for (const row of document.querySelectorAll('.plan-list li')) onView.observe(row);
})();
