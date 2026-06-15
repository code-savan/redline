'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Zap, 
  Settings2, 
  Volume2, 
  VolumeX, 
  Compass, 
  Sliders, 
  Activity, 
  Flame, 
  ShieldCheck, 
  RotateCcw,
  Gauge,
  CornerDownRight,
  ChevronRight,
  Info
} from 'lucide-react';
import * as THREE from 'three';

// Define TS paint options
interface PaintOption {
  id: string;
  name: string;
  color: number; // Hex code for Three.js
  hex: string;   // Tailwind matching color
  secondary: number;
}

const PAINT_OPTIONS: PaintOption[] = [
  { id: 'scarlet', name: 'Scarlet Ignition', color: 0xd31b27, hex: '#d31b27', secondary: 0xff4d4d },
  { id: 'shadow', name: 'Stealth Raven', color: 0x111115, hex: '#111115', secondary: 0x333340 },
  { id: 'cobalt', name: 'Thunder Volt', color: 0x0055ff, hex: '#0055ff', secondary: 0x00a2ff },
  { id: 'voodoo', name: 'Acid Green', color: 0x39ff14, hex: '#39ff14', secondary: 0x76ff03 },
  { id: 'sunset', name: 'Volcano Ember', color: 0xff6600, hex: '#ff6600', secondary: 0xffb300 }
];

interface StaticSpark {
  r: number;
  cx: string;
  cy: string;
  duration: number;
  cy1: string;
  cy2: string;
  cy3: string;
}

const STATIC_SPARKS: StaticSpark[] = Array.from({ length: 16 }, (_, i) => {
  // Pure, deterministic trigonometric coordinates to satisfy React 19 purity rules while maintaining an organic feel
  const r1 = Math.abs(Math.sin(i * 12.34));
  const r2 = Math.abs(Math.cos(i * 34.56));
  const r3 = Math.abs(Math.sin(i * 56.78));
  const r4 = Math.abs(Math.cos(i * 78.90));

  return {
    r: r4 * 3 + 1.2,
    cx: `${r1 * 100}%`,
    cy: `${90 + r2 * 20}%`,
    duration: 5.5 + r3 * 6,
    cy1: `${50 + r4 * 50}%`,
    cy2: `${20 + r1 * 40}%`,
    cy3: `${10 + r2 * 10}%`
  };
});


