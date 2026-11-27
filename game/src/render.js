// Coastal Courier — everything the eye sees: a dawn sky over a coast, a
// patchwork valley, two runways, eight rings, the Kite from behind, a lit
// instrument panel and the HUD. The world is drawn far-to-near through one
// perspective projection; the aircraft, panel and HUD are screen space.
import { COLORS, COURSE, RINGS, RING_RADIUS } from './config.js';
import { nextRing, ringsDone } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_LANDED = 'landed';
export const SCREEN_CRASHED = 'crashed';

const DEG = Math.PI / 180;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;

  function resize() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    width = Math.floor(canvas.clientWidth * dpr);
    height = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
  }

  // --- projection ---------------------------------------------------------
  // Camera sits 150 ft behind the plane and 28 ft above it, looking along
  // the heading. project() turns a world point into screen space (or null).
  function camera(plane) {
    const h = plane.heading * DEG;
    return {
      x: plane.x - Math.sin(h) * 150,
      y: plane.y + 28,
      z: plane.z - Math.cos(h) * 150,
      heading: plane.heading,
    };
  }

  function makeProjector(cam, focal, horizonY) {
    const h = cam.heading * DEG;
    const sinH = Math.sin(h);
    const cosH = Math.cos(h);
    const cx = width / 2;
    return function project(px, py, pz) {
      const dx = px - cam.x;
      const dy = py - cam.y;
      const dz = pz - cam.z;
      let fwd = dx * sinH + dz * cosH;
      if (fwd < 30) fwd = 30; // near plane: keep near corners on screen
      const right = dx * cosH - dz * sinH;
      return {
        x: cx + (right * focal) / fwd,
        y: horizonY - (dy * focal) / fwd,
        d: fwd,
      };
    };
  }

  function poly(project, points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    let started = false;
    for (const [x, y, z] of points) {
      const s = project(x, y, z);
      if (!started) {
        ctx.moveTo(s.x, s.y);
        started = true;
      } else ctx.lineTo(s.x, s.y);
    }
    ctx.closePath();
    ctx.fill();
  }

  // --- sky, mountains, ground --------------------------------------------
  function drawSky(plane, horizonY) {
    const g = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
    g.addColorStop(0, COLORS.skyTop);
    g.addColorStop(0.55, COLORS.skyMid);
    g.addColorStop(1, COLORS.skyHorizon);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, horizonY + 40);
    // The low sun, upper right.
    const sx = width * 0.78;
    const sy = height * 0.16;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 120);
    glow.addColorStop(0, 'rgba(255, 243, 196, 0.95)');
    glow.addColorStop(0.25, 'rgba(255, 217, 160, 0.55)');
    glow.addColorStop(1, 'rgba(255, 217, 160, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 130, sy - 130, 260, 260);
    ctx.fillStyle = COLORS.sun;
    ctx.beginPath();
    ctx.arc(sx, sy, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawClouds(project, terrain) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const c of terrain.clouds) {
      const s = project(c.x, c.y, c.z);
      if (s.d < 200) continue;
      const r = (c.s * 720) / s.d;
      if (r < 2) continue;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, r, r * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(s.x - r * 0.5, s.y + r * 0.1, r * 0.6, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The far ridge is a horizon backdrop, not a world object: drawn in screen
  // space along the horizon with a little heading parallax, it always reads
  // as distant mountains whatever the plane's position on the course.
  function drawMountains(project, terrain, plane, horizonY) {
    for (const m of terrain.mountains) {
      const cx = width / 2 + (m.x / 6000) * width * 0.9 - plane.heading * 9;
      const half = (m.w / 3200) * width * 0.16 + 60;
      const peakY = horizonY - ((m.h / 3200) * 150 + 45);
      ctx.fillStyle = COLORS.mountainFar;
      ctx.beginPath();
      ctx.moveTo(cx - half, horizonY + 4);
      ctx.lineTo(cx, peakY);
      ctx.lineTo(cx + half, horizonY + 4);
      ctx.closePath();
      ctx.fill();
      // Snow on the taller peaks.
      if (m.h > 2600) {
        const snowY = peakY + (horizonY - peakY) * 0.28;
        const snowHalf = half * 0.28;
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath();
        ctx.moveTo(cx - snowHalf, snowY);
        ctx.lineTo(cx, peakY);
        ctx.lineTo(cx + snowHalf, snowY);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // The camera of the frame being drawn, so near features can stop just
  // ahead of it instead of ballooning across the screen from behind it.
  let currentCam = null;

  function drawGround(project, plane, horizonY) {
    // The valley floor, far to near.
    const nearZ = currentCam ? currentCam.z + 60 : -300;
    const g = ctx.createLinearGradient(0, horizonY, 0, height);
    g.addColorStop(0, '#7d9a5e');
    g.addColorStop(1, COLORS.grass);
    ctx.fillStyle = g;
    ctx.beginPath();
    const corners = [
      [-6000, 0, nearZ], [6000, 0, nearZ],
      [6000, 0, 32000], [-6000, 0, 32000],
    ];
    corners.forEach(([x, y, z], i) => {
      const s = project(x, y, z);
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.closePath();
    ctx.fill();
    // A haze band where the ground meets the sky.
    ctx.fillStyle = 'rgba(255, 217, 160, 0.25)';
    ctx.fillRect(0, horizonY - 6, width, 10);
  }

  function drawTerrainFeatures(project, terrain) {
    const nearZ = currentCam ? currentCam.z + 40 : 0;
    // Sea, far to near, in 1500 ft bands following the coast.
    for (let i = 0; i < terrain.coast.length - 1; i += 1) {
      if (terrain.coast[i + 1].z < nearZ) continue;
      const a = terrain.coast[i];
      const b = terrain.coast[i + 1];
      poly(project, [[-6000, 0, a.z], [a.x, 0, a.z], [b.x, 0, b.z], [-6000, 0, b.z]],
        i % 2 === 0 ? COLORS.sea : COLORS.seaDeep);
    }
    // Fields.
    const fields = [...terrain.fields].sort((a, b) => b.z0 - a.z0);
    for (const f of fields) {
      poly(project, [[f.x0, 0, f.z0], [f.x1, 0, f.z0], [f.x1, 0, f.z1], [f.x0, 0, f.z1]], f.color);
    }
    // The river, a ribbon of quads down the valley.
    for (let i = 0; i < terrain.river.length - 1; i += 1) {
      const a = terrain.river[i];
      const b = terrain.river[i + 1];
      poly(project, [[a.x - 65, 0, a.z], [a.x + 65, 0, a.z], [b.x + 65, 0, b.z], [b.x - 65, 0, b.z]], COLORS.river);
    }
    // The coast road and the road into Harrow Town.
    poly(project, [[-780, 0, 0], [-760, 0, 0], [-760, 0, 30000], [-780, 0, 30000]], COLORS.road);
    poly(project, [[-760, 0, 12000], [420, 0, 12000], [420, 0, 12030], [-760, 0, 12030]], COLORS.road);
    // Town rooftops with a lit wall face each.
    const town = [...terrain.town].sort((a, b) => b.z0 - a.z0);
    for (const t of town) {
      poly(project, [[t.x0, t.h, t.z0], [t.x1, t.h, t.z0], [t.x1, t.h, t.z1], [t.x0, t.h, t.z1]], COLORS.townRoof);
      poly(project, [[t.x0, 0, t.z1], [t.x1, 0, t.z1], [t.x1, t.h, t.z1], [t.x0, t.h, t.z1]], COLORS.townWall);
    }
  }

  function drawRunway(project, z0, z1, label) {
    if (currentCam) z0 = Math.max(z0, currentCam.z + 40);
    if (z1 <= z0) return;
    poly(project, [[-60, 0, z0], [60, 0, z0], [60, 0, z1], [-60, 0, z1]], COLORS.runway);
    // Centreline dashes.
    for (let z = z0 + 100; z < z1 - 100; z += 200) {
      poly(project, [[-4, 0, z], [4, 0, z], [4, 0, z + 110], [-4, 0, z + 110]], COLORS.runwayMark);
    }
    // Threshold bars.
    for (let x = -50; x <= 50; x += 20) {
      poly(project, [[x, 0, z0 + 20], [x + 7, 0, z0 + 20], [x + 7, 0, z0 + 55], [x, 0, z0 + 55]], COLORS.runwayMark);
    }
    // Approach lights ahead of the far runway.
    if (z1 > 20000) {
      for (let i = 1; i <= 5; i += 1) {
        const s = project(0, 4, z0 - i * 160);
        if (s.d < 200) continue;
        ctx.fillStyle = '#aef7ff';
        ctx.shadowColor = '#7fe7ff';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(s.x, s.y, Math.max(2, 900 / s.d), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
    if (label) {
      const s = project(0, 10, (z0 + z1) / 2);
      if (s.d > 100) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = `bold ${Math.max(11, Math.min(20, 26000 / s.d))}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(label, s.x, s.y);
      }
    }
  }

  function drawRings(project, world) {
    const rings = RINGS.map((r, i) => ({ ...r, index: i, passed: world.ringsPassed[i] }))
      .sort((a, b) => b.z - a.z);
    const next = nextRing(world);
    for (const ring of rings) {
      const s = project(ring.x, ring.y, ring.z);
      if (s.d < 120) continue;
      const rx = (RING_RADIUS * 720) / s.d;
      const ry = rx * 0.92;
      if (rx < 3) continue;
      const color = ring.passed ? COLORS.ringPassed
        : next && ring.index === next.index ? COLORS.ringNext : COLORS.ringLater;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, rx * 0.09);
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = color;
      ctx.font = `bold ${Math.max(11, rx * 0.22)}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(String(ring.index + 1), s.x, s.y - ry - 8);
    }
  }

  function drawPlaneShadow(project, plane) {
    if (plane.y <= 2) return;
    const s = project(plane.x, 0, plane.z + 60);
    const r = clamp((140 * 720) / s.d, 4, 90);
    ctx.fillStyle = 'rgba(20, 30, 20, 0.35)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, r, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- the Kite, from behind ----------------------------------------------
  function drawAircraft(plane, scaleMul = 1, cyMul = 0.74) {
    const cx = width / 2;
    const cy = height * cyMul;
    const s = Math.min(width / 1280, height / 800) * scaleMul;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((-plane.roll * 0.85) * DEG);
    ctx.scale(s, s);
    // Wings: cream on top, red tips.
    ctx.fillStyle = '#e8dcc8';
    ctx.beginPath();
    ctx.moveTo(-185, 6);
    ctx.quadraticCurveTo(-120, -14, 0, -10);
    ctx.quadraticCurveTo(120, -14, 185, 6);
    ctx.lineTo(150, 22);
    ctx.quadraticCurveTo(0, 16, -150, 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c8442f';
    ctx.beginPath();
    ctx.moveTo(-185, 6);
    ctx.lineTo(-150, 4);
    ctx.lineTo(-150, 22);
    ctx.lineTo(-178, 18);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(185, 6);
    ctx.lineTo(150, 4);
    ctx.lineTo(150, 22);
    ctx.lineTo(178, 18);
    ctx.closePath();
    ctx.fill();
    // Fuselage, nose up the screen, tail at the bottom.
    ctx.fillStyle = '#c8442f';
    ctx.beginPath();
    ctx.moveTo(-26, 34);
    ctx.quadraticCurveTo(-30, -30, -14, -92);
    ctx.quadraticCurveTo(0, -104, 14, -92);
    ctx.quadraticCurveTo(30, -30, 26, 34);
    ctx.quadraticCurveTo(0, 44, -26, 34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4ead6';
    ctx.beginPath();
    ctx.moveTo(-14, -88);
    ctx.quadraticCurveTo(0, -96, 14, -88);
    ctx.lineTo(10, -58);
    ctx.lineTo(-10, -58);
    ctx.closePath();
    ctx.fill();
    // Tail fin and stabiliser.
    ctx.fillStyle = '#a83224';
    ctx.beginPath();
    ctx.moveTo(-8, 30);
    ctx.lineTo(0, 62);
    ctx.lineTo(8, 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8dcc8';
    ctx.beginPath();
    ctx.moveTo(-52, 30);
    ctx.lineTo(0, 40);
    ctx.lineTo(52, 30);
    ctx.lineTo(44, 44);
    ctx.lineTo(-44, 44);
    ctx.closePath();
    ctx.fill();
    // Navigation lights: green left, red right, white tail.
    ctx.fillStyle = '#39ff7a';
    ctx.shadowColor = '#39ff7a';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(-182, 12, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff4d4d';
    ctx.shadowColor = '#ff4d4d';
    ctx.beginPath();
    ctx.arc(182, 12, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 60, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  // --- lit instruments -----------------------------------------------------
  function gauge(x, y, r, label) {
    ctx.fillStyle = COLORS.gaugeFace;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = COLORS.hudAmber;
    ctx.font = `bold 10px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + r + 13);
  }

  function needle(x, y, r, angle, length) {
    ctx.strokeStyle = COLORS.needle;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = COLORS.needle;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawAttitude(x, y, r, plane) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(x, y);
    ctx.rotate((-plane.roll) * DEG);
    ctx.translate(0, plane.pitch * 1.6);
    ctx.fillStyle = '#3f7fc4';
    ctx.fillRect(-r, -r * 2, r * 2, r * 2);
    ctx.fillStyle = '#8a5a34';
    ctx.fillRect(-r, 0, r * 2, r * 2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    // Fixed aircraft symbol.
    ctx.strokeStyle = COLORS.hudAmber;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - 16, y);
    ctx.lineTo(x + 16, y);
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 6);
    ctx.stroke();
    ctx.fillStyle = COLORS.hudAmber;
    ctx.font = `bold 10px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('ATT', x, y + r + 13);
  }

  function drawPanel(world) {
    const p = world.plane;
    const panelH = 128;
    const py = height - panelH;
    const g = ctx.createLinearGradient(0, py, 0, height);
    g.addColorStop(0, '#232a34');
    g.addColorStop(1, COLORS.panel);
    ctx.fillStyle = g;
    ctx.fillRect(0, py, width, panelH);
    ctx.fillStyle = COLORS.panelEdge;
    ctx.fillRect(0, py, width, 2);

    const cy = py + 52;
    drawAttitude(78, cy, 40, p);
    // Airspeed, 0..200 kt.
    gauge(196, cy, 40, 'AIRSPEED');
    needle(196, cy, 40, (-210 + (p.speed / 200) * 240) * DEG, 32);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 13px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(p.speed)), 196, cy + 6);
    // Altimeter, 0..2000 ft.
    gauge(314, cy, 40, 'ALTITUDE');
    needle(314, cy, 40, (-210 + ((p.y % 2000) / 2000) * 360) * DEG, 32);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 13px ui-monospace, monospace';
    ctx.fillText(String(Math.round(p.y)), 314, cy + 6);
    // Compass tape.
    const cx = width / 2;
    ctx.fillStyle = COLORS.gaugeFace;
    ctx.fillRect(cx - 150, py + 14, 300, 30);
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.strokeRect(cx - 150, py + 14, 300, 30);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 13px ui-monospace, monospace';
    ctx.textAlign = 'center';
    for (let d = -60; d <= 60; d += 15) {
      const hdg = ((Math.round(p.heading / 15) * 15 + d) % 360 + 360) % 360;
      const x = cx + d * 2.2 - ((p.heading % 15) * 2.2);
      if (x < cx - 145 || x > cx + 145) continue;
      ctx.fillText(String(hdg).padStart(3, '0'), x, py + 34);
    }
    ctx.fillStyle = COLORS.hudAmber;
    ctx.beginPath();
    ctx.moveTo(cx - 6, py + 12);
    ctx.lineTo(cx + 6, py + 12);
    ctx.lineTo(cx, py + 22);
    ctx.closePath();
    ctx.fill();
    // Throttle and fuel, right side.
    const tx = width - 210;
    ctx.fillStyle = COLORS.gaugeFace;
    ctx.fillRect(tx, py + 14, 26, 84);
    ctx.fillStyle = p.throttle > 0.85 ? '#ff9a3c' : '#3fa7ff';
    ctx.fillRect(tx + 3, py + 95 - p.throttle * 78, 20, p.throttle * 78);
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.strokeRect(tx, py + 14, 26, 84);
    ctx.fillStyle = COLORS.hudAmber;
    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('THR', tx + 13, py + 112);
    const fx = width - 150;
    ctx.fillStyle = COLORS.gaugeFace;
    ctx.fillRect(fx, py + 14, 120, 18);
    ctx.fillStyle = world.fuel < 25 ? '#ff5a4e' : '#7dff8a';
    ctx.fillRect(fx + 2, py + 16, 116 * (world.fuel / 100), 14);
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.strokeRect(fx, py + 14, 120, 18);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 12px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`FUEL ${Math.round(world.fuel)}%`, fx, py + 52);
    ctx.fillStyle = world.damage > 0 ? '#ff9a3c' : '#7dff8a';
    ctx.fillText(`DMG ${Math.round(world.damage)}%`, fx, py + 72);
    ctx.fillStyle = COLORS.hudText;
    ctx.fillText(`FLAPS ${p.speed < 90 ? 'DOWN' : 'UP'}`, fx, py + 92);
  }

  // --- HUD -----------------------------------------------------------------
  function drawHud(world, screen) {
    const p = world.plane;
    ctx.textAlign = 'left';
    ctx.font = 'bold 15px ui-monospace, monospace';
    ctx.fillStyle = COLORS.hudAmber;
    ctx.fillText('ALT', 18, 28);
    ctx.fillText('SPD', 18, 58);
    ctx.fillText('HDG', 18, 88);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 24px ui-monospace, monospace';
    ctx.fillText(`${Math.round(p.y)} FT`, 78, 30);
    ctx.fillText(`${Math.round(p.speed)} KT`, 78, 60);
    const hdg = ((Math.round(p.heading) % 360) + 360) % 360;
    ctx.fillText(`${String(hdg).padStart(3, '0')}°`, 78, 90);

    // Next ring guidance, top centre.
    const ring = nextRing(world);
    ctx.textAlign = 'center';
    if (ring) {
      const dist = Math.max(0, Math.round(ring.z - p.z));
      const dx = ring.x - p.x;
      const arrow = dx > 60 ? '▶' : dx < -60 ? '◀' : '●';
      ctx.fillStyle = COLORS.ringNext;
      ctx.font = 'bold 17px ui-monospace, monospace';
      ctx.fillText(`RING ${ring.index + 1}/8  ${arrow}  ${dist} FT`, width / 2, 30);
    } else {
      ctx.fillStyle = COLORS.ringPassed;
      ctx.font = 'bold 17px ui-monospace, monospace';
      ctx.fillText('ALL RINGS CLEAR — LAND ON SOUTH FIELD', width / 2, 30);
    }
    // Score, time, rings — top right.
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 15px ui-monospace, monospace';
    const mins = Math.floor(world.time / 60);
    const secs = Math.floor(world.time % 60);
    ctx.fillText(`SCORE ${world.score}`, width - 18, 28);
    ctx.fillText(`TIME ${mins}:${String(secs).padStart(2, '0')}`, width - 18, 52);
    ctx.fillText(`RINGS ${ringsDone(world)}/8`, width - 18, 76);

    if (world.warning) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffb347';
      ctx.font = 'bold 18px ui-monospace, monospace';
      ctx.fillText(world.warning, width / 2, 118);
    }
    if (world.status === 'ground' && screen === SCREEN_PLAY) {
      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.hudText;
      ctx.font = 'bold 16px ui-monospace, monospace';
      ctx.fillText('Hold SHIFT to spool up — pull up gently at 75 kt', width / 2, height - 150);
    }
  }

  // --- screens ---------------------------------------------------------------
  function overlay(alpha) {
    ctx.fillStyle = `rgba(10, 16, 24, ${alpha})`;
    ctx.fillRect(0, 0, width, height);
  }

  function titleText(text, y, size, color, weight) {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(text, width / 2, y);
  }

  function drawScreen(world, screen) {
    if (screen === SCREEN_TITLE) {
      overlay(0.42);
      titleText('COASTAL COURIER', height * 0.20, 54, '#fff3c4', 'bold');
      titleText('North Field  →  South Field  ·  the dawn mail run', height * 0.20 + 36, 18, COLORS.hudText, 'bold');
      titleText('Thread all eight rings, mind your fuel, and set her down', height * 0.34, 17, COLORS.hudText, 'normal');
      titleText('gently on South Field. A hard touchdown hurts the Kite.', height * 0.34 + 24, 17, COLORS.hudText, 'normal');
      titleText('↑ / ↓  pitch      ← / →  bank      SHIFT / CTRL  throttle', height * 0.47, 16, COLORS.hudAmber, 'bold');
      titleText('mouse steers too  ·  B airbrakes  ·  P pause  ·  R restart  ·  M mute', height * 0.47 + 26, 16, COLORS.hudAmber, 'bold');
      if (world.best > 0) titleText(`Best score: ${world.best}`, height * 0.55, 17, COLORS.ringPassed, 'bold');
      titleText('Press ENTER or click to fly', height * 0.59, 20, '#ffffff', 'bold');
    } else if (screen === SCREEN_PAUSED) {
      overlay(0.55);
      titleText('PAUSED', height * 0.42, 44, COLORS.hudText, 'bold');
      titleText('Press P or ENTER to keep flying', height * 0.42 + 34, 16, COLORS.hudAmber, 'bold');
    } else if (screen === SCREEN_LANDED) {
      overlay(0.5);
      titleText(world.landedRunway === 2 ? 'DELIVERED!' : 'DOWN SAFE — EARLY', height * 0.26, 46, COLORS.ringPassed, 'bold');
      titleText(world.landedRunway === 2
        ? 'The mail is on South Field before the sun is properly up.'
        : 'You set her down on North Field before finishing the run.', height * 0.26 + 36, 17, COLORS.hudText, 'normal');
      const fuelBonus = world.landedRunway === 2 ? Math.round(world.fuel) * 5 : 0;
      const timeBonus = world.landedRunway === 2
        ? Math.max(0, Math.round((300 - world.time) * 2)) : 0;
      titleText(`Rings ${ringsDone(world)}/8  ·  ${ringsDone(world) * 100} pts`, height * 0.44, 17, COLORS.hudText, 'normal');
      titleText(`Landing ${world.landedScore - fuelBonus - timeBonus}  ·  Fuel +${fuelBonus}  ·  Time +${timeBonus}`, height * 0.44 + 26, 17, COLORS.hudText, 'normal');
      titleText(`SCORE ${world.score}`, height * 0.56, 30, '#fff3c4', 'bold');
      titleText('Press R to fly the run again', height * 0.66, 17, COLORS.hudAmber, 'bold');
    } else if (screen === SCREEN_CRASHED) {
      overlay(0.55);
      titleText('CRASHED', height * 0.30, 46, '#ff6b5e', 'bold');
      titleText(world.crashReason, height * 0.30 + 36, 17, COLORS.hudText, 'normal');
      titleText(`Score ${world.score}  ·  Rings ${ringsDone(world)}/8`, height * 0.44, 17, COLORS.hudText, 'normal');
      titleText('Press R to try the run again', height * 0.54, 17, COLORS.hudAmber, 'bold');
    }
  }

  // --- the frame -------------------------------------------------------------
  function render(world, screen) {
    resize();
    // A clean base under the tilted world layer: no frame ever shows the last one.
    ctx.fillStyle = COLORS.skyTop;
    ctx.fillRect(0, 0, width, height);
    const plane = world.plane;
    const focal = height * 0.92;
    const horizonY = height * 0.40 + plane.pitch * 5;
    const cam = camera(plane);
    currentCam = cam;
    const project = makeProjector(cam, focal, horizonY);

    ctx.save();
    // Roll the world, not the aircraft: the horizon tilts with the bank.
    ctx.translate(width / 2, horizonY);
    ctx.rotate((-plane.roll) * DEG);
    ctx.translate(-width / 2, -horizonY);
    drawSky(plane, horizonY);
    drawClouds(project, world.terrain);
    drawMountains(project, world.terrain, plane, horizonY);
    drawGround(project, plane, horizonY);
    drawTerrainFeatures(project, world.terrain);
    // Runway names are painted on the strip only while flying: on the end
    // screens they would show through the overlay and fight the score text.
    const showLabels = screen === SCREEN_PLAY;
    drawRunway(project, 0, COURSE.runwayLength, showLabels ? 'NORTH FIELD' : '');
    drawRunway(project, COURSE.runway2Start, COURSE.length, showLabels ? 'SOUTH FIELD' : '');
    drawRings(project, world);
    drawPlaneShadow(project, plane);
    ctx.restore();

    // On the title screen the Kite sits a little smaller and lower, clear of
    // the "press ENTER" line; in flight it fills the bottom centre.
    if (screen === SCREEN_TITLE) drawAircraft(plane, 0.85, 0.78);
    else drawAircraft(plane, 1, 0.74);
    drawPanel(world);
    drawHud(world, screen);
    if (screen !== SCREEN_PLAY) drawScreen(world, screen);
  }

  return { render, resize };
}
