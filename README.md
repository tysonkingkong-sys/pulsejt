# PULSE - Complete Server

Your PULSE website with Stripe payment integration and secure downloads.

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env
# Edit .env with your Stripe keys
```

### 3. Set Up Stripe Webhook

In [Stripe Dashboard → Webhooks](https://dashboard.stripe.com/webhooks):
1. Click "Add endpoint"
2. URL: `https://yoursite.com/webhook/stripe`
3. Select event: `checkout.session.completed`
4. Copy signing secret to `.env`

### 4. Configure Payment Link

In your Stripe Payment Link settings:
- Set **Success URL** to: `https://yoursite.com/my-downloads.html?session={CHECKOUT_SESSION_ID}`

### 5. Add Download Files

Place your files in the `downloads/` folder:
```
downloads/
├── pulse-full-ae2023.zip
├── pulse-full-ae2020.zip
├── pulse-demo-ae2023.zip
├── pulse-demo-ae2020.zip
└── pulse-installation-guide.pdf
```

### 6. Update Payment Links

Edit `public/download.html` and update the Stripe links:
```javascript
links: {
  '2020-2022': 'https://buy.stripe.com/YOUR_LINK_HERE',
  '2023+': 'https://buy.stripe.com/YOUR_LINK_HERE'
}
```

### 7. Start Server
```bash
npm start
```

## Project Structure

```
pulse-complete/
├── server.js                 # Main server
├── package.json
├── .env                      # Your config (create from .env.example)
├── data/
│   └── customers.json        # Customer database (auto-created)
├── downloads/                # Your download files
├── public/
│   ├── index.html           # Homepage
│   ├── download.html        # Purchase page
│   ├── my-downloads.html    # Customer portal
│   ├── css/
│   │   └── style.css        # Your styles
│   ├── js/
│   │   └── main.js          # Your scripts
│   └── assets/              # Images, videos
└── Dockerfile               # For deployment
```

## How It Works

1. Customer visits `download.html`
2. Selects AE version → goes to Stripe Checkout
3. Pays → Stripe sends webhook to your server
4. Server saves customer + generates license key
5. Customer redirected to `my-downloads.html`
6. Customer can always return via email/license

## Deployment Options

### Railway (Easiest)
1. Push to GitHub
2. Connect repo in Railway
3. Add environment variables
4. Deploy!

### Docker
```bash
docker build -t pulse .
docker run -p 3000:3000 --env-file .env pulse
```

### VPS
```bash
npm install
npm start
# Use PM2 for production: pm2 start server.js
```

## Support

Discord: https://discord.gg/mmmRp9zb
