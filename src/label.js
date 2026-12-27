// Web page text is invisible inside a headset, so the card is drawn into the 3D scene there.
import * as THREE from 'three';

export function createLabel() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 560;
  const g = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.492), new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, toneMapped: false }));
  mesh.renderOrder = 10;
  mesh.visible = false;
  return {
    mesh,
    write(title, place, text) {
      g.clearRect(0, 0, 1024, 560);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.roundRect(0, 0, 1024, 560, 40);
      g.fill();
      g.fillStyle = '#14203a';
      g.font = '600 56px "Noto Serif", serif';
      g.fillText(title, 52, 96, 920);
      g.font = '34px "Noto Serif", serif';
      g.fillStyle = '#4a5872';
      g.fillText(place, 52, 152, 920);
      g.font = '38px "Noto Serif", serif';
      g.fillStyle = '#14203a';
      let line = '', y = 226;
      for (const word of text.split(' ')) {
        if (g.measureText(`${line} ${word}`).width > 920) { g.fillText(line, 52, y); line = word; y += 52; } else line = line ? `${line} ${word}` : word;
      }
      g.fillText(line, 52, y);
      map.needsUpdate = true;
    }
  };
}
