/* ============================================
   PULSE - Complete Payment & Download Server
   ============================================
   Stripe webhooks, customer database, Discord,
   and secure download delivery
   ============================================ */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

// ============================================
// CONFIGURATION
// ============================================

const CONFIG = {
  PORT: process.env.PORT || 3000,

  // Stripe
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,

  // Security
  JWT_SECRET: process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex'),
  DOWNLOAD_TOKEN_EXPIRY: 7 * 24 * 60 * 60 * 1000, // 7 days

  // Paths
  DOWNLOADS_DIR: process.env.DOWNLOADS_DIR || path.join(__dirname, 'downloads'),
  DATABASE_FILE: process.env.DATABASE_FILE || path.join(__dirname, 'data', 'customers.json'),

  // Your domain
  SITE_URL: process.env.SITE_URL || 'http://localhost:3000',

  // Discord OAuth
  DISCORD_CLIENT_ID: process.env.DISCORD_CLIENT_ID,
  DISCORD_CLIENT_SECRET: process.env.DISCORD_CLIENT_SECRET,
  DISCORD_REDIRECT_URI: process.env.DISCORD_REDIRECT_URI || 'http://localhost:3000/auth/discord/callback',

  // Discord (for creators section)
  DISCORD_SERVER: 'https://discord.gg/mmmRp9zb'
};

// Initialize Stripe
const stripe = CONFIG.STRIPE_SECRET_KEY ? require('stripe')(CONFIG.STRIPE_SECRET_KEY) : null;

// ============================================
// CUSTOMER DATABASE
// ============================================

class CustomerDatabase {
  constructor(filepath) {
    this.filepath = filepath;
    this.data = { customers: {}, licenses: {}, discordUsers: {}, downloads: [] };
    this.load();
  }

