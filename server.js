// server.js — IceBox Frozen Treats (Express on Heroku)
// Serves the website files (HTML, CSS, images) and handles Stripe payments.

require('dotenv').config();            // reads .env locally; Heroku uses Config Vars
const express = require('express');
const path    = require('path');
const stripe = process.env.STRIPE_SECRET_KEY
  ? require('stripe')(process.env.STRIPE_SECRET_KEY)
  : null;
if (!stripe) console.warn('STRIPE_SECRET_KEY is not set. Payments are disabled.');

const app  = express();
const PORT = process.env.PORT || 3000; // Heroku sets PORT automatically

// ── Stripe webhook (needs the RAW body, so it goes BEFORE express.json) ──
app.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers['stripe-signature'],
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error('Webhook signature failed:', err.message);
    return res.status(400).send(`Webhook error: ${err.message}`);
  }

  if (event.type === 'payment_intent.succeeded') {
    const intent = event.data.object;
    console.log('Payment succeeded:', intent.id, '$' + (intent.amount / 100).toFixed(2));
    // TODO: email receipt / notify staff
  } else if (event.type === 'payment_intent.payment_failed') {
    console.log('Payment failed:', event.data.object.id);
  }

  res.json({ received: true });
});

// ── JSON body parsing for everything else ──
app.use(express.json());

// ── Create a PaymentIntent (called by payment.html) ──
app.post('/create-payment', async (req, res) => {
  try {
    const { amount, items, customerEmail, orderNotes } = req.body;

    if (!Number.isInteger(amount) || amount < 50) {
      return res.status(400).json({ error: 'Invalid order amount.' });
    }

    const paymentIntent = await stripe.paymentIntents.create({
      amount,
      currency: 'usd',
      automatic_payment_methods: { enabled: true }, // Apple Pay, Google Pay, cards
      receipt_email: customerEmail || undefined,
      metadata: {
        order_items: items || '',
        order_notes: orderNotes || '',
        source: 'IceBox Website',
      },
      description: 'The IceBox Frozen Treats Order',
    });

    res.json({
      clientSecret: paymentIntent.client_secret,
      publishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
      total: amount,
    });
  } catch (err) {
    console.error('Stripe error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── Keep server files private (they live in the same folder as the site) ──
const PRIVATE = ['/server.js', '/package.json', '/package-lock.json', '/procfile', '/netlify.toml'];
app.use((req, res, next) => {
  const p = req.path.toLowerCase();
  if (PRIVATE.includes(p) || p.startsWith('/netlify/') || p.startsWith('/node_modules/')) {
    return res.status(404).send('Not found');
  }
  next();
});

// ── Serve the website: HTML, CSS and images from the project root ──
// Dotfiles such as .env are ignored by default.
app.get(['/icecream.html', '/icecream', '/ice-cream'], (req, res) =>
  res.redirect(301, '/ice-cream.html'));
app.use(express.static(__dirname, { dotfiles: 'ignore', extensions: ['html'] }));

// ── Home page ──
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

app.listen(PORT, () => console.log(`IceBox server running on port ${PORT}`));
