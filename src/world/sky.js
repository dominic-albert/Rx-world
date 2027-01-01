// Image-based lighting. Two small equirectangular maps are painted on a canvas and pre-filtered
// once into environment maps: an outdoor sky (blue zenith, warm haze at the horizon, a soft sun
// and a sunlit ground bounce) and a neutral interior (cool daylight through the roof lights,
// warm floor bounce). Everything metallic or glossy reflects these, which is most of what makes
// surfaces read as real; they cost one small texture each and nothing per frame.
//
// A gentle filmic grade is also installed here, as a replacement for three's tone-mapping shader
// chunk rather than a post-processing pass, so it is free: ACES, a slight contrast S-curve, and
// highlights that drift warm and desaturate the way film does.
import * as THREE from 'three';
import { canvas, toTexture } from './textures.js';

const W = 512, H = 256;

// y runs 0 (zenith) → H (nadir); the horizon sits at H / 2.
function paintSky(ctx, { zenith, horizon, ground, groundLow, sun, sunDir, sunSize }) {
  const g = ctx.createLinearGradient(0, 0, 0, H / 2);
  g.addColorStop(0, zenith); g.addColorStop(0.75, horizon); g.addColorStop(1, horizon);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H / 2);
  const gg = ctx.createLinearGradient(0, H / 2, 0, H);
  gg.addColorStop(0, ground); gg.addColorStop(1, groundLow);
  ctx.fillStyle = gg; ctx.fillRect(0, H / 2, W, H / 2);
  if (!sunDir) return;
  // Equirectangular placement of the sun, with a wide glow so the light wraps instead of stabbing.
  const u = (Math.atan2(sunDir.x, -sunDir.z) / (Math.PI * 2) + 0.5) * W;
  const v = (Math.acos(THREE.MathUtils.clamp(sunDir.y, -1, 1)) / Math.PI) * H;
  for (const [r, a] of [[sunSize * 3.4, 0.33], [sunSize * 1.7, 0.5], [sunSize, 1]]) {
    for (const du of [-W, 0, W]) {           // wrap across the seam
      const rg = ctx.createRadialGradient(u + du, v, 0, u + du, v, r);
      rg.addColorStop(0, sun.replace('ALPHA', a)); rg.addColorStop(1, sun.replace('ALPHA', 0));
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(u + du, v, r, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function envFrom(pmrem, paint) {
  const [c, ctx] = canvas(W, H);
  paint(ctx);
  const tex = toTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  const env = pmrem.fromEquirectangular(tex).texture;
  tex.dispose();
  return env;
}

// Late-afternoon sky for the city, and the hall's own daylight-and-bounce mix.
export function buildEnvironments(renderer, sunDir) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const outdoor = envFrom(pmrem, (ctx) => paintSky(ctx, {
    zenith: '#4d7cb0', horizon: '#cfc2ac', ground: '#847a6c', groundLow: '#5c544b',
    sun: 'rgba(255,236,200,ALPHA)', sunDir, sunSize: 26,
  }));
  const indoor = envFrom(pmrem, (ctx) => paintSky(ctx, {
    zenith: '#9fb0c4', horizon: '#9aa0a8', ground: '#7d776f', groundLow: '#524e4a',
    sun: 'rgba(255,250,240,ALPHA)', sunDir, sunSize: 54,
  }));
  pmrem.dispose();
  return { outdoor, indoor };
}

// --- Free filmic grade --------------------------------------------------------------------
// Replaces three's tone-mapping chunk, so it runs inside the existing material shaders.
export function installFilmicGrade(renderer) {
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',
    `
    // ACES approximation, then a gentle film response: slight contrast through the mids,
    // highlights warmed and desaturated, shadows lifted a touch so they stay readable.
    vec3 RRTAndODTFit_g( vec3 v ) {
      vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
      vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
      return a / b;
    }
    vec3 CustomToneMapping( vec3 color ) {
      const mat3 IN = mat3(
        0.59719, 0.07600, 0.02840,
        0.35458, 0.90834, 0.13383,
        0.04823, 0.01566, 0.83777 );
      const mat3 OUT = mat3(
         1.60475, -0.10208, -0.00327,
        -0.53108,  1.10813, -0.07276,
        -0.07367, -0.00605,  1.07602 );
      color *= toneMappingExposure / 0.6;
      color = IN * color;
      color = RRTAndODTFit_g( color );
      color = OUT * color;
      color = clamp( color, 0.0, 1.0 );

      float luma = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
      // Contrast around a mid pivot, gentle: the old 1.09 made the hall read dark and crushed.
      color = clamp( mix( vec3( 0.36 ), color, 1.02 ), 0.0, 1.0 );
      // Warm, desaturated highlights.
      float hi = smoothstep( 0.6, 1.0, luma );
      color = mix( color, mix( color, vec3( luma ), 0.22 ) * vec3( 1.03, 1.005, 0.97 ), hi );
      // Cool the deepest shadows very slightly, and lift them well off pure black.
      float lo = smoothstep( 0.32, 0.0, luma );
      color = mix( color, color * vec3( 0.985, 0.995, 1.03 ) + 0.030, lo );
      return clamp( color, 0.0, 1.0 );
    }`,
  );
  renderer.toneMapping = THREE.CustomToneMapping;
}
