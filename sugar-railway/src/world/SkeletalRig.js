/**
 * Spine-style 2D Cut-Out Skeletal Animation Engine (SkeletalRig.js)
 * - Continuous real-time delta-time interpolation (60fps / 120Hz native)
 * - Cubic-Bezier keyframe tracks + damped spring-damper for crossfade & follow-through
 * - Overlapping secondary motion (skirts, aprons, tools, cane leaves) + natural blinking
 * - Subpixel-smooth hierarchical Canvas transforms (no discrete frame stepping!)
 */

// Exact cubic-bezier easing solver (Newton-Raphson)
export function cubicBezier(t, p1x, p1y, p2x, p2y) {
  const x = Math.max(0, Math.min(1, t));
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  // Solve bezierX(u) = x for u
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
  snap: [0.22, 1.0, 0.36, 1.0],
  overshoot: [0.34, 1.42, 0.64, 1.0],
};

// Continuous cyclic keyframe track sampler: keys = [{ t: 0..1, v: number, ease?: [x1,y1,x2,y2] }]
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

// Critically/under-damped spring for crossfades, follow-through & overlapping cloth lag
export class SpringValue {
  constructor(initial = 0, stiffness = 120, damping = 16) {
    this.value = initial;
    this.velocity = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }
  step(target, dt) {
    // Substep if dt is large so spring stays unconditionally stable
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

    // Continuous spring-smoothed channels for follow-through, overlapping action & crossfading
    this.springs = {
      skirtLag: new SpringValue(0, 68, 9.5),
      headLead: new SpringValue(0, 140, 17),
      toolRebound: new SpringValue(0, 170, 12),
      facing: new SpringValue(1, 95, 16),
      caneAlpha: new SpringValue(1, 80, 14),
      inspectBlend: new SpringValue(0, 55, 13),
    };

    // Natural eye blink timer
    this.blinkTimer = 1.5 + Math.random() * 2.5;
    this.blinkProgress = 0; // 0 = open, 1 = closed

    // Track last slash cycle for leaf particle trigger
    this._lastSlashCycle = -1;
    this._lastMudCycle = -1;
    this._lastUnloadCycle = -1;
  }

