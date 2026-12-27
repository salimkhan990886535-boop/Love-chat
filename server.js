const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const multer = require('multer');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const SECRET = 'mera-secret-key-change-karo';
const PORT = process.env.PORT || 3000;

const db = new Database('./chat.db');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT UNIQUE,
    password TEXT
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender TEXT,
    receiver TEXT,
    type TEXT,
    content TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS stories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT,
    image TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

const users = [
  { username: 'me', password: 'password1' },
  { username: 'gf', password: 'password2' }
];
users.forEach(u => {
  const exists = db.prepare('SELECT * FROM users WHERE username=?').get(u.username);
  if (!exists) {
    const hash = bcrypt.hashSync(u.password, 10);
    db.prepare('INSERT INTO users (username,password) VALUES (?,?)').run(u.username, hash);
  }
});

const uploadDir = './uploads';
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + file.originalname);
  }
});
const upload = multer({ storage });

app.use(express.json());
app.use('/uploads', express.static(uploadDir));

// LOGIN PAGE
app.get('/login', (req, res) => {
  res.send(`<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Login</title><style>*{margin:0;padding:0;box-sizing:border-box;font-family:sans-serif}body{background:#0f0f23;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh}.box{background:#1a1a2e;padding:30px;border-radius:15px;width:90%;max-width:320px;display:flex;flex-direction:column;gap:12px}.box h2{text-align:center}.box input,.box button{padding:12px;border-radius:8px;border:none;font-size:15px}.box input{background:#2d2d44;color:#fff}.box button{background:#e91e63;color:#fff;cursor:pointer;font-weight:bold}#err{color:#ff6b6b;font-size:13px;text-align:center}</style></head><body><div class="box"><h2>💕 Couple Chat</h2><input id="u" placeholder="Username (me / gf)"><input id="p" type="password" placeholder="Password"><button onclick="login()">Login</button><p id="err"></p></div><script>async function login(){const username=document.getElementById('u').value;const password=document.getElementById('p').value;const res=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})});const d=await res.json();if(d.token){localStorage.setItem('token',d.token);localStorage.setItem('username',d.username);location.href='/chat';}else{document.getElementById('err').textContent=d.error;}}</script></body></html>`);
});

// CHAT PAGE
app.get('/chat', (req, res) => {
  res.send(`<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chat</title><style>*{margin:0;padding:0;box-sizing:border-box;font-family:sans-serif}body{background:#0f0f23;color:#fff}.container{display:flex;flex-direction:column;height:100vh;max-width:600px;margin:0 auto;background:#1a1a2e}.header{padding:15px;background:#e91e63;display:flex;justify-content:space-between;align-items:center}.header button{background:rgba(0,0,0,0.3);color:#fff;border:none;padding:6px 12px;border-radius:6px;cursor:pointer;margin-left:5px}.messages{flex:1;overflow-y:auto;padding:15px;display:flex;flex-direction:column;gap:10px}.msg{max-width:70%;padding:10px 14px;border-radius:15px;word-wrap:break-word}.msg.me{align-self:flex-end;background:#e91e63}.msg.gf{align-self:flex-start;background:#2d2d44}.msg img{max-width:200px;border-radius:10px;display:block;margin-top:5px}.input-area{display:flex;padding:10px;gap:8px;background:#15152a}.input-area input[type=text]{flex:1;padding:12px;border-radius:25px;border:none;background:#2d2d44;color:#fff}.input-area button{padding:10px 16px;border-radius:25px;border:none;background:#e91e63;color:#fff;cursor:pointer}</style></head><body><div class="container"><div class="header"><span id="who"></span><div><button onclick="location.href='/profile'">👤 Profile</button><button onclick="logout()">Logout</button></div></div><div id="messages" class="messages"></div><div class="input-area"><input type="file" id="fileInput" accept="image/*" hidden><button onclick="document.getElementById('fileInput').click()">📷</button><input id="msgInput" type="text" placeholder="Message..." onkeypress="if(event.key==='Enter')send()"><button onclick="send()">Send</button></div></div><script src="/socket.io/socket.io.js"></script><script>const token=localStorage.getItem('token');const username=localStorage.getItem('username');if(!token)location.href='/login';document.getElementById('who').textContent=username==='me'?'💕 Aap (me)':'💕 GF (gf)';const socket=io();const messagesDiv=document.getElementById('messages');function renderMsg(m){const div=document.createElement('div');div.className='msg '+m.sender;if(m.type==='image'){div.innerHTML='<img src="'+m.content+'">';}else{div.textContent=m.content;}messagesDiv.appendChild(div);messagesDiv.scrollTop=messagesDiv.scrollHeight;}fetch('/api/messages',{headers:{Authorization:'Bearer '+token}}).then(r=>r.json()).then(msgs=>msgs.forEach(renderMsg));socket.on('message',renderMsg);function send(){const input=document.getElementById('msgInput');const content=input.value.trim();if(!content)return;socket.emit('send_message',{token,content});input.value='';}document.getElementById('fileInput').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;const form=new FormData();form.append('file',file);form.append('type','image');await fetch('/api/upload',{method:'POST',headers:{Authorization:'Bearer '+token},body:form});e.target.value='';});function logout(){localStorage.clear();location.href='/login';}</script></body></html>`);
});

