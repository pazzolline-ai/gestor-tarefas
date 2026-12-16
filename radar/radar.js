/* Desenho do radar em canvas. Norte para cima. */
(function () {
  'use strict';
  const VOLTA = 4200, calmo = matchMedia('(prefers-reduced-motion: reduce)');
  class Radar {
    constructor(cv, op) {
      this.cv = cv; this.g = cv.getContext('2d'); this.op = op || {}; this.pts = []; this.raio = 1000; this.sel = null; this.buscando = false; this.vivo = true; this.ini = performance.now();
      this.ro = new ResizeObserver(() => this.mede()); this.ro.observe(cv); this.mede();
      cv.addEventListener('click', e => { const p = this.acha(e); if (p && this.op.aoTocar) this.op.aoTocar(p.id); });
      const passo = t => { if (!this.vivo || !cv.isConnected) { this.ro.disconnect(); return; } if (!document.hidden && (!calmo.matches || this.sujo)) this.desenha(t); requestAnimationFrame(passo); };
      requestAnimationFrame(passo);
    }
    mede() { const d = Math.min(3, devicePixelRatio || 1), w = this.cv.clientWidth || 300; this.cv.width = this.cv.height = Math.round(w * d); this.d = d; this.w = w; this.sujo = true; }
    dados(pts, raio) { this.raio = raio; this.pts = pts; this.sujo = true; }
    marca(id) { this.sel = id; this.sujo = true; }
    pos(p) { const R = this.w / 2 - 14, r = Math.min(1, p.dist / this.raio) * R; return [this.w / 2 + Math.sin(p.ang) * r, this.w / 2 - Math.cos(p.ang) * r]; }
    acha(e) { const b = this.cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let m = null, md = 24; for (const p of this.pts) { const [a, c] = this.pos(p), d = Math.hypot(a - x, c - y); if (d < md) { md = d; m = p; } } return m; }
    desenha(t) {
      const g = this.g, w = this.w, c = w / 2, R = c - 14, parado = calmo.matches; this.sujo = false;
      const giro = parado ? 0.7 : ((t - this.ini) % VOLTA) / VOLTA * Math.PI * 2;
      g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, w, w);
      const f = g.createRadialGradient(c, c, 0, c, c, R); f.addColorStop(0, '#241a13'); f.addColorStop(1, '#131110');
      g.fillStyle = f; g.beginPath(); g.arc(c, c, R, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,190,150,.13)'; g.lineWidth = 1;
      for (let i = 1; i <= 4; i++) { g.beginPath(); g.arc(c, c, R * i / 4, 0, 7); g.stroke(); }
      g.beginPath(); g.moveTo(c - R, c); g.lineTo(c + R, c); g.moveTo(c, c - R); g.lineTo(c, c + R); g.stroke();
      const a0 = giro - Math.PI / 2;
      if (g.createConicGradient) { const k = g.createConicGradient(a0 - Math.PI * .62, c, c); k.addColorStop(0, 'rgba(255,122,47,0)'); k.addColorStop(.309, 'rgba(255,122,47,.42)'); k.addColorStop(.3101, 'rgba(255,122,47,0)'); g.fillStyle = k; g.beginPath(); g.arc(c, c, R, 0, 7); g.fill(); }
      g.strokeStyle = '#ff9a5e'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(a0) * R, c + Math.sin(a0) * R); g.stroke();
      if (this.op.enfeite) return;
      g.globalAlpha = this.buscando ? .25 : 1;
      let alvo = null;
      for (const p of this.pts) {
        if (p.id === this.sel) { alvo = p; continue; }
        const [x, y] = this.pos(p), luz = parado ? .5 : Math.max(0, 1 - ((giro - p.ang + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 1.3)), q = this.pts.length > 160 ? 2.6 : 3.8;
        g.globalAlpha = (this.buscando ? .25 : 1) * (p.novo ? .5 + luz * .5 : .4);
        g.fillStyle = p.cor; g.beginPath(); g.arc(x, y, q + luz * 1.6, 0, 7); g.fill();
        if (!p.novo) { g.globalAlpha = .75; g.strokeStyle = '#f6f2ec'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, q + 3, 0, 7); g.stroke(); }
      }
      g.globalAlpha = 1;
      g.fillStyle = '#f6f2ec'; g.beginPath(); g.arc(c, c, 5, 0, 7); g.fill(); g.strokeStyle = 'rgba(246,242,236,.35)'; g.lineWidth = 5; g.beginPath(); g.arc(c, c, 8, 0, 7); g.stroke();
      g.font = '600 11px -apple-system,"Segoe UI",Roboto,sans-serif'; g.fillStyle = '#b3aca3'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('N', c, 24); g.textAlign = 'left'; g.fillText(RL.fmtDist(this.raio / 2), c + R / 2 + 5, c + 10);
      if (alvo) {
        const [x, y] = this.pos(alvo); g.fillStyle = alvo.cor; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.stroke();
      }
    }
    fim() { this.vivo = false; }
  }
  window.Radar = Radar;
})();