  load() {
    try {
      const dir = path.dirname(this.filepath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      
      if (fs.existsSync(this.filepath)) {
        const content = fs.readFileSync(this.filepath, 'utf8');
        this.data = JSON.parse(content);
        // Ensure discordUsers exists for older databases
        if (!this.data.discordUsers) {
          this.data.discordUsers = {};
        }
        console.log(`✓ Loaded ${Object.keys(this.data.customers).length} customers`);
      } else {
        this.save();
        console.log('✓ Created new customer database');
      }
    } catch (error) {
      console.error('Database load error:', error);
      this.data = { customers: {}, licenses: {}, discordUsers: {}, downloads: [] };
    }
  }

  save() {
    try {
      fs.writeFileSync(this.filepath, JSON.stringify(this.data, null, 2));
    } catch (error) {
      console.error('Database save error:', error);
    }
  }

  addCustomer(email, paymentData) {
    const normalizedEmail = email.toLowerCase().trim();
    const license = this.generateLicense();
    
    const customer = {
      email: normalizedEmail,
      stripeCustomerId: paymentData.customerId,
      stripePaymentId: paymentData.paymentId,
      stripeSessionId: paymentData.sessionId,
      license: license,
      purchaseDate: new Date().toISOString(),
      products: paymentData.products || ['pulse-full'],
      aeVersion: paymentData.aeVersion || 'both',
      amount: paymentData.amount,
      currency: paymentData.currency,
      downloadCount: 0,
      lastDownload: null,
      accessTokens: []
    };

    this.data.customers[normalizedEmail] = customer;
    this.data.licenses[license] = normalizedEmail;
    this.save();

    console.log(`✓ Added customer: ${normalizedEmail} (License: ${license})`);
    return customer;
  }

  findByEmail(email) {
    return this.data.customers[email.toLowerCase().trim()];
  }

  findByLicense(license) {
    const email = this.data.licenses[license.toUpperCase()];
    return email ? this.data.customers[email] : null;
  }

  findBySessionId(sessionId) {
    return Object.values(this.data.customers).find(c => c.stripeSessionId === sessionId);
  }

  generateLicense() {
    const segments = [];
    for (let i = 0; i < 4; i++) {
      segments.push(crypto.randomBytes(2).toString('hex').toUpperCase());
    }
    return segments.join('-');
  }

  createAccessToken(email) {
    const customer = this.findByEmail(email);
    if (!customer) return null;

    const token = crypto.randomBytes(32).toString('hex');
    const expiry = Date.now() + CONFIG.DOWNLOAD_TOKEN_EXPIRY;
    
    customer.accessTokens = customer.accessTokens || [];
    customer.accessTokens.push({ token, expiry, created: Date.now() });
    
    // Keep only last 5 tokens
    if (customer.accessTokens.length > 5) {
      customer.accessTokens = customer.accessTokens.slice(-5);
    }
    
    this.save();
    return { token, expiry };
  }

  verifyToken(token) {
    for (const email in this.data.customers) {
      const customer = this.data.customers[email];
      const validToken = customer.accessTokens?.find(t => 
        t.token === token && t.expiry > Date.now()
      );
      if (validToken) {
        return customer;
      }
    }
    return null;
  }

  logDownload(email, file, ip) {
    const customer = this.findByEmail(email);
    if (customer) {
      customer.downloadCount++;
      customer.lastDownload = new Date().toISOString();
    }
    
    this.data.downloads.push({
      email,
      file,
      timestamp: new Date().toISOString(),
      ip: ip || null
    });
    
    this.save();
  }

  getAllCustomers() {
    return Object.values(this.data.customers);
  }

  // Discord methods
  findByDiscordId(discordId) {
    const email = this.data.discordUsers[discordId];
    return email ? this.data.customers[email] : null;
  }

  addDiscordUser(discordUser) {
    const discordId = discordUser.id;

    // Check if Discord ID already linked
    if (this.data.discordUsers[discordId]) {
      return this.findByDiscordId(discordId);
    }

    // Check if email matches existing customer
    if (discordUser.email) {
      const existing = this.findByEmail(discordUser.email);
      if (existing) {
        this.linkDiscord(existing.email, discordUser);
        return existing;
      }
    }

    // Create new Discord-only user (no purchase)
    const normalizedEmail = (discordUser.email || `discord_${discordId}@discord.local`).toLowerCase().trim();

    const user = {
      email: normalizedEmail,
      discord: {
        id: discordId,
        username: discordUser.username,
        avatar: discordUser.avatar,
        globalName: discordUser.global_name
      },
      purchaseDate: null,
      products: [],
      license: null,
      downloadCount: 0,
      lastDownload: null,
      accessTokens: []
    };

    this.data.customers[normalizedEmail] = user;
    this.data.discordUsers[discordId] = normalizedEmail;
    this.save();

    console.log(`✓ Added Discord user: ${discordUser.username} (${normalizedEmail})`);
    return user;
  }

  linkDiscord(email, discordUser) {
    const customer = this.findByEmail(email);
    if (!customer) return null;

    customer.discord = {
      id: discordUser.id,
      username: discordUser.username,
      avatar: discordUser.avatar,
      globalName: discordUser.global_name
    };

    this.data.discordUsers[discordUser.id] = customer.email;
    this.save();

    console.log(`✓ Linked Discord ${discordUser.username} to ${email}`);
    return customer;
  }
}

const db = new CustomerDatabase(CONFIG.DATABASE_FILE);

// ============================================
// EXPRESS APP
// ============================================

const app = express();

// CORS
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true
}));

app.use(express.json());

// Stripe webhook needs raw body
app.use('/webhook/stripe', express.raw({ type: 'application/json' }));

// JSON parsing for other routes
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static files (your website)
app.use(express.static(path.join(__dirname, 'public')));

// ============================================
// STRIPE WEBHOOK
// ============================================

