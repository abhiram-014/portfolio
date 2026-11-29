/**
 * Portfolio — Main Frontend JavaScript (Redesigned)
 *
 * Skills used:
 *   gsap-core       → tweens, matchMedia, prefers-reduced-motion
 *   gsap-timeline   → orchestrated hero entrance, section sequences
 *   gsap-scrolltrigger → scroll-driven reveals, pinning, scrub
 *   gsap-performance → compositor-only properties, cleanup
 *
 * Features preserved:
 *   1. Navbar scroll effect
 *   2. Animated stat counters
 *   3. Scroll reveal (now GSAP-powered)
 *   4. Showreel lazy loader (two-stage)
 *   5. Portfolio grid render from static data
 *   6. Featured preview lazy loading
 */

/* ═══════════════════════════════════════════════════════════
   STATIC PORTFOLIO DATA
   Source of truth for the static Vercel deployment.
═══════════════════════════════════════════════════════════ */
const PORTFOLIO_VIDEOS = [
  {
    id: 'vid_1',
    title: 'Visual Storytelling',
    description: 'Bold motion graphics edit with visual FX and premium polish.',
    videoUrl: './videos/show reel_motion_graphics.mp4',
    posterUrl: '',
    category: 'Motion Graphics',
    aspectRatio: 'ratio-wide',
    featured: true
  },
  {
    id: 'vid_2',
    title: 'Gym & Nutrition',
    description: 'High-energy fitness and nutrition content crafted to drive attention, motivation, and brand engagement.',
    videoUrl: './videos/gym_diet.mp4',
    posterUrl: '',
    category: 'Fitness / Reels',
    aspectRatio: 'ratio-vertical'
  },
  {
    id: 'vid_3',
    title: 'Healthcare Content',
    description: 'Visual storytelling crafted to communicate care, trust, wellness, and medical expertise.',
    videoUrl: './videos/5rules final v2.mp4',
    posterUrl: '',
    category: 'Healthcare',
    aspectRatio: 'ratio-vertical'
  },
  {
    id: 'vid_4',
    title: 'Real Estate Campaigns',
    description: 'Explanatory videos using motion graphics, typography, and visual storytelling without raw footage.',
    videoUrl: './videos/maa spaces.mp4',
    posterUrl: '',
    category: 'Real Estate',
    aspectRatio: 'ratio-vertical'
  },
  {
    id: 'vid_5',
    title: 'College Fest Highlights',
    description: 'Cinematic live-event montage capturing crowd energy and atmosphere.',
    videoUrl: './videos/even_montage.mp4',
    posterUrl: '',
    category: 'Live Events',
    aspectRatio: 'ratio-wide'
  },
  {
    id: 'vid_6',
    title: 'Brand Campaign',
    description: 'Creative brand campaign videos designed to capture attention and drive audience engagement.',
    videoUrl: './videos/brand_campaign.mp4',
    posterUrl: '',
    category: 'Brand Commercials',
    aspectRatio: 'ratio-wide'
  },
  {
    id: 'vid_7',
    title: 'Podcast Reels',
    description: 'Engaging short-form edits designed to turn conversations into impactful shareable content.',
    videoUrl: './videos/podcast_demo.mp4',
    posterUrl: '',
    category: 'Short-Form',
    aspectRatio: 'ratio-vertical'
  },
  {
    id: 'vid_8',
    title: 'Marketing Reel',
    description: 'Delivered impactful brand marketing videos focused on audience engagement and strong brand communication.',
    videoUrl: './videos/messi edit_2.mp4',
    posterUrl: '',
    category: 'Commercials',
    aspectRatio: 'ratio-vertical'
  },
  {
    id: 'vid_9',
    title: 'YouTube Documentary Edit',
    description: 'Deep narrative long-form edit with compelling pacing and structure.',
    videoUrl: './videos/sdg2.mp4',
    posterUrl: '',
    category: 'Documentary',
    aspectRatio: 'ratio-wide'
  },
  {
    id: 'vid_10',
    title: 'Brand Promotions',
    description: 'Professional content created to promote properties and strengthen real estate brand presence.',
    videoUrl: './videos/final_promo_7.mp4',
    posterUrl: '',
    category: 'Promotions',
    aspectRatio: 'ratio-wide'
  }
];

