/**
 * Frame-by-frame Sprite Sheet Animator (SpriteAnimator.js)
 * - Loads 24-frame seamless-loop WebP sprite sheets generated from video
 * - Advances frame index continuously via delta-time (12-24 fps)
 * - Anchors every sprite cleanly at foot baseline (anchorX, anchorY)
 * - Handles exact horizontal flipping based on nativeFacing (+1 right, -1 left)
 */

export class SpriteSheet {
  constructor(name, meta, image) {
    this.name = name;
    this.meta = meta;
    this.image = image;
    this.frameFloat = 0;
    this._lastCycleIdx = -1;
  }

  /**
   * Advance animation by dt seconds.
   * Returns { frameIdx, prevFrameIdx, frac, cycleIdx }
   */
  step(dt, speedMult = 1.0, paused = false) {
    const fps = (this.meta.fps || 14) * speedMult;
    const total = this.meta.frames || 24;
    if (!paused) {
      this.frameFloat += dt * fps;
    }
    const cycleIdx = Math.floor(this.frameFloat / total);
    const wrapped = ((this.frameFloat % total) + total) % total;
    const frameIdx = Math.floor(wrapped) % total;
    const frac = wrapped - Math.floor(wrapped);
    return { frameIdx, frac, cycleIdx, total };
  }

  /**
   * Draw a specific frame anchored at world foot position (x, y).
   * desiredFacing: +1 = face right, -1 = face left.
   * worldHeight: desired rendered height in scene coordinates.
   */
  draw(ctx, x, y, worldHeight, desiredFacing = 1, frameIdxOverride = null, extraDy = 0, alpha = 1, turnScaleX = 1.0) {
    const m = this.meta;
    const img = this.image;
    if (!img || !m) return;

    const total = m.frames || 24;
    const fi = frameIdxOverride !== null
      ? ((frameIdxOverride % total) + total) % total
      : Math.floor(((this.frameFloat % total) + total) % total);

    const col = fi % m.cols;
    const row = Math.floor(fi / m.cols);
    const sx = col * m.cellW;
    const sy = row * m.cellH;

    const scale = worldHeight / (m.cellH || 220);
    // If sprite natively faces left (-1) and we want right (+1), flipX = -1!
    const native = m.nativeFacing || 1;
    const flipX = (desiredFacing >= 0 ? 1 : -1) * (native >= 0 ? 1 : -1);

    ctx.save();
    if (alpha < 0.99) ctx.globalAlpha *= alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.translate(x, y + extraDy);
    ctx.scale(flipX * turnScaleX * scale, scale);
    ctx.drawImage(
      img,
      sx, sy, m.cellW, m.cellH,
      -m.anchorX, -m.anchorY, m.cellW, m.cellH
    );
    ctx.restore();
  }
}
