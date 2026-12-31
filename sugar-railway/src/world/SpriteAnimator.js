/**
 * Frame-by-frame Sprite Sheet Animator + Smooth Crossfade Actor (SpriteAnimator.js)
 * - Supports work loop + multiple slow-life idle clips with smooth 0.28s crossfade transitions
 * - Anchors every sprite cleanly at exact foot baseline (anchorX, anchorY)
 * - Supports smooth horizontal squash-turn (turnScaleX)
 */

export class SpriteSheet {
  constructor(name, meta, image) {
    this.name = name;
    this.meta = meta;
    this.image = image;
    this.frameFloat = 0;
  }

  step(dt, speedMult = 1.0, paused = false) {
    const fps = (this.meta.fps || 14) * speedMult;
    const total = this.meta.frames || 16;
    if (!paused) {
      this.frameFloat += dt * fps;
    }
    const wrapped = ((this.frameFloat % total) + total) % total;
    const frameIdx = Math.floor(wrapped) % total;
    return { frameIdx, total };
  }

  draw(ctx, x, y, worldHeight, desiredFacing = 1, frameIdxOverride = null, extraDy = 0, alpha = 1, turnScaleX = 1.0) {
    const m = this.meta;
    const img = this.image;
    if (!img || !m || alpha <= 0.01) return;

    const total = m.frames || 16;
    const fi = frameIdxOverride !== null
      ? ((frameIdxOverride % total) + total) % total
      : Math.floor(((this.frameFloat % total) + total) % total);

    const col = fi % m.cols;
    const row = Math.floor(fi / m.cols);
    const sx = col * m.cellW;
    const sy = row * m.cellH;

    const cw = m.cellW || 220;
    const ch = m.cellH || 220;
    const ax = Number.isFinite(m.anchorX) ? m.anchorX : cw * 0.5;
    const ay = Number.isFinite(m.anchorY) ? m.anchorY : ch - 4;
    const scale = (worldHeight / (ch * (m.contentRatio || 0.90))) * (m.scaleMult || 1.0);
    const aspectX = m.aspectX || 1.0;
    const native = Number.isFinite(m.nativeFacing) ? m.nativeFacing : 1;
    const flipX = (desiredFacing >= 0 ? 1 : -1) * (native >= 0 ? 1 : -1);

    ctx.save();
    if (alpha < 0.99) ctx.globalAlpha *= alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.translate(x, y + extraDy);
    ctx.scale(flipX * turnScaleX * scale * aspectX, scale);
    ctx.drawImage(
      img,
      sx, sy, cw, ch,
      -ax, -ay, cw, ch
    );
    ctx.restore();
  }
}

/**
 * Manages a worker's work clip + N randomized slow-life idle clips with smooth crossfade!
 */
export class SpriteActor {
  constructor(workSheet, idleSheets = []) {
    this.workSheet = workSheet;
    this.idleSheets = idleSheets.filter(Boolean);
    this.mode = "idle"; // "idle" | "work"
    this.idleIdx = 0;
    this.idleTimer = 2.6 + Math.random() * 2.4;

    this.activeSheet = this.idleSheets[0] || this.workSheet;
    this.prevSheet = null;
    this.blend = 1.0; // 0 -> 1 over fadeDuration
    this.fadeDuration = 0.28;
  }

  _switchTo(nextSheet) {
    if (!nextSheet || nextSheet === this.activeSheet) return;
    this.prevSheet = this.activeSheet;
    this.activeSheet = nextSheet;
    this.activeSheet.frameFloat = 0;
    this.blend = 0.0;
  }

  step(dt, isWorking, speedMult = 1.0) {
    const targetMode = isWorking ? "work" : "idle";
    if (targetMode !== this.mode) {
      this.mode = targetMode;
      if (this.mode === "work") {
        this._switchTo(this.workSheet);
      } else {
        if (this.idleSheets.length > 0) {
          this.idleIdx = Math.floor(Math.random() * this.idleSheets.length);
          this.idleTimer = 2.8 + Math.random() * 2.6;
          this._switchTo(this.idleSheets[this.idleIdx]);
        }
      }
    } else if (this.mode === "idle" && this.idleSheets.length > 1) {
      this.idleTimer -= dt;
      if (this.idleTimer <= 0) {
        // Pick a different idle clip for genuine slow-life variety
        let next = Math.floor(Math.random() * this.idleSheets.length);
        if (next === this.idleIdx) next = (next + 1) % this.idleSheets.length;
        this.idleIdx = next;
        this.idleTimer = 3.0 + Math.random() * 2.8;
        this._switchTo(this.idleSheets[this.idleIdx]);
      }
    }

    if (this.blend < 1.0) {
      this.blend = Math.min(1.0, this.blend + dt / this.fadeDuration);
      if (this.blend >= 1.0) this.prevSheet = null;
    }

    if (this.activeSheet) {
      this.activeSheet.step(dt, speedMult, false);
    }
    if (this.prevSheet) {
      this.prevSheet.step(dt, speedMult * 0.6, false);
    }
  }

  draw(ctx, x, y, worldHeight, desiredFacing = 1, extraDy = 0, alpha = 1, turnScaleX = 1.0) {
    const ease = this.blend * this.blend * (3 - 2 * this.blend);
    if (this.prevSheet && ease < 0.99) {
      this.prevSheet.draw(ctx, x, y, worldHeight, desiredFacing, null, extraDy, alpha * (1 - ease), turnScaleX);
    }
    if (this.activeSheet) {
      this.activeSheet.draw(ctx, x, y, worldHeight, desiredFacing, null, extraDy, alpha * ease, turnScaleX);
    }
  }
}
