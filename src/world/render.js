// Post-processing pipeline (Graphics quality: Medium / High / Auto; Low renders straight to screen).
//   scene → 4× MSAA half-float target (linear HDR, with depth)
//         → GTAO ambient occlusion at half resolution, normals rebuilt from depth (no extra scene pass)
//         → subtle bloom on genuinely bright things (lamps, LED walls, emissive signs)
//         → output: the existing filmic grade + tone mapping, a light vignette, sRGB.
// Auto starts at High and sheds AO, then bloom, before the renderer drops resolution.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const OutputShader = {
  uniforms: { tDiffuse: { value: null }, toneMappingExposure: { value: 1 }, uVignette: { value: 0.1 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  // The tone-mapping chunk (with the game's custom filmic grade) is pasted in at construction.
  fragmentShader: () => /* glsl */`
    uniform sampler2D tDiffuse; uniform float uVignette; varying vec2 vUv;
    ${THREE.ShaderChunk.tonemapping_pars_fragment}
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      c.rgb = CustomToneMapping(max(c.rgb, 0.0));
      vec2 d = vUv - 0.5; d.x *= 1.35;
      c.rgb *= 1.0 - uVignette * smoothstep(0.3, 0.85, length(d));
      gl_FragColor = sRGBTransferOETF(vec4(c.rgb, 1.0));
    }`,
};

export function createPipeline(renderer, scene, camera) {
  const size = new THREE.Vector2();
  renderer.getSize(size);
  const pr = () => renderer.getPixelRatio();
  const w = () => Math.max(1, Math.floor(size.x * pr())), h = () => Math.max(1, Math.floor(size.y * pr()));

  const depth = new THREE.DepthTexture(w(), h()); depth.type = THREE.UnsignedIntType;
  const rt = new THREE.WebGLRenderTarget(w(), h(), { type: THREE.HalfFloatType, samples: 4, depthTexture: depth });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(1); // sizes below are already in device pixels
  // Each buffer gets its own depth texture (a clone would share one and read/write it at once).
  const d2 = new THREE.DepthTexture(w(), h()); d2.type = THREE.UnsignedIntType;
  composer.renderTarget2.depthTexture = d2;

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // The render pass draws into the composer's current read buffer: AO reads that buffer's depth and
  // rebuilds normals from it. (r160's GTAOPass can't take the depth texture in its constructor.)
  const gtao = new GTAOPass(scene, camera, w() >> 1, h() >> 1);
  gtao.setGBuffer(composer.readBuffer.depthTexture);
  gtao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.6, thickness: 1.4, scale: 1.35, samples: 12, distanceFallOff: 1.0, screenSpaceRadius: false });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 10 });
  gtao.blendIntensity = 0.95;
  const gtaoSetSize = gtao.setSize.bind(gtao);
  gtao.setSize = (a, b) => gtaoSetSize(Math.max(1, a >> 1), Math.max(1, b >> 1)); // half resolution
  composer.addPass(gtao);

  const bloom = new UnrealBloomPass(new THREE.Vector2(w(), h()), 0.2, 0.45, 1.05);
  composer.addPass(bloom);

  const out = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.clone(OutputShader.uniforms),
    vertexShader: OutputShader.vertexShader, fragmentShader: OutputShader.fragmentShader(),
    toneMapped: false, depthTest: false, depthWrite: false,
  }));
  composer.addPass(out);

  let mode = 'high'; // 'off' | 'medium' | 'high'
  // Switching AO straight off changes every shaded surface in one frame, which reads as a glitch.
  // The strength fades instead, and the pass is only switched off once it has reached zero.
  const AO_FULL = gtao.blendIntensity;
  let aoWant = true, aoNow = 1;
  const api = {
    composer, gtao, bloom, out,
    get mode() { return mode; },
    set ao(on) { aoWant = on; if (on) gtao.enabled = true; }, get ao() { return aoWant; },
    fadeAo(dt) {
      const target = aoWant && mode === 'high' ? 1 : 0;
      if (aoNow === target) return;
      aoNow += Math.sign(target - aoNow) * Math.min(Math.abs(target - aoNow), dt / 0.9);
      gtao.blendIntensity = AO_FULL * aoNow;
      gtao.enabled = aoNow > 0.001;
    },
    setMode(m) {
      mode = m;
      aoWant = m === 'high'; aoNow = aoWant ? 1 : 0;
      gtao.blendIntensity = AO_FULL * aoNow;
      gtao.enabled = aoWant;
      bloom.enabled = m !== 'off';
    },
    resize() {
      renderer.getSize(size);
      composer.setSize(w(), h());
      gtao.setSize(w(), h());
    },
    render(cam = camera) {
      if (mode === 'off') { renderer.render(scene, cam); return; }
      renderPass.camera = cam; gtao.camera = cam;
      if (gtao.enabled && gtao.depthTexture !== composer.readBuffer.depthTexture) gtao.setGBuffer(composer.readBuffer.depthTexture);
      out.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
      composer.render();
    },
  };
  return api;
}
