# Consulting website

Plain HTML/CSS static site, served by the Cloudflare Worker `customer-chatbot` (see `wrangler.jsonc`), which also runs the chat assistant API at `/api/chat`.

- `index.html` – all page content (search for `PLACEHOLDER` to find what to replace)
- `assets/styles.css` – design
- `assets/main.js` – mobile menu and contact form
- `_headers` – security headers for Cloudflare Pages

## Deploy on Cloudflare Pages

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Pick this GitHub repo.
3. Framework preset: **None**. Build command: *(leave empty)*. Build output directory: `/`. Root directory (advanced): `consulting-site`.
4. **Save and Deploy**. You get a `*.pages.dev` address.
5. In the project → **Custom domains** → **Set up a custom domain** → enter your domain (and `www.` too). Since the domain is registered at Cloudflare, DNS is added automatically.

Every push to `main` redeploys the site automatically.

## Contact form (Formspree, free)

1. Sign up at formspree.io and create a form.
2. Replace `YOUR_FORM_ID` in `index.html` with the form's ID.

## Chat assistant

- `assets/chat-widget.js` – the embeddable chat bubble (one `<script>` tag, configured with `data-*` attributes; works on any site).
- `worker/index.js` – the chat API: calls Claude (`claude-haiku-5-5`), rate limits (10 messages/min per IP), caps message length (1,000 chars) and conversation length (40 messages), and only accepts requests from the site's own domains.
- `worker/business.js` – everything the assistant knows (services, engagement process, rules) and the escalation tool. Copy and edit this file to reuse the assistant for another business.
- Escalations ("I'll forward your query to Mr. Shiraz") are sent through the Formspree form, with the visitor's details and the full transcript.
- Needs the secret `ANTHROPIC_API_KEY` (Cloudflare dashboard → the Worker → Settings → Variables and Secrets). Never put the key in the code.

Local testing: `npm install`, put `ANTHROPIC_API_KEY=...` in `.dev.vars`, then `npx wrangler dev`.