// PROFILE PAGE
app.get('/profile', (req, res) => {
  res.send(`<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Profile</title><style>*{margin:0;padding:0;box-sizing:border-box;font-family:sans-serif}body{background:#0f0f23;color:#fff}.container{max-width:600px;margin:0 auto;min-height:100vh;background:#1a1a2e}.header{padding:15px;background:#e91e63;display:flex;justify-content:space-between;align-items:center}.header button{background:rgba(0,0,0,0.3);color:#fff;border:none;padding:6px 12px;border-radius:6px;cursor:pointer}.section{padding:20px}.section h3{margin-bottom:12px;font-size:16px;opacity:0.9}.story-ring{width:80px;height:80px;border-radius:50%;border:3px solid #e91e63;padding:3px;cursor:pointer;background:#000;overflow:hidden;display:flex;align-items:center;justify-content:center}.story-ring img{width:100%;height:100%;object-fit:cover;border-radius:50%}.stories-row{display:flex;gap:15px;flex-wrap:wrap}.story-item{text-align:center;font-size:12px;opacity:0.8}.add-story-btn{background:#e91e63;color:#fff;border:none;padding:12px 20px;border-radius:10px;cursor:pointer;font-weight:bold;margin-top:15px}.viewer{position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.95);display:none;align-items:center;justify-content:center;z-index:100}.viewer img{max-width:95%;max-height:90%;border-radius:10px}.viewer .close{position:absolute;top:20px;right:20px;color:#fff;font-size:30px;cursor:pointer}.viewer .story-info{position:absolute;top:20px;left:20px;color:#fff;font-size:14px}</style></head><body><div class="container"><div class="header"><span>👤 Profile — <span id="who"></span></span><button onclick="location.href='/chat'">💬 Chat</button></div><div class="section"><h3>📖 Aapki Story</h3><div class="stories-row" id="myStories"></div><button class="add-story-btn" onclick="document.getElementById('storyInput').click()">+ Story Add Karo</button><input type="file" id="storyInput" accept="image/*" hidden></div><div class="section"><h3>💕 Partner ki Story</h3><div class="stories-row" id="partnerStories"></div></div></div><div class="viewer" id="viewer"><span class="close" onclick="closeViewer()">✕</span><div class="story-info" id="storyInfo"></div><img id="viewerImg"></div><script>const token=localStorage.getItem('token');const username=localStorage.getItem('username');if(!token)location.href='/login';document.getElementById('who').textContent=username==='me'?'me':'gf';const partner=username==='me'?'gf':'me';async function loadStories(){const res=await fetch('/api/stories',{headers:{Authorization:'Bearer '+token}});const data=await res.json();const mine=data.filter(s=>s.username===username);const theirs=data.filter(s=>s.username===partner);renderStories('myStories',mine);renderStories('partnerStories',theirs);}function renderStories(elId,stories){const el=document.getElementById(elId);el.innerHTML='';if(stories.length===0){el.innerHTML='<p style="opacity:0.5;font-size:13px">Koi story nahi</p>';return;}stories.forEach(s=>{const d=document.createElement('div');d.className='story-item';d.innerHTML='<div class="story-ring" onclick="viewStory(\''+s.image+'\',\''+s.username+'\')"><img src="'+s.image+'"></div>';el.appendChild(d);});}function viewStory(img,user){document.getElementById('viewerImg').src=img;document.getElementById('storyInfo').textContent=user==='me'?'Aapki Story':'GF ki Story';document.getElementById('viewer').style.display='flex';}function closeViewer(){document.getElementById('viewer').style.display='none';}document.getElementById('storyInput').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;const form=new FormData();form.append('file',file);await fetch('/api/story',{method:'POST',headers:{Authorization:'Bearer '+token},body:form});e.target.value='';loadStories();});loadStories();setInterval(loadStories,5000);</script></body></html>`);
});

// API
function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  try { req.user = jwt.verify(token, SECRET); next(); }
  catch { res.status(401).json({ error: 'Invalid token' }); }
}

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE username=?').get(username);
  if (!user || !bcrypt.compareSync(password, user.password))
    return res.status(401).json({ error: 'Galat username/password' });
  const token = jwt.sign({ username }, SECRET, { expiresIn: '30d' });
  res.json({ token, username });
});

app.get('/api/messages', auth, (req, res) => {
  const msgs = db.prepare(`SELECT * FROM messages WHERE sender=? OR receiver=? ORDER BY id ASC`).all(req.user.username, req.user.username);
  res.json(msgs);
});

app.post('/api/upload', auth, upload.single('file'), (req, res) => {
  const receiver = req.user.username === 'me' ? 'gf' : 'me';
  const type = req.body.type === 'story' ? 'story' : 'image';
  const content = '/uploads/' + req.file.filename;
  const info = db.prepare('INSERT INTO messages (sender,receiver,type,content) VALUES (?,?,?,?)').run(req.user.username, receiver, type, content);
  const msg = db.prepare('SELECT * FROM messages WHERE id=?').get(info.lastInsertRowid);
  io.emit('message', msg);
  res.json(msg);
});

app.post('/api/story', auth, upload.single('file'), (req, res) => {
  const image = '/uploads/' + req.file.filename;
  const info = db.prepare('INSERT INTO stories (username,image) VALUES (?,?)').run(req.user.username, image);
  res.json({ ok: true, id: info.lastInsertRowid });
});

app.get('/api/stories', auth, (req, res) => {
  const stories = db.prepare(`SELECT * FROM stories WHERE created_at > datetime('now','-1 day') ORDER BY id DESC`).all();
  res.json(stories);
});

io.on('connection', (socket) => {
  socket.on('send_message', (data) => {
    const { token, content } = data;
    try {
      const { username } = jwt.verify(token, SECRET);
      const receiver = username === 'me' ? 'gf' : 'me';
      const info = db.prepare('INSERT INTO messages (sender,receiver,type,content) VALUES (?,?,?,?)').run(username, receiver, 'text', content);
      const msg = db.prepare('SELECT * FROM messages WHERE id=?').get(info.lastInsertRowid);
      io.emit('message', msg);
    } catch (e) {}
  });
});

app.get('/', (req, res) => res.redirect('/login'));
server.listen(PORT, () => console.log('Server running on port ' + PORT));
