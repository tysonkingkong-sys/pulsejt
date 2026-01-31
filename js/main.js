/* ============================================
   PULSE - Client-Side Lanyard + Animations
   ============================================
   Discord integration + Premium animations
   ============================================ */

(function() {
  'use strict';

  // ============================================
  // CONFIGURATION
  // ============================================
  
  const CONFIG = {
    LANYARD_API: 'https://api.lanyard.rest/v1/users',
    REFRESH_INTERVAL: 30000,
    DEBUG: true,
    // Animation settings
    observerThreshold: 0.15,
    observerRootMargin: '-50px',
    enableCursorTrail: true,
    enableScrollProgress: true,
    enableParallax: true
  };

  const USERS = {
    OWNER: '1009632785679515798',
    CO_OWNER: '824435453327310879'
  };

  // ============================================
  // STATE
  // ============================================
  
  const state = {
    profiles: {},
    lastSeen: {},
    refreshTimer: null,
    observers: []
  };

  // ============================================
  // UTILITY
  // ============================================

  function log(...args) {
    if (CONFIG.DEBUG) {
      console.log('[PULSE]', ...args);
    }
  }

  function error(...args) {
    console.error('[PULSE]', ...args);
  }

  // ============================================
  // INITIALIZATION
  // ============================================
  
  document.addEventListener('DOMContentLoaded', () => {
    try {
      log('Initializing PULSE...');
      log('⚠️ IMPORTANT: Both users must join https://discord.gg/lanyard');
      
      // Discord features
      initDiscordProfiles();
      initFAQ();
      initShelf();
      initMediaModal();
      initSmoothScroll();
      initScrollEffects();
      initVideoObservers();
      initAccessibility();
      
      // Animation features
      initScrollReveal();
      initScrollProgress();
      initCursorTrail();
      initParallax();
      initMagneticButtons();
      
      log('✓ PULSE loaded successfully');
    } catch (err) {
      error('✗ Error initializing PULSE:', err);
    }
  });

  window.addEventListener('beforeunload', cleanup);

  // ============================================
  // DISCORD PROFILES
  // ============================================

  function initDiscordProfiles() {
    const profileElements = document.querySelectorAll('.discord-profile-enhanced');
    
    if (profileElements.length === 0) {
      log('No Discord profiles found on page');
      return;
    }

    log(`Found ${profileElements.length} Discord profile(s)`);

    profileElements.forEach(el => {
      const userId = el.dataset.user;
      if (userId) {
        state.profiles[userId] = el;
        setLoadingState(el);
        log(`Registered profile: ${getUserRole(userId)}`);
      }
    });

    if (Object.keys(state.profiles).length > 0) {
      fetchAllProfiles();
      state.refreshTimer = setInterval(fetchAllProfiles, CONFIG.REFRESH_INTERVAL);
      log(`Auto-refresh enabled (every ${CONFIG.REFRESH_INTERVAL / 1000}s)`);
    }
  }

  function getUserRole(userId) {
    if (userId === USERS.OWNER) return 'Owner';
    if (userId === USERS.CO_OWNER) return 'Co-Owner';
    return 'User';
  }

  function setLoadingState(el) {
    const avatar = el.querySelector('.discord-avatar-enhanced');
    const name = el.querySelector('.profile-name');
    const username = el.querySelector('.profile-username');
    const statusText = el.querySelector('.status-text');
    
    if (avatar) avatar.src = 'https://cdn.discordapp.com/embed/avatars/0.png';
    if (name) name.textContent = 'Loading...';
    if (username) username.textContent = '@loading';
    if (statusText) statusText.textContent = 'Connecting to Lanyard...';
  }

  async function fetchAllProfiles() {
    try {
      log('Fetching profiles from Lanyard...');
      
      const promises = Object.values(USERS).map(userId => fetchUserProfile(userId));
      const results = await Promise.allSettled(promises);
      
      results.forEach((result, index) => {
        const userId = Object.values(USERS)[index];
        
        if (result.status === 'fulfilled' && result.value) {
          updateProfile(userId, result.value);
        } else {
          error(`✗ Failed to fetch ${getUserRole(userId)}:`, result.reason);
          showError(userId, 'Not in Lanyard - Join https://discord.gg/lanyard');
        }
      });

    } catch (err) {
      error('✗ Error fetching profiles:', err.message);
      showGlobalError('Connection error');
    }
  }

  async function fetchUserProfile(userId) {
    try {
      const response = await fetch(`${CONFIG.LANYARD_API}/${userId}`);
      
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('User not found - Must join https://discord.gg/lanyard');
        }
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();

      if (data.success && data.data) {
        log(`✓ Fetched ${getUserRole(userId)}`);
        return data.data;
      } else {
        throw new Error('Invalid response from Lanyard');
      }

    } catch (err) {
      error(`✗ Error fetching ${getUserRole(userId)}:`, err.message);
      throw err;
    }
  }

  function updateProfile(userId, presence) {
    const el = state.profiles[userId];
    if (!el) {
      log(`No element found for user: ${userId}`);
      return;
    }

    try {
      const user = presence.discord_user;
      const status = presence.discord_status || 'offline';

      const avatar = el.querySelector('.discord-avatar-enhanced');
      const name = el.querySelector('.profile-name');
      const username = el.querySelector('.profile-username');
      const statusText = el.querySelector('.status-text');
      const statusDot = el.querySelector('.status-dot-enhanced');

      if (avatar) {
        const avatarUrl = user.avatar
          ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`
          : 'https://cdn.discordapp.com/embed/avatars/0.png';
        
        avatar.style.opacity = '0.5';
        setTimeout(() => {
          avatar.src = avatarUrl;
          avatar.alt = user.display_name || user.username;
          avatar.style.opacity = '1';
          avatar.onerror = () => {
            avatar.src = 'https://cdn.discordapp.com/embed/avatars/0.png';
          };
        }, 150);
      }

      if (name) {
        name.textContent = user.display_name || user.global_name || user.username;
        name.style.color = '#fff';
      }

      if (username) {
        username.textContent = `@${user.username}`;
      }

      if (statusDot) {
        statusDot.className = 'status-dot-enhanced';
        statusDot.classList.add(`dot-${status}`);
        statusDot.setAttribute('aria-label', status);
      }

      if (statusText) {
        statusText.style.color = '';
        
        if (status === 'offline') {
          state.lastSeen[userId] = state.lastSeen[userId] || Date.now();
          statusText.textContent = formatLastSeen(state.lastSeen[userId]);
        } else {
          state.lastSeen[userId] = Date.now();
          
          let customStatus = null;
          if (presence.activities) {
            const custom = presence.activities.find(a => a.type === 4);
            if (custom && custom.state) {
              customStatus = custom.state;
            }
          }
          
          if (customStatus) {
            statusText.textContent = customStatus;
          } else {
            const statusLabels = {
              'online': 'Online',
              'idle': 'Idle',
              'dnd': 'Do Not Disturb'
            };
            statusText.textContent = statusLabels[status] || status;
          }
        }
      }

      el.style.cursor = 'pointer';
      el.onclick = (e) => {
        if (e.target.tagName !== 'BUTTON') {
          window.open('https://discord.gg/ZaTPBpbUJC', '_blank', 'noopener,noreferrer');
        }
      };

      el.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          el.onclick(e);
        }
      };

      log(`✓ Updated: ${getUserRole(userId)} (${user.username}) - ${status}`);

    } catch (err) {
      error('✗ Error updating profile:', err);
    }
  }

  function showError(userId, message) {
    const el = state.profiles[userId];
    if (!el) return;

    const statusText = el.querySelector('.status-text');
    const name = el.querySelector('.profile-name');
    
    if (statusText) {
      statusText.textContent = message;
      statusText.style.color = '#ff6b6b';
    }
    if (name && name.textContent === 'Loading...') {
      name.textContent = 'Not Found';
      name.style.color = '#ff6b6b';
    }
  }

  function showGlobalError(message) {
    Object.keys(state.profiles).forEach(userId => {
      showError(userId, message);
    });
  }

  function formatLastSeen(timestamp) {
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    
    if (seconds < 60) return 'Last seen just now';
    if (seconds < 3600) return `Last seen ${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `Last seen ${Math.floor(seconds / 3600)}h ago`;
    return `Last seen ${Math.floor(seconds / 86400)}d ago`;
  }

  // ============================================
  // FAQ ACCORDION
  // ============================================

  function initFAQ() {
    const faqQuestions = document.querySelectorAll('.faq-question');
    
    faqQuestions.forEach(question => {
      question.addEventListener('click', function() {
        const faqItem = this.closest('.faq-item');
        const answer = this.nextElementSibling;
        const isActive = faqItem.classList.contains('active');
        
        document.querySelectorAll('.faq-item').forEach(item => {
          item.classList.remove('active');
          const btn = item.querySelector('.faq-question');
          const ans = item.querySelector('.faq-answer');
          
          if (btn) btn.setAttribute('aria-expanded', 'false');
          if (ans) {
            ans.style.display = 'none';
            ans.setAttribute('aria-hidden', 'true');
          }
        });
        
        if (!isActive && answer) {
          faqItem.classList.add('active');
          answer.style.display = 'block';
          answer.setAttribute('aria-hidden', 'false');
          this.setAttribute('aria-expanded', 'true');
        }
      });

      question.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          question.click();
        }
      });
    });
  }

  // ============================================
  // SHELF ACCORDION
  // ============================================

  function initShelf() {
    const shelfHeaders = document.querySelectorAll('.shelf-header');
    
    shelfHeaders.forEach(header => {
      header.addEventListener('click', function() {
        const shelf = this.closest('.shelf');
        const content = shelf.querySelector('.shelf-content');
        const isOpen = shelf.classList.contains('open');
        
        shelf.classList.toggle('open');
        
        this.setAttribute('aria-expanded', !isOpen);
        if (content) {
          content.setAttribute('aria-hidden', isOpen);
        }
      });

      header.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          header.click();
        }
      });
    });
  }

  // ============================================
  // MEDIA MODAL
  // ============================================

  function initMediaModal() {
    const modal = document.getElementById('mediaModal');
    if (!modal) return;
    
    const modalContent = modal.querySelector('.modal-content');
    const closeBtn = modal.querySelector('.modal-close');
    
    document.querySelectorAll('.media-card').forEach(card => {
      const openModal = () => {
        const type = card.dataset.type;
        const src = card.dataset.full;
        
        if (!src) return;
        
        modalContent.innerHTML = '';
        
        if (type === 'image') {
          const img = document.createElement('img');
          img.src = src;
          img.alt = card.querySelector('img')?.alt || 'Modal image';
          modalContent.appendChild(img);
        }
        
        if (type === 'video') {
          const video = document.createElement('video');
          video.src = src;
          video.controls = true;
          video.autoplay = true;
          video.setAttribute('aria-label', 'Modal video');
          modalContent.appendChild(video);
        }
        
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
        closeBtn?.focus();
      };

      card.addEventListener('click', openModal);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openModal();
        }
      });
    });
    
    const closeModal = () => {
      modal.classList.remove('active');
      document.body.style.overflow = '';
      modalContent.innerHTML = '';
    };
    
    if (closeBtn) {
      closeBtn.addEventListener('click', closeModal);
    }
    
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
    
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('active')) {
        closeModal();
      }
    });
  }

  // ============================================
  // SMOOTH SCROLLING
  // ============================================

  function initSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
      anchor.addEventListener('click', function(e) {
        const href = this.getAttribute('href');
        if (href === '#') return;
        
        e.preventDefault();
        const target = document.querySelector(href);
        
        if (target) {
          const navHeight = document.querySelector('.nav')?.offsetHeight || 60;
          const targetPosition = target.getBoundingClientRect().top + window.pageYOffset - navHeight;
          
          smoothScrollTo(targetPosition, 1000);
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
  // SCROLL EFFECTS
  // ============================================

  function initScrollEffects() {
    const nav = document.querySelector('.nav');
    if (!nav) return;
    
    let ticking = false;
    
    const updateNav = () => {
      const currentScroll = window.pageYOffset;
      
      if (currentScroll > 50) {
        nav.classList.add('scrolled');
      } else {
        nav.classList.remove('scrolled');
      }
      
      ticking = false;
    };
    
    window.addEventListener('scroll', () => {
      if (!ticking) {
        window.requestAnimationFrame(updateNav);
        ticking = true;
      }
    }, { passive: true });
  }

  // ============================================
  // VIDEO OBSERVERS
  // ============================================

  function initVideoObservers() {
    const heroVideo = document.querySelector('.hero-video');
    if (heroVideo) {
      createVideoObserver(heroVideo, 0.2);
    }

    document.querySelectorAll('.media-card video').forEach(video => {
      createVideoObserver(video, 0.5);
    });
  }

  function createVideoObserver(video, threshold) {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      },
      { threshold }
    );

    observer.observe(video);
    state.observers.push(observer);
  }

  // ============================================
  // ACCESSIBILITY
  // ============================================

  function initAccessibility() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        document.body.classList.add('keyboard-nav');
      }
    });

    document.addEventListener('mousedown', () => {
      document.body.classList.remove('keyboard-nav');
    });

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.documentElement.style.setProperty('scroll-behavior', 'auto');
    }
  }

  // ============================================
  // SCROLL REVEAL ANIMATIONS
  // ============================================

  function initScrollReveal() {
    const elements = document.querySelectorAll('.section, .media-card, .download-card, .creator-card, .faq-item, .shelf');
    if (elements.length === 0) return;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          setTimeout(() => {
            entry.target.style.willChange = 'auto';
          }, 1000);
        }
      });
    }, {
      threshold: CONFIG.observerThreshold,
      rootMargin: CONFIG.observerRootMargin
    });

    elements.forEach(el => {
      el.style.willChange = 'transform, opacity';
      observer.observe(el);
    });

    state.observers.push(observer);
    log(`Observing ${elements.length} elements for scroll reveal`);
  }

  // ============================================
  // SCROLL PROGRESS BAR
  // ============================================

  function initScrollProgress() {
    if (!CONFIG.enableScrollProgress) return;

    const progressBar = document.createElement('div');
    progressBar.className = 'scroll-progress';
    document.body.appendChild(progressBar);

    let ticking = false;

    const updateProgress = () => {
      const scrollPercent = (window.scrollY / (document.documentElement.scrollHeight - window.innerHeight)) * 100;
      progressBar.style.width = `${scrollPercent}%`;
      ticking = false;
    };

    window.addEventListener('scroll', () => {
      if (!ticking) {
        requestAnimationFrame(updateProgress);
        ticking = true;
      }
    }, { passive: true });

    log('✓ Scroll progress initialized');
  }

  // ============================================
  // CURSOR TRAIL
  // ============================================

  function initCursorTrail() {
    if (!CONFIG.enableCursorTrail || window.matchMedia('(max-width: 768px)').matches) return;

    const cursor = document.createElement('div');
    cursor.className = 'cursor-trail';
    document.body.appendChild(cursor);

    let mouseX = 0, mouseY = 0;
    let cursorX = 0, cursorY = 0;

    document.addEventListener('mousemove', (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      cursor.classList.add('active');
    });

    document.addEventListener('mouseleave', () => {
      cursor.classList.remove('active');
    });

    function updateCursor() {
      const dx = mouseX - cursorX;
      const dy = mouseY - cursorY;
      
      cursorX += dx * 0.15;
      cursorY += dy * 0.15;
      
      cursor.style.left = `${cursorX - 20}px`;
      cursor.style.top = `${cursorY - 20}px`;
      
      requestAnimationFrame(updateCursor);
    }
    
    updateCursor();

    const interactives = document.querySelectorAll('a, button, .media-card, .download-card, .creator-card, .discord-profile-enhanced');
    
    interactives.forEach(el => {
      el.addEventListener('mouseenter', () => {
        cursor.style.transform = 'scale(1.5)';
        cursor.style.borderColor = 'rgba(255, 255, 255, 0.6)';
      });

      el.addEventListener('mouseleave', () => {
        cursor.style.transform = 'scale(1)';
        cursor.style.borderColor = 'rgba(255, 255, 255, 0.3)';
      });
    });

    log('✓ Cursor trail initialized');
  }

  // ============================================
  // PARALLAX
  // ============================================

  function initParallax() {
    if (!CONFIG.enableParallax) return;

    const parallaxElements = document.querySelectorAll('.hero-video');
    if (parallaxElements.length === 0) return;

    let ticking = false;

    window.addEventListener('scroll', () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          const scrollY = window.pageYOffset;

          parallaxElements.forEach(el => {
            const speed = 0.5;
            const yPos = -(scrollY * speed);
            el.style.transform = `translate3d(0, ${yPos}px, 0) scale(1.1)`;
          });

          ticking = false;
        });

        ticking = true;
      }
    }, { passive: true });

    log('✓ Parallax initialized');
  }

  // ============================================
  // MAGNETIC BUTTONS
  // ============================================

  function initMagneticButtons() {
    const buttons = document.querySelectorAll('.btn, .download-btn, .creator-card');

    buttons.forEach(btn => {
      btn.addEventListener('mousemove', (e) => {
        const rect = btn.getBoundingClientRect();
        const x = e.clientX - rect.left - rect.width / 2;
        const y = e.clientY - rect.top - rect.height / 2;

        btn.style.transform = `translate(${x * 0.15}px, ${y * 0.15}px)`;
      });

      btn.addEventListener('mouseleave', () => {
        btn.style.transform = '';
      });
    });

    log('✓ Magnetic buttons initialized');
  }

  // ============================================
  // CLEANUP
  // ============================================

  function cleanup() {
    if (state.refreshTimer) {
      clearInterval(state.refreshTimer);
      state.refreshTimer = null;
    }
    state.observers.forEach(observer => observer.disconnect());
    log('✓ Cleanup complete');
  }

  // ============================================
  // DEBUG INFO
  // ============================================

  if (CONFIG.DEBUG) {
    window.PULSE = {
      config: CONFIG,
      state: state,
      refresh: fetchAllProfiles,
      version: '2.0.0 - Enhanced with Animations'
    };
    log('Debug mode enabled. Access via window.PULSE');
    log('To manually refresh: PULSE.refresh()');
  }

})();