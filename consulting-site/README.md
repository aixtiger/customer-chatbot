# Consulting website

Plain HTML/CSS static site. No build step, hosted on Cloudflare Pages.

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