export default function LuxuryMustangShowcase() {
  const mountRef = useRef<HTMLDivElement>(null);
  const analyserCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const synthNodesRef = useRef<{
    lowOsc: OscillatorNode;
    highOsc: OscillatorNode;
    noiseNode: AudioWorkletNode | AudioNode;
    lowGain: GainNode;
    highGain: GainNode;
    mainGain: GainNode;
    lowpassFilter: BiquadFilterNode;
    analyser?: AnalyserNode;
  } | null>(null);

  // States
  const [paint, setPaint] = useState<PaintOption>(PAINT_OPTIONS[0]);
  const [engineOn, setEngineOn] = useState<boolean>(false);
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(true);
  const [rpm, setRpm] = useState<number>(850); // idle RPM
  const [isRevving, setIsRevving] = useState<boolean>(false);
  const [underglow, setUnderglow] = useState<boolean>(true);
  const [headlights, setHeadlights] = useState<boolean>(true);
  const [exhaustMode, setExhaustMode] = useState<'stealth' | 'sport' | 'track'>('track');
  const [cameraView, setCameraView] = useState<'orbit' | 'side' | 'rear' | 'cockpit'>('orbit');
  const [hoveredFeature, setHoveredFeature] = useState<string | null>(null);
  const [v8TriggerState, setV8TriggerState] = useState<boolean>(false);

  // References for ThreeJS loop variables
  const stateRef = useRef({
    paintColor: PAINT_OPTIONS[0].color,
    engineOn: false,
    rpm: 850,
    underglowOn: true,
    headlightsOn: true,
    exhaustLevel: 3, // track
    activeSpoiler: true,
    view: 'orbit'
  });

  // Sync state values to references for the render loop
  useEffect(() => {
    stateRef.current.paintColor = paint.color;
    stateRef.current.engineOn = engineOn;
    stateRef.current.rpm = rpm;
    stateRef.current.underglowOn = underglow;
    stateRef.current.headlightsOn = headlights;
    stateRef.current.exhaustLevel = exhaustMode === 'track' ? 3 : exhaustMode === 'sport' ? 2 : 1;
    stateRef.current.view = cameraView;
  }, [paint, engineOn, rpm, underglow, headlights, exhaustMode, cameraView]);

  // Web Audio Synth V8 Rumble
  const initAudio = () => {
    if (audioContextRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      audioContextRef.current = ctx;

      // Create synthesizers for the throaty V8 rumble
      const lowOsc = ctx.createOscillator();
      lowOsc.type = 'sawtooth';
      lowOsc.frequency.setValueAtTime(28, ctx.currentTime); // Low engine note ~28Hz

      const highOsc = ctx.createOscillator();
      highOsc.type = 'triangle';
      highOsc.frequency.setValueAtTime(56, ctx.currentTime); // Second harmonic ~56Hz

      // Add structured noise filter for pneumatic pistion burst / mechanical intake exhaust rumble
      const bufferSize = ctx.sampleRate * 2; // 2 seconds
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const noiseNode = ctx.createBufferSource();
      noiseNode.buffer = noiseBuffer;
      noiseNode.loop = true;

      // Filter noise to sound like heavy combustion air rushing
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(45, ctx.currentTime);
      noiseFilter.Q.setValueAtTime(2.5, ctx.currentTime);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.015, ctx.currentTime); // subtle breathiness

      noiseNode.connect(noiseFilter);
      noiseFilter.connect(noiseGain);

      // Lowpass main filter to shape clean muscle tone
      const lowpassFilter = ctx.createBiquadFilter();
      lowpassFilter.type = 'lowpass';
      lowpassFilter.frequency.setValueAtTime(95, ctx.currentTime);
      lowpassFilter.Q.setValueAtTime(1.5, ctx.currentTime);

      const lowGain = ctx.createGain();
      const highGain = ctx.createGain();
      const mainGain = ctx.createGain();

      lowGain.gain.setValueAtTime(0.25, ctx.currentTime);
      highGain.gain.setValueAtTime(0.12, ctx.currentTime);
      mainGain.gain.setValueAtTime(0, ctx.currentTime); // start silent

      // Connect nodes
      lowOsc.connect(lowGain);
      highOsc.connect(highGain);
      
      lowGain.connect(lowpassFilter);
      highGain.connect(lowpassFilter);
      noiseGain.connect(lowpassFilter);

      // Connect Analyser for live frequency spectrum wave rendering
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      lowpassFilter.connect(analyser);

      analyser.connect(mainGain);
      mainGain.connect(ctx.destination);

      lowOsc.start();
      highOsc.start();
      noiseNode.start();

      synthNodesRef.current = {
        lowOsc,
        highOsc,
        noiseNode,
        lowGain,
        highGain,
        mainGain,
        lowpassFilter,
        analyser
      };
    } catch (e) {
      console.error('Failed to initialize engine synthetic audio node', e);
    }
  };

  // Toggle Engine Power
  const toggleEngine = () => {
    if (!engineOn) {
      initAudio();
      setEngineOn(true);
      if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
        audioContextRef.current.resume();
      }
      
      // Starter crank motor animation simulation
      let crankTime = 0;
      const crankInterval = setInterval(() => {
        crankTime += 100;
        const crankRpm = Math.min(1200, 300 + Math.random() * 900);
        setRpm(crankRpm);
        
        // Update audio properties to replicate startup ignition
        if (synthNodesRef.current && !isAudioMuted) {
          const oscFreq = 18 + (crankRpm / 1000) * 15;
          synthNodesRef.current.lowOsc.frequency.setValueAtTime(oscFreq, audioContextRef.current!.currentTime);
          synthNodesRef.current.highOsc.frequency.setValueAtTime(oscFreq * 2, audioContextRef.current!.currentTime);
          synthNodesRef.current.mainGain.gain.setValueAtTime(0.48, audioContextRef.current!.currentTime);
          synthNodesRef.current.lowpassFilter.frequency.setValueAtTime(180, audioContextRef.current!.currentTime);
        }

        if (crankTime >= 700) {
          clearInterval(crankInterval);
          // settle to idle speed
          setRpm(820);
          if (synthNodesRef.current && !isAudioMuted) {
            synthNodesRef.current.lowOsc.frequency.setValueAtTime(26, audioContextRef.current!.currentTime);
            synthNodesRef.current.highOsc.frequency.setValueAtTime(52, audioContextRef.current!.currentTime);
            synthNodesRef.current.mainGain.gain.setValueAtTime(0.22, audioContextRef.current!.currentTime);
            synthNodesRef.current.lowpassFilter.frequency.setValueAtTime(90, audioContextRef.current!.currentTime);
          }
        }
      }, 100);
    } else {
      setEngineOn(false);
      setRpm(0);
      if (synthNodesRef.current) {
        synthNodesRef.current.mainGain.gain.setValueAtTime(0, audioContextRef.current!.currentTime);
      }
    }
  };

  // Engine Rev System (Dynamic updates to oscillator nodes based on artificial V8 metrics)
  useEffect(() => {
    if (!engineOn) return;

    let targetRpm = isRevving ? 7200 : 820;
    if (isRevving) {
      // Add mechanical rev vibrations
      targetRpm += Math.sin(Date.now() / 15) * 180;
    }

    const interval = setInterval(() => {
      setRpm(prev => {
        const diff = targetRpm - prev;
        const step = diff > 0 ? Math.min(diff, 650) : Math.max(diff, -400); // Super responsive spike up, smooth drop
        const nextRpm = prev + step;

        // Sync real-time synthesis variables with throttle RPM depth
        if (synthNodesRef.current && audioContextRef.current && !isAudioMuted) {
          const ratio = nextRpm / 8000;
          const rootFreq = 22 + ratio * 42; // standard V8 cylinders rate
          
          synthNodesRef.current.lowOsc.frequency.setTargetAtTime(rootFreq, audioContextRef.current.currentTime, 0.04);
          synthNodesRef.current.highOsc.frequency.setTargetAtTime(rootFreq * 2, audioContextRef.current.currentTime, 0.04);
          
          // Exhaust mode filters
          let filterCutoff = 80 + ratio * 280;
          if (exhaustMode === 'track') filterCutoff += 60; // track is louder and dirtier
          if (exhaustMode === 'stealth') filterCutoff -= 30; // stealth is muffled

          synthNodesRef.current.lowpassFilter.frequency.setTargetAtTime(filterCutoff, audioContextRef.current.currentTime, 0.05);

          // Volume dynamics
          let volumeRatio = 0.18 + ratio * 0.45;
          if (exhaustMode === 'track') volumeRatio *= 1.35;
          if (exhaustMode === 'stealth') volumeRatio *= 0.45;

          synthNodesRef.current.mainGain.gain.setTargetAtTime(volumeRatio, audioContextRef.current.currentTime, 0.04);
        }

        return nextRpm;
      });
    }, 45);

    return () => clearInterval(interval);
  }, [isRevving, engineOn, exhaustMode, isAudioMuted]);

  // Handle mute toggles
  useEffect(() => {
    if (audioContextRef.current && synthNodesRef.current) {
      const targetGain = isAudioMuted ? 0 : (engineOn ? 0.22 : 0);
      synthNodesRef.current.mainGain.gain.setValueAtTime(targetGain, audioContextRef.current.currentTime);
    }
  }, [isAudioMuted, engineOn]);

  // Synchronous real-time audio canvas drawer
  useEffect(() => {
    let animationId: number;
    const canvas = analyserCanvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set high resolution
    const resizeCanvas = () => {
      canvas.width = canvas.clientWidth * (window.devicePixelRatio || 1);
      canvas.height = canvas.clientHeight * (window.devicePixelRatio || 1);
    };
    resizeCanvas();

    const bufferLength = 128;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      animationId = requestAnimationFrame(draw);
      
      const width = canvas.width;
      const height = canvas.height;
      
      // Clear canvas with subtle trail
      ctx.fillStyle = 'rgba(6, 6, 8, 0.2)';
      ctx.fillRect(0, 0, width, height);

      // Drawing grid lines for high tech hud aesthetic
      ctx.strokeStyle = '#ffffff04';
      ctx.lineWidth = 1;
      
      // Draw 4 horizontal grid lines
      for (let i = 1; i < 5; i++) {
        const y = (height / 5) * i;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      
      // Draw 8 vertical grid lines
      for (let i = 1; i < 9; i++) {
        const x = (width / 9) * i;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      if (engineOn && synthNodesRef.current?.analyser) {
        const analyser = synthNodesRef.current.analyser;
        analyser.getByteTimeDomainData(dataArray);

        ctx.lineWidth = 2.5;
        // Color of spectrum based on current paint color
        ctx.strokeStyle = paint.hex;
        ctx.shadowColor = paint.hex;
        ctx.shadowBlur = 10;
        
        ctx.beginPath();

        const sliceWidth = width / bufferLength;
        let x = 0;

        for (let i = 0; i < bufferLength; i++) {
          const v = dataArray[i] / 128.0; // range 0 to 2
          const y = v * (height / 2);

          // Add random mechanical distortion if engine is revving
          const revRipple = isRevving ? (Math.random() - 0.5) * 5 : 0;
          
          if (i === 0) {
            ctx.moveTo(x, y + revRipple);
          } else {
            ctx.lineTo(x, y + revRipple);
          }

          x += sliceWidth;
        }

        ctx.lineTo(width, height / 2);
        ctx.stroke();
        ctx.shadowBlur = 0; // reset
        
        // Render secondary glowing center line
        ctx.strokeStyle = '#ffffffa0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        let xCenter = 0;
        for (let i = 0; i < bufferLength; i++) {
          const v = dataArray[i] / 128.0;
          const y = v * (height / 2);
          if (i === 0) {
            ctx.moveTo(xCenter, y);
          } else {
            ctx.lineTo(xCenter, y);
          }
          xCenter += sliceWidth;
        }
        ctx.stroke();

      } else {
        // Render idle flat line
        ctx.strokeStyle = '#ffffff10';
        ctx.lineWidth = 1.5;
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        ctx.lineTo(width, height / 2);
        ctx.stroke();
      }
    };

    draw();

    window.addEventListener('resize', resizeCanvas);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [engineOn, paint, isRevving]);

  // THREE.JS SCENE CREATION & MAIN TICK SYSTEM
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;

    // Create Scene + Fog
    const scene = new THREE.Scene();
    scene.fog = THREE.MathUtils.isPowerOfTwo(width) 
      ? new THREE.FogExp2(0x060608, 0.02) 
      : new THREE.FogExp2(0x060608, 0.022);

    // Setup Camera
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(7.5, 3.2, 8.5);

    // Setup Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);


    // Lighting config
    const ambientLight = new THREE.AmbientLight(0x08080c, 4.0);
    scene.add(ambientLight);

    // Soft colored studio lights
    const redKeyLight = new THREE.DirectionalLight(0xd31b27, 4.5);
    redKeyLight.position.set(5, 4, 3);
    scene.add(redKeyLight);

    const blueRimLight = new THREE.DirectionalLight(0x1a4bff, 3.0);
    blueRimLight.position.set(-5, 3, -4);
    scene.add(blueRimLight);

    // Custom glowing light projection matching current paint color
    const customHighlight = new THREE.DirectionalLight(0xff5500, 2.5);
    customHighlight.position.set(0, 5, 0);
    scene.add(customHighlight);

    // Dynamic ground headlights projection lights
    const spotHeadlightLeft = new THREE.SpotLight(0xffffff, 8, 18, Math.PI / 4, 0.5, 1);
    spotHeadlightLeft.position.set(3, 0.35, 1.1);
    const headlightsTarget = new THREE.Object3D();
    headlightsTarget.position.set(12, 0, 0);
    scene.add(headlightsTarget);
    spotHeadlightLeft.target = headlightsTarget;
    scene.add(spotHeadlightLeft);

    const spotHeadlightRight = spotHeadlightLeft.clone();
    spotHeadlightRight.position.set(3, 0.35, -1.1);
    spotHeadlightRight.target = headlightsTarget;
    scene.add(spotHeadlightRight);

    // METALLIC CAR SHADER MATERIALS
    const carPaintMaterial = new THREE.MeshPhysicalMaterial({
      color: stateRef.current.paintColor,
      roughness: 0.13,
      metalness: 0.88,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      reflectivity: 1.0,
      ior: 1.45
    });

    const glassMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x050508,
      transparent: true,
      opacity: 0.88,
      roughness: 0.05,
      metalness: 0.9,
      transmission: 0.6,
      thickness: 0.8
    });

    const carbonMaterial = new THREE.MeshStandardMaterial({
      color: 0x1d1d23,
      roughness: 0.85,
      metalness: 0.5
    });

    const chromeMaterial = new THREE.MeshStandardMaterial({
      color: 0xeeeeee,
      roughness: 0.05,
 metalness: 1.0
    });

    const underglowMaterial = new THREE.MeshBasicMaterial({
      color: 0xd31b27,
      transparent: true,
      opacity: 0.82
    });

    const tireMaterial = new THREE.MeshStandardMaterial({
      color: 0x121215,
      roughness: 0.9,
      metalness: 0.1
    });

    const wireframeEmbersMaterial = new THREE.MeshBasicMaterial({
      color: 0xff4d00,
      wireframe: true,
      transparent: true,
      opacity: 0.35
    });

    // PROCEDURAL SPORTS CAR GROUP ASSEMBLY (MUSTANG FASTBACK SILHOUETTE)
    const carGroup = new THREE.Group();

    // 1. Sleek Undercarriage Body Frame
    const frameGeo = new THREE.BoxGeometry(4.7, 0.3, 2.1);
    const frameMesh = new THREE.Mesh(frameGeo, carbonMaterial);
    frameMesh.position.y = 0.25;
    carGroup.add(frameMesh);

    // 2. Beautiful Main Aerodynamic Mustang Hood & Body Chassis
    const hoodShape = new THREE.BoxGeometry(3.0, 0.58, 2.1);
    const hoodMesh = new THREE.Mesh(hoodShape, carPaintMaterial);
    hoodMesh.position.set(0.65, 0.69, 0);
    carGroup.add(hoodMesh);

    // Nose taper (Sleek Mustang Aggressive Grille Profile)
    const noseGeo = new THREE.BoxGeometry(1.0, 0.5, 2.05);
    const noseMesh = new THREE.Mesh(noseGeo, carPaintMaterial);
    noseMesh.position.set(2.45, 0.64, 0);
    carGroup.add(noseMesh);

    // Front custom Black Muscle Grille detail
    const grilleGeo = new THREE.BoxGeometry(0.1, 0.38, 1.8);
    const grilleMesh = new THREE.Mesh(grilleGeo, carbonMaterial);
    grilleMesh.position.set(2.96, 0.64, 0);
    carGroup.add(grilleMesh);

    // 3. Iconic Triple-Bar Fastback LED Headlights (Left & Right)
    const headlightActiveMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const headlightInactiveMat = new THREE.MeshStandardMaterial({ color: 0x1d1d23, roughness: 0.6 });

    const headlightLeftBar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.05, 0.18), headlightActiveMat);
    headlightLeftBar.position.set(2.93, 0.72, 0.75);
    carGroup.add(headlightLeftBar);

    const headlightRightBar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.05, 0.18), headlightActiveMat);
    headlightRightBar.position.set(2.93, 0.72, -0.75);
    carGroup.add(headlightRightBar);

    // 4. Mustang Fastback Streamlined Cabin Glass Cockpit
    const cabinGeo = new THREE.BoxGeometry(2.0, 0.52, 1.85);
    const cabinMesh = new THREE.Mesh(cabinGeo, glassMaterial);
    cabinMesh.position.set(-0.65, 1.15, 0);
    // Angle cabin backward to construct sleek muscle-car stance
    cabinMesh.rotation.z = -0.12; 
    carGroup.add(cabinMesh);

    // Cabin roof sheet paint core
    const roofGeo = new THREE.BoxGeometry(1.6, 0.06, 1.6);
    const roofMesh = new THREE.Mesh(roofGeo, carPaintMaterial);
    roofMesh.position.set(-0.7, 1.41, 0);
    roofMesh.rotation.z = -0.12;
    carGroup.add(roofMesh);

    // 5. Rear Deck, Spoiled Wing & Triple-Bar Vert Taillights
    const rearDeckGeo = new THREE.BoxGeometry(1.2, 0.44, 2.08);
    const rearDeckMesh = new THREE.Mesh(rearDeckGeo, carPaintMaterial);
    rearDeckMesh.position.set(-2.0, 0.68, 0);
    carGroup.add(rearDeckMesh);

    // Fastback tapered slope panel
    const slopeGeo = new THREE.BoxGeometry(1.2, 0.1, 1.8);
    const slopeMesh = new THREE.Mesh(slopeGeo, carPaintMaterial);
    slopeMesh.position.set(-1.6, 1.05, 0);
    // Slope angled sharply down to meet rear deck
    slopeMesh.rotation.z = 0.38;
    carGroup.add(slopeMesh);

    // ACTIVE SPOILER WING (Pivots up in active track modes)
    const spoilerWingGeo = new THREE.BoxGeometry(0.35, 0.05, 2.12);
    const spoilerMesh = new THREE.Mesh(spoilerWingGeo, carbonMaterial);
    spoilerMesh.position.set(-2.45, 0.94, 0);
    carGroup.add(spoilerMesh);

    // 6. Signature Triple-Bar Vertical LED Mustang Taillights (Gloss Red)
    const taillightActiveMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    const taillightInactiveMat = new THREE.MeshStandardMaterial({ color: 0x220202, roughness: 0.6 });

    const taillights: THREE.Mesh[] = [];
    const taillightBlockGroup = new THREE.Group();
    for (let i = -1; i <= 1; i++) {
      const leftTaillightBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), taillightInactiveMat);
      leftTaillightBar.position.set(-2.61, 0.72, 0.72 + i * 0.1);
      taillightBlockGroup.add(leftTaillightBar);
      taillights.push(leftTaillightBar);

      const rightTaillightBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), taillightInactiveMat);
      rightTaillightBar.position.set(-2.61, 0.72, -0.72 + i * 0.1);
      taillightBlockGroup.add(rightTaillightBar);
      taillights.push(rightTaillightBar);
    }
    carGroup.add(taillightBlockGroup);

    // 7. Chrome Dual Exhaust Pipes (Left & Right rear)
    const exhaustLeftGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.32, 12);
    exhaustLeftGeo.rotateZ(Math.PI / 2);
    const exhaustLeftMesh = new THREE.Mesh(exhaustLeftGeo, chromeMaterial);
    exhaustLeftMesh.position.set(-2.55, 0.18, 0.78);
    carGroup.add(exhaustLeftMesh);

    const exhaustRightMesh = exhaustLeftMesh.clone();
    exhaustRightMesh.position.set(-2.55, 0.18, -0.78);
    carGroup.add(exhaustRightMesh);

    // 8. Wheels & Spin Tires (Front Left, Front Right, Rear Left, Rear Right)
    const wheels: THREE.Group[] = [];
    const frontWheels: THREE.Group[] = [];
    const wheelPositions = [
      { x: 1.62, z: 1.04 },  // front left
      { x: 1.62, z: -1.04 }, // front right
      { x: -1.45, z: 1.04 }, // rear left
      { x: -1.45, z: -1.04 }  // rear right
    ];

    const wheelTireGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.35, 24);
    wheelTireGeo.rotateX(Math.PI / 2);

    const wheelRimGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.36, 12);
    wheelRimGeo.rotateX(Math.PI / 2);

    wheelPositions.forEach((pos, idx) => {
      const wGroup = new THREE.Group();
      wGroup.position.set(pos.x, 0.42, pos.z);

      // Outer tire core
      const tire = new THREE.Mesh(wheelTireGeo, tireMaterial);
      wGroup.add(tire);

      // Chrome rim detailing
      const rim = new THREE.Mesh(wheelRimGeo, chromeMaterial);
      wGroup.add(rim);

      // Dark spoke design
      const rimSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.37), carbonMaterial);
      wGroup.add(rimSpoke);

      const rimSpokeRotated = rimSpoke.clone();
      rimSpokeRotated.rotation.y = Math.PI / 2;
      wGroup.add(rimSpokeRotated);

      carGroup.add(wGroup);
      wheels.push(wGroup);
      if (idx < 2) {
        frontWheels.push(wGroup);
      }
    });

    // 9. Interactive Crimson Underglow Neon Glow
    const underglowPlateGeo = new THREE.PlaneGeometry(3.6, 1.8);
    underglowPlateGeo.rotateX(-Math.PI / 2);
    const underglowMesh = new THREE.Mesh(underglowPlateGeo, underglowMaterial);
    underglowMesh.position.y = 0.035;
    carGroup.add(underglowMesh);

    // Volumetric Headlight Beams (Using transparent cylinders that trace the spotlight path)
    const beamGeo = new THREE.CylinderGeometry(0.01, 1.5, 12, 16, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, 6); // shift start to end point
    
    const beamMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    
    // We will position these at the headlights and point them forward (along X+ axis)
    const leftBeam = new THREE.Mesh(beamGeo, beamMaterial);
    leftBeam.position.set(2.93, 0.72, 0.75);
    leftBeam.rotation.y = Math.PI / 2; // Point along X axis
    carGroup.add(leftBeam);
    
    const rightBeam = leftBeam.clone();
    rightBeam.position.set(2.93, 0.72, -0.75);
    carGroup.add(rightBeam);

    // Backfire Flash Light at the exhausts
    const backfireLight = new THREE.PointLight(0xff5500, 0, 4);
    backfireLight.position.set(-2.6, 0.22, 0);
    scene.add(backfireLight);

    // Add car group into scene
    scene.add(carGroup);

    // HIGH-DENSITY ROAD RUNWAY PERSPECTIVE SYSTEM
    const gridHelper = new THREE.GridHelper(90, 48, 0xd31b27, 0x181822);
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);

    // Active speedline guides on the side runway lanes to simulate rapid acceleration
    const dynamicGuidesGroup = new THREE.Group();
    const guideCount = 15;
    const guides: THREE.Mesh[] = [];
    const guideGeometry = new THREE.BoxGeometry(1.6, 0.01, 0.04);
    const guideMat = new THREE.MeshBasicMaterial({ color: 0xff3300, transparent: true, opacity: 0.24 });

    for (let i = 0; i < guideCount; i++) {
      const meshLeft = new THREE.Mesh(guideGeometry, guideMat);
      meshLeft.position.set(-30 + i * 6, 0.02, 3.8);
      dynamicGuidesGroup.add(meshLeft);
      guides.push(meshLeft);

      const meshRight = meshLeft.clone();
      meshRight.position.z = -3.8;
      dynamicGuidesGroup.add(meshRight);
      guides.push(meshRight);
    }
    scene.add(dynamicGuidesGroup);

    // FIERY ACTIVE EMBER & SPARK PARTICLE EMITTERS (3D Vector particles)
    const particleCount = 100;
    const sparkParticlesGeo = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(particleCount * 3);
    const particleVelocities: THREE.Vector3[] = [];

    for (let i = 0; i < particleCount; i++) {
      // Intialize randomly near car or behind exhaust
      const pX = -2.5 - Math.random() * 6;
      const pY = 0.15 + Math.random() * 1.5;
      const pZ = (Math.random() - 0.5) * 3.5;

      particlePositions[i * 3] = pX;
      particlePositions[i * 3 + 1] = pY;
      particlePositions[i * 3 + 2] = pZ;

      particleVelocities.push(new THREE.Vector3(
        -8.0 - Math.random() * 10,  // Flying backward rapidly due to headwind
        0.5 + Math.random() * 1.8,  // Gliding skyward
        (Math.random() - 0.5) * 1.5  // floating side wobble
      ));
    }

    sparkParticlesGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const sparkParticlesMat = new THREE.PointsMaterial({
      color: 0xff4d00,
      size: 0.08,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending
    });

    const sparkPoints = new THREE.Points(sparkParticlesGeo, sparkParticlesMat);
    scene.add(sparkPoints);

    // User Interactive Camera Parallax drag controls variables
    let isMouseDown = false;
    let clickX = 0;
    let clickY = 0;
    let rotX = 0;
    let rotY = 0;
    let targetSteerAngle = 0;

    const canvasElement = renderer.domElement;
    
    const handleMouseDown = (e: MouseEvent) => {
      isMouseDown = true;
      clickX = e.clientX;
      clickY = e.clientY;
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isMouseDown) {
        // Subtle ambient mouse hover camera tilt parallax
        const mouseX = (e.clientX / width) - 0.5;
        const mouseY = (e.clientY / height) - 0.5;
        if (stateRef.current.view === 'orbit') {
          targetCameraPos.set(
            7.5 + mouseX * 2.8,
            3.2 + mouseY * 1.5,
            8.5 + mouseX * 2.1
          );
        }
        return;
      }
      const dx = e.clientX - clickX;
      const dy = e.clientY - clickY;

      carGroup.rotation.y += dx * 0.00755;
      carGroup.rotation.x = Math.max(-0.25, Math.min(0.25, carGroup.rotation.x + dy * 0.0055));

      // Steer wheels proportional to drag rate delta
      targetSteerAngle = Math.max(-0.45, Math.min(0.45, dx * 0.12));

      clickX = e.clientX;
      clickY = e.clientY;
    };

    const handleMouseUp = () => {
      isMouseDown = false;
    };

    // Touch event binders
    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        isMouseDown = true;
        clickX = e.touches[0].clientX;
        clickY = e.touches[0].clientY;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (isMouseDown && e.touches.length > 0) {
        const dx = e.touches[0].clientX - clickX;
        const dy = e.touches[0].clientY - clickY;
        carGroup.rotation.y += dx * 0.01;
        carGroup.rotation.x = Math.max(-0.25, Math.min(0.25, carGroup.rotation.x + dy * 0.007));
        targetSteerAngle = Math.max(-0.45, Math.min(0.45, dx * 0.15));
        clickX = e.touches[0].clientX;
        clickY = e.touches[0].clientY;
      }
    };

    canvasElement.addEventListener('mousedown', handleMouseDown);
    canvasElement.addEventListener('mousemove', handleMouseMove);
    canvasElement.addEventListener('mouseup', handleMouseUp);
    canvasElement.addEventListener('mouseleave', handleMouseUp);
    canvasElement.addEventListener('touchstart', handleTouchStart);
    canvasElement.addEventListener('touchmove', handleTouchMove);
    canvasElement.addEventListener('touchend', handleMouseUp);

    // Target Camera positioning presets
    const targetCameraPos = new THREE.Vector3(7.5, 3.2, 8.5);
    const activeCameraLookAt = new THREE.Vector3(0, 0.5, 0);

    // Main animation Frame Tick
    let tickId: number;
    let clock = new THREE.Clock();

    const animate = () => {
      tickId = requestAnimationFrame(animate);
      const delta = clock.getDelta();
      const time = clock.getElapsedTime();

      // Get sync state details safely
      const state = stateRef.current;

      // 1. Dynamic Paint & Metallic color shift smoothly
      carPaintMaterial.color.setHex(state.paintColor);
      underglowMaterial.color.setHex(state.paintColor);
      sparkParticlesMat.color.setHex(state.paintColor === PAINT_OPTIONS[1].color ? 0xff4d00 : state.paintColor);

      // Rotate front wheels smoothly based on user steering angle
      if (!isMouseDown) {
        targetSteerAngle = THREE.MathUtils.lerp(targetSteerAngle, 0, 0.12);
      }
      frontWheels.forEach((wheel) => {
        wheel.rotation.y = targetSteerAngle;
      });

      // Swap physical headlight/taillight materials based on active triggers
      const headMat = state.headlightsOn ? headlightActiveMat : headlightInactiveMat;
      (headlightLeftBar as any).material = headMat;
      (headlightRightBar as any).material = headMat;

      const tailMat = state.headlightsOn || state.engineOn ? taillightActiveMat : taillightInactiveMat;
      taillights.forEach((t) => {
        (t as any).material = tailMat;
      });

      // Modulate Volumetric Headlight Beams
      const beamsVisible = state.headlightsOn;
      leftBeam.visible = beamsVisible;
      rightBeam.visible = beamsVisible;
      if (beamsVisible) {
        beamMaterial.opacity = 0.08 + Math.sin(time * 35) * 0.03;
      }

      // 2. Headlight settings
      spotHeadlightLeft.visible = state.headlightsOn;
      spotHeadlightRight.visible = state.headlightsOn;
      if (state.headlightsOn) {
        spotHeadlightLeft.intensity = 15 + Math.sin(time * 30) * 1.5; // vibrant beam rumble
        spotHeadlightRight.intensity = 15 + Math.sin(time * 30) * 1.5;
      }

      // 3. Engine vibration and tire rotation animation
      if (state.engineOn) {
        const rumbleFrequency = 200 + (state.rpm / 8000) * 500;
        const vibrMagnitude = 0.0028 + (state.rpm / 8000) * 0.0125;
        // Engine body physical tremble
        carGroup.position.set(
          Math.sin(time * rumbleFrequency) * vibrMagnitude,
          Math.sin(time * (rumbleFrequency + 15)) * vibrMagnitude,
          Math.cos(time * rumbleFrequency) * vibrMagnitude
        );

        // Backfire combustion flash logic at high redline RPM
        if (state.rpm > 6200 && Math.random() > 0.68 && state.exhaustLevel >= 2) {
          backfireLight.intensity = 12 + Math.random() * 24;
          underglowMaterial.opacity = 0.98;
          sparkParticlesMat.size = 0.18;
        } else {
          backfireLight.intensity = THREE.MathUtils.lerp(backfireLight.intensity, 0, 0.15);
          sparkParticlesMat.size = THREE.MathUtils.lerp(sparkParticlesMat.size, 0.08, 0.1);
        }

        // Grid road helper velocity based on dynamic RPM
        const speedFactor = 0.15 + (state.rpm / 8000) * 1.45;
        gridHelper.position.x = (gridHelper.position.x - speedFactor * 40 * delta) % 1.875;

        // Move guides to simulate zooming road lines
        guides.forEach((g) => {
          g.position.x -= speedFactor * 55 * delta;
          if (g.position.x < -30) {
            g.position.x = 45;
          }
        });

        // Rotate wheels dynamically
        wheels.forEach((wheel) => {
          wheel.rotation.z -= speedFactor * 14 * delta;
        });

        // Dynamic tail exhausts backfire vibr
        exhaustLeftMesh.scale.set(1.0 + Math.sin(time * 80) * 0.1, 1.0, 1.0);
        exhaustRightMesh.scale.set(1.0 + Math.sin(time * 82) * 0.1, 1.0, 1.0);

        // Spark points particle simulation mapping
        const positions = sparkPoints.geometry.attributes.position.array as Float32Array;
        for (let i = 0; i < particleCount; i++) {
          const idx = i * 3;
          
          // Adjust velocity bounds according to throttle level
          const v = particleVelocities[i];
          positions[idx] += v.x * delta * (1.0 + (state.rpm / 8000));
          positions[idx + 1] += v.y * delta;
          positions[idx + 2] += v.z * delta;

          // Recycle particle once it drifts far away or rises high
          if (positions[idx] < -12.0 || positions[idx + 1] > 3.0) {
            // Emitting straight from exhaust positions
            const chosenSide = Math.random() > 0.5 ? 0.78 : -0.78;
            positions[idx] = -2.55;
            positions[idx + 1] = 0.18 + (Math.random() - 0.5) * 0.1;
            positions[idx + 2] = chosenSide + (Math.random() - 0.5) * 0.1;

            v.set(
              -8.0 - Math.random() * (12 + state.exhaustLevel * 10),
              0.5 + Math.random() * 2.2,
              (Math.random() - 0.5) * 1.28
            );
          }
        }
        sparkPoints.geometry.attributes.position.needsUpdate = true;
        sparkPoints.visible = true;
      } else {
        // Engine off state - decay positions to zero drift
        carGroup.position.set(0, 0, 0);
        sparkPoints.visible = false;
        backfireLight.intensity = 0;
      }

      // 4. Dynamic Interactive Underglow lighting glowing pulsing breathing animation
      if (state.underglowOn) {
        underglowMesh.visible = true;
        // Blend backfire flash with underglow pulse
        underglowMaterial.opacity = Math.max(underglowMaterial.opacity, 0.5 + Math.sin(time * 4.5) * 0.22);
      } else {
        underglowMesh.visible = false;
      }

      // 5. Spoiled wing raised actively on track mode
      const targetSpoilerY = state.exhaustLevel === 3 ? 1.06 : 0.94;
      const targetSpoilerRotZ = state.exhaustLevel === 3 ? 0.22 : 0;
      spoilerMesh.position.y += (targetSpoilerY - spoilerMesh.position.y) * 0.12;
      spoilerMesh.rotation.z += (targetSpoilerRotZ - spoilerMesh.rotation.z) * 0.12;

      // 6. Camera Orbit cinematic sweeps
      if (!isMouseDown) {
        if (state.view === 'side') {
          targetCameraPos.set(0.2, 1.15, 6.5);
          activeCameraLookAt.set(-0.25, 0.65, 0);
        } else if (state.view === 'rear') {
          targetCameraPos.set(-7.5, 1.8, 4.2);
          activeCameraLookAt.set(-0.5, 0.55, 0);
        } else if (state.view === 'cockpit') {
          // Inside look pointing forward over styled dash
          targetCameraPos.set(-0.62, 1.18, 0.45);
          activeCameraLookAt.set(5.5, 0.85, 0);
        } else {
          // Ambient slow float sweep in Orbit view
          targetCameraPos.x = 7.5 + Math.sin(time * 0.3) * 1.5;
          targetCameraPos.z = 8.5 + Math.cos(time * 0.3) * 1.5;
          activeCameraLookAt.set(0, 0.55, 0);
        }
      }

      camera.position.lerp(targetCameraPos, 0.05);
      camera.lookAt(activeCameraLookAt);

      renderer.render(scene, camera);
    };

    animate();

    // Responsive container bounds adapter
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    // Garbage collector destructor
    return () => {
      cancelAnimationFrame(tickId);
      window.removeEventListener('resize', handleResize);
      canvasElement.removeEventListener('mousedown', handleMouseDown);
      canvasElement.removeEventListener('mousemove', handleMouseMove);
      canvasElement.removeEventListener('mouseup', handleMouseUp);
      canvasElement.removeEventListener('mouseleave', handleMouseUp);
      canvasElement.removeEventListener('touchstart', handleTouchStart);
      canvasElement.removeEventListener('touchmove', handleTouchMove);
      canvasElement.removeEventListener('touchend', handleMouseUp);
      
      if (container && renderer.domElement) {
        container.removeChild(renderer.domElement);
      }

      
      // dispose ThreeJS geometries and materials to avoid memory leaks
      frameGeo.dispose();
      hoodShape.dispose();
      noseGeo.dispose();
      grilleGeo.dispose();
      cabinGeo.dispose();
      roofGeo.dispose();
      rearDeckGeo.dispose();
      slopeGeo.dispose();
      spoilerWingGeo.dispose();
      exhaustLeftGeo.dispose();
      wheelTireGeo.dispose();
      wheelRimGeo.dispose();
      underglowPlateGeo.dispose();

      carPaintMaterial.dispose();
      glassMaterial.dispose();
      carbonMaterial.dispose();
      chromeMaterial.dispose();
      underglowMaterial.dispose();
      tireMaterial.dispose();
      wireframeEmbersMaterial.dispose();
      sparkParticlesGeo.dispose();
      sparkParticlesMat.dispose();
    };
  }, []);

  return (
    <div className="relative min-h-screen bg-[#060608] text-neutral-100 flex flex-col selection:bg-red-600 selection:text-white overflow-hidden" id="luxury-mustang-container">
      {/* GLAMOUR EMBERS SPARKS RUNNING ACROSS CANVASES (Floating design layout) */}
      <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden mix-blend-screen opacity-75">
        <svg className="absolute w-full h-full" id="ember-sparks-svg">
          <defs>
            <radialGradient id="spark-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ff4d00" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#ff1a00" stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* Animated SVG Spark paths flowing across top, sides, simulating heavy wind */}
          {STATIC_SPARKS.map((spark, i) => (
            <motion.circle
              key={i}
              r={spark.r}
              fill="url(#spark-glow)"
              initial={{ 
                cx: spark.cx, 
                cy: spark.cy, 
                opacity: 0.1 
              }}
              animate={{
                cx: ['110%', '-10%', '-5%'],
                cy: [spark.cy1, spark.cy2, spark.cy3],
                opacity: [0, 0.95, 0.45, 0]
              }}
              transition={{
                duration: spark.duration,
                repeat: Infinity,
                delay: i * 0.45,
                ease: 'easeInOut'
              }}
            />
          ))}

        </svg>
      </div>

      {/* FIXED PREMIUM NAVIGATION HEADER */}
      <header className="absolute top-0 inset-x-0 h-24 z-50 flex items-center justify-between px-6 md:px-14 border-b border-white/[0.04] bg-gradient-to-b from-[#060608] to-transparent" id="header-nav">
        <div className="flex items-center space-x-12">
          <div className="flex flex-col">
            <div className="font-mono text-xs tracking-[0.4em] text-red-500 font-bold uppercase">
              Ford Mustang
            </div>
            <div className="text-xl md:text-2xl font-bold tracking-tight uppercase mt-0.5">
              REDLINE<span className="text-red-600 font-mono text-base font-medium align-super ml-1">X</span>
            </div>
          </div>

          <nav className="hidden lg:flex items-center space-x-8 text-xs tracking-widest font-mono text-neutral-400">
            <a href="#luxury-mustang-container" className="hover:text-white transition-colors py-2 border-b border-red-500 text-white">01 // VISUAL STUDIO</a>
            <a href="#performance-telemetry" className="hover:text-white transition-colors py-2 border-b border-transparent hover:border-white/20">02 // SPEC STATS</a>
            <a href="#v8-cockpit-sound" className="hover:text-white transition-colors py-2 border-b border-transparent hover:border-white/20">03 // V8 EXHAUST SYNTH</a>
          </nav>
        </div>

        <div className="flex items-center space-x-4">
          {/* Interactive Synthetic Engine Volume toggle */}
          <button 
            onClick={() => setIsAudioMuted(!isAudioMuted)} 
            className="p-3 rounded-full bg-white/[0.03] hover:bg-white/[0.08] transition-all border border-white/[0.06] flex items-center justify-center text-neutral-300 hover:text-white"
            title={isAudioMuted ? 'Unmute V8 Engine Sound' : 'Mute Engine'}
            id="btn-toggle-engine-audio"
          >
            {isAudioMuted ? (
              <VolumeX className="w-4 h-4 text-neutral-500 animate-pulse" />
            ) : (
              <Volume2 className="w-4 h-4 text-red-500 animate-bounce" />
            )}
          </button>

          <a 
            href="#performance-telemetry"
            className="hidden sm:flex items-center space-x-2 text-xs font-mono tracking-widest border border-red-600/50 bg-red-950/20 hover:bg-red-600 hover:text-white transition-all duration-300 px-5 py-2.5 rounded-sm"
          >
            <span>ENGINEER SPECS</span>
            <CornerDownRight className="w-3 h-3" />
          </a>
        </div>
      </header>

      {/* HERO HEROIC SPLIT-STAGE SECTION */}
      <main className="relative w-full h-screen min-h-[820px] flex flex-col justify-between" id="hero-main-layout">
        
        {/* BACKGROUND 3D CANVAS WRAPPER */}
        <div className="absolute inset-0 w-full h-full z-20" ref={mountRef} id="canvas-webgl-mustang-container" />

        {/* TOP LEVEL DESIGN AWARDS SIDEBARS & WATERMARKS */}
        <div className="absolute top-28 left-6 md:left-14 z-35 flex flex-col pointer-events-none text-neutral-500 font-mono text-[9px] uppercase tracking-[0.3em] space-y-2">
          <div className="text-red-500 font-semibold flex items-center gap-1.5 animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-red-600"></span>
            SUBMISSION ID // FX9028
          </div>
          <div>CATERGORY: EXPERIMENTAL AWARD-WINNING HERO</div>
          <div>RENDER ENGINE: WebGL 3D VERTEX SHADER</div>
        </div>

        <div className="absolute top-28 right-6 md:right-14 z-35 flex flex-col items-end pointer-events-none text-neutral-500 font-mono text-[9px] uppercase tracking-[0.3em] space-y-2 text-right">
          <div>LOC // DEARBORN DESIGN LABS</div>
          <div>COORDINATES: 42.3220° N, 83.1763° W</div>
          <div>DRAG TO ROTATE 3D CAR</div>
        </div>

        {/* CENTRAL HERO TYPOGRAPHY HUD (Pushed dynamically to visual background layers) */}
        <div className="absolute top-[28%] inset-x-0 mx-auto text-center pointer-events-none z-10 flex flex-col items-center justify-center">
          <motion.div 
            initial={{ opacity: 0, y: 35 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center"
          >
            <h1 className="text-6xl sm:text-8xl md:text-9xl font-extrabold tracking-[-0.04em] text-white opacity-80 uppercase leading-none select-all select-none">
              REDLINE
            </h1>
            <p className="font-mono text-xs sm:text-sm tracking-[0.5em] text-red-500 mt-3 font-semibold">
              THE EXQUISITE SHAPE OF PURE VELOCITY
            </p>
          </motion.div>
        </div>

        {/* MAIN HUD INTERACTION INTERFACING SYSTEM */}
        <div className="mt-auto w-full z-30 px-6 md:px-14 pb-14 pt-6 bg-gradient-to-t from-[#060608] via-[#060608]/90 to-transparent grid grid-cols-1 lg:grid-cols-3 gap-8 items-end">
          
          {/* COLUMN 1: INTERACTION WIDGET: START ENGINE COCKPIT CONTROL */}
          <div className="w-full flex flex-col space-y-4">
            
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <div className="flex items-center space-x-2">
                <Gauge className="w-4 h-4 text-red-500" />
                <span className="font-mono text-xs tracking-widest uppercase">01 // COCKPIT PANEL</span>
              </div>
              {engineOn && (
                <span className="text-[10px] font-mono text-emerald-500 tracking-widest bg-emerald-950/40 px-2 py-0.5 border border-emerald-500/20 rounded-full animate-pulse">
                  V8 ACTIVE
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-4 items-center">
              {/* Push to start interactive engine block button */}
              <button 
                onClick={toggleEngine}
                className={`relative w-full sm:w-44 h-24 rounded-lg flex flex-col items-center justify-center border transition-all duration-300 ${
                  engineOn 
                    ? 'border-red-600 bg-red-950/20 text-white shadow-[0_0_25px_rgba(211,27,39,0.25)]' 
                    : 'border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.06] text-neutral-400 hover:text-white'
                }`}
                id="btn-engine-ignite"
              >
                <div className={`w-3.5 h-3.5 rounded-full mb-2 ${engineOn ? 'bg-red-500 animate-ping' : 'bg-neutral-600'}`} />
                <span className="font-mono text-[9px] tracking-[0.25em] text-neutral-500 uppercase">PROPULSION</span>
                <span className="font-bold text-xs tracking-widest uppercase mt-0.5">
                  {engineOn ? 'STOP ENGINE' : 'START ENGINE'}
                </span>
                
                {/* Micro details */}
                <span className="absolute bottom-1 right-2 text-[8px] font-mono text-neutral-600">IGNITION v2</span>
              </button>

              {/* Throttle Rev Pedal controller */}
              <div className="flex-1 w-full bg-white/[0.02] border border-white/[0.06] p-4 rounded-lg flex flex-col justify-between h-24">
                <div className="flex justify-between items-center">
                  <span className="font-mono text-[9px] tracking-widest text-neutral-400 uppercase">ACTIVE ACCELERATION</span>
                  <span className="font-mono text-[10px] text-red-500 font-bold">{engineOn ? `${(rpm).toFixed(0)} RPM` : 'INACTIVE'}</span>
                </div>

                <div className="relative mt-2 flex items-center">
                  <button
                    disabled={!engineOn}
                    onMouseDown={() => { setIsRevving(true); }}
                    onMouseUp={() => { setIsRevving(false); }}
                    onMouseLeave={() => { setIsRevving(false); }}
                    onTouchStart={(e) => { e.preventDefault(); setIsRevving(true); }}
                    onTouchEnd={(e) => { e.preventDefault(); setIsRevving(false); }}
                    className={`w-full py-3.5 rounded font-mono text-xs tracking-widest transition-all ${
                      engineOn 
                        ? 'bg-red-600 hover:bg-red-700 text-white shadow-lg active:scale-[0.98]' 
                        : 'bg-neutral-800 text-neutral-600 cursor-not-allowed'
                    }`}
                    id="btn-rev-throttle"
                  >
                    {engineOn ? 'PRESS & HOLD TO REV' : 'START TO THROTTLE'}
                  </button>
                </div>
              </div>
            </div>

            {/* Muted indicator message */}
            {engineOn && isAudioMuted && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-[10px] font-mono text-red-400 flex items-center justify-center gap-1 bg-red-950/20 py-1.5 border border-red-500/20 rounded"
              >
                <Info className="w-3.5 h-3.5 text-red-500 animate-bounce animate-none" />
                <span>SOUND IS MUTED! CLICK MASTER SOUNDBOARD TO HEAR RUMBLE</span>
              </motion.div>
            )}

          </div>

          {/* COLUMN 2: INTEGRATED V8 ACTIVE TELEMETRY PANEL */}
          <div className="w-full flex flex-col space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <div className="flex items-center space-x-2">
                <Activity className="w-4 h-4 text-red-500 animate-pulse" />
                <span className="font-mono text-xs tracking-widest uppercase">02 // ACTIVE METRICS</span>
              </div>
              <span className="text-[10px] font-mono text-neutral-500 uppercase">TELEMETRY STATS</span>
            </div>

            <div className="bg-white/[0.02] border border-white/[0.06] p-4 rounded-lg flex flex-col justify-between h-24">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-[9px] font-mono text-neutral-400 tracking-wider">RPM REGISTER</div>
                  <div className="text-xl font-mono font-bold tracking-tight flex items-baseline mt-1 text-white">
                    {engineOn ? rpm.toFixed(0) : '0000'}
                    <span className="text-[9px] text-neutral-500 ml-1 font-normal">rpm</span>
                  </div>
                  <div className="w-full h-1 bg-white/[0.04] rounded-full overflow-hidden mt-1.5">
                    <motion.div 
                      className="h-full bg-red-500"
                      animate={{ width: `${(rpm / 8200) * 100}%` }}
                      transition={{ type: 'spring', stiffness: 100 }}
                    />
                  </div>
                </div>

                <div>
                  <div className="text-[9px] font-mono text-neutral-400 tracking-wider">THROTTLE RATIO</div>
                  <div className="text-xl font-mono font-bold tracking-tight text-neutral-200 mt-1">
                    {engineOn ? (isAudioMuted ? 'MUTED' : `${((rpm / 8000) * 88 + 12).toFixed(0)}%`) : '0%'}
                  </div>
                  <div className="text-[8px] font-mono text-neutral-500 mt-2 uppercase">
                    {exhaustMode} MODE READY
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* COLUMN 3: INTERACTION WIDGET: LUXURY PAINT & CAMERAS */}
          <div className="w-full flex flex-col space-y-4">
            
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <div className="flex items-center space-x-2">
                <Sliders className="w-4 h-4 text-red-500" />
                <span className="font-mono text-xs tracking-widest uppercase">03 // CHASSIS CONFIGURATION</span>
              </div>
              <span className="text-[10px] font-mono text-neutral-500">LIQUID CUSTOM v4.0</span>
            </div>

            {/* Selection bar */}
            <div className="grid grid-cols-2 gap-4">
              {/* Paint Switcher */}
              <div className="bg-white/[0.02] border border-white/[0.06] p-3 rounded-lg">
                <span className="font-mono text-[9px] tracking-widest text-neutral-400 block mb-2 uppercase">CHASSIS LACQUER</span>
                <div className="flex items-center space-x-2.5">
                  {PAINT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => setPaint(opt)}
                      className={`w-6 h-6 rounded-full border-2 transition-all duration-300 relative ${
                        paint.id === opt.id 
                          ? 'border-white ring-2 ring-red-600/30 scale-110' 
                          : 'border-transparent hover:scale-105'
                      }`}
                      style={{ backgroundColor: opt.hex }}
                      title={opt.name}
                      id={`btn-paint-${opt.id}`}
                    >
                      {paint.id === opt.id && (
                        <span className="absolute inset-0.5 rounded-full border border-black/30 bg-white/20" />
                      )}
                    </button>
                  ))}
                </div>
                <div className="text-[10px] font-mono font-medium text-neutral-300 mt-2 truncate">
                  {paint.name}
                </div>
              </div>

              {/* Cinematic Camera Angels Presets */}
              <div className="bg-white/[0.02] border border-white/[0.06] p-3 rounded-lg flex flex-col justify-between">
                <span className="font-mono text-[9px] tracking-widest text-neutral-400 block mb-1 uppercase">CAMERA VIEWS</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['orbit', 'side', 'rear', 'cockpit'] as const).map((view) => (
                    <button
                      key={view}
                      onClick={() => setCameraView(view)}
                      className={`py-1 rounded text-[10px] font-mono tracking-wider transition-all uppercase ${
                        cameraView === view 
                          ? 'bg-red-600 text-white font-bold' 
                          : 'bg-white/[0.03] text-neutral-400 hover:text-white hover:bg-white/[0.06]'
                      }`}
                      id={`btn-cam-${view}`}
                    >
                      {view}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Performance profiles toggler (Track / Sport / Stealth) */}
            <div className="bg-white/[0.02] border border-white/[0.06] p-3 rounded-lg flex items-center justify-between">
              <span className="font-mono text-[9px] tracking-widest text-neutral-400 uppercase">ACTIVE CONFIG</span>
              <div className="flex items-center space-x-2">
                {(['stealth', 'sport', 'track'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => {
                      setExhaustMode(mode);
                      // Custom aesthetic cues based on exhaust selection
                      if (mode === 'track') {
                        setUnderglow(true);
                      }
                    }}
                    className={`px-3 py-1 rounded text-[10px] font-mono tracking-wider transition-all uppercase ${
                      exhaustMode === mode 
                        ? 'bg-neutral-100 text-neutral-950 font-bold' 
                        : 'bg-white/[0.03] text-neutral-500 hover:text-white'
                    }`}
                    id={`btn-exhaust-mode-${mode}`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

          </div>

        </div>

      </main>

      {/* SECTION 2: THE DETAILED PERFORMANCE Specs / TECHNICAL DATA TELEMETRY GRID */}
      <section className="bg-[#09090c] border-t border-white/[0.05] relative z-30 py-24 px-6 md:px-14" id="performance-telemetry">
        <div className="max-w-7xl mx-auto">
          
          {/* Grid telemetry decorative border and line indicators */}
          <div className="flex flex-col md:flex-row md:items-end justify-between border-b border-white/[0.06] pb-8 mb-16">
            <div className="max-w-xl">
              <div className="flex items-center space-x-2 text-red-500 font-mono text-xs tracking-widest uppercase mb-2">
                <Flame className="w-4 h-4" />
                <span>02 // HIGH CONFIG TELEMETRY DATA</span>
              </div>
              <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight uppercase">
                COGNITIVE DYNAMICS
              </h2>
              <p className="text-sm text-neutral-400 mt-2 font-mono leading-relaxed">
                The absolute limit of precision engineering. Powered by an upgraded high-capacity 5.0L Supercharged V8 platform pushing boundaries without compromise.
              </p>
            </div>

            <div className="text-right mt-6 md:mt-0 font-mono text-neutral-500 text-[10px] space-y-1">
              <div>ENGINE CODES // GEN 5 DUAL COUGHT COIL</div>
              <div>COMPRESSION FACTOR: 12.0:1 RATING</div>
              <div>EMISSIONS SHIELD // UNRULY TRACK MODE</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            
            {/* Spec Card 1 */}
            <motion.div 
              whileHover={{ y: -5 }}
              className="bg-white/[0.02] border border-white/[0.06] hover:border-red-600/30 p-6 rounded-lg transition-all relative group overflow-hidden flex flex-col justify-between h-56"
              id="spec-card-1"
            >
              <div>
                <span className="font-mono text-[10px] text-red-500 tracking-widest block mb-4">SPECIFICATION 01</span>
                <h3 className="text-neutral-400 text-xs font-mono uppercase tracking-wider">Engine Assembly</h3>
                <p className="text-3xl font-extrabold tracking-tight text-white mt-1">5.8L TRIPLE</p>
                <p className="text-sm font-mono text-neutral-400 uppercase mt-0.5">Ti-VCT COYOTE V8</p>
              </div>
              <div className="border-t border-white/[0.06] pt-3 flex justify-between items-center text-[10px] font-mono text-neutral-500">
                <span>COMBUSTION BLOCK</span>
                <span className="text-red-500 font-bold group-hover:translate-x-1 transition-transform">950 HP DETS</span>
              </div>
              <span className="absolute bottom-0 right-0 w-24 h-24 bg-gradient-to-br from-red-600/0 to-red-600/[0.03] pointer-events-none" />
            </motion.div>

            {/* Spec Card 2 */}
            <motion.div 
              whileHover={{ y: -5 }}
              className="bg-white/[0.02] border border-white/[0.06] hover:border-red-600/30 p-6 rounded-lg transition-all relative group overflow-hidden flex flex-col justify-between h-56"
              id="spec-card-2"
            >
              <div>
                <span className="font-mono text-[10px] text-red-500 tracking-widest block mb-4">SPECIFICATION 02</span>
                <h3 className="text-neutral-400 text-xs font-mono uppercase tracking-wider">Velocity Burst</h3>
                <p className="text-3xl font-extrabold tracking-tight text-white mt-1">2.96 SEC</p>
                <p className="text-sm font-mono text-neutral-400 uppercase mt-0.5">0 - 60 MPH SPEED</p>
              </div>
              <div className="border-t border-white/[0.06] pt-3 flex justify-between items-center text-[10px] font-mono text-neutral-500">
                <span>LAUNCH ACTIVATION</span>
                <span className="text-red-500 font-bold group-hover:translate-x-1 transition-transform">DUAL TIRES READY</span>
              </div>
              <span className="absolute bottom-0 right-0 w-24 h-24 bg-gradient-to-br from-red-600/0 to-red-600/[0.03] pointer-events-none" />
            </motion.div>

            {/* Spec Card 3 */}
            <motion.div 
              whileHover={{ y: -5 }}
              className="bg-white/[0.02] border border-white/[0.06] hover:border-red-600/30 p-6 rounded-lg transition-all relative group overflow-hidden flex flex-col justify-between h-56"
              id="spec-card-3"
            >
              <div>
                <span className="font-mono text-[10px] text-red-500 tracking-widest block mb-4">SPECIFICATION 03</span>
                <h3 className="text-neutral-400 text-xs font-mono uppercase tracking-wider">Maximum Pace</h3>
                <p className="text-3xl font-extrabold tracking-tight text-white mt-1">218 MPH</p>
                <p className="text-sm font-mono text-neutral-400 uppercase mt-0.5">TOP RATED SPEED</p>
              </div>
              <div className="border-t border-white/[0.06] pt-3 flex justify-between items-center text-[10px] font-mono text-neutral-500">
                <span>AERODYNAMIC DRAG</span>
                <span className="text-red-500 font-bold group-hover:translate-x-1 transition-transform">DRAG COEFF: 0.31</span>
              </div>
              <span className="absolute bottom-0 right-0 w-24 h-24 bg-gradient-to-br from-red-600/0 to-red-600/[0.03] pointer-events-none" />
            </motion.div>

            {/* Spec Card 4 */}
            <motion.div 
              whileHover={{ y: -5 }}
              className="bg-white/[0.02] border border-white/[0.06] hover:border-red-600/30 p-6 rounded-lg transition-all relative group overflow-hidden flex flex-col justify-between h-56"
              id="spec-card-4"
            >
              <div>
                <span className="font-mono text-[10px] text-red-500 tracking-widest block mb-4">SPECIFICATION 04</span>
                <h3 className="text-neutral-400 text-xs font-mono uppercase tracking-wider">Exhaust Acoustic</h3>
                <p className="text-3xl font-extrabold tracking-tight text-white mt-1">118 DB</p>
                <p className="text-sm font-mono text-neutral-400 uppercase mt-0.5">TRACK RUMBLE FORCE</p>
              </div>
              <div className="border-t border-white/[0.06] pt-3 flex justify-between items-center text-[10px] font-mono text-neutral-500">
                <span>VALVE SYSTEM</span>
                <span className="text-red-500 font-bold group-hover:translate-x-1 transition-transform">4 INCH QUAD PIPES</span>
              </div>
              <span className="absolute bottom-0 right-0 w-24 h-24 bg-gradient-to-br from-red-600/0 to-red-600/[0.03] pointer-events-none" />
            </motion.div>

          </div>

          {/* D3-INSPIRED DYNAMIC PERFORMANCE SPECIFICATIONS GRAPHICS GRID */}
          <div className="mt-14 p-6 md:p-10 border border-white/[0.06] bg-gradient-to-br from-white/[0.01] to-transparent rounded-lg flex flex-col lg:flex-row items-center justify-between gap-12" id="specifications-chart">
            
            <div className="w-full lg:max-w-md space-y-4">
              <span className="px-3 py-1 bg-white/[0.03] border border-white/[0.08] text-[9.5px] font-mono tracking-widest text-red-500 rounded uppercase">
                ENGINE CURVE ANALYSIS
              </span>
              <h3 className="text-2xl font-bold uppercase tracking-tight text-white mt-2">
                TORQUE vs POWER VELOCITY BANDS
              </h3>
              <p className="text-sm text-neutral-400 font-mono leading-relaxed">
                The supercharger utilizes complex atmospheric pressure induction to smooth the torque peak from 2,300 RPM all the way up to our structural V8 redline of 8,200 RPM.
              </p>

              {/* Toggle underglow and headlights visually */}
              <div className="flex flex-wrap gap-3 pt-4">
                <button
                  onClick={() => setUnderglow(!underglow)}
                  className={`px-4 py-2 border rounded font-mono text-xs tracking-wider transition-all uppercase ${
                    underglow 
                      ? 'border-red-600/50 bg-red-950/25 text-red-400' 
                      : 'border-white/[0.08] text-neutral-500 hover:text-white'
                  }`}
                  id="btn-toggle-underglow"
                >
                  {underglow ? 'UNDERGLOW: ON' : 'UNDERGLOW: OFF'}
                </button>

                <button
                  onClick={() => setHeadlights(!headlights)}
                  className={`px-4 py-2 border rounded font-mono text-xs tracking-wider transition-all uppercase ${
                    headlights 
                      ? 'border-red-600/50 bg-red-950/25 text-red-400' 
                      : 'border-white/[0.08] text-neutral-500 hover:text-white'
                  }`}
                  id="btn-toggle-headlights"
                >
                  {headlights ? 'HEADLIGHT SIGNATURE: ON' : 'HEADLIGHTS: OFF'}
                </button>
              </div>
            </div>

            {/* Power band line graph simulation */}
            <div className="flex-1 w-full bg-[#060608] border border-white/[0.06] p-6 rounded-lg relative overflow-hidden" id="power-graph-container">
              <div className="flex justify-between items-center mb-6">
                <div className="flex items-center space-x-4">
                  <div className="flex items-center space-x-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                    <span className="font-mono text-[10px] text-neutral-400 uppercase">HP (Horsepower)</span>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                    <span className="font-mono text-[10px] text-neutral-400 uppercase">Torque (lb-ft)</span>
                  </div>
                </div>
                <span className="font-mono text-[10px] text-neutral-500">V8 COYOTE PLATFORM GENERATION V</span>
              </div>

              {/* Graphic curve plot lines */}
              <div className="h-44 flex items-end space-x-1 relative border-l border-b border-white/[0.08]">
                
                {/* Simulated bar chart layers representing fluid power curves */}
                {[...Array(24)].map((_, i) => {
                  const xRatio = i / 23;
                  // standard coyote curve: crests early, carries far
                  const hpHeight = Math.min(94, 15 + xRatio * 88 - Math.pow(xRatio - 0.9, 2) * 45); 
                  const torqueHeight = Math.min(88, 30 + Math.sin(xRatio * Math.PI) * 62 - (xRatio * 15));

                  return (
                    <div key={i} className="flex-1 flex flex-col justify-end h-full relative group">
                      {/* Interactive Hover tooltip */}
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 bg-[#09090c] border border-white/[0.1] text-[9px] font-mono leading-none py-1.5 px-2 rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-40 whitespace-nowrap mb-2">
                        <span>{Math.round(2000 + xRatio * 6200)} RPM</span><br />
                        <span className="text-red-500">HP: {Math.round(hpHeight * 10)}</span><br />
                        <span className="text-blue-500">TQ: {Math.round(torqueHeight * 8)}</span>
                      </div>

                      <div className="w-full flex space-x-[1px] h-full items-end">
                        <div 
                          style={{ height: `${hpHeight}%` }} 
                          className="flex-1 bg-gradient-to-t from-red-600/40 to-red-600 rounded-t-sm group-hover:from-red-500" 
                        />
                        <div 
                          style={{ height: `${torqueHeight}%` }} 
                          className="flex-1 bg-gradient-to-t from-blue-600/40 to-blue-500 rounded-t-sm group-hover:from-blue-400" 
                        />
                      </div>
                    </div>
                  );
                })}

                {/* Vertical active redline marker marker */}
                <div className="absolute right-[20%] inset-y-0 w-[1px] bg-red-600/50 flex flex-col items-center justify-start">
                  <span className="text-[8px] font-mono text-white bg-red-600 px-1 py-0.5 rounded -translate-y-2 uppercase tracking-widest leading-none">
                    REDLINE // 7,500
                  </span>
                </div>

              </div>

              {/* Graph metadata */}
              <div className="flex justify-between text-neutral-500 font-mono text-[9px] uppercase mt-2">
                <span>1,500 rpm</span>
                <span>3,500 rpm</span>
                <span>5,500 rpm</span>
                <span>7,500 rpm</span>
                <span>8,200 rpm (limit)</span>
              </div>

            </div>

          </div>

        </div>
      </section>

      {/* SECTION 3: THE V8 EXHAUST SYNTHESIZER SOUNDBOARD */}
      <section className="bg-[#060608] border-t border-white/[0.05] relative z-30 py-24 px-6 md:px-14 flex flex-col items-center" id="v8-cockpit-sound">
        <div className="max-w-4xl w-full text-center space-y-8">
          
          <div className="flex space-x-2 items-center justify-center text-red-500 font-mono text-xs tracking-widest uppercase">
            <ShieldCheck className="w-4 h-4" />
            <span>03 // REAL-TIME COGNITIVE V8 AUDIO SOUNDBOARD</span>
          </div>

          <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight uppercase">
            THE ANATOMY OF EXHAUST ACOUSTICS
          </h2>

          <p className="text-sm md:text-base text-neutral-400 font-mono max-w-2xl mx-auto leading-relaxed">
            Our synthesizer uses web synthesis oscillators modeling active chamber exhaust resonators on a physical Mustang Coyote Block. Start the engine in visual studio or toggle active acoustics below to engage absolute acoustic immersion.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8">
            {/* Acoustics preset 1 */}
            <div className="bg-white/[0.02] border border-white/[0.06] p-6 rounded-lg text-left space-y-4">
              <span className="text-[10px] font-mono text-neutral-500 block uppercase">ACOUSTICAL MODE A</span>
              <h4 className="text-lg font-bold uppercase tracking-tight text-white">STEALTH MUFFLE</h4>
              <p className="text-xs text-neutral-400 font-mono">
                Attenuates high-gain crackles, leaving a smooth mechanical hum perfect for late night departures. Cutoff capped under 120Hz.
              </p>
              <button
                onClick={() => setExhaustMode('stealth')}
                className={`w-full py-2 font-mono text-xs tracking-wider transition-all rounded uppercase border ${
                  exhaustMode === 'stealth' 
                    ? 'bg-neutral-100 text-neutral-950 font-bold border-white' 
                    : 'bg-transparent text-neutral-400 hover:text-white border-white/[0.08]'
                }`}
                id="btn-pres-stealth"
              >
                {exhaustMode === 'stealth' ? 'Mode Active' : 'Switch Mode'}
              </button>
            </div>

            {/* Acoustics preset 2 */}
            <div className="bg-white/[0.02] border border-white/[0.06] p-6 rounded-lg text-left space-y-4">
              <span className="text-[10px] font-mono text-neutral-500 block uppercase">ACOUSTICAL MODE B</span>
              <h4 className="text-lg font-bold uppercase tracking-tight text-white">REACTIVE SPORT</h4>
              <p className="text-xs text-neutral-400 font-mono">
                Intensifies midrange intake feedback and unlocks standard Coyote burbles on heavy down-revs. Expands active bypass limits.
              </p>
              <button
                onClick={() => setExhaustMode('sport')}
                className={`w-full py-2 font-mono text-xs tracking-wider transition-all rounded uppercase border ${
                  exhaustMode === 'sport' 
                    ? 'bg-neutral-100 text-neutral-950 font-bold border-white' 
                    : 'bg-transparent text-neutral-400 hover:text-white border-white/[0.08]'
                }`}
                id="btn-pres-sport"
              >
                {exhaustMode === 'sport' ? 'Mode Active' : 'Switch Mode'}
              </button>
            </div>

            {/* Acoustics preset 3 */}
            <div className="bg-white/[0.02] border border-white/[0.06] p-6 rounded-lg text-left space-y-4 border-red-900/40 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-red-600 text-white font-mono text-[8px] px-2 py-0.5 tracking-widest uppercase">
                RAW HEAT
              </div>
              <span className="text-[10px] font-mono text-neutral-500 block uppercase">ACOUSTICAL MODE C</span>
              <h4 className="text-lg font-bold uppercase tracking-tight text-white">REDLINE TRACK</h4>
              <p className="text-xs text-neutral-400 font-mono">
                Total throttle bypass. Discharges raw V8 frequencies, maximizing spark ejection and exhaust backfire rumble. No filters.
              </p>
              <button
                onClick={() => setExhaustMode('track')}
                className={`w-full py-2 font-mono text-xs tracking-wider transition-all rounded uppercase border ${
                  exhaustMode === 'track' 
                    ? 'bg-red-600 text-white font-bold border-red-600' 
                    : 'bg-transparent text-neutral-400 hover:text-white border-white/[0.08]'
                }`}
                id="btn-pres-track"
              >
                {exhaustMode === 'track' ? 'Mode Active' : 'Switch Mode'}
              </button>
            </div>
          </div>

          {/* GORGEOUS REAL-TIME ACTIVE RESONANCE WAVE VISUALIZER */}
          <div className="w-full bg-[#040406]/50 border border-white/[0.05] p-6 rounded-xl flex flex-col items-center justify-center space-y-4 relative overflow-hidden mt-10" id="exhaust-resonance-visualizer">
            <div className="absolute top-4 left-5 flex items-center space-x-2">
              <span className={`w-1.5 h-1.5 rounded-full ${engineOn ? 'bg-red-500 animate-pulse shadow-[0_0_8px_#ef4444]' : 'bg-neutral-600'}`} />
              <span className="font-mono text-[9px] text-neutral-500 uppercase tracking-widest">Exhaust Resonance Waveform</span>
            </div>
            
            <canvas ref={analyserCanvasRef} className="w-full h-24 max-w-2xl bg-black/40 rounded-lg opacity-85 border border-white/[0.02] shadow-[inset_0_0_20px_rgba(0,0,0,0.8)] mt-4" />
            
            <div className="flex justify-between w-full max-w-2xl text-[8px] font-mono text-neutral-500 uppercase">
              <span>Primary Resonance: {engineOn ? `${(rpm / 60).toFixed(1)} Hz` : '0.0 Hz'}</span>
              <span>Bypass Valves: {exhaustMode === 'track' ? 'Open (100%)' : exhaustMode === 'sport' ? 'Active (45%)' : 'Closed (0%)'}</span>
              <span>Engine Status: {engineOn ? 'Ignited' : 'Standby'}</span>
            </div>
          </div>

          <div className="pt-10 border-t border-white/[0.05] flex flex-col sm:flex-row justify-between items-center gap-6" id="soundboard-engine-bar">
            
            <div className="text-left font-mono">
              <div className="text-[10px] text-neutral-500 uppercase tracking-widest">COCKPIT INSTRUCTIONAL AUDIO</div>
              <p className="text-xs text-neutral-400 mt-1 max-w-sm">
                Ensure you click the toggle megaphone in the navigation bar first, and start the engine in Visual Studio!
              </p>
            </div>

            <div className="flex items-center space-x-4">
              <button
                onClick={() => setIsAudioMuted(!isAudioMuted)}
                className={`px-5 py-3 rounded-full font-mono text-xs tracking-widest uppercase transition-all duration-300 flex items-center space-x-2 border ${
                  !isAudioMuted 
                    ? 'border-emerald-600 bg-emerald-950/20 text-emerald-400' 
                    : 'border-white/[0.08] bg-white/[0.02] text-neutral-400 hover:text-white'
                }`}
                id="btn-soundboard-direct-mute"
              >
                <span>{isAudioMuted ? 'UNMUTE MASTER SYNTH' : 'MASTER AUDIO UNLOCKED'}</span>
              </button>

              <button
                onClick={toggleEngine}
                className={`px-5 py-3 rounded-full font-mono text-xs tracking-widest uppercase transition-all duration-300 ${
                  engineOn 
                    ? 'bg-red-600 text-white hover:bg-red-700' 
                    : 'bg-white/[0.03] text-neutral-400 hover:text-white border border-white/[0.08]'
                }`}
                id="btn-soundboard-direct-ignition"
              >
                <span>{engineOn ? 'Engine Stop' : 'Engine Power'}</span>
              </button>
            </div>

          </div>

        </div>
      </section>

      {/* FOOTER & ACCREDITATION BRAND MARK */}
      <footer className="bg-[#050507] border-t border-white/[0.04] py-14 px-6 md:px-14 z-30 relative mt-auto flex flex-col md:flex-row items-center justify-between text-neutral-500 font-mono text-[10px]" id="luxury-mustang-footer">
        
        <div className="flex flex-col items-center md:items-start text-center md:text-left space-y-2 mb-6 md:mb-0">
          <div className="font-bold tracking-[0.3em] text-neutral-400 uppercase">
            FORD MUSTANG REDLINEX DEV
          </div>
          <div>CRAFTED BY EXPERIMENTAL LABS FOR THE ULTIMATE DIGITAL SHOWCASE</div>
          <div>ESTABLISHED FOR THE DENT OF DIGITAL ARTISTRY</div>
        </div>

        <div className="flex flex-col items-center md:items-end text-center md:text-right space-y-2">
          <div>WebGL CANVAS CAR MODEL // PROCEDURAL MULTI-MESH ASSEMBLY</div>
          <div className="text-neutral-600 tracking-widest">
            © 2026 GENERAL ACCLAIMED MOTORS. ALL CODES SECURED.
          </div>
          <div className="text-red-600/60 flex items-center gap-1 font-semibold hover:text-red-500 cursor-pointer">
            <span>BACK TO START STAGE</span>
            <RotateCcw className="w-3.5 h-3.5 animate-spin" />
          </div>
        </div>

      </footer>

    </div>
  );
}
