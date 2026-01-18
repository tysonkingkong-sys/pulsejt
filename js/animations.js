/* ============================================
   PULSE - ENHANCED ANIMATIONS SCRIPT
   ============================================
   Scroll reveals, parallax, and interactions
   ============================================ */

(function() {
  'use strict';

  // ============================================
  // CONFIGURATION
  // ============================================

  const CONFIG = {
    scrollThreshold: 0.15,
    parallaxSpeed: 0.5,
    enableParallax: true,
    enableCursorEffects: true,
    enableScrollProgress: true,
    debug: false
  };

  // ============================================
  // INITIALIZATION
  // ============================================

  document.addEventListener('DOMContentLoaded', () => {
    console.log('[PULSE Animations] Initializing...');

    initScrollReveal();
    initParallax();
    initCursorEffects();
    initScrollProgress();
    initHoverEffects();
    initStaggerAnimations();
    initPageLoadAnimation();
    initSmoothScrollEnhancement();

    console.log('[PULSE Animations] ✓ All animations initialized');
  });

  // ============================================
  // SCROLL REVEAL ANIMATIONS
  // ============================================

  function initScrollReveal() {
    const sections = document.querySelectorAll('.section');
    const cards = document.querySelectorAll('.media-card, .download-card, .faq-item, .shelf');

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          
          // Trigger child animations
          const children = entry.target.querySelectorAll('.reveal-on-scroll');
          children.forEach((child, index) => {
            setTimeout(() => {
              child.classList.add('revealed');
            }, index * 100);
          });
        }
      });
    }, {
      threshold: CONFIG.scrollThreshold,
      rootMargin: '0px 0px -100px 0px'
    });

    sections.forEach(section => observer.observe(section));
    cards.forEach(card => observer.observe(card));
  }

  // ============================================
  // PARALLAX EFFECTS
  // ============================================

  function initParallax() {
    if (!CONFIG.enableParallax) return;

    const parallaxElements = document.querySelectorAll('.hero-video, .parallax');
    
    if (parallaxElements.length === 0) return;

    let ticking = false;

    window.addEventListener('scroll', () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const scrollY = window.pageYOffset;

          parallaxElements.forEach(el => {
            const speed = el.dataset.speed || CONFIG.parallaxSpeed;
            const yPos = -(scrollY * speed);
            el.style.transform = `translate3d(0, ${yPos}px, 0)`;
          });

          ticking = false;
        });

        ticking = true;
      }
    });
  }

  // ============================================
  // CURSOR EFFECTS
  // ============================================

  function initCursorEffects() {
    if (!CONFIG.enableCursorEffects) return;

    // Custom cursor trail
    const cursor = document.createElement('div');
    cursor.className = 'custom-cursor';
    cursor.style.cssText = `
      position: fixed;
      width: 20px;
      height: 20px;
      border: 2px solid rgba(255, 255, 255, 0.5);
      border-radius: 50%;
      pointer-events: none;
      z-index: 9999;
      transition: all 0.1s ease;
      display: none;
    `;
    document.body.appendChild(cursor);

    let mouseX = 0;
    let mouseY = 0;

    document.addEventListener('mousemove', (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      
      cursor.style.display = 'block';
      cursor.style.left = mouseX - 10 + 'px';
      cursor.style.top = mouseY - 10 + 'px';
    });

    // Expand cursor on interactive elements
    const interactiveElements = document.querySelectorAll('a, button, .media-card, .download-card, .discord-profile');
    
    interactiveElements.forEach(el => {
      el.addEventListener('mouseenter', () => {
        cursor.style.transform = 'scale(2)';
        cursor.style.borderColor = 'rgba(255, 255, 255, 0.8)';
      });

      el.addEventListener('mouseleave', () => {
        cursor.style.transform = 'scale(1)';
        cursor.style.borderColor = 'rgba(255, 255, 255, 0.5)';
      });
    });
  }

  // ============================================
  // SCROLL PROGRESS INDICATOR
  // ============================================

  function initScrollProgress() {
    if (!CONFIG.enableScrollProgress) return;

    const progressBar = document.createElement('div');
    progressBar.className = 'scroll-progress';
    progressBar.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 0;
      height: 3px;
      background: linear-gradient(90deg, #fff, #888);
      z-index: 10000;
      transition: width 0.1s ease;
    `;
    document.body.appendChild(progressBar);

    window.addEventListener('scroll', () => {
      const scrollPercent = (window.scrollY / (document.documentElement.scrollHeight - window.innerHeight)) * 100;
      progressBar.style.width = scrollPercent + '%';
    });
  }

  // ============================================
  // ENHANCED HOVER EFFECTS
  // ============================================

  function initHoverEffects() {
    // Tilt effect on cards
    const cards = document.querySelectorAll('.media-card, .download-card');

    cards.forEach(card => {
      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        
        const rotateX = (y - centerY) / 20;
        const rotateY = (centerX - x) / 20;

        card.style.transform = `
          perspective(1000px)
          rotateX(${rotateX}deg)
          rotateY(${rotateY}deg)
          translateY(-5px)
        `;
      });

      card.addEventListener('mouseleave', () => {
        card.style.transform = '';
      });
    });

    // Magnetic effect on buttons
    const buttons = document.querySelectorAll('.btn, .download-btn');

    buttons.forEach(btn => {
      btn.addEventListener('mousemove', (e) => {
        const rect = btn.getBoundingClientRect();
        const x = e.clientX - rect.left - rect.width / 2;
        const y = e.clientY - rect.top - rect.height / 2;

        btn.style.transform = `translate(${x * 0.2}px, ${y * 0.2}px)`;
      });

      btn.addEventListener('mouseleave', () => {
        btn.style.transform = '';
      });
    });
  }

  // ============================================
  // STAGGER ANIMATIONS
  // ============================================

  function initStaggerAnimations() {
    const staggerGroups = document.querySelectorAll('.media-grid, .downloads, .faq, .shelf-grid');

    staggerGroups.forEach(group => {
      const items = group.children;
      
      const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            Array.from(items).forEach((item, index) => {
              setTimeout(() => {
                item.style.animation = `fadeInUp 0.6s ease both`;
              }, index * 100);
            });
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.1 });

      observer.observe(group);
    });
  }

  // ============================================
  // PAGE LOAD ANIMATION
  // ============================================

  function initPageLoadAnimation() {
    // Fade in body
    document.body.style.opacity = '0';
    
    window.addEventListener('load', () => {
      setTimeout(() => {
        document.body.style.transition = 'opacity 0.6s ease';
        document.body.style.opacity = '1';
      }, 100);

      // Animate nav items
      const navLinks = document.querySelectorAll('.nav a');
      navLinks.forEach((link, index) => {
        link.style.opacity = '0';
        link.style.transform = 'translateY(-20px)';
        
        setTimeout(() => {
          link.style.transition = 'all 0.4s ease';
          link.style.opacity = '1';
          link.style.transform = 'translateY(0)';
        }, 200 + (index * 100));
      });
    });
  }

  // ============================================
  // SMOOTH SCROLL ENHANCEMENT
  // ============================================

  function initSmoothScrollEnhancement() {
    // Add easing to anchor links
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
      anchor.addEventListener('click', function(e) {
        e.preventDefault();
        const target = document.querySelector(this.getAttribute('href'));
        
        if (target) {
          const navHeight = document.querySelector('.nav')?.offsetHeight || 60;
          const targetPosition = target.getBoundingClientRect().top + window.pageYOffset - navHeight;
          
          // Smooth scroll with easing
          smoothScrollTo(targetPosition, 800);
        }
      });
    });
  }

  function smoothScrollTo(target, duration) {
    const start = window.pageYOffset;
    const distance = target - start;
    const startTime = performance.now();

    function animation(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      // Easing function
      const easing = progress < 0.5
        ? 4 * progress * progress * progress
        : 1 - Math.pow(-2 * progress + 2, 3) / 2;

      window.scrollTo(0, start + distance * easing);

      if (progress < 1) {
        requestAnimationFrame(animation);
      }
    }

    requestAnimationFrame(animation);
  }

  // ============================================
  // TEXT REVEAL ANIMATION
  // ============================================

  function initTextReveal() {
    const headings = document.querySelectorAll('h1, h2, h3');

    headings.forEach(heading => {
      const text = heading.textContent;
      heading.textContent = '';
      
      const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            animateText(heading, text);
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.5 });

      observer.observe(heading);
    });
  }

  function animateText(element, text) {
    const chars = text.split('');
    
    chars.forEach((char, index) => {
      const span = document.createElement('span');
      span.textContent = char === ' ' ? '\u00A0' : char;
      span.style.opacity = '0';
      span.style.display = 'inline-block';
      span.style.animation = `fadeIn 0.05s ease forwards ${index * 0.03}s`;
      element.appendChild(span);
    });
  }

  // ============================================
  // FLOATING ELEMENTS
  // ============================================

  function initFloatingElements() {
    const floatingElements = document.querySelectorAll('.float');

    floatingElements.forEach(el => {
      const randomDelay = Math.random() * 2;
      const randomDuration = 3 + Math.random() * 2;
      
      el.style.animationDelay = `${randomDelay}s`;
      el.style.animationDuration = `${randomDuration}s`;
    });
  }

  // ============================================
  // INTERACTIVE BACKGROUND
  // ============================================

  function initInteractiveBackground() {
    const hero = document.querySelector('.hero');
    if (!hero) return;

    hero.addEventListener('mousemove', (e) => {
      const x = e.clientX / window.innerWidth;
      const y = e.clientY / window.innerHeight;

      const video = hero.querySelector('.hero-video');
      if (video) {
        video.style.transform = `translate(${x * 20}px, ${y * 20}px) scale(1.1)`;
      }
    });
  }

  // ============================================
  // SCROLL DIRECTION DETECTION
  // ============================================

  let lastScroll = 0;

  function initScrollDirection() {
    window.addEventListener('scroll', () => {
      const currentScroll = window.pageYOffset;
      
      if (currentScroll > lastScroll) {
        document.body.classList.add('scrolling-down');
        document.body.classList.remove('scrolling-up');
      } else {
        document.body.classList.add('scrolling-up');
        document.body.classList.remove('scrolling-down');
      }

      lastScroll = currentScroll;
    });
  }

  // ============================================
  // PERFORMANCE MONITORING
  // ============================================

  if (CONFIG.debug) {
    const stats = {
      fps: 0,
      frame: 0,
      lastTime: performance.now()
    };

    function measureFPS() {
      stats.frame++;
      const now = performance.now();
      
      if (now >= stats.lastTime + 1000) {
        stats.fps = Math.round((stats.frame * 1000) / (now - stats.lastTime));
        stats.frame = 0;
        stats.lastTime = now;
        
        console.log(`[PULSE] FPS: ${stats.fps}`);
      }

      requestAnimationFrame(measureFPS);
    }

    measureFPS();
  }

  // ============================================
  // CLEANUP ON PAGE UNLOAD
  // ============================================

  window.addEventListener('beforeunload', () => {
    // Clean up any intervals or animations
    document.querySelectorAll('*').forEach(el => {
      el.style.animation = 'none';
    });
  });

  // Initialize additional features
  initFloatingElements();
  initInteractiveBackground();
  initScrollDirection();

})();