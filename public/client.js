const socket = io();

const multiplierEl = document.getElementById('multiplier');
const nextEl = document.getElementById('next-multiplier');
const countdownEl = document.getElementById('countdown');
const betInput = document.getElementById('betAmount');
const placeBtn = document.getElementById('placeBet');
const cashoutBtn = document.getElementById('cashout');
const autoCash = document.getElementById('autoCashout');
const historyTable = document.getElementById('history-table');

let currentMultiplier = 1.00;
let myBet = null;

function addHistoryRow(mult, result) {
  const div = document.createElement('div');
  div.className = 'row';
  const left = document.createElement('div');
  left.textContent = mult + 'x';
  left.className = 'mult-val ' + (parseFloat(mult) >= 2 ? 'mult-high' : '');
  const right = document.createElement('div');
  right.textContent = result;
  div.appendChild(left);
  div.appendChild(right);
  historyTable.prepend(div);
}

socket.on('server:info', data => {
  if (data.serverSeedHash) nextEl.textContent = 'Server seed hash: ' + data.serverSeedHash;
});

socket.on('round:new', data => {
  nextEl.textContent = '🔮 ضریب پیش‌بینی شده: ' + data.nextOutcomePreview + 'x';
  countdownEl.textContent = 'شروع در ' + data.countdown + ' ثانیه...';
  multiplierEl.textContent = '1.00x';
  myBet = null;
});

socket.on('round:start', data => {
  countdownEl.textContent = '';
});

socket.on('multiplier:update', data => {
  currentMultiplier = data.multiplier;
  multiplierEl.textContent = currentMultiplier.toFixed(2) + 'x';

  // auto-cashout check (client side)
  if (myBet && !myBet.cashedOut) {
    const target = parseFloat(autoCash.value) || 0;
    if (target > 0 && currentMultiplier >= target) {
      // trigger cashout
      socket.emit('bet:cashout', { cashoutAt: target });
      myBet.cashedOut = true;
    }
  }
});

socket.on('round:end', data => {
  addHistoryRow(data.outcome, 'ended');
  nextEl.textContent = 'seed: ' + data.serverSeed;
});

socket.on('round:results', data => {
  data.results.forEach(r => {
    if (r.cashedOut) {
      addHistoryRow(r.payout / r.amount, r.username + ' cashed out: ' + r.payout);
    }
  });
});

socket.on('bet:accepted', d => { console.log('bet accepted', d); });
socket.on('bet:rejected', d => { alert('Bet rejected: ' + d.reason); });
socket.on('cashout:accepted', d => { console.log('cashout accepted', d); });
socket.on('cashout:rejected', d => { alert('Cashout rejected: ' + d.reason); });

placeBtn.addEventListener('click', () => {
  const amount = Number(betInput.value);
  if (!(amount > 0)) { alert('مبلغ معتبر وارد کنید'); return; }
  socket.emit('bet:place', { username: 'Player', amount });
  myBet = { amount, cashedOut: false };
});

cashoutBtn.addEventListener('click', () => {
  if (!myBet) { alert('شما شرطی ثبت نکرده‌اید'); return; }
  const target = currentMultiplier;
  socket.emit('bet:cashout', { cashoutAt: target });
  myBet.cashedOut = true;
});
