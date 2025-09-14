Crash Game Demo (Node.js + Socket.IO)
------------------------------------

Contents:
- app.js               (server)
- package.json
- public/index.html
- public/style.css
- public/client.js

Quick start (local):
1. Install Node.js (v16+).
2. In project folder: `npm install`
3. Run: `node app.js`
4. Open http://localhost:3000

Deploy on cPanel (Node.js App):
- Upload and extract this zip to your home directory.
- In cPanel > Setup Node.js App: create app pointing to the project root (where package.json is).
- Set startup file to app.js, run NPM Install, then Start Application.
- Make sure your domain/subdomain points to the hosting and SSL is configured for wss if using HTTPS.

Note:
This is a demo implementation for learning and testing. Do NOT use it for real gambling/financial operations without proper legal, security and accounting checks.
