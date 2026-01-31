/* ============================================
   PULSE - Shared Authentication
   ============================================
   Remembers paid users across ALL pages
   Include this script on EVERY page
   ============================================ */

(function() {
  'use strict';

  window.PULSE_AUTH = {
    STORAGE_KEY: 'pulse_session',
    API_URL: window.location.origin + '/api',

    // Get session from localStorage
    getSession: function() {
      try {
        var stored = localStorage.getItem(this.STORAGE_KEY);
        if (stored) {
          var data = JSON.parse(stored);
          // Check if expired (7 days)
          var age = Date.now() - (data.savedAt || 0);
          if (age < 7 * 24 * 60 * 60 * 1000) {
            return data;
          }
          this.clearSession();
        }
      } catch (e) {
        console.error('[PULSE Auth] Error:', e);
      }
      return null;
    },

    // Check if logged in
    isLoggedIn: function() {
      var session = this.getSession();
      return !!(session && session.token && session.customer);
    },

    // Get customer
    getCustomer: function() {
      var session = this.getSession();
      return session ? session.customer : null;
    },

    // Get token
    getToken: function() {
      var session = this.getSession();
      return session ? session.token : null;
    },

    // Get Discord user info
    getDiscordUser: function() {
      var customer = this.getCustomer();
      return customer ? customer.discord : null;
    },

    // Save session
    saveSession: function(token, customer) {
      try {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify({
          token: token,
          customer: customer,
          savedAt: Date.now()
        }));
        this.updateUI();
      } catch (e) {
        console.error('[PULSE Auth] Save error:', e);
      }
    },

    // Clear session (logout)
    clearSession: function() {
      try {
        localStorage.removeItem(this.STORAGE_KEY);
        this.updateUI();
      } catch (e) {
        console.error('[PULSE Auth] Clear error:', e);
      }
    },

    // Update navigation based on login state
    updateUI: function() {
      var isLoggedIn = this.isLoggedIn();
      var nav = document.querySelector('.nav nav');
      
      if (nav) {
        // Remove existing auth link
        var existing = nav.querySelector('.auth-link');
        if (existing) existing.remove();

        var isLoginPage = window.location.pathname.includes('login.html');
        var isDownloadsPage = window.location.pathname.includes('my-downloads.html');

        if (isLoggedIn) {
          // Show "My Downloads" for logged-in users (except on downloads page)
          if (!isDownloadsPage) {
            var link = document.createElement('a');
            link.href = 'my-downloads.html';
            link.textContent = 'My Downloads';
            link.className = 'auth-link';
            link.style.color = '#00ff64';
            nav.appendChild(link);
          }
        } else if (!isLoginPage) {
          // Show "Login" for non-logged-in users
          var link = document.createElement('a');
          link.href = 'login.html';
          link.textContent = 'Login';
          link.className = 'auth-link';
          nav.appendChild(link);
        }
      }

      // Show welcome banner on homepage for logged-in users
      if (isLoggedIn) {
        this.showWelcomeBanner();
      }

      // Dispatch event
      window.dispatchEvent(new CustomEvent('pulseAuthChange', {
        detail: { isLoggedIn: isLoggedIn, customer: this.getCustomer() }
      }));
    },

    // Show welcome banner on homepage
    showWelcomeBanner: function() {
      var section = document.querySelector('#downloads');
      if (section && !section.querySelector('.welcome-banner')) {
        var banner = document.createElement('div');
        banner.className = 'welcome-banner';
        banner.innerHTML = 
          '<div style="background:rgba(0,255,100,0.05);border:1px solid rgba(0,255,100,0.2);padding:25px;margin-bottom:30px;text-align:center;">' +
          '<p style="margin:0 0 15px;color:#00ff64;font-size:14px;font-weight:600;">✓ WELCOME BACK</p>' +
          '<p style="margin:0 0 15px;color:#888;font-size:14px;">You already own PULSE.</p>' +
          '<a href="my-downloads.html" style="display:inline-block;padding:12px 30px;background:transparent;border:1px solid #fff;color:#fff;text-decoration:none;font-size:12px;font-weight:600;letter-spacing:2px;text-transform:uppercase;">Go to My Downloads</a>' +
          '</div>';
        var h2 = section.querySelector('h2');
        if (h2 && h2.nextSibling) {
          h2.parentNode.insertBefore(banner, h2.nextSibling);
        }
      }
    },

    // Initialize
    init: function() {
      this.updateUI();
      if (this.isLoggedIn()) {
        console.log('[PULSE Auth] Logged in as:', this.getCustomer().email);
      } else {
        console.log('[PULSE Auth] Not logged in');
      }
    }
  };

  // Initialize when ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      window.PULSE_AUTH.init();
    });
  } else {
    window.PULSE_AUTH.init();
  }
})();