/* ═══════════════════════════════════════════
   BOOT
═══════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  initNavScroll();
  initMobileNav();
  initStormBackground();
  initShowreelLazyLoad();
  renderPortfolioGrid();

  // GSAP: wait for scripts to load, then initialize
  if (typeof gsap !== 'undefined') {
    gsap.registerPlugin(ScrollTrigger);
    initGSAP();
  } else {
    // Fallback: use CSS-based reveals if GSAP fails to load
    initCSSFallback();
  }
});

/* ═══════════════════════════════════════════
   STORM BACKGROUND INTEGRATION
   WebGL storm clouds + canvas lightning + rain
   contained inside #hero, with pause/resume toggle
═══════════════════════════════════════════ */
let stormInstance = null;

function initStormBackground() {
  const hero = document.getElementById('hero');
  if (!hero || typeof StormBackground === 'undefined') return;

  stormInstance = StormBackground.init({
    container: hero,
    zIndex: 0,
    ignoreSelector: 'a, button, nav, .hero-storm-toggle'
  });

  // Expose for debugging/verification
  window.storm = stormInstance;

  const toggleBtn = document.querySelector('.hero-storm-toggle');
  if (toggleBtn && stormInstance) {
    let paused = false;
    toggleBtn.setAttribute('aria-pressed', 'false');

    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      paused = !paused;
      if (paused) {
        stormInstance.pause();
        toggleBtn.setAttribute('data-paused', 'true');
        toggleBtn.setAttribute('aria-pressed', 'true');
        toggleBtn.setAttribute('aria-label', 'Resume storm animation');
        toggleBtn.setAttribute('title', 'Resume storm animation');
      } else {
        stormInstance.resume();
        toggleBtn.removeAttribute('data-paused');
        toggleBtn.setAttribute('aria-pressed', 'false');
        toggleBtn.setAttribute('aria-label', 'Pause storm animation');
        toggleBtn.setAttribute('title', 'Pause storm animation');
      }
    });
  }
}

/* ═══════════════════════════════════════════
   GSAP INITIALIZATION
   Uses gsap.matchMedia() per gsap-core skill
   for responsive and reduced-motion handling
═══════════════════════════════════════════ */
function initGSAP() {
  const mm = gsap.matchMedia();

  // ── Full motion experience ──
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    initHeroTimeline();
    initOrbitAnimation();
    initScrollReveals();
    initStatsCounter(true);
    initSectionAnimations();
    initMarqueeGSAP();

    // Cleanup on media change (per gsap-core: context auto-reverts)
    return () => {};
  });

  // ── Reduced motion: no animation, just show content ──
  mm.add('(prefers-reduced-motion: reduce)', () => {
    // Make everything visible immediately
    gsap.set('.hero-bg, .hero-glow, .hero-grid, .hero-texture, .hero-orbit, .hero-portrait, .hero-word-creative, .hero-word-director, .hero-tagline-sub, .hero-side, .hero-bottom', {
      visibility: 'visible',
      opacity: 1
    });
    gsap.set('.r', { opacity: 1, y: 0 });
    initStatsCounter(false);
  });
}