app.post('/webhook/stripe', async (req, res) => {
  if (!stripe || !CONFIG.STRIPE_WEBHOOK_SECRET) {
    console.warn('⚠️ Stripe not configured, webhook ignored');
    return res.json({ received: true, warning: 'Stripe not configured' });
  }

  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      sig,
      CONFIG.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error('⚠️ Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  console.log(`📨 Stripe webhook: ${event.type}`);

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      await handleSuccessfulPayment(session);
      break;
    }
    
    case 'payment_intent.succeeded': {
      console.log(`✓ Payment succeeded: ${event.data.object.id}`);
      break;
    }

    default:
      console.log(`ℹ️ Unhandled event: ${event.type}`);
  }

  res.json({ received: true });
});

async function handleSuccessfulPayment(session) {
  try {
    const email = session.customer_details?.email || session.customer_email;
    
    if (!email) {
      console.error('⚠️ No email in checkout session');
      return;
    }

    if (db.findBySessionId(session.id)) {
      console.log(`ℹ️ Session already processed: ${session.id}`);
      return;
    }

    // Get line items
    let products = ['PULSE Full'];
    try {
      const lineItems = await stripe.checkout.sessions.listLineItems(session.id);
      products = lineItems.data.map(item => item.description || 'PULSE');
    } catch (e) {
      console.log('Could not fetch line items:', e.message);
    }

    const customer = db.addCustomer(email, {
      customerId: session.customer,
      paymentId: session.payment_intent,
      sessionId: session.id,
      products: products,
      aeVersion: session.metadata?.ae_version || 'both',
      amount: session.amount_total,
      currency: session.currency
    });

    console.log(`
╔════════════════════════════════════════╗
║     💰 NEW PURCHASE!                   ║
╠════════════════════════════════════════╣
║  Email: ${email.substring(0, 28).padEnd(28)}║
║  License: ${customer.license.padEnd(27)}║
║  Amount: ${((session.amount_total || 0) / 100).toFixed(2)} ${(session.currency || 'usd').toUpperCase().padEnd(22)}║
╚════════════════════════════════════════╝
`);

  } catch (error) {
    console.error('Error handling payment:', error);
  }
}

// ============================================
// API ROUTES
// ============================================

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    customers: Object.keys(db.data.customers).length,
    stripeConfigured: !!CONFIG.STRIPE_SECRET_KEY
  });
});

