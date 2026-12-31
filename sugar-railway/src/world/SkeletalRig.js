/**
 * Spine-style 2D Cut-Out Skeletal Animation Engine (SkeletalRig.js)
 * - Continuous real-time delta-time interpolation (60fps / 120Hz native)
 * - Cubic-Bezier keyframe tracks + damped spring-damper for crossfade & follow-through
 * - Overlapping secondary motion (skirts, aprons, tools, cane leaves) + natural blinking
 * - Bold, readable silhouettes designed for mobile portrait view (412x915)
 */

export function cubicBezier(t, p1x, p1y, p2x, p2y) {
  const x = Math.max(0, Math.min(1, t));
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let u = x;
  for (let i = 0; i < 5; i++) {
    const inv = 1 - u;
    const bx = 3 * inv * inv * u * p1x + 3 * inv * u * u * p2x + u * u * u;
    const dbx = 3 * inv * inv * p1x + 6 * inv * u * (p2x - p1x) + 3 * u * u * (1 - p2x);
    if (Math.abs(dbx) < 1e-5) break;
    u = Math.max(0, Math.min(1, u - (bx - x) / dbx));
  }
  const inv = 1 - u;
  return 3 * inv * inv * u * p1y + 3 * inv * u * u * p2y + u * u * u;
}

export const EASE = {
  smooth: [0.42, 0.0, 0.58, 1.0],
  easeOut: [0.16, 1.0, 0.3, 1.0],
  easeIn: [0.55, 0.05, 0.85, 0.2],
  snap: [0.20, 1.0, 0.32, 1.0],
  overshoot: [0.34, 1.48, 0.64, 1.0],
};

export function sampleTrack(keys, phase) {
  const p = ((phase % 1) + 1) % 1;
  const n = keys.length;
  if (n === 0) return 0;
  if (n === 1) return keys[0].v;
  let i = 0;
  for (; i < n - 1; i++) {
    if (p >= keys[i].t && p <= keys[i + 1].t) break;
  }
  const a = keys[i];
  const b = keys[(i + 1) % n];
  const span = b.t > a.t ? b.t - a.t : 1 - a.t + b.t;
  const local = span > 1e-5 ? (p >= a.t ? p - a.t : 1 - a.t + p) / span : 0;
  const e = a.ease || EASE.smooth;
  const k = cubicBezier(local, e[0], e[1], e[2], e[3]);
  return a.v + (b.v - a.v) * k;
}

export class SpringValue {
  constructor(initial = 0, stiffness = 120, damping = 16) {
    this.value = initial;
    this.velocity = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }
  step(target, dt) {
    const h = Math.min(dt, 0.033);
    const force = (target - this.value) * this.stiffness;
    const accel = force - this.velocity * this.damping;
    this.velocity += accel * h;
    this.value += this.velocity * h;
    return this.value;
  }
}

export class WorkerRigInstance {
  constructor(id, rigMeta, partImages) {
    this.id = id;
    this.meta = rigMeta;
    this.parts = partImages;

    this.springs = {
      skirtLag: new SpringValue(0, 62, 8.8),
      headLead: new SpringValue(0, 140, 16),
      toolRebound: new SpringValue(0, 155, 11),
      facing: new SpringValue(id === "driver" ? -1 : 1, 110, 17),
      caneAlpha: new SpringValue(1, 80, 14),
      inspectBlend: new SpringValue(0, 55, 13),
    };

    this.blinkTimer = 1.5 + Math.random() * 2.5;
    this.blinkProgress = 0;

    this._lastSlashCycle = -1;
    this._lastMudCycle = -1;
    this._lastUnloadCycle = -1;
  }