/* ═══════════════════════════════════════════
   HERO ENTRANCE TIMELINE
   Per gsap-timeline: one orchestrated sequence,
   not scattered CSS keyframes.
   Per gsap-performance: only transform + opacity
═══════════════════════════════════════════ */
function initHeroTimeline() {
  const tl = gsap.timeline({
    defaults: {
      ease: 'power3.out',
      duration: 1
    }
  });

  // Layer 1: Background illumination & texture
  tl.from('.hero-bg', {
    opacity: 0,
    duration: 1.2,
    ease: 'power2.inOut'
  })
  .from('.hero-glow', {
    scale: 0.85,
    opacity: 0,
    duration: 1.3,
    ease: 'power2.out'
  }, '<0.1')
  .from('.hero-grid, .hero-texture', {
    opacity: 0,
    duration: 1.2,
    ease: 'power2.out'
  }, '<0.1')
  .from('.hero-orbit', {
    opacity: 0,
    scale: 0.9,
    duration: 1.4,
    ease: 'power2.out'
  }, '<0.2')

  // Layer 2: Central portrait (fade & slight rise, mask fade is always active)
  .from('.hero-portrait', {
    opacity: 0,
    y: 40,
    scale: 0.96,
    duration: 1.3,
    ease: 'power3.out'
  }, '-=0.8')

  // Layer 3: Foreground typography (IN FRONT of portrait)
  .from('.hero-word-creative', {
    opacity: 0,
    y: 35,
    duration: 1.1,
    ease: 'power3.out'
  }, '-=0.9')

  .from('.hero-word-director', {
    opacity: 0,
    y: 30,
    duration: 1.1,
    ease: 'power3.out'
  }, '-=0.8')

  .from('.hero-tagline-sub', {
    opacity: 0,
    y: 16,
    duration: 0.8,
    ease: 'power2.out'
  }, '-=0.6')

  // Layer 4: Symmetrical side labels
  .from('.hero-side-left', {
    opacity: 0,
    x: -25,
    duration: 0.8
  }, '-=0.5')
  .from('.hero-side-right', {
    opacity: 0,
    x: 25,
    duration: 0.8
  }, '<')

  // Layer 5: Bottom CTA & scroll
  .from('.hero-bottom', {
    opacity: 0,
    y: 20,
    duration: 0.8
  }, '-=0.4');
}

/* ═══════════════════════════════════════════
   TYPOGRAPHIC ORBIT ANIMATION (SIX CONCENTRIC RINGS)
   Alternating independent continuous rotations:
   - Ring 1 (Outer): Clockwise (100s)
   - Ring 2: Anticlockwise (85s)
   - Ring 3: Clockwise (70s)
   - Ring 4: Anticlockwise (60s)
   - Ring 5: Clockwise (50s)
   - Ring 6 (Inner): Anticlockwise (40s)
   Per gsap-performance: only transforms,
   independent tweens, no layout recalculations
═══════════════════════════════════════════ */
function initOrbitAnimation() {
  const rings = [
    { selector: '.orbit-ring-1', dir: 360, duration: 100 },
    { selector: '.orbit-ring-2', dir: -360, duration: 85 },
    { selector: '.orbit-ring-3', dir: 360, duration: 70 },
    { selector: '.orbit-ring-4', dir: -360, duration: 60 },
    { selector: '.orbit-ring-5', dir: 360, duration: 50 },
    { selector: '.orbit-ring-6', dir: -360, duration: 40 }
  ];

  rings.forEach(({ selector, dir, duration }) => {
    const el = document.querySelector(selector);
    if (el) {
      gsap.to(el, {
        rotation: dir,
        duration: duration,
        ease: 'none',
        repeat: -1,
        svgOrigin: '500 500'
      });
    }
  });
}

/* ═══════════════════════════════════════════
   SCROLL REVEALS
   Per gsap-scrolltrigger: trigger on scroll,
   stagger children, use toggleActions.
   Per gsap-performance: only y + opacity.
═══════════════════════════════════════════ */
function initScrollReveals() {
  // Reveal all .r elements with ScrollTrigger
  const revealElements = document.querySelectorAll('.r');

  revealElements.forEach((el) => {
    // Calculate delay from d1/d2/d3/d4 classes
    let delay = 0;
    if (el.classList.contains('d1')) delay = 0.1;
    else if (el.classList.contains('d2')) delay = 0.2;
    else if (el.classList.contains('d3')) delay = 0.3;
    else if (el.classList.contains('d4')) delay = 0.4;

    gsap.fromTo(el,
      { opacity: 0, y: 24 },
      {
        opacity: 1,
        y: 0,
        duration: 0.8,
        delay: delay,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: el,
          start: 'top 88%',
          toggleActions: 'play none none none',
          once: true
        }
      }
    );
  });
}

