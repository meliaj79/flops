const fs=require('fs');
const SP='M12 1.5C9.2 5.6 3 9.2 3 13.8a4.6 4.6 0 0 0 7.9 3.2c-.2 2-1 3.6-2.6 5.3h7.4c-1.6-1.7-2.4-3.3-2.6-5.3A4.6 4.6 0 0 0 21 13.8c0-4.6-6.2-8.2-9-12.3z';
const HT='M12 21.4l-1.4-1.3C5.4 15.4 2 12.3 2 8.5 2 5.4 4.4 3 7.5 3c1.7 0 3.4.8 4.5 2.1C13.1 3.8 14.8 3 16.5 3 19.6 3 22 5.4 22 8.5c0 3.8-3.4 6.9-8.6 11.6z';
const G='#0d6536', Y='#e9d531', R='#e3261c', F='Montserrat', T='Barlow Semi Condensed';
// One half: IRISH / OPEN right-aligned, then an upright card exactly as tall as the two lines (top of the H to the bottom of the N),
// with two more cards fanned out behind it. All solid white, sharp corners, thin green gaps between the cards.
const CAP=.7, FS=30, B1=-32, B2=-6, TOP=B1-FS*CAP, H=B2-TOP, W=H*.7;
const card=(t='',k=1)=>`<rect x="${3 + W - W * k}" y="${B2 - H * k}" width="${W * k}" height="${H * k}" rx="1.6" fill="#fff" stroke="${G}" stroke-width="1.3" ${t}/>`;
const half=()=>`<g><text font-family="${T}" font-weight="700" font-size="${FS}" letter-spacing=".2" fill="${Y}" text-anchor="end"><tspan x="1" y="${B1}">IRISH</tspan><tspan x="1" y="${B2}">OPEN</tspan></text>
  <g clip-path="url(#side)">${card(`transform="rotate(50 ${3 + W} ${B2})"`, .7)}${card(`transform="rotate(25 ${3 + W} ${B2})"`, .85)}</g>${card()}
  <path d="${SP}" fill="${G}" transform="translate(${3 + W / 2 - 9} ${TOP + H / 2 - 9.4}) scale(.75)"/></g>`;
const badge=(x,y)=>`<g transform="translate(${x} ${y})"><rect x="-5.5" y="-5.5" width="11" height="11" rx="3" fill="${R}"/><path d="M0 -3.6 L1 -1.1 L3.6 -1.1 L1.5 .6 L2.3 3.3 L0 1.7 L-2.3 3.3 L-1.5 .6 L-3.6 -1.1 L-1 -1.1z" fill="#fff"/></g>`;
const edge=`<g font-family="${F}" font-weight="700" fill="#fff">
  ${badge(32,320)}<text x="41" y="323.3" font-size="8.6" letter-spacing=".6">POKERSTARS</text>
  <text x="147.4" y="309.5" text-anchor="end" font-size="4.4" letter-spacing="1.5" fill="rgba(255,255,255,.85)">SPONSORED BY</text>
  <text x="140" y="319" font-size="8.4" letter-spacing=".1">PADDYPOWER<tspan font-size="3.6" dy="-4">.</tspan></text>
  <text x="140" y="326.5" font-size="6.6" letter-spacing=".3" fill="${R}">POKER</text></g>`;
const svg=`<svg viewBox="0 0 250 350" xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="side"><rect x="${3 + W + .6}" y="${TOP}" width="60" height="${H}"/></clipPath></defs><rect width="250" height="350" rx="20" fill="#fff"/><rect x="13" y="13" width="224" height="324" rx="10" fill="${G}"/>
${edge}<g transform="rotate(180 125 175)">${edge}</g>
<g transform="translate(125 175) scale(1.15)"><g transform="translate(2.91 3)">${half()}</g><g transform="rotate(180) translate(2.91 3)">${half()}</g></g></svg>`;
fs.writeFileSync(__dirname+'/irish-open.svg',svg);
const css=`<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@700&family=Barlow+Semi+Condensed:wght@700&display=swap" rel="stylesheet"><style>body{margin:0;background:#0b2a3d;font-family:sans-serif;color:#fff;width:1000px}.w{display:grid;grid-template-columns:auto 1fr;gap:24px;padding:24px;align-items:center}.big svg{width:330px;filter:drop-shadow(0 6px 14px rgba(0,0,0,.5))}.tab{border-radius:14px;padding:18px;display:grid;gap:14px;justify-items:center;margin-bottom:16px}.fan{display:flex}.fan svg{width:26px}.fan>div+div{margin-left:-7px}.pair{display:flex;gap:6px}.pair svg{width:52px}.ref{display:flex;gap:10px;padding:0 24px 24px}.ref img{height:230px;border-radius:10px}</style>`;
const bgs=['#0a86b4','radial-gradient(120% 80% at 50% 40%, #1f8a52 0%, #146c3e 60%, #0e5530 100%)'];