  _updateBlink(dt) {
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      const dur = 0.16;
      const elapsed = -this.blinkTimer;
      if (elapsed < dur) {
        this.blinkProgress = Math.sin((elapsed / dur) * Math.PI);
      } else {
        this.blinkProgress = 0;
        this.blinkTimer = 2.6 + Math.random() * 2.8;
      }
    } else {
      this.blinkProgress = 0;
    }
  }

  draw(ctx, x, y, baseScale, facingScale, pose) {
    const m = this.meta;
    const p = m.parts;
    const s = baseScale;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.translate(x, y + (pose.pelvisY || 0) * s);
    ctx.scale(facingScale * s, s);

    const ox = -m.w * 0.5;
    const oy = -m.h + 4;

    const drawPartAt = (name, extraAngle = 0, extraDx = 0, extraDy = 0, extraScaleX = 1, extraScaleY = 1, alpha = 1) => {
      const img = this.parts[name];
      const pm = p[name];
      if (!img || !pm || alpha <= 0.01) return;
      ctx.save();
      if (alpha < 0.99) ctx.globalAlpha *= alpha;
      ctx.translate(ox + pm.worldPivotX + extraDx, oy + pm.worldPivotY + extraDy);
      if (extraAngle) ctx.rotate(extraAngle);
      if (extraScaleX !== 1 || extraScaleY !== 1) ctx.scale(extraScaleX, extraScaleY);
      ctx.drawImage(img, -pm.pivotX, -pm.pivotY, pm.w, pm.h);
      ctx.restore();
    };

    const drawLimbChain = (upperName, lowerName, upperAng, lowerAng, toolName = null, toolAng = 0, toolAlpha = 1, parentShiftX = 0, parentShiftY = 0) => {
      const uImg = this.parts[upperName];
      const uM = p[upperName];
      const lImg = this.parts[lowerName];
      const lM = p[lowerName];
      if (!uImg || !uM) return;

      ctx.save();
      ctx.translate(ox + uM.worldPivotX + parentShiftX, oy + uM.worldPivotY + parentShiftY);
      ctx.rotate(upperAng);
      ctx.drawImage(uImg, -uM.pivotX, -uM.pivotY, uM.w, uM.h);

      if (lImg && lM) {
        const relX = lM.worldPivotX - uM.worldPivotX;
        const relY = lM.worldPivotY - uM.worldPivotY;
        ctx.translate(relX, relY);
        ctx.rotate(lowerAng);
        ctx.drawImage(lImg, -lM.pivotX, -lM.pivotY, lM.w, lM.h);

        if (toolName && this.parts[toolName] && p[toolName] && toolAlpha > 0.01) {
          const tImg = this.parts[toolName];
          const tM = p[toolName];
          ctx.save();
          if (toolAlpha < 0.99) ctx.globalAlpha *= toolAlpha;
          ctx.translate(tM.worldPivotX - lM.worldPivotX, tM.worldPivotY - lM.worldPivotY);
          ctx.rotate(toolAng);
          ctx.drawImage(tImg, -tM.pivotX, -tM.pivotY, tM.w, tM.h);
          ctx.restore();
        }
      }
      ctx.restore();
    };

    const torsoAng = pose.torso || 0;
    const breath = pose.breath || 1.0;

    // 1. Back & Front Legs (2-bone thigh -> shin+foot chains)
    drawLimbChain("leg_r_upper", "leg_r_lower", pose.legR_up || 0, pose.legR_low || 0);
    drawLimbChain("leg_l_upper", "leg_l_lower", pose.legL_up || 0, pose.legL_low || 0);

    // 2. Pelvis / Skirt / Apron (rotates with overlapping spring lag)
    if (p.skirt) {
      drawPartAt("skirt", pose.skirt || 0, 0, 0, 1, 1);
    }

    // 3. Torso bone hierarchy
    const tM = p.torso;
    if (tM && this.parts.torso) {
      ctx.save();
      ctx.translate(ox + tM.worldPivotX, oy + tM.worldPivotY);
      ctx.rotate(torsoAng);
      ctx.scale(1 / Math.sqrt(breath), breath);

      const drawArm = (upperName, lowerName, uAng, lAng, toolName = null, tAng = 0, tAlpha = 1) => {
        const uImg = this.parts[upperName];
        const uM = p[upperName];
        const lImg = this.parts[lowerName];
        const lM = p[lowerName];
        if (!uImg || !uM) return;
        ctx.save();
        ctx.translate(uM.worldPivotX - tM.worldPivotX, uM.worldPivotY - tM.worldPivotY);
        ctx.rotate(uAng);
        ctx.drawImage(uImg, -uM.pivotX, -uM.pivotY, uM.w, uM.h);
        if (lImg && lM) {
          ctx.translate(lM.worldPivotX - uM.worldPivotX, lM.worldPivotY - uM.worldPivotY);
          ctx.rotate(lAng);
          ctx.drawImage(lImg, -lM.pivotX, -lM.pivotY, lM.w, lM.h);
          if (toolName && this.parts[toolName] && p[toolName] && tAlpha > 0.01) {
            const ti = this.parts[toolName];
            const tm = p[toolName];
            ctx.save();
            if (tAlpha < 0.99) ctx.globalAlpha *= tAlpha;
            ctx.translate(tm.worldPivotX - lM.worldPivotX, tm.worldPivotY - lM.worldPivotY);
            ctx.rotate(tAng);
            ctx.drawImage(ti, -tm.pivotX, -tm.pivotY, tm.w, tm.h);
            ctx.restore();
          }
        }
        ctx.restore();
      };

      // Driver's cane bundle sits behind head on shoulder
      if (this.id === "driver" && this.parts.tool && p.tool && (pose.toolAlpha ?? 1) > 0.01) {
        const ti = this.parts.tool;
        const tm = p.tool;
        ctx.save();
        ctx.globalAlpha *= (pose.toolAlpha ?? 1);
        ctx.translate(tm.worldPivotX - tM.worldPivotX + (pose.toolDx || 0), tm.worldPivotY - tM.worldPivotY + (pose.toolDy || 0));
        ctx.rotate(pose.tool || 0);
        ctx.drawImage(ti, -tm.pivotX, -tm.pivotY, tm.w, tm.h);
        ctx.restore();
      }

      // Far arm
      drawArm(
        "arm_r_upper",
        "arm_r_lower",
        pose.armR_up || 0,
        pose.armR_low || 0,
        this.id === "funnel_worker" ? "tool" : null,
        pose.tool || 0,
        pose.toolAlpha ?? 1
      );

      // Torso
      ctx.drawImage(this.parts.torso, -tM.pivotX, -tM.pivotY, tM.w, tM.h);

      // Head + natural eye blink
      const hImg = this.parts.head;
      const hM = p.head;
      if (hImg && hM) {
        ctx.save();
        ctx.translate(hM.worldPivotX - tM.worldPivotX, hM.worldPivotY - tM.worldPivotY);
        ctx.rotate(pose.head || 0);
        ctx.drawImage(hImg, -hM.pivotX, -hM.pivotY, hM.w, hM.h);

        if (this.blinkProgress > 0.15 && m.eye) {
          const ex = m.eye[0] - hM.worldPivotX;
          const ey = m.eye[1] - hM.worldPivotY;
          const span = m.eyeSpan || 20;
          ctx.strokeStyle = "rgba(42, 26, 20, " + (this.blinkProgress * 0.78).toFixed(3) + ")";
          ctx.lineWidth = 2.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(ex - span * 0.55, ey);
          ctx.quadraticCurveTo(ex - span * 0.3, ey + 2.5 * this.blinkProgress, ex - span * 0.08, ey);
          ctx.moveTo(ex + span * 0.08, ey);
          ctx.quadraticCurveTo(ex + span * 0.3, ey + 2.5 * this.blinkProgress, ex + span * 0.55, ey);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Near arm + attached tool (farmer's cane knife / master's ladle)
      drawArm(
        "arm_l_upper",
        "arm_l_lower",
        pose.armL_up || 0,
        pose.armL_low || 0,
        this.id === "farmer" || this.id === "master" ? "tool" : null,
        pose.tool || 0,
        pose.toolAlpha ?? 1
      );

      // Golden syrup drip off master's ladle during inspection
      if (this.id === "master" && (pose.syrupDrip || 0) > 0.05) {
        ctx.save();
        ctx.fillStyle = "rgba(245, 178, 52, " + (pose.syrupDrip * 0.88).toFixed(3) + ")";
        ctx.beginPath();
        ctx.ellipse(-62, -135 + (1 - pose.syrupDrip) * 32, 3.6, 7.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    ctx.restore();
  }
}

/**
 * 1. FARMER (蔗農) — Dramatic >95° overhead-to-low machete chop cycle (2.0s)
 * Anticipation wind-up -> Crisp downward slash + cane leaf burst -> Follow-through toss -> Recovery
 */
export function evaluateFarmer(rig, elapsed, dt, callbacks) {
  rig._updateBlink(dt);
  const cycleSec = 2.0;
  const cycleIdx = Math.floor(elapsed / cycleSec);
  const phase = (elapsed % cycleSec) / cycleSec;

  if (phase >= 0.42 && phase < 0.52 && rig._lastSlashCycle !== cycleIdx) {
    rig._lastSlashCycle = cycleIdx;
    if (callbacks?.onSlashImpact) callbacks.onSlashImpact();
  }

  // Strong torso coil back (-13°) -> forward drive into slash (+17°)
  const torso = sampleTrack([
    { t: 0.00, v: 0.02,  ease: EASE.smooth },
    { t: 0.26, v: -0.22, ease: EASE.easeIn },
    { t: 0.44, v: 0.28,  ease: EASE.snap },
    { t: 0.68, v: 0.14,  ease: EASE.smooth },
    { t: 1.00, v: 0.02 },
  ], phase);

  // Near arm holding machete: raises HIGH overhead (-1.32 rad = -76°) -> chops DOWN (+0.42 rad = +24°) => 100° arc!
  const armL_up = sampleTrack([
    { t: 0.00, v: 0.05,  ease: EASE.smooth },
    { t: 0.26, v: -1.32, ease: EASE.easeIn },    // high overhead wind-up!
    { t: 0.44, v: 0.42,  ease: EASE.snap },      // crisp downward slash!
    { t: 0.62, v: 0.18,  ease: EASE.overshoot }, // follow-through rebound
    { t: 1.00, v: 0.05 },
  ], phase);

  // Forearm elbow whip: cocks back (-0.75 rad) -> snaps through (+0.45 rad) => 69° elbow whip!
  const armL_low = sampleTrack([
    { t: 0.00, v: 0.05,  ease: EASE.smooth },
    { t: 0.26, v: -0.75, ease: EASE.easeIn },
    { t: 0.45, v: 0.45,  ease: EASE.snap },
    { t: 0.66, v: 0.15,  ease: EASE.smooth },
    { t: 1.00, v: 0.05 },
  ], phase);

  // Knife wrist inertia rebound (spring-damped!)
  const toolTarget = sampleTrack([
    { t: 0.00, v: 0.0,   ease: EASE.smooth },
    { t: 0.26, v: -0.58, ease: EASE.easeIn },
    { t: 0.46, v: 0.52,  ease: EASE.snap },
    { t: 0.64, v: -0.14, ease: EASE.overshoot },
    { t: 1.00, v: 0.0 },
  ], phase);

  // Right arm counter-balances & sweeps cut cane aside
  const armR_up = sampleTrack([
    { t: 0.00, v: 0.0,   ease: EASE.smooth },
    { t: 0.26, v: 0.48,  ease: EASE.smooth },
    { t: 0.50, v: -0.52, ease: EASE.easeOut },
    { t: 0.78, v: -0.18, ease: EASE.smooth },
    { t: 1.00, v: 0.0 },
  ], phase);

  // Dynamic weight drop into slash (feet stay planted on ground via matching knee bend!)
  const pelvisY = sampleTrack([
    { t: 0.00, v: 0,    ease: EASE.smooth },
    { t: 0.26, v: -4.0, ease: EASE.smooth }, // rises slightly on wind-up
    { t: 0.44, v: 13.5, ease: EASE.snap },   // drops weight into chop
    { t: 0.70, v: 4.0,  ease: EASE.smooth },
    { t: 1.00, v: 0 },
  ], phase);

  const skirtLag = rig.springs.skirtLag.step(-torso * 1.25 - armL_up * 0.16, dt);
  const toolSpring = rig.springs.toolRebound.step(toolTarget, dt);
  const head = -torso * 0.48 + Math.sin(elapsed * 3.0) * 0.05;
  const breath = 1.0 + Math.sin(elapsed * 2.8) * 0.016;

  const kneeBend = Math.max(0, pelvisY) * 0.022;
  return {
    pelvisY,
    torso,
    head,
    skirt: skirtLag,
    armL_up,
    armL_low,
    tool: toolSpring,
    armR_up,
    armR_low: -armR_up * 0.55,
    legL_up: -kneeBend * 1.15,
    legL_low: kneeBend * 1.85,
    legR_up: kneeBend * 0.95,
    legR_low: -kneeBend * 1.45,
    breath,
  };
}

/**
 * 2. MASTER (熬糖師傅) — Vigorous circular ladle stirring (>80° sweep) + syrup inspection
 */
export function evaluateMaster(rig, elapsed, dt) {
  rig._updateBlink(dt);
  const stirFreq = 2.6;
  const stirAng = elapsed * stirFreq;
  const cycleBlock = (elapsed % 8.0) / 8.0;
  const inspectTarget = cycleBlock > 0.68 && cycleBlock < 0.92 ? 1.0 : 0.0;
  const inspect = rig.springs.inspectBlend.step(inspectTarget, dt);

  // Big circular stirring motion clearly readable on mobile
  const stirTorso = Math.sin(stirAng) * 0.17;
  const stirArmL_up = Math.sin(stirAng) * 0.72 - 0.22;     // ~82° shoulder sweep!
  const stirArmL_low = Math.cos(stirAng) * 0.68 - 0.18;    // ~78° circular elbow drive!
  const stirTool = Math.sin(stirAng + 0.65) * 0.52;        // ~60° ladle stir arc!
  const stirArmR_up = Math.cos(stirAng) * 0.44 - 0.12;
  const stirArmR_low = Math.sin(stirAng - 0.5) * 0.48;

  // Inspection pose: lifts ladle high to examine dripping golden syrup
  const inspTorso = -0.08;
  const inspArmL_up = -0.82;
  const inspArmL_low = -0.45;
  const inspTool = 0.38 + Math.sin(elapsed * 4.5) * 0.10;
  const inspHead = 0.22 + Math.sin(elapsed * 2.8) * 0.05;

  const mix = (a, b) => a + (b - a) * inspect;
  const torso = mix(stirTorso, inspTorso);
  const skirtLag = rig.springs.skirtLag.step(-torso * 1.25 + Math.sin(stirAng - 0.8) * 0.08, dt);
  const breath = 1.0 + Math.sin(elapsed * 2.4 + 0.5) * 0.016;
  const pelvisY = (Math.sin(stirAng * 2) * 3.5 + 2.5) * (1 - inspect);
  const kneeBend = Math.max(0, pelvisY) * 0.016;

  return {
    pelvisY,
    torso,
    head: mix(-torso * 0.4 + Math.sin(stirAng * 0.5) * 0.08, inspHead),
    skirt: skirtLag,
    armL_up: mix(stirArmL_up, inspArmL_up),
    armL_low: mix(stirArmL_low, inspArmL_low),
    tool: mix(stirTool, inspTool),
    armR_up: mix(stirArmR_up, 0.22),
    armR_low: mix(stirArmR_low, -0.35),
    legL_up: -kneeBend,
    legL_low: kneeBend * 1.6,
    legR_up: kneeBend * 0.8,
    legR_low: -kneeBend * 1.3,
    breath,
    syrupDrip: inspect > 0.50 ? (Math.sin(elapsed * 5.2) + 1) * 0.5 * inspect : 0,
  };
}

/**
 * 3. DRIVER (牛車夫) — Grounded bipedal walk (>32° per-leg stride, zero foot-sliding)
 * Original sprite faces LEFT (+1), so moving RIGHT uses facingScale = -1!
 */
export function evaluateDriver(rig, elapsed, dt, callbacks) {
  rig._updateBlink(dt);
  const loopSec = 8.4;
  const loopIdx = Math.floor(elapsed / loopSec);
  const p = (elapsed % loopSec) / loopSec;

  let tPath = 0; // 0 = near mill (402, 1022), 1 = ox-cart (498, 1108)
  let walking = 0;
  let targetFacing = -1; // -1 = faces RIGHT toward ox-cart; +1 = faces LEFT toward mill
  let carryTarget = 1;
  let bend = 0;
  let headTurnLead = 0;

  if (p < 0.38) {
    const u = p / 0.38;
    tPath = cubicBezier(u, 0.22, 0.0, 0.78, 1.0);
    // Steady brisk walk intensity (stays >= 0.85 across middle 75% of stride so legs never shuffle!)
    walking = Math.min(1, Math.sin(u * Math.PI) * 1.85);
    targetFacing = -1; // faces RIGHT while moving right
    carryTarget = 1;
  } else if (p < 0.50) {
    const u = (p - 0.38) / 0.12;
    tPath = 1;
    walking = 0;
    bend = Math.sin(Math.min(1, u * 1.45) * Math.PI) * 0.38;
    carryTarget = u < 0.45 ? 1 : 0;
    if (u >= 0.45 && rig._lastUnloadCycle !== loopIdx) {
      rig._lastUnloadCycle = loopIdx;
      if (callbacks?.onUnloadCane) callbacks.onUnloadCane();
    }
    if (u > 0.50 && u < 0.76) headTurnLead = 0.32;
    targetFacing = u > 0.68 ? 1 : -1;
  } else if (p < 0.88) {
    const u = (p - 0.50) / 0.38;
    tPath = 1 - cubicBezier(u, 0.22, 0.0, 0.78, 1.0);
    walking = Math.min(1, Math.sin(u * Math.PI) * 1.85);
    targetFacing = 1; // faces LEFT while moving left
    carryTarget = 0;
  } else {
    const u = (p - 0.88) / 0.12;
    tPath = 0;
    walking = 0;
    bend = Math.sin(Math.min(1, u * 1.45) * Math.PI) * 0.34;
    carryTarget = u > 0.48 ? 1 : 0;
    if (u > 0.50 && u < 0.76) headTurnLead = -0.32;
    targetFacing = u > 0.68 ? -1 : 1;
  }

  // Smooth spring turn, clamped so silhouette never collapses into a hairline sliver
  let smoothFacing = rig.springs.facing.step(targetFacing, dt);
  if (Math.abs(smoothFacing) < 0.42) {
    smoothFacing = smoothFacing >= 0 ? 0.42 : -0.42;
  }
  const caneAlpha = rig.springs.caneAlpha.step(carryTarget, dt);
  const headLead = rig.springs.headLead.step(headTurnLead, dt);

  // Bold alternating bipedal stride (>33° each leg = 66° total scissor stride!)
  const stepPhase = elapsed * 6.8;
  const walkAmp = walking;
  const legL_up = Math.sin(stepPhase) * 0.58 * walkAmp;
  const legR_up = -Math.sin(stepPhase) * 0.58 * walkAmp;
  // Crisp knee bend during swing phase, straight leg on ground contact!
  const legL_low = Math.max(0, -Math.cos(stepPhase)) * 0.68 * walkAmp;
  const legR_low = Math.max(0, Math.cos(stepPhase)) * 0.68 * walkAmp;

  // Natural double-frequency vertical walk bob + bend crouch
  const pelvisY = -Math.abs(Math.sin(stepPhase)) * 9.5 * walkAmp + bend * 18;

  // Strong counter-swinging arms
  const armR_up = Math.sin(stepPhase) * 0.62 * walkAmp - bend * 0.65;
  const armR_low = -Math.max(0, Math.sin(stepPhase)) * 0.45 * walkAmp - bend * 0.35;
  const armL_up = carryTarget > 0.5
    ? Math.sin(stepPhase) * 0.14 * walkAmp - bend * 0.45
    : -Math.sin(stepPhase) * 0.58 * walkAmp;
  const armL_low = carryTarget > 0.5 ? -0.10 : Math.max(0, -Math.sin(stepPhase)) * 0.42 * walkAmp;

  const torso = bend + Math.sin(stepPhase) * 0.08 * walkAmp;
  const breath = 1.0 + Math.sin(elapsed * 2.5) * 0.015;

  const x = 402 + tPath * (498 - 402);
  const y = 1022 + tPath * (1108 - 1022);

  return {
    x,
    y,
    facingScale: smoothFacing,
    pose: {
      pelvisY,
      torso,
      head: headLead - torso * 0.38 + Math.sin(stepPhase * 2) * 0.04 * walkAmp,
      armL_up,
      armL_low,
      armR_up,
      armR_low,
      legL_up,
      legL_low,
      legR_up,
      legR_low,
      tool: Math.sin(stepPhase * 2 - 0.6) * 0.07 * walkAmp + bend * 0.65,
      toolDy: bend * 22,
      toolAlpha: caneAlpha,
      breath,
    },
  };
}

/**
 * 4. FUNNEL WORKER (糖漏工人) — Clear bend-and-scoop mud sealing (>65° arm arc) + stand & wipe brow
 */
export function evaluateFunnelWorker(rig, elapsed, dt) {
  rig._updateBlink(dt);
  const cycleSec = 3.4;
  const p = (elapsed % cycleSec) / cycleSec;

  // Bold bend (+18°) while spreading mud -> straighten (-8°) while wiping brow
  const torso = sampleTrack([
    { t: 0.00, v: 0.22,  ease: EASE.smooth },
    { t: 0.22, v: 0.32,  ease: EASE.smooth },
    { t: 0.46, v: 0.24,  ease: EASE.smooth },
    { t: 0.68, v: -0.14, ease: EASE.easeOut },
    { t: 0.84, v: -0.09, ease: EASE.smooth },
    { t: 1.00, v: 0.22 },
  ], p);

  // Right arm holding mud scoop: wide rhythmic scoop & spread sweep (>67°)
  const armR_up = sampleTrack([
    { t: 0.00, v: -0.52, ease: EASE.smooth },
    { t: 0.18, v: 0.62,  ease: EASE.smooth },
    { t: 0.34, v: -0.56, ease: EASE.smooth },
    { t: 0.48, v: 0.50,  ease: EASE.smooth },
    { t: 0.72, v: 0.12,  ease: EASE.easeOut },
    { t: 1.00, v: -0.52 },
  ], p);

  const armR_low = sampleTrack([
    { t: 0.00, v: -0.35, ease: EASE.smooth },
    { t: 0.18, v: 0.55,  ease: EASE.smooth },
    { t: 0.34, v: -0.48, ease: EASE.smooth },
    { t: 0.48, v: 0.42,  ease: EASE.smooth },
    { t: 0.72, v: 0.08,  ease: EASE.smooth },
    { t: 1.00, v: -0.35 },
  ], p);

  // Left arm steadies funnel, then rises HIGH (-72°) to clearly wipe sweat off brow!
  const armL_up = sampleTrack([
    { t: 0.00, v: 0.18,  ease: EASE.smooth },
    { t: 0.32, v: -0.24, ease: EASE.smooth },
    { t: 0.65, v: -1.26, ease: EASE.easeOut },
    { t: 0.78, v: -1.04, ease: EASE.smooth },
    { t: 1.00, v: 0.18 },
  ], p);

  const armL_low = sampleTrack([
    { t: 0.00, v: 0.05,  ease: EASE.smooth },
    { t: 0.32, v: -0.15, ease: EASE.smooth },
    { t: 0.68, v: -0.95, ease: EASE.easeOut },
    { t: 0.78, v: -0.72, ease: EASE.smooth },
    { t: 1.00, v: 0.05 },
  ], p);

  const head = sampleTrack([
    { t: 0.00, v: 0.16,  ease: EASE.smooth },
    { t: 0.45, v: 0.22,  ease: EASE.smooth },
    { t: 0.70, v: -0.18, ease: EASE.easeOut },
    { t: 1.00, v: 0.16 },
  ], p);

  const skirtLag = rig.springs.skirtLag.step(-torso * 1.15, dt);
  const pelvisY = Math.max(0, torso) * 20;
  const kneeBend = pelvisY * 0.022;
  const breath = 1.0 + Math.sin(elapsed * 2.4 + 1.0) * 0.016;

  return {
    pelvisY,
    torso,
    head,
    skirt: skirtLag,
    armL_up,
    armL_low,
    armR_up,
    armR_low,
    tool: Math.sin(p * Math.PI * 6) * 0.42 * (p < 0.55 ? 1 : 0.15),
    legL_up: -kneeBend * 1.1,
    legL_low: kneeBend * 1.75,
    legR_up: kneeBend * 0.9,
    legR_low: -kneeBend * 1.4,
    breath,
  };
}