/* ═══════════════════════════════════════════
   SECTION ANIMATIONS
   Per gsap-scrolltrigger: section-specific
   scroll-triggered animation sequences
═══════════════════════════════════════════ */
function initSectionAnimations() {
  // Impact statement: staggered line reveals
  const impactStatement = document.querySelector('.impact-statement');
  if (impactStatement) {
    ScrollTrigger.create({
      trigger: impactStatement,
      start: 'top 80%',
      onEnter: () => impactStatement.classList.add('on'),
      onLeaveBack: () => impactStatement.classList.remove('on')
    });
  }

  // About section: parallax ghost text
  const aboutGhost = document.querySelector('.about-ghost');
  if (aboutGhost) {
    gsap.to(aboutGhost, {
      x: -80,
      ease: 'none',
      scrollTrigger: {
        trigger: '#about',
        start: 'top bottom',
        end: 'bottom top',
        scrub: 1.5
      }
    });
  }

  // Process steps: stagger entrance
  const steps = gsap.utils.toArray('.step');
  if (steps.length) {
    gsap.from(steps, {
      y: 30,
      opacity: 0,
      duration: 0.6,
      stagger: 0.15,
      ease: 'power2.out',
      scrollTrigger: {
        trigger: '.proc-grid',
        start: 'top 85%',
        toggleActions: 'play none none none',
        once: true
      }
    });
  }

  // Niche cards: stagger entrance
  const niches = gsap.utils.toArray('.nc');
  if (niches.length) {
    gsap.from(niches, {
      y: 20,
      opacity: 0,
      duration: 0.5,
      stagger: 0.1,
      ease: 'power2.out',
      scrollTrigger: {
        trigger: '.nc-grid',
        start: 'top 85%',
        toggleActions: 'play none none none',
        once: true
      }
    });
  }

  // CTA section: scale entrance
  const ctaIn = document.querySelector('.cta-in');
  if (ctaIn) {
    gsap.from(ctaIn, {
      y: 40,
      opacity: 0,
      scale: 0.97,
      duration: 1,
      ease: 'power2.out',
      scrollTrigger: {
        trigger: '.cta-sec',
        start: 'top 80%',
        toggleActions: 'play none none none',
        once: true
      }
    });
  }

  // Portfolio cards: stagger reveal
  const vidCards = gsap.utils.toArray('.vid-card');
  if (vidCards.length) {
    gsap.from(vidCards, {
      y: 30,
      opacity: 0,
      duration: 0.6,
      stagger: 0.08,
      ease: 'power2.out',
      scrollTrigger: {
        trigger: '#portfolio-grid',
        start: 'top 90%',
        toggleActions: 'play none none none',
        once: true
      }
    });
  }
}

/* ═══════════════════════════════════════════
   MARQUEE — GSAP-powered
   Per gsap-performance: replaces CSS animation
   with GSAP for better performance control
═══════════════════════════════════════════ */
function initMarqueeGSAP() {
  const track = document.querySelector('.mq-track');
  if (!track) return;

  // Stop CSS animation
  track.style.animation = 'none';

  // Get the total width of one set of items
  const totalWidth = track.scrollWidth / 2;

  gsap.to(track, {
    x: -totalWidth,
    duration: 40,
    ease: 'none',
    repeat: -1,
    modifiers: {
      x: gsap.utils.unitize(x => parseFloat(x) % totalWidth)
    }
  });
}

/* ═══════════════════════════════════════════
   NAVBAR & MOBILE NAV
═══════════════════════════════════════════ */
function initNavScroll() {
  const nav = document.getElementById('nav');
  if (!nav) return;

  // Use ScrollTrigger if available, otherwise fallback
  if (typeof ScrollTrigger !== 'undefined') {
    ScrollTrigger.create({
      start: 50,
      onUpdate: (self) => {
        nav.classList.toggle('scrolled', self.scroll() > 50);
      }
    });
  } else {
    window.addEventListener('scroll', () => {
      nav.classList.toggle('scrolled', window.scrollY > 50);
    }, { passive: true });
  }
}

function initMobileNav() {
  const toggle = document.querySelector('.nav-toggle');
  const navLinks = document.querySelector('.nav-links');
  if (!toggle || !navLinks) return;

  toggle.addEventListener('click', () => {
    const isExpanded = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', !isExpanded);
    navLinks.classList.toggle('active', !isExpanded);
    document.body.style.overflow = !isExpanded ? 'hidden' : '';
  });

  // Close menu on link click
  navLinks.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      toggle.setAttribute('aria-expanded', 'false');
      navLinks.classList.remove('active');
      document.body.style.overflow = '';
    });
  });
}

