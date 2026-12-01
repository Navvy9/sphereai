import { useEffect, useRef } from "react";
import * as THREE from "three";

export default function ThreeScene({ className = "" }: { className?: string }) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!mountRef.current) return;
    const mount = mountRef.current;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    mount.appendChild(renderer.domElement);
    renderer.domElement.setAttribute("aria-hidden", "true");

    const group = new THREE.Group();
    scene.add(group);

    const sphereGeometry = new THREE.IcosahedronGeometry(0.9, 5);
    const positions = sphereGeometry.attributes.position;
    const vertexColors: number[] = [];
    const shadowColor = new THREE.Color("#777fa9");
    const lavenderColor = new THREE.Color("#a89acb");
    const roseColor = new THREE.Color("#e7cbd7");

    for (let index = 0; index < positions.count; index++) {
      const height = THREE.MathUtils.clamp((positions.getY(index) + 0.9) / 1.8, 0, 1);
      const color = new THREE.Color();
      if (height < 0.58) {
        color.copy(shadowColor).lerp(
          lavenderColor,
          THREE.MathUtils.smoothstep(height, 0.05, 0.58)
        );
      } else {
        color.copy(lavenderColor).lerp(
          roseColor,
          THREE.MathUtils.smoothstep(height, 0.58, 0.98)
        );
      }
      vertexColors.push(color.r, color.g, color.b);
    }

    sphereGeometry.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(vertexColors, 3)
    );
    const sphereMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.48,
      metalness: 0.02,
      clearcoat: 0.32,
      clearcoatRoughness: 0.38,
    });
    const sphere = new THREE.Mesh(sphereGeometry, sphereMaterial);
    group.add(sphere);

    const wireGeometry = new THREE.IcosahedronGeometry(0.94, 2);
    const wireMaterial = new THREE.MeshBasicMaterial({
      color: 0x77719a,
      wireframe: true,
      transparent: true,
      opacity: 0.08,
    });
    const wireSphere = new THREE.Mesh(wireGeometry, wireMaterial);
    group.add(wireSphere);

    const orbitGeometry = new THREE.TorusGeometry(1.28, 0.008, 8, 160);
    const orbitMaterial = new THREE.MeshBasicMaterial({
      color: 0x9d8caf,
      transparent: true,
      opacity: 0.34,
    });
    const orbit = new THREE.Mesh(orbitGeometry, orbitMaterial);
    orbit.rotation.set(0.82, 0.18, -0.3);
    group.add(orbit);

    const pointLight = new THREE.PointLight(0xffe6e9, 1.55);
    pointLight.position.set(3, 3, 4);
    scene.add(pointLight);

    const fillLight = new THREE.PointLight(0xc8c9f0, 0.8);
    fillLight.position.set(-3, -1, 2);
    scene.add(fillLight);

    const ambientLight = new THREE.AmbientLight(0xe9e7f2, 1.05);
    scene.add(ambientLight);

    camera.position.z = 4;

    const handleResize = () => {
      if (!mountRef.current) return;
      const { clientWidth, clientHeight } = mountRef.current;
      renderer.setSize(clientWidth, clientHeight);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(mount);
    window.addEventListener("resize", handleResize);

    let frameId = 0;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const clock = new THREE.Clock();
    const animate = () => {
      if (motionPreference.matches) {
        renderer.render(scene, camera);
        return;
      }

      const elapsed = clock.getElapsedTime();
      sphere.position.y = Math.sin(elapsed * 1.1) * 0.055;
      sphere.rotation.y = elapsed * 0.12;
      wireSphere.rotation.y = -elapsed * 0.055;
      group.rotation.y = Math.sin(elapsed * 0.28) * 0.08;
      group.rotation.x = Math.sin(elapsed * 0.42) * 0.025;
      orbit.rotation.z = -0.3 + elapsed * 0.07;

      renderer.render(scene, camera);
      frameId = window.requestAnimationFrame(animate);
    };

    animate();

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
      window.cancelAnimationFrame(frameId);
      renderer.dispose();
      sphereGeometry.dispose();
      sphereMaterial.dispose();
      wireGeometry.dispose();
      wireMaterial.dispose();
      orbitGeometry.dispose();
      orbitMaterial.dispose();
      if (mount.firstChild) {
        mount.removeChild(mount.firstChild);
      }
    };
  }, []);

  return <div ref={mountRef} className={`three-scene ${className}`} />;
}