  _updateBlink(dt) {
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      // Blink lasts 0.16s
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

  /**
   * Draw the hierarchical cut-out skeleton at world foot anchor (x, y).
   * baseScale = perspectiveScale * (240 / meta.h) so visual size matches exact 240px world units!
   */
  draw(ctx, x, y, baseScale, facingScale, pose) {
    const m = this.meta;
    const p = m.parts;
    const s = baseScale;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.translate(x, y + (pose.pelvisY || 0) * s);
    ctx.scale(facingScale * s, s);

    // Character local space: origin (0, 0) = bottom-center (m.w * 0.5, m.h)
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

    // Helper: draw 2-bone limb chain (upper -> lower -> optional tool)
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

    // 1. Back leg (right leg behind skirt) & front leg (left leg)
    drawLimbChain("leg_r_upper", "leg_r_lower", pose.legR_up || 0, pose.legR_low || 0);
    drawLimbChain("leg_l_upper", "leg_l_lower", pose.legL_up || 0, pose.legL_low || 0);

    // 2. Pelvis / Skirt / Apron (rotates with overlapping lag from waist)
    if (p.skirt) {
      drawPartAt("skirt", pose.skirt || 0, 0, 0, 1, 1);
    }

    // 3. Torso bone hierarchy (everything upper-body rides smoothly on torso waist pivot!)
    const tM = p.torso;
    if (tM && this.parts.torso) {
      ctx.save();
      ctx.translate(ox + tM.worldPivotX, oy + tM.worldPivotY);
      ctx.rotate(torsoAng);
      ctx.scale(1 / Math.sqrt(breath), breath); // subtle squash-and-stretch breathing

      // Back arm (right arm for farmer/master/driver, or far arm)
      const drawArmUnderTorso = (upperName, lowerName, uAng, lAng, toolName = null, tAng = 0, tAlpha = 1) => {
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

      // Draw far arm first
      drawArmUnderTorso(
        "arm_r_upper",
        "arm_r_lower",
        pose.armR_up || 0,
        pose.armR_low || 0,
        this.id === "funnel_worker" ? "tool" : null,
        pose.tool || 0,
        pose.toolAlpha ?? 1
      );

      // Draw torso
      ctx.drawImage(this.parts.torso, -tM.pivotX, -tM.pivotY, tM.w, tM.h);

      // Draw Head (attached to torso neck pivot!) + natural blink eyelid
      const hImg = this.parts.head;
      const hM = p.head;
      if (hImg && hM) {
        ctx.save();
        ctx.translate(hM.worldPivotX - tM.worldPivotX, hM.worldPivotY - tM.worldPivotY);
        ctx.rotate(pose.head || 0);
        ctx.drawImage(hImg, -hM.pivotX, -hM.pivotY, hM.w, hM.h);

        // Subtle natural blinking overlay at exact eye coordinates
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

      // Draw near arm + attached tool (farmer's cane knife / master's ladle)
      drawArmUnderTorso(
        "arm_l_upper",
        "arm_l_lower",
        pose.armL_up || 0,
        pose.armL_low || 0,
        this.id === "farmer" || this.id === "master" ? "tool" : null,
        pose.tool || 0,
        pose.toolAlpha ?? 1
      );

      // Optional golden syrup drip off master's ladle when inspecting syrup!
      if (this.id === "master" && (pose.syrupDrip || 0) > 0.05) {
        ctx.save();
        ctx.fillStyle = "rgba(245, 178, 52, " + (pose.syrupDrip * 0.85).toFixed(3) + ")";
        ctx.beginPath();
        ctx.ellipse(-62, -135 + (1 - pose.syrupDrip) * 28, 3.2, 6.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    ctx.restore();
  }
}

/**
 * Compute continuous keyframe + spring poses for all 4 workers each frame!
 */
export function evaluateFarmer(rig, elapsed, dt, callbacks) {
  rig._updateBlink(dt);
  const cycleSec = 2.15;
  const cycleIdx = Math.floor(elapsed / cycleSec);
  const phase = (elapsed % cycleSec) / cycleSec; // 0..1

  // Trigger falling cane leaves right at slash impact (phase ~ 0.44)
  if (phase >= 0.42 && phase < 0.52 && rig._lastSlashCycle !== cycleIdx) {
    rig._lastSlashCycle = cycleIdx;
    if (callbacks?.onSlashImpact) callbacks.onSlashImpact();
  }

  // Anticipation (0..0.28) -> Fast downward slash (0.28..0.46) -> Follow-through & place cane (0.46..0.78) -> Recovery (0.78..1.0)
  const torso = sampleTrack([
    { t: 0.0,  v: 0.02,  ease: EASE.smooth },
    { t: 0.24, v: -0.14, ease: EASE.easeIn },   // lean forward & coil back
    { t: 0.44, v: 0.16,  ease: EASE.snap },     // slash follow-through
    { t: 0.68, v: 0.08,  ease: EASE.smooth },   // toss cane to stack
    { t: 1.0,  v: 0.02 },
  ], phase);

  const armL_up = sampleTrack([
    { t: 0.0,  v: 0.05,  ease: EASE.smooth },
    { t: 0.26, v: 0.72,  ease: EASE.easeIn },   // wind-up high!
    { t: 0.44, v: -0.68, ease: EASE.snap },     // crisp downward chop!
    { t: 0.62, v: -0.25, ease: EASE.overshoot },// rebound & sweep
    { t: 1.0,  v: 0.05 },
  ], phase);

  const armL_low = sampleTrack([
    { t: 0.0,  v: 0.05,  ease: EASE.smooth },
    { t: 0.26, v: 0.55,  ease: EASE.easeIn },
    { t: 0.44, v: -0.45, ease: EASE.snap },
    { t: 0.65, v: -0.12, ease: EASE.smooth },
    { t: 1.0,  v: 0.05 },
  ], phase);

  const toolTarget = sampleTrack([
    { t: 0.0,  v: 0.0,   ease: EASE.smooth },
    { t: 0.26, v: 0.35,  ease: EASE.easeIn },
    { t: 0.45, v: -0.52, ease: EASE.snap },
    { t: 0.62, v: 0.10,  ease: EASE.overshoot },
    { t: 1.0,  v: 0.0 },
  ], phase);

  // Right arm grabs cane & sweeps it to side pile
  const armR_up = sampleTrack([
    { t: 0.0,  v: 0.0,   ease: EASE.smooth },
    { t: 0.25, v: -0.24, ease: EASE.smooth },
    { t: 0.55, v: 0.28,  ease: EASE.easeOut },
    { t: 0.80, v: 0.10,  ease: EASE.smooth },
    { t: 1.0,  v: 0.0 },
  ], phase);

  const pelvisY = sampleTrack([
    { t: 0.0,  v: 0,    ease: EASE.smooth },
    { t: 0.25, v: 4.5,  ease: EASE.smooth }, // crouch slightly for power
    { t: 0.44, v: 9.0,  ease: EASE.snap },   // weight drops into slash
    { t: 0.72, v: 2.0,  ease: EASE.smooth },
    { t: 1.0,  v: 0 },
  ], phase);

  // Overlapping spring lag on skirt & knife inertia rebound
  const skirtLag = rig.springs.skirtLag.step(-torso * 1.15 - armL_up * 0.14, dt);
  const toolSpring = rig.springs.toolRebound.step(toolTarget, dt);
  const head = -torso * 0.45 + Math.sin(elapsed * 2.8) * 0.04;
  const breath = 1.0 + Math.sin(elapsed * 2.6) * 0.014;

  // Knees flex subtly as pelvis dips so feet stay planted on dirt!
  const kneeBend = pelvisY * 0.018;
  return {
    pelvisY,
    torso,
    head,
    skirt: skirtLag,
    armL_up,
    armL_low,
    tool: toolSpring,
    armR_up,
    armR_low: -armR_up * 0.45,
    legL_up: -kneeBend,
    legL_low: kneeBend * 1.6,
    legR_up: kneeBend * 0.8,
    legR_low: -kneeBend * 1.3,
    breath,
  };
}

export function evaluateMaster(rig, elapsed, dt) {
  rig._updateBlink(dt);
  // Continuous stirring cycle + every 3rd cycle crossfade smoothly into ladle-lift syrup inspection!
  const stirFreq = 1.95;
  const stirAng = elapsed * stirFreq;
  const cycleBlock = (elapsed % 9.6) / 9.6; // 0..1 over 9.6s; inspect syrup during 0.68..0.92
  const inspectTarget = cycleBlock > 0.66 && cycleBlock < 0.92 ? 1.0 : 0.0;
  const inspect = rig.springs.inspectBlend.step(inspectTarget, dt);

  // Smooth circular stirring motion
  const stirTorso = Math.sin(stirAng) * 0.075;
  const stirArmL_up = Math.sin(stirAng) * 0.34 - 0.18;
  const stirArmL_low = Math.cos(stirAng) * 0.38 - 0.15;
  const stirTool = Math.sin(stirAng + 0.6) * 0.28;
  const stirArmR_up = Math.cos(stirAng) * 0.16;
  const stirArmR_low = Math.sin(stirAng - 0.5) * 0.22;

  // Inspection pose: lifts ladle up, tilts head warmly to examine golden syrup
  const inspTorso = -0.04;
  const inspArmL_up = -0.45;
  const inspArmL_low = -0.32;
  const inspTool = 0.25 + Math.sin(elapsed * 4.2) * 0.06;
  const inspHead = 0.14 + Math.sin(elapsed * 2.5) * 0.04;

  const mix = (a, b) => a + (b - a) * inspect;
  const torso = mix(stirTorso, inspTorso);
  const skirtLag = rig.springs.skirtLag.step(-torso * 1.1 + Math.sin(stirAng - 0.8) * 0.05, dt);
  const breath = 1.0 + Math.sin(elapsed * 2.2 + 0.5) * 0.015;
  const pelvisY = Math.sin(stirAng * 2) * 1.8 * (1 - inspect);

  return {
    pelvisY,
    torso,
    head: mix(-torso * 0.35 + Math.sin(stirAng * 0.5) * 0.05, inspHead),
    skirt: skirtLag,
    armL_up: mix(stirArmL_up, inspArmL_up),
    armL_low: mix(stirArmL_low, inspArmL_low),
    tool: mix(stirTool, inspTool),
    armR_up: mix(stirArmR_up, 0.08),
    armR_low: mix(stirArmR_low, -0.14),
    legL_up: -pelvisY * 0.01,
    legL_low: pelvisY * 0.015,
    legR_up: pelvisY * 0.008,
    legR_low: -pelvisY * 0.012,
    breath,
    syrupDrip: inspect > 0.55 ? (Math.sin(elapsed * 5.0) + 1) * 0.5 * inspect : 0,
  };
}

export function evaluateDriver(rig, elapsed, dt, callbacks) {
  rig._updateBlink(dt);
  // 8.8s full patrol:
  // 0.00..0.38: Walk from mill (376, 1028) -> ox-cart (492, 1118) carrying cane bundle
  // 0.38..0.50: Bend & unload cane bundle at ox-cart, then head-first turn around!
  // 0.50..0.88: Walk back empty-handed to mill (376, 1028)
  // 0.88..1.00: Bend & pick up fresh cane bundle, head-first turn back toward ox-cart!
  const loopSec = 8.8;
  const loopIdx = Math.floor(elapsed / loopSec);
  const p = (elapsed % loopSec) / loopSec;

  let tPath = 0; // 0 = mill, 1 = ox-cart
  let walking = 0; // 0..1 walk intensity
  let targetFacing = 1; // +1 toward right/ox-cart, -1 toward left/mill
  let carryTarget = 1; // 1 = carrying cane bundle, 0 = empty-handed
  let bend = 0;
  let headTurnLead = 0;

  if (p < 0.38) {
    const u = p / 0.38;
    tPath = cubicBezier(u, 0.25, 0.0, 0.75, 1.0);
    walking = Math.sin(u * Math.PI); // smooth accel & decel
    targetFacing = 1;
    carryTarget = 1;
  } else if (p < 0.50) {
    const u = (p - 0.38) / 0.12;
    tPath = 1;
    walking = 0;
    bend = Math.sin(Math.min(1, u * 1.45) * Math.PI) * 0.28;
    carryTarget = u < 0.45 ? 1 : 0;
    if (u >= 0.45 && rig._lastUnloadCycle !== loopIdx) {
      rig._lastUnloadCycle = loopIdx;
      if (callbacks?.onUnloadCane) callbacks.onUnloadCane();
    }
    // Head turns BEFORE body (u: 0.55..0.75 head leads, 0.72..1.0 body turns!)
    if (u > 0.52 && u < 0.78) headTurnLead = -0.22;
    targetFacing = u > 0.70 ? -1 : 1;
  } else if (p < 0.88) {
    const u = (p - 0.50) / 0.38;
    tPath = 1 - cubicBezier(u, 0.25, 0.0, 0.75, 1.0);
    walking = Math.sin(u * Math.PI);
    targetFacing = -1;
    carryTarget = 0;
  } else {
    const u = (p - 0.88) / 0.12;
    tPath = 0;
    walking = 0;
    bend = Math.sin(Math.min(1, u * 1.45) * Math.PI) * 0.24;
    carryTarget = u > 0.48 ? 1 : 0;
    if (u > 0.52 && u < 0.78) headTurnLead = 0.22;
    targetFacing = u > 0.70 ? 1 : -1;
  }

  // Smooth spring turn (avoids instant flip snap AND avoids zero-width vanish!)
  let smoothFacing = rig.springs.facing.step(targetFacing, dt);
  if (Math.abs(smoothFacing) < 0.18) {
    smoothFacing = smoothFacing >= 0 ? 0.18 : -0.18;
  }
  const caneAlpha = rig.springs.caneAlpha.step(carryTarget, dt);
  const headLead = rig.springs.headLead.step(headTurnLead, dt);

  // Bipedal walking cycle: alternating thighs + knee bend on swing + pelvic vertical bob + counter-swinging arms!
  const stepPhase = elapsed * 5.6;
  const walkAmp = Math.min(1, walking * 1.45);
  const legL_up = Math.sin(stepPhase) * 0.38 * walkAmp;
  const legR_up = -Math.sin(stepPhase) * 0.38 * walkAmp;
  // Knee bends ONLY on backward/swing phase so planted foot stays straight & grounded!
  const legL_low = Math.max(0, -Math.cos(stepPhase)) * 0.42 * walkAmp;
  const legR_low = Math.max(0, Math.cos(stepPhase)) * 0.42 * walkAmp;

  // Pelvis bobs UP at mid-stance (twice per stride)
  const pelvisY = -Math.abs(Math.sin(stepPhase)) * 6.5 * walkAmp + bend * 14;
  // Counter-swinging arms (left arm holds cane when carrying, swings freely when empty!)
  const armR_up = Math.sin(stepPhase) * 0.36 * walkAmp - bend * 0.5;
  const armR_low = -Math.max(0, Math.sin(stepPhase)) * 0.24 * walkAmp - bend * 0.3;
  const armL_up = carryTarget > 0.5
    ? Math.sin(stepPhase) * 0.06 * walkAmp - bend * 0.35
    : -Math.sin(stepPhase) * 0.34 * walkAmp;
  const armL_low = carryTarget > 0.5 ? -0.05 : Math.max(0, -Math.sin(stepPhase)) * 0.25 * walkAmp;

  const torso = bend + Math.sin(stepPhase) * 0.04 * walkAmp;
  const breath = 1.0 + Math.sin(elapsed * 2.5) * 0.014;

  const x = 376 + tPath * (492 - 376);
  const y = 1028 + tPath * (1118 - 1028);

  return {
    x,
    y,
    facingScale: smoothFacing,
    pose: {
      pelvisY,
      torso,
      head: headLead - torso * 0.38 + Math.sin(stepPhase * 2) * 0.025 * walkAmp,
      armL_up,
      armL_low,
      armR_up,
      armR_low,
      legL_up,
      legL_low,
      legR_up,
      legR_low,
      tool: Math.sin(stepPhase * 2 - 0.6) * 0.045 * walkAmp + bend * 0.55,
      toolDy: bend * 18,
      toolAlpha: caneAlpha,
      breath,
    },
  };
}

export function evaluateFunnelWorker(rig, elapsed, dt) {
  rig._updateBlink(dt);
  // 3.6s cycle:
  // 0.00..0.55: Bend over clay sugar funnel, rhythmic mud-spreading scoop arc
  // 0.55..0.85: Straighten up, lift left hand toward brow to wipe sweat
  // 0.85..1.00: Relax back down into work stance
  const cycleSec = 3.6;
  const p = (elapsed % cycleSec) / cycleSec;

  const torso = sampleTrack([
    { t: 0.0,  v: 0.14,  ease: EASE.smooth },
    { t: 0.22, v: 0.22,  ease: EASE.smooth },
    { t: 0.45, v: 0.17,  ease: EASE.smooth },
    { t: 0.68, v: -0.08, ease: EASE.easeOut }, // stand up & stretch slightly
    { t: 0.84, v: -0.05, ease: EASE.smooth },
    { t: 1.0,  v: 0.14 },
  ], p);

  const armR_up = sampleTrack([
    { t: 0.0,  v: -0.18, ease: EASE.smooth },
    { t: 0.18, v: 0.26,  ease: EASE.smooth }, // scoop mud
    { t: 0.34, v: -0.24, ease: EASE.smooth }, // spread mud across funnel
    { t: 0.48, v: 0.18,  ease: EASE.smooth }, // second dab
    { t: 0.72, v: 0.06,  ease: EASE.easeOut },// rest at side while wiping brow
    { t: 1.0,  v: -0.18 },
  ], p);

  const armR_low = sampleTrack([
    { t: 0.0,  v: -0.12, ease: EASE.smooth },
    { t: 0.18, v: 0.28,  ease: EASE.smooth },
    { t: 0.34, v: -0.28, ease: EASE.smooth },
    { t: 0.48, v: 0.20,  ease: EASE.smooth },
    { t: 0.72, v: 0.05,  ease: EASE.smooth },
    { t: 1.0,  v: -0.12 },
  ], p);

  // Left arm helps steady funnel, then rises smoothly to wipe sweat on brow (0.62..0.84)!
  const armL_up = sampleTrack([
    { t: 0.0,  v: 0.05,  ease: EASE.smooth },
    { t: 0.35, v: -0.12, ease: EASE.smooth },
    { t: 0.65, v: -0.78, ease: EASE.easeOut }, // raise toward brow
    { t: 0.78, v: -0.68, ease: EASE.smooth },  // gentle wipe
    { t: 1.0,  v: 0.05 },
  ], p);

  const armL_low = sampleTrack([
    { t: 0.0,  v: 0.0,   ease: EASE.smooth },
    { t: 0.35, v: -0.08, ease: EASE.smooth },
    { t: 0.68, v: -0.58, ease: EASE.easeOut },
    { t: 0.78, v: -0.45, ease: EASE.smooth },
    { t: 1.0,  v: 0.0 },
  ], p);

  const head = sampleTrack([
    { t: 0.0,  v: 0.10,  ease: EASE.smooth },
    { t: 0.45, v: 0.14,  ease: EASE.smooth },
    { t: 0.70, v: -0.10, ease: EASE.easeOut }, // look up slightly while wiping brow
    { t: 1.0,  v: 0.10 },
  ], p);

  const skirtLag = rig.springs.skirtLag.step(-torso * 0.95, dt);
  const pelvisY = Math.max(0, torso) * 14;
  const kneeBend = pelvisY * 0.015;
  const breath = 1.0 + Math.sin(elapsed * 2.3 + 1.0) * 0.015;

  return {
    pelvisY,
    torso,
    head,
    skirt: skirtLag,
    armL_up,
    armL_low,
    armR_up,
    armR_low,
    tool: Math.sin(p * Math.PI * 6) * 0.18 * (p < 0.55 ? 1 : 0.15),
    legL_up: -kneeBend,
    legL_low: kneeBend * 1.5,
    legR_up: kneeBend * 0.8,
    legR_low: -kneeBend * 1.3,
    breath,
  };
}
