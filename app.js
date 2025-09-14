// app.js - simple Crash game demo server
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;
const HOST = process.env.IP || '0.0.0.0';

const ROUND_INTERVAL_MS = 8000;
const COUNTDOWN_SECONDS = 4;
const TICK_MS = 100;
const MAX_MULTIPLIER = 1000;

let round = {
  id: 0,
  state: 'waiting',
  serverSeed: null,
  serverSeedHash: null,
  nonce: 0,
  outcome: 1.0,
  bets: []
};

function genServerSeed() { return crypto.randomBytes(32).toString('hex'); }
function sha256hex(input) { return crypto.createHash('sha256').update(input).digest('hex'); }

function computeOutcomeMultiplier(serverSeed, nonce) {
  const hmac = crypto.createHmac('sha256', serverSeed).update(String(nonce)).digest('hex');
  const hexSlice = hmac.slice(0, 13);
  const num = parseInt(hexSlice, 16);
  const denom = Math.pow(16, 13);
  const r = num / denom;
  let mult = 1 / (1 - r);
  if (!isFinite(mult) || mult > MAX_MULTIPLIER) mult = MAX_MULTIPLIER;
  mult = Math.max(1.0, Number(mult.toFixed(2)));
  return mult;
}

function startNewRound() {
  round.id += 1;
  round.state = 'countdown';
  round.serverSeed = genServerSeed();
  round.serverSeedHash = sha256hex(round.serverSeed);
  round.nonce = 0;
  round.bets = [];

  round.outcome = computeOutcomeMultiplier(round.serverSeed, round.nonce);

  io.emit('round:new', {
    id: round.id,
    state: round.state,
    serverSeedHash: round.serverSeedHash,
    nextOutcomePreview: round.outcome,
    countdown: COUNTDOWN_SECONDS
  });

  setTimeout(() => {
    round.state = 'running';
    io.emit('round:start', { id: round.id, outcome: round.outcome });
    runMultiplierLoop(round.outcome);
  }, COUNTDOWN_SECONDS * 1000);
}

function runMultiplierLoop(targetMultiplier) {
  const startTime = Date.now();
  const k = 0.00085;
  let stopped = false;

  const tid = setInterval(() => {
    const elapsed = Date.now() - startTime;
    let current = Math.exp(k * elapsed);
    if (current > targetMultiplier) current = targetMultiplier;
    current = Number(current.toFixed(2));
    io.emit('multiplier:update', { multiplier: current });
    if (current >= targetMultiplier && !stopped) {
      stopped = true;
      clearInterval(tid);
      finishRound();
    }
  }, TICK_MS);
}

function finishRound() {
  round.state = 'finished';
  io.emit('round:end', {
    id: round.id,
    outcome: round.outcome,
    serverSeed: round.serverSeed,
    nonce: round.nonce
  });

  const results = [];
  round.bets.forEach(b => {
    let res = { username: b.username, amount: b.amount, cashedOut: false, payout: 0 };
    if (b.cashoutAt && b.cashoutAt <= round.outcome) {
      res.cashedOut = true;
      res.payout = Number((b.amount * b.cashoutAt).toFixed(2));
    } else {
      res.cashedOut = false;
      res.payout = 0;
    }
    results.push(res);
  });

  io.emit('round:results', { id: round.id, results });
  round.state = 'waiting';
  setTimeout(startNewRound, ROUND_INTERVAL_MS);
}

io.on('connection', socket => {
  console.log('conn:', socket.id);
  socket.emit('server:info', { roundId: round.id, state: round.state, serverSeedHash: round.serverSeedHash });

  socket.on('bet:place', data => {
    if (round.state !== 'countdown') {
      socket.emit('bet:rejected', { reason: 'Only allowed during countdown.' });
      return;
    }
    const amount = Number(data.amount);
    if (!(amount > 0)) {
      socket.emit('bet:rejected', { reason: 'Invalid amount.' });
      return;
    }
    round.bets.push({
      socketId: socket.id,
      username: data.username || 'Player',
      amount,
      cashoutAt: null
    });
    socket.emit('bet:accepted', { amount });
    io.emit('bets:update', { count: round.bets.length });
  });

  socket.on('bet:cashout', data => {
    const bet = round.bets.find(b => b.socketId === socket.id);
    if (!bet) {
      socket.emit('cashout:rejected', { reason: 'No active bet.' });
      return;
    }
    if (bet.cashoutAt) {
      socket.emit('cashout:rejected', { reason: 'Already cashed out.' });
      return;
    }
    bet.cashoutAt = Number(data.cashoutAt);
    socket.emit('cashout:accepted', { cashoutAt: bet.cashoutAt });
  });

  socket.on('disconnect', () => {
    console.log('disc:', socket.id);
  });
});

setTimeout(startNewRound, 2000);

server.listen(PORT, HOST, () => {
  console.log(`Server listening on ${HOST}:${PORT}`);
});