// Verify email
app.post('/api/verify-email', async (req, res) => {
  try {
    const { email } = req.body;
    
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email required' });
    }

    const customer = db.findByEmail(email);
    
    if (!customer) {
      return res.status(404).json({ 
        success: false, 
        message: 'No purchase found for this email. Please check the email you used at checkout.' 
      });
    }

    const { token } = db.createAccessToken(email);

    console.log(`🔗 Access granted for ${email}`);

    res.json({
      success: true,
      message: 'Access granted',
      token: token,
      customer: {
        email: customer.email,
        license: customer.license,
        purchaseDate: customer.purchaseDate,
        products: customer.products,
        discord: customer.discord || null
      }
    });

  } catch (error) {
    console.error('Verify email error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Verify license
app.post('/api/verify-license', (req, res) => {
  try {
    const { license } = req.body;
    
    if (!license) {
      return res.status(400).json({ success: false, message: 'License required' });
    }

    const customer = db.findByLicense(license);
    
    if (!customer) {
      return res.status(404).json({ 
        success: false, 
        message: 'Invalid license key' 
      });
    }

    const { token } = db.createAccessToken(customer.email);

    res.json({
      success: true,
      token: token,
      customer: {
        email: customer.email,
        license: customer.license,
        purchaseDate: customer.purchaseDate,
        products: customer.products,
        discord: customer.discord || null
      }
    });

  } catch (error) {
    console.error('Verify license error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Verify token
app.get('/api/verify-token', (req, res) => {
  try {
    const { token } = req.query;
    
    if (!token) {
      return res.status(400).json({ valid: false });
    }

    const customer = db.verifyToken(token);
    
    if (!customer) {
      return res.status(401).json({ valid: false, message: 'Invalid or expired token' });
    }

    res.json({
      valid: true,
      customer: {
        email: customer.email,
        license: customer.license,
        purchaseDate: customer.purchaseDate,
        products: customer.products,
        discord: customer.discord || null
      }
    });

  } catch (error) {
    console.error('Verify token error:', error);
    res.status(500).json({ valid: false });
  }
});

// Get downloads list
app.get('/api/downloads', (req, res) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '') || req.query.token;
    
    if (!token) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const customer = db.verifyToken(token);
    
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Invalid or expired session' });
    }

    const downloads = [
      {
        id: 'pulse-full-ae2023',
        name: 'PULSE Full — AE 2023+',
        description: 'UXP Panel for After Effects 2023 and newer',
        file: 'pulse-full-ae2023.zip',
        size: '12.5 MB',
        available: true
      },
      {
        id: 'pulse-full-ae2020',
        name: 'PULSE Full — AE 2020-2022',
        description: 'CEP Panel for After Effects 2020-2022',
        file: 'pulse-full-ae2020.zip',
        size: '11.8 MB',
        available: true
      },
      {
        id: 'pulse-guide',
        name: 'Installation Guide',
        description: 'Complete installation and setup instructions',
        file: 'pulse-installation-guide.pdf',
        size: '2.3 MB',
        available: true
      }
    ];

    res.json({
      success: true,
      customer: {
        email: customer.email,
        license: customer.license,
        purchaseDate: customer.purchaseDate,
        products: customer.products,
        discord: customer.discord || null
      },
      downloads: downloads
    });

  } catch (error) {
    console.error('Get downloads error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Download file
app.get('/api/download/:fileId', (req, res) => {
  try {
    const { fileId } = req.params;
    const token = req.query.token || req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const customer = db.verifyToken(token);
    
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Invalid or expired session' });
    }

    const fileMap = {
      'pulse-full-ae2023': 'pulse-full-ae2023.zip',
      'pulse-full-ae2020': 'pulse-full-ae2020.zip',
      'pulse-guide': 'pulse-installation-guide.pdf'
    };

    const filename = fileMap[fileId];
    
    if (!filename) {
      return res.status(404).json({ success: false, message: 'File not found' });
    }

    const filepath = path.join(CONFIG.DOWNLOADS_DIR, filename);
    
    if (!fs.existsSync(filepath)) {
      console.error(`File not found: ${filepath}`);
      return res.status(404).json({ success: false, message: 'File not available' });
    }

    // Log download
    db.logDownload(customer.email, filename, req.ip);
    
    console.log(`📥 Download: ${customer.email} -> ${filename}`);

    res.download(filepath, filename);

  } catch (error) {
    console.error('Download error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Success redirect
app.get('/success', (req, res) => {
  const sessionId = req.query.session_id;
  res.redirect(`/my-downloads.html${sessionId ? `?session=${sessionId}` : ''}`);
});

// ============================================
// DISCORD OAUTH
// ============================================

app.get('/auth/discord', (req, res) => {
  if (!CONFIG.DISCORD_CLIENT_ID) {
    return res.status(500).send('Discord OAuth not configured');
  }

  const params = new URLSearchParams({
    client_id: CONFIG.DISCORD_CLIENT_ID,
    redirect_uri: CONFIG.DISCORD_REDIRECT_URI,
    response_type: 'code',
    scope: 'identify email'
  });

  res.redirect(`https://discord.com/api/oauth2/authorize?${params}`);
});

app.get('/auth/discord/callback', async (req, res) => {
  const { code, error } = req.query;

  if (error || !code) {
    console.error('Discord OAuth error:', error || 'No code received');
    return res.redirect('/login.html?error=discord_denied');
  }

  try {
    // Exchange code for access token
    const tokenResponse = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CONFIG.DISCORD_CLIENT_ID,
        client_secret: CONFIG.DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: code,
        redirect_uri: CONFIG.DISCORD_REDIRECT_URI
      })
    });

    if (!tokenResponse.ok) {
      throw new Error('Failed to exchange code for token');
    }

    const tokenData = await tokenResponse.json();

    // Fetch user info from Discord
    const userResponse = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });

    if (!userResponse.ok) {
      throw new Error('Failed to fetch Discord user');
    }

    const discordUser = await userResponse.json();
    console.log(`📨 Discord login: ${discordUser.username} (${discordUser.id})`);

    // Find or create user
    let customer = db.findByDiscordId(discordUser.id);
    if (!customer) {
      customer = db.addDiscordUser(discordUser);
    }

    // Create access token
    const { token } = db.createAccessToken(customer.email);

    // Redirect to downloads page with token
    res.redirect(`/my-downloads.html?discord_token=${token}`);

  } catch (error) {
    console.error('Discord OAuth error:', error);
    res.redirect('/login.html?error=discord_failed');
  }
});

app.post('/api/link-discord', async (req, res) => {
  try {
    const authToken = req.headers.authorization?.replace('Bearer ', '') || req.body.token;
    const { discordCode } = req.body;

    if (!authToken) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const customer = db.verifyToken(authToken);
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Invalid session' });
    }

    if (!discordCode) {
      return res.status(400).json({ success: false, message: 'Discord code required' });
    }

    // Exchange code for token
    const tokenResponse = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CONFIG.DISCORD_CLIENT_ID,
        client_secret: CONFIG.DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: discordCode,
        redirect_uri: CONFIG.DISCORD_REDIRECT_URI
      })
    });

    if (!tokenResponse.ok) {
      return res.status(400).json({ success: false, message: 'Invalid Discord code' });
    }

    const tokenData = await tokenResponse.json();

    // Fetch Discord user
    const userResponse = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });

    if (!userResponse.ok) {
      return res.status(500).json({ success: false, message: 'Failed to fetch Discord user' });
    }

    const discordUser = await userResponse.json();

    // Link Discord to customer
    db.linkDiscord(customer.email, discordUser);

    res.json({
      success: true,
      message: 'Discord account linked',
      discord: {
        username: discordUser.username,
        avatar: discordUser.avatar,
        id: discordUser.id
      }
    });

  } catch (error) {
    console.error('Link Discord error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin endpoint (protect in production!)
app.get('/api/admin/customers', (req, res) => {
  const adminKey = req.headers['x-admin-key'];
  
  if (adminKey !== process.env.ADMIN_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const customers = db.getAllCustomers().map(c => ({
    email: c.email,
    license: c.license,
    purchaseDate: c.purchaseDate,
    amount: c.amount,
    downloadCount: c.downloadCount
  }));

  res.json({ customers, total: customers.length });
});

// ============================================
// ERROR HANDLING
// ============================================

app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

// ============================================
// START SERVER
// ============================================

app.listen(CONFIG.PORT, () => {
  console.log(`
╔════════════════════════════════════════════════╗
║     PULSE Server                               ║
╠════════════════════════════════════════════════╣
║  Status: Running                               ║
║  Port: ${CONFIG.PORT.toString().padEnd(40)}║
║  Customers: ${Object.keys(db.data.customers).length.toString().padEnd(36)}║
║  Stripe: ${(CONFIG.STRIPE_SECRET_KEY ? 'Configured ✓' : 'Not configured').padEnd(38)}║
╠════════════════════════════════════════════════╣
║  Endpoints:                                    ║
║  POST /webhook/stripe    - Stripe webhooks     ║
║  POST /api/verify-email  - Email verification  ║
║  POST /api/verify-license- License check       ║
║  GET  /api/downloads     - List downloads      ║
║  GET  /api/download/:id  - Download file       ║
╚════════════════════════════════════════════════╝
`);

  if (!CONFIG.STRIPE_SECRET_KEY) {
    console.warn('⚠️  STRIPE_SECRET_KEY not set - payments will not work');
    console.warn('   Copy .env.example to .env and add your keys');
  }
  if (!CONFIG.STRIPE_WEBHOOK_SECRET) {
    console.warn('⚠️  STRIPE_WEBHOOK_SECRET not set');
  }
});

module.exports = app;
