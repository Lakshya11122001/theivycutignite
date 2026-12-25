# THE IVY CUTS — Node.js hosting package

Complete website (portfolio, service pages, animated brand logos, pricing packages, contact form and protected admin panel). No npm dependencies. Node.js 22 or later is required.

## Windows quick start
1. Extract everything to one folder, preserving its structure.
2. Install Node.js 22 or newer.
3. Double-click **start.bat**. On the first launch it generates a unique strong admin password and session secret in a private .env file, and displays the password once.
4. Website: http://localhost:3000
5. Admin: http://localhost:3000/admin — username ivycut; use the generated password (or your configured IVY_ADMIN_PASSWORD).
6. Keep .env private. Do not publish it or share the generated password. Restart with start.bat whenever needed. If you lose the password, edit the private .env and restart.

For another OS: run `node setup.js` then `npm start`. Alternatively copy .env.example to .env and set a unique password of 12+ characters and random session secret of 32+ characters. Run `npm test` for automated integration checks; the test uses temporary storage.

## Folder layout
- data/config.json: local port and support information.
- data/content.json: actual portfolio entries, pricing and enquiry records. The server updates it on each change.
- data/content.json.backup: the previous JSON revision, automatically updated before a write.
- data/user.json: admin username and environment-variable names. Password and session secret live in .env, not here.
- public/index.html, public/admin.html: actual served templates for the homepage and authenticated dashboard. Do not serve this directory using a generic static server.
- public/uploads/: local uploaded media and file metadata. Uploads are served exclusively via authorization/visibility-checked /media routes.
- server.js, app.mjs, bucket.mjs, media-bucket.mjs: Node backend, other service pages, JSON storage and streaming media storage.
- setup.js, start.bat, package.json, .env.example: startup and settings.
- test.mjs: API and persistence integration test.

Stop the server before manually editing data files or restoring the backup. Restore content.json.backup to content.json only after saving a separate copy of both current files. Back up uploads separately; the JSON backup does not restore deleted binary media. Keep all data files private, especially enquiries. This runs as one Node process.

## Deploy on Render or another Node host
Commit the clean, delivered source tree to a private Git repository. Never commit .env, production content.json, backups containing enquiries or actual uploads. Use a Node Web Service, build command npm install, start command npm start, health check /health. Set:
- IVY_ADMIN_PASSWORD: 12+ characters, strong and unique.
- IVY_SESSION_SECRET: a randomly generated 32+ character secret.
- NODE_ENV: production.
- DATA_DIR: a path on your persistent mounted disk, e.g. /var/data/ivy-cuts. When DATA_DIR is set, uploaded files default to DATA_DIR/uploads instead of public/uploads. Optional UPLOAD_DIR can override this location.
- PORT: supplied by host; local default 3000.

On first start, the packaged content.json seeds an empty persistent data directory; thereafter the server uses the persistent version. A free ephemeral filesystem can lose changes and uploads on restart. Use a persistent disk and back it up. Static-only hosting cannot run this backend. If you have pre-existing uploads from the earlier hosting package or ChatGPT Site, they are not automatically migrated; preserve your old data and re-upload or migrate it separately.

## Pricing, contact and media
Sign in to /admin. Edit pricing packages, upload photos or videos (maximum 75 MB), manage visibility, remove media, update brand logos, and view enquiries. Use MP4/H.264 for broad video compatibility. For logos choose Brand logo and the exact brand name. Pricing edits are stored in content.json.

Contact submissions are stored even without email configuration. For automatic delivery to theivycuts.support@gmail.com, verify your sending domain with Resend and configure RESEND_API_KEY (sending-only key) and IVY_EMAIL_FROM (verified-domain sender) as private environment variables. Without these, visitors can use the manual email fallback, and admin can retry saved enquiries after configuration. Real delivery requires your credentials and has not been tested.

## Cloudflare alternative
Use the separate Cloudflare ZIP; it is a Worker + R2 deployment, not a Node server. Follow its own README and configure admin credentials, R2 and optionally the same email provider.
