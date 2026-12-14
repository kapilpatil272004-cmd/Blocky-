const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

async function renderStoryboard(storyboardPath) {
  const storyboard = JSON.parse(fs.readFileSync(storyboardPath, 'utf8'));
  const framesDir = path.join(process.cwd(), 'frames');
  if (!fs.existsSync(framesDir)) fs.mkdirSync(framesDir, { recursive: true });

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--use-gl=angle', '--use-angle=swiftshader']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 720, height: 1280, deviceScaleFactor: 1 });

  let frameIndex = 0;
  const fps = storyboard.fps || 60;

  for (const shot of storyboard.shots) {
    const totalFrames = Math.max(1, Math.round((shot.duration || 2) * fps));
    const html = buildThreeSceneHTML(shot);
    await page.setContent(html, { waitUntil: 'domcontentloaded' });

    for (let f = 0; f < totalFrames; f++) {
      const progress = f / totalFrames;
      await page.evaluate((p) => {
        if (window.updateAnimation) window.updateAnimation(p);
      }, progress);

      const frameName = `frame_${String(frameIndex).padStart(5, '0')}.png`;
      await page.screenshot({ path: path.join(framesDir, frameName) });
      frameIndex++;
    }
  }

  await browser.close();
  console.log(`Rendered ${frameIndex} frames successfully.`);
}

function buildThreeSceneHTML(shot) {
  const bgColors = { day: '#87CEEB', sunset: '#FF7E5F', night: '#0F172A' };
  const bg = bgColors[shot.mood] || '#87CEEB';
  const charColor = shot.characterColor || '#3B82F6';

  return `<!DOCTYPE html>
<html>
<head>
  <style>body { margin: 0; overflow: hidden; background: ${bg}; }</style>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
</head>
<body>
<script>
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('${bg}');
  const camera = new THREE.PerspectiveCamera(50, 720 / 1280, 0.1, 1000);
  camera.position.set(0, 2.2, 6);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(720, 1280);
  document.body.appendChild(renderer.domElement);

  const light = new THREE.DirectionalLight(0xffffff, 1.2);
  light.position.set(5, 10, 7);
  scene.add(light);
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));

  // Ground
  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.5, 20),
    new THREE.MeshStandardMaterial({ color: '#4ADE80' })
  );
  ground.position.y = -0.25;
  scene.add(ground);

  // Blocky Character
  const group = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1, 1.2, 0.5), new THREE.MeshStandardMaterial({ color: '${charColor}' }));
  torso.position.y = 1.4;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshStandardMaterial({ color: '#FDE047' }));
  head.position.y = 2.5;
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.8, 0.45), new THREE.MeshStandardMaterial({ color: '#1E293B' }));
  legL.position.set(-0.25, 0.4, 0);
  const legR = legL.clone();
  legR.position.x = 0.25;

  group.add(torso, head, legL, legR);
  scene.add(group);

  window.updateAnimation = (p) => {
    camera.position.z = 6 - p * 1.2; // Smooth push-in camera move
    group.position.y = Math.abs(Math.sin(p * Math.PI * 4)) * 0.15;
    renderer.render(scene, camera);
  };
  window.updateAnimation(0);
</script>
</body>
</html>`;
}

renderStoryboard(process.argv[2] || 'storyboard.json');