/* ═══════════════════════════════════════════
   ANIMATED STAT COUNTERS
   animate: true = GSAP-powered, false = instant
═══════════════════════════════════════════ */
function initStatsCounter(animate) {
  const counters = document.querySelectorAll('.stat-number');
  if (!counters.length) return;

  if (!animate) {
    counters.forEach(el => {
      el.textContent = `${el.getAttribute('data-target')}+`;
    });
    return;
  }

  counters.forEach(el => {
    const target = parseInt(el.getAttribute('data-target'), 10) || 0;
    const counter = { val: 0 };

    ScrollTrigger.create({
      trigger: el,
      start: 'top 90%',
      once: true,
      onEnter: () => {
        gsap.to(counter, {
          val: target,
          duration: 1.5,
          ease: 'power2.out',
          onUpdate: () => {
            el.textContent = Math.ceil(counter.val);
          },
          onComplete: () => {
            el.textContent = target + '+';
          }
        });
      }
    });
  });
}

/* ═══════════════════════════════════════════
   CSS FALLBACK (no GSAP)
═══════════════════════════════════════════ */
function initCSSFallback() {
  // Make hero elements visible
  document.querySelectorAll('.hero-bg, .hero-glow, .hero-grid, .hero-texture, .hero-orbit, .hero-portrait, .hero-word, .hero-tagline-sub, .hero-side, .hero-bottom')
    .forEach(el => {
      el.style.visibility = 'visible';
      el.style.opacity = '1';
    });

  // Standard IntersectionObserver reveal
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('on');
      }
    });
  }, { threshold: 0.15 });

  document.querySelectorAll('.r').forEach(el => observer.observe(el));

  // Stats
  initStatsCounter(true);

  // Impact statement
  const impactObs = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('on');
      } else if (entry.target.classList.contains('impact-statement')) {
        entry.target.classList.remove('on');
      }
    });
  }, { threshold: 0.15 });

  const statement = document.querySelector('.impact-statement');
  if (statement) impactObs.observe(statement);
}

/* ═══════════════════════════════════════════
   SHOWREEL — TWO-STAGE LAZY LOADER
═══════════════════════════════════════════ */
function initShowreelLazyLoad() {
  const video = document.querySelector('.impact-video[data-src]');
  if (!video) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) video.controls = true;

  let loaded = false;

  const loadObserver = new IntersectionObserver((entries, obs) => {
    if (entries[0].isIntersecting && !loaded) {
      loaded = true;
      video.addEventListener('loadeddata', () => {
        video.classList.add('loaded');
      }, { once: true });
      video.addEventListener('error', () => {
        const status = video.parentElement.querySelector('.video-status');
        if (status) status.textContent = 'The showreel could not be loaded.';
        video.parentElement.classList.add('has-error');
      }, { once: true });
      video.src = video.dataset.src;
      video.load();
      obs.disconnect();
    }
  }, { rootMargin: '600px 0px' });

  const playObserver = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting && !prefersReducedMotion) {
      if (video.src) {
        playVideo(video);
      } else {
        video.addEventListener('canplay', () => playVideo(video), { once: true });
      }
    } else {
      video.pause();
    }
  }, { threshold: 0.1 });

  loadObserver.observe(video);
  playObserver.observe(video);
}

/* ═══════════════════════════════════════════
   PORTFOLIO GRID — RENDER + OBSERVE
═══════════════════════════════════════════ */
function renderPortfolioGrid() {
  const grid = document.getElementById('portfolio-grid');
  const featuredWork = document.getElementById('featured-work');
  const count = document.getElementById('work-count');
  if (!grid) return;

  grid.innerHTML = '';
  if (featuredWork) featuredWork.innerHTML = '';

  PORTFOLIO_VIDEOS.forEach((item, i) => {
    const card = buildCard(item, i + 1);
    if (item.featured && featuredWork) featuredWork.appendChild(card);
    else grid.appendChild(card);
  });

  if (count) count.textContent = `${PORTFOLIO_VIDEOS.length} selected works`;

  initVideoObservers();
}

