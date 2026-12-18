const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
app.use(express.static(path.join(__dirname, 'public')));

const rooms = new Map();
function getOrCreateRoom(code) {
  const key = (code || 'BHARAT-01').toUpperCase();
  if (!rooms.has(key)) rooms.set(key, { code: key, players: [], started: false, zone: { x: 0, z: 0, radius: 240 } });
  return rooms.get(key);
}

io.on('connection', (socket) => {
  let currentRoom = null;
  socket.on('joinRoom', ({ roomCode, name, charIdx, preferredTeam }) => {
    const room = getOrCreateRoom(roomCode);
    if (room.players.length >= 20) return socket.emit('roomError', 'Room is full.');
    if (currentRoom) socket.leave(currentRoom.code);
    currentRoom = room; socket.join(room.code);
    if (!room.players.find(p => p.id === socket.id)) {
      room.players.push({ id: socket.id, name: name || 'Veer-01', charIdx: charIdx || 0, team: preferredTeam || 1, x: (Math.random() - 0.5) * 40, y: 240, z: (Math.random() - 0.5) * 40, hp: 100, alive: true });
    }
    io.to(room.code).emit('roomState', room);
  });
  socket.on('updateLobbyChoice', (data) => {
    if (!currentRoom) return;
    const p = currentRoom.players.find(x => x.id === socket.id); if (!p) return;
    if (data.name) p.name = data.name; if (data.charIdx !== undefined) p.charIdx = data.charIdx; if (data.team !== undefined) p.team = data.team;
    io.to(currentRoom.code).emit('roomState', currentRoom);
  });
  socket.on('startMatch', ({ fillBots }) => {
    if (!currentRoom) return;
    currentRoom.started = true; currentRoom.zone = { x: 0, z: 0, radius: 240 };
    currentRoom.players.forEach(p => { p.hp = 100; p.alive = true; p.y = 240; });
    io.to(currentRoom.code).emit('matchStarted', { room: currentRoom, fillBots });
  });
  socket.on('playerMove', (data) => { if (currentRoom) socket.to(currentRoom.code).emit('playerMoved', { id: socket.id, ...data }); });
  socket.on('playerShoot', (data) => { if (currentRoom) socket.to(currentRoom.code).emit('playerShot', { id: socket.id, ...data }); });
  socket.on('playerHit', ({ targetId, damage }) => {
    if (!currentRoom) return;
    const t = currentRoom.players.find(p => p.id === targetId), a = currentRoom.players.find(p => p.id === socket.id);
    if (!t || !t.alive) return; t.hp = Math.max(0, t.hp - (damage || 25));
    io.to(currentRoom.code).emit('playerDamaged', { targetId, hp: t.hp });
    if (t.hp <= 0) { t.alive = false; io.to(currentRoom.code).emit('playerEliminated', { targetId, targetName: t.name, attackerId: socket.id, attackerName: a ? a.name : 'Unknown' }); }
  });
  socket.on('disconnect', () => { if (!currentRoom) return; currentRoom.players = currentRoom.players.filter(p => p.id !== socket.id); io.to(currentRoom.code).emit('roomState', currentRoom); });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Bharat Battle Royale 3D running on http://localhost:${PORT}`));