/* ─── Build a single card DOM element ─── */
function buildCard(item, index) {
  const card = document.createElement('article');
  card.className = 'vid-card' + (item.featured ? ' featured-card' : '');
  card.setAttribute('data-id', item.id);

  const num   = String(index).padStart(2, '0');
  const ratio = item.aspectRatio || 'ratio-wide';

  const poster = item.posterUrl
    ? `<img src="${esc(item.posterUrl)}" alt="${esc(item.title)}" class="vid-poster" loading="lazy" decoding="async">`
    : `<div class="poster-placeholder">
         <div class="poster-icon">
           <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
         </div>
         <span class="poster-category">${esc(item.category || 'Cinematic Edit')}</span>
       </div>`;

  card.innerHTML = `
    <div class="vid-shell ${ratio}">
      <span class="vid-index">${num}</span>
      ${poster}
      <video
        class="vid-el"
        muted
        loop
        playsinline
        preload="none"
        data-src="${esc(item.videoUrl)}"
        aria-label="${esc(item.title)}"
      ></video>
      <button class="vid-play" type="button" aria-label="Play ${esc(item.title)}" aria-pressed="false">
        <svg viewBox="0 0 10 12"><path d="M0 0 L10 6 L0 12 Z"/></svg>
      </button>
    </div>
    <div class="vid-info">
      <div class="vid-meta">
        <span class="vid-cat">${esc(item.category || 'Video Edit')}</span>
      </div>
      <h3 class="vid-title">${esc(item.title)}</h3>
      ${item.description ? `<p class="vid-desc">${esc(item.description)}</p>` : ''}
    </div>`;

  const video = card.querySelector('video');
  const playButton = card.querySelector('.vid-play');

  video.addEventListener('play', () => {
    playButton.setAttribute('aria-label', `Pause ${item.title}`);
    playButton.setAttribute('aria-pressed', 'true');
    playButton.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 0h3v12H1zM8 0h3v12H8z"/></svg>';
  });

  video.addEventListener('pause', () => {
    playButton.setAttribute('aria-label', `Play ${item.title}`);
    playButton.setAttribute('aria-pressed', 'false');
    playButton.innerHTML = '<svg viewBox="0 0 10 12" aria-hidden="true"><path d="M0 0 L10 6 L0 12 Z"/></svg>';
  });

  playButton.addEventListener('click', () => {
    if (video.paused) {
      loadVideo(video);
      playVideo(video);
    } else {
      video.pause();
    }
  });

  return card;
}

/* ═══════════════════════════════════════════
   TWO-STAGE VIDEO OBSERVER ENGINE
═══════════════════════════════════════════ */
function initVideoObservers() {
  const videos = document.querySelectorAll('.featured-card .vid-el[data-src]');
  if (!videos.length) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const proximityObserver = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      loadVideo(entry.target);
      obs.unobserve(entry.target);
    });
  }, { rootMargin: '350px 0px', threshold: 0 });

  const playbackObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      const video = entry.target;
      if (entry.isIntersecting) {
        if (!prefersReducedMotion && video.src && video.src !== window.location.href) {
          playVideo(video);
        }
      } else {
        if (!video.paused) video.pause();
      }
    });
  }, { threshold: 0.25 });

  videos.forEach(video => {
    proximityObserver.observe(video);
    playbackObserver.observe(video);
  });
}

function loadVideo(video) {
  if (video.dataset.loaded || !video.dataset.src) return;

  video.dataset.loaded = '1';
  video.addEventListener('loadeddata', () => {
    video.classList.add('loaded');
    const card = video.closest('.vid-card');
    const poster = card && card.querySelector('.vid-poster, .poster-placeholder');
    if (poster) poster.classList.add('hidden');
  }, { once: true });

  video.addEventListener('error', () => {
    const button = video.closest('.vid-card')?.querySelector('.vid-play');
    if (!button) return;
    button.disabled = true;
    button.textContent = 'Preview unavailable';
    button.setAttribute('aria-label', 'Video preview unavailable');
  }, { once: true });

  video.src = video.dataset.src;
  video.load();
}

function playVideo(video) {
  document.querySelectorAll('.vid-el, .impact-video').forEach(otherVideo => {
    if (otherVideo !== video) otherVideo.pause();
  });

  video.play().catch(error => {
    if (error.name === 'AbortError') return;

    const button = video.closest('.vid-card')?.querySelector('.vid-play');
    if (!button) return;
    button.disabled = true;
    button.textContent = 'Preview unavailable';
    button.setAttribute('aria-label', 'Video preview unavailable');
  });
}

/* ═══════════════════════════════════════════
   UTILITY — HTML escape
═══════════════════════════════════════════ */
function esc(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;')
    .replace(/'/g,  '&#039;');
}
