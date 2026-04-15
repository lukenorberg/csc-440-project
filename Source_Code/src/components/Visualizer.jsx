import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

// ── EDL Shaders ───────────────────────────────────────────────────────────────
const EDL_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const EDL_FRAG = `
  uniform sampler2D tDiffuse;
  uniform sampler2D tDepth;
  uniform vec2      uResolution;
  uniform float     uStrength;
  uniform float     uRadius;
  uniform float     uNear;
  uniform float     uFar;
  varying vec2 vUv;

  float linearize(float d) {
    float z = d * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
  }

  void main() {
    vec4  col   = texture2D(tDiffuse, vUv);
    float depth = texture2D(tDepth,   vUv).r;

    if (depth >= 0.9999) { gl_FragColor = col; return; }

    float logD = log2(linearize(depth));
    vec2  px   = uRadius / uResolution;

    float response = 0.0;
    vec2 offsets[4];
    offsets[0] = vec2( px.x, 0.0);
    offsets[1] = vec2(-px.x, 0.0);
    offsets[2] = vec2(0.0,  px.y);
    offsets[3] = vec2(0.0, -px.y);

    for (int i = 0; i < 4; i++) {
      float nd = texture2D(tDepth, vUv + offsets[i]).r;
      if (nd < 0.9999)
        response += max(0.0, logD - log2(linearize(nd)));
    }

    float shade = exp(-response * uStrength * 300.0);
    gl_FragColor = vec4(col.rgb * shade, col.a);
  }
`;

// ── Mini-map layout constants ─────────────────────────────────────────────────
const MINI_W      = 200; // px
const MINI_H      = 150; // px
const MINI_BOTTOM = 90;  // px from bottom of canvas (WebGL coords = from bottom)
const MINI_RIGHT  = 16;  // px from right of canvas

// ── CloudStats sub-component ──────────────────────────────────────────────────
function CloudStats({ stats }) {
	const f2  = (n) => n.toFixed(2);
	const f1  = (n) => n.toFixed(1);
	const fN  = (n) => n.toLocaleString();

	const heading = {
		fontSize:      10,
		letterSpacing: "0.1em",
		opacity:       0.4,
		marginTop:     4,
		marginBottom:  2,
		textTransform: "uppercase",
	};

	const row = {
		display:        "flex",
		justifyContent: "space-between",
		alignItems:     "baseline",
		gap:            12,
		fontSize:       12,
	};

	const label = { opacity: 0.55, whiteSpace: "nowrap" };
	const val   = { fontFamily: "monospace", textAlign: "right" };

	const fieldLabels = ["x","y","z","r","g","b","?","i"];
	const fieldDesc   = Array.from(
		{ length: Math.min(stats.fields, fieldLabels.length) },
		(_, i) => fieldLabels[i],
	).join(" ");

	return (
		<div
			style={{
				display:        "flex",
				flexDirection:  "column",
				gap:            4,
				padding:        "12px 16px",
				minWidth:       224,
				background:     "rgba(0,0,0,0.55)",
				border:         "1px solid rgba(255,255,255,0.1)",
				borderRadius:   10,
				backdropFilter: "blur(6px)",
				color:          "#fff",
			}}
		>
			{/* ── Overview ──────────────────────────────────────────────────── */}
			<div style={heading}>Overview</div>
			<div style={row}>
				<span style={label}>Points</span>
				<span style={val}>{fN(stats.count)}</span>
			</div>
			<div style={row}>
				<span style={label}>Fields</span>
				<span style={{ ...val, opacity: 0.75 }}>
					{stats.fields}&nbsp;
					<span style={{ fontSize: 10, opacity: 0.6 }}>({fieldDesc})</span>
				</span>
			</div>

			{/* ── Bounding Box ──────────────────────────────────────────────── */}
			<div style={{ ...heading, marginTop: 10 }}>Bounds</div>
			{[
				["X", stats.bounds.minX, stats.bounds.maxX, stats.spans.x],
				["Y", stats.bounds.minY, stats.bounds.maxY, stats.spans.y],
				["Z", stats.bounds.minZ, stats.bounds.maxZ, stats.spans.z],
			].map(([axis, mn, mx, span]) => (
				<div key={axis} style={row}>
					<span style={label}>{axis}</span>
					<span style={val}>
						{f2(mn)}{" "}
						<span style={{ opacity: 0.4 }}>→</span>{" "}
						{f2(mx)}
						<span style={{ fontSize: 10, opacity: 0.45 }}> ({f2(span)})</span>
					</span>
				</div>
			))}

			{/* ── Spatial ───────────────────────────────────────────────────── */}
			<div style={{ ...heading, marginTop: 10 }}>Spatial</div>
			<div style={row}>
				<span style={label}>Centroid</span>
				<span style={val}>
					{f2(stats.centroid.x)}, {f2(stats.centroid.y)}, {f2(stats.centroid.z)}
				</span>
			</div>
			<div style={row}>
				<span style={label}>Volume</span>
				<span style={val}>
					{stats.volume >= 1e6
						? `${(stats.volume / 1e6).toFixed(2)} M`
						: stats.volume >= 1000
						? `${f1(stats.volume / 1000)} K`
						: f1(stats.volume)}{" "}
					<span style={{ fontSize: 10, opacity: 0.45 }}>u³</span>
				</span>
			</div>
			{stats.density !== null && (
				<div style={row}>
					<span style={label}>Density</span>
					<span style={val}>
						{stats.density >= 1000
							? `${f1(stats.density / 1000)} K`
							: f1(stats.density)}{" "}
						<span style={{ fontSize: 10, opacity: 0.45 }}>pts/u³</span>
					</span>
				</div>
			)}

			{/* ── Color ─────────────────────────────────────────────────────── */}
			{stats.color && (
				<>
					<div style={{ ...heading, marginTop: 10 }}>Avg Color</div>
					<div style={{ ...row, alignItems: "center" }}>
						<span style={label}>RGB</span>
						<span style={{ display: "flex", alignItems: "center", gap: 6 }}>
							<span
								style={{
									display:      "inline-block",
									width:        22,
									height:       13,
									borderRadius: 3,
									background:   `rgb(${stats.color.r},${stats.color.g},${stats.color.b})`,
									border:       "1px solid rgba(255,255,255,0.2)",
									flexShrink:   0,
								}}
							/>
							<span style={{ ...val, fontSize: 11 }}>
								{stats.color.r}, {stats.color.g}, {stats.color.b}
							</span>
						</span>
					</div>
				</>
			)}

			{/* ── Intensity ─────────────────────────────────────────────────── */}
			{stats.intensity && (
				<>
					<div style={{ ...heading, marginTop: 10 }}>Intensity</div>
					<div style={row}>
						<span style={label}>Min / Avg / Max</span>
						<span style={val}>
							{f1(stats.intensity.min)} /{" "}
							{f1(stats.intensity.avg)} /{" "}
							{f1(stats.intensity.max)}
						</span>
					</div>
					<div style={{ marginTop: 4, height: 6, borderRadius: 3, overflow: "hidden", background: "rgba(255,255,255,0.08)" }}>
						<div
							style={{
								height:     "100%",
								width:      `${((stats.intensity.avg - stats.intensity.min) / (stats.intensity.max - stats.intensity.min || 1)) * 100}%`,
								background: "linear-gradient(90deg, #2a4fff, #a855f7)",
								borderRadius: 3,
							}}
						/>
					</div>
				</>
			)}
		</div>
	);
}

export default function PointCloud({ data }) {
	const mountRef         = useRef(null);
	const clipRef          = useRef(null);
	const dotMultiplierRef = useRef(1);
	const transparencyRef  = useRef(0);
	const fitRef           = useRef(null);

	const [clipState,     setClipState]     = useState(null);
	const [tooltip,       setTooltip]       = useState(null);
	const [dotMultiplier, setDotMultiplier] = useState(1);
	const [transparency,  setTransparency]  = useState(0); // 0 = opaque, 1 = invisible

	// ── Handlers 
	const handleClip = (e) => {
		const v = parseFloat(e.target.value);
		clipRef.current = v;
		setClipState((s) => ({ ...s, value: v }));
	};

	const handleDotMultiplier = (e) => {
		const raw = parseFloat(e.target.value);
		const num = isNaN(raw) ? 1 : Math.max(0.01, raw);
		dotMultiplierRef.current = num;
		setDotMultiplier(num);
	};

	const handleTransparency = (e) => {
		const v = parseFloat(e.target.value);
		transparencyRef.current = v;
		setTransparency(v);
	};

	// ── Cloud stats  ─────────────────────────
	const stats = useMemo(() => {
		if (!data || data.length === 0) return null;

		let minX = Infinity,  maxX = -Infinity;
		let minY = Infinity,  maxY = -Infinity;
		let minZ = Infinity,  maxZ = -Infinity;
		let sumX = 0, sumY = 0, sumZ = 0;
		let sumR = 0, sumG = 0, sumB = 0;
		let hasColor     = false;
		let hasIntensity = false;
		let minI = Infinity, maxI = -Infinity, sumI = 0;
		const fieldCount = data[0]?.length ?? 3;

		for (const row of data) {
			const [x, y, z] = row;
			if (x < minX) minX = x; if (x > maxX) maxX = x;
			if (y < minY) minY = y; if (y > maxY) maxY = y;
			if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
			sumX += x; sumY += y; sumZ += z;

			if (row.length >= 6) {
				hasColor = true;
				sumR += row[3]; sumG += row[4]; sumB += row[5];
			}

			const iVal = row[7] !== undefined ? row[7]
			           : row[6] !== undefined ? row[6]
			           : undefined;
			if (iVal !== undefined) {
				hasIntensity = true;
				if (iVal < minI) minI = iVal;
				if (iVal > maxI) maxI = iVal;
				sumI += iVal;
			}
		}

		const n      = data.length;
		const spanX  = maxX - minX;
		const spanY  = maxY - minY;
		const spanZ  = maxZ - minZ;
		const volume = spanX * spanY * spanZ;

		return {
			count:   n,
			fields:  fieldCount,
			bounds:  { minX, maxX, minY, maxY, minZ, maxZ },
			spans:   { x: spanX, y: spanY, z: spanZ },
			centroid:{ x: sumX / n, y: sumY / n, z: sumZ / n },
			volume,
			density: volume > 0 ? n / volume : null,
			color:   hasColor
				? { r: Math.round(sumR / n), g: Math.round(sumG / n), b: Math.round(sumB / n) }
				: null,
			intensity: hasIntensity
				? { min: minI, avg: sumI / n, max: maxI }
				: null,
		};
	}, [data]);

	useEffect(() => {
		if (!data || data.length === 0) return;

		const mount = mountRef.current;
		let W = mount.clientWidth;
		let H = mount.clientHeight;

		// ── Renderer ─────────────────────────────────────────────────────────────
		const renderer = new THREE.WebGLRenderer({ antialias: true });
		renderer.setPixelRatio(window.devicePixelRatio);
		renderer.setSize(W, H);
		renderer.setClearColor(0x0a0a0f);
		renderer.localClippingEnabled = true;
		mount.appendChild(renderer.domElement);

		// ── Scene / Camera ────────────────────────────────────────────────────────
		const scene  = new THREE.Scene();
		const camera = new THREE.PerspectiveCamera(60, W / H, 0.001, 10000);

		// ── Geometry ──────────────────────────────────────────────────────────────
		let cx = 0, cy = 0, cz = 0;
		data.forEach(([x, y, z]) => { cx += x; cy += y; cz += z; });
		cx /= data.length;
		cy /= data.length;
		cz /= data.length;

		const positions   = new Float32Array(data.length * 3);
		const colors      = new Float32Array(data.length * 3);
		const worldCoords = new Float32Array(data.length * 3);

		data.forEach(([x, y, z, r, g, b], i) => {
			positions[i * 3]     = x - cx;
			positions[i * 3 + 1] = z - cz; // Z-up → Y-up
			positions[i * 3 + 2] = -(y - cy);
			colors[i * 3]        = r / 255;
			colors[i * 3 + 1]    = g / 255;
			colors[i * 3 + 2]    = b / 255;
			worldCoords[i * 3]     = x;
			worldCoords[i * 3 + 1] = y;
			worldCoords[i * 3 + 2] = z;
		});

		const geo = new THREE.BufferGeometry();
		geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
		geo.setAttribute("color",    new THREE.BufferAttribute(colors,    3));
		geo.computeBoundingBox();

		// ── Bounding box helpers ──────────────────────────────────────────────────
		const bbox      = geo.boundingBox;
		const bboxCenter = new THREE.Vector3();
		bbox.getCenter(bboxCenter);
		const bboxSize = new THREE.Vector3();
		bbox.getSize(bboxSize);

		// ── Clipping plane (clips points above threshold) ─────────────────────────
		const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
		const minY = bbox.min.y;
		const maxY = bbox.max.y;
		clipRef.current = maxY;
		setClipState({ min: minY, max: maxY, value: maxY });

		// ── Points ────────────────────────────────────────────────────────────────
		const mat = new THREE.PointsMaterial({
			size:            0.05,
			vertexColors:    true,
			sizeAttenuation: true,
			clippingPlanes:  [clipPlane],
			transparent:     true,
			opacity:         1,
		});
		const points = new THREE.Points(geo, mat);
		scene.add(points);

		// ── Mini-map: camera-position marker ──
		const MINI_LAYER   = 1;
		const markerRadius = Math.max(bboxSize.x, bboxSize.z) * 0.018;
		const markerGeo    = new THREE.SphereGeometry(markerRadius, 8, 8);
		const markerMat    = new THREE.MeshBasicMaterial({ color: 0xff3333 });
		const marker       = new THREE.Mesh(markerGeo, markerMat);
		marker.layers.set(MINI_LAYER);
		scene.add(marker);

		// ── Mini-map: top-down orthographic camera ────────────────────────────────
		const maxHalfXZ  = Math.max(bboxSize.x, bboxSize.z) / 2 * 1.35;
		const miniAspect = MINI_W / MINI_H;
		const miniCamera = new THREE.OrthographicCamera(
			-maxHalfXZ * miniAspect,  maxHalfXZ * miniAspect,
			 maxHalfXZ,              -maxHalfXZ,
			-10000, 10000,
		);
		miniCamera.position.set(bboxCenter.x, bboxCenter.y + 1000, bboxCenter.z);
		miniCamera.lookAt(bboxCenter.x, bboxCenter.y, bboxCenter.z);
		miniCamera.updateMatrixWorld();
		miniCamera.layers.enable(MINI_LAYER); // see layer 0 (points) and layer 1 (marker)

		// ── EDL render target ─────────────────────────────────────────────────────
		const makeTarget = (w, h) => {
			const rt = new THREE.WebGLRenderTarget(w, h, {
				minFilter: THREE.NearestFilter,
				magFilter: THREE.NearestFilter,
			});
			rt.depthTexture = new THREE.DepthTexture();
			rt.depthTexture.format = THREE.DepthFormat;
			rt.depthTexture.type   = THREE.UnsignedIntType;
			return rt;
		};
		let edlTarget = makeTarget(W, H);

		const edlUniforms = {
			tDiffuse:    { value: edlTarget.texture },
			tDepth:      { value: edlTarget.depthTexture },
			uResolution: { value: new THREE.Vector2(W, H) },
			uStrength:   { value: 0.4 },
			uRadius:     { value: 1.5 },
			uNear:       { value: camera.near },
			uFar:        { value: camera.far },
		};
		const edlMat   = new THREE.ShaderMaterial({
			uniforms:       edlUniforms,
			vertexShader:   EDL_VERT,
			fragmentShader: EDL_FRAG,
			depthWrite:     false,
		});
		const edlScene  = new THREE.Scene();
		const edlCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
		const edlQuad   = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), edlMat);
		edlScene.add(edlQuad);

		// ── Orbit controls ────────────────────────────────────────────────────────
		let isDown = false, btn = 0, lastX = 0, lastY = 0;
		const sph    = { theta: 0, phi: Math.PI / 3, r: 15 };
		const target = new THREE.Vector3();

		const updateCamera = () => {
			camera.position.set(
				target.x + sph.r * Math.sin(sph.phi) * Math.sin(sph.theta),
				target.y + sph.r * Math.cos(sph.phi),
				target.z + sph.r * Math.sin(sph.phi) * Math.cos(sph.theta),
			);
			camera.lookAt(target);
		};

		// ── Fit to view ───────────────────────────────────────────────────────────
		fitRef.current = () => {
			const maxDim = Math.max(bboxSize.x, bboxSize.y, bboxSize.z);
			sph.r     = maxDim * 1.5;
			sph.theta = 0;
			sph.phi   = Math.PI / 3;
			target.copy(bboxCenter);
			updateCamera();
		};
		fitRef.current(); // frame on mount

		// ── Mouse handlers ────────────────────────────────────────────────────────
		const onDown = (e) => {
			isDown = true;
			btn    = e.button;
			lastX  = e.clientX;
			lastY  = e.clientY;
		};
		const onUp = () => { isDown = false; };

		const onMove = (e) => {
			if (!isDown) return;
			const dx = e.clientX - lastX, dy = e.clientY - lastY;
			lastX = e.clientX; lastY = e.clientY;
			if (btn === 0) {
				sph.theta -= dx * 0.005;
				sph.phi    = Math.max(0.05, Math.min(Math.PI - 0.05, sph.phi - dy * 0.005));
			} else if (btn === 2) {
				const fwd   = new THREE.Vector3();
				camera.getWorldDirection(fwd);
				const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
				const up    = new THREE.Vector3().crossVectors(right, fwd).normalize();
				target.addScaledVector(right, -dx * sph.r * 0.001);
				target.addScaledVector(up,     dy * sph.r * 0.001);
			}
			updateCamera();
		};

		const onWheel = (e) => {
			sph.r = Math.max(0.5, Math.min(5000, sph.r * (1 + e.deltaY * 0.001)));
			updateCamera();
		};

		// ── Point picking ─────────────────────────────────────────────────────────
		const raycaster = new THREE.Raycaster();
		raycaster.params.Points.threshold = 0.1;

		const onHover = (e) => {
			if (isDown) { setTooltip(null); return; }
			const rect  = renderer.domElement.getBoundingClientRect();
			const mouse = new THREE.Vector2(
				((e.clientX - rect.left) / rect.width)  *  2 - 1,
				((e.clientY - rect.top)  / rect.height) * -2 + 1,
			);
			raycaster.setFromCamera(mouse, camera);
			const hits = raycaster.intersectObject(points);
			if (hits.length > 0) {
				const idx = hits[0].index;
				const wx  = worldCoords[idx * 3];
				const wy  = worldCoords[idx * 3 + 1];
				const wz  = worldCoords[idx * 3 + 2];
				const row = data[idx];
				setTooltip({
					x: e.clientX, y: e.clientY,
					wx: wx.toFixed(3), wy: wy.toFixed(3), wz: wz.toFixed(3),
					intensity: row[7] !== undefined ? row[7] : row[6] !== undefined ? row[6] : null,
				});
			} else {
				setTooltip(null);
			}
		};

		// ── Resize ────────────────────────────────────────────────────────────────
		const onResize = () => {
			W = mount.clientWidth;
			H = mount.clientHeight;
			camera.aspect = W / H;
			camera.updateProjectionMatrix();
			renderer.setSize(W, H);
			edlTarget.dispose();
			edlTarget = makeTarget(W, H);
			edlUniforms.tDiffuse.value = edlTarget.texture;
			edlUniforms.tDepth.value   = edlTarget.depthTexture;
			edlUniforms.uResolution.value.set(W, H);
		};

		renderer.domElement.addEventListener("mousedown",   onDown);
		renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
		renderer.domElement.addEventListener("wheel",       onWheel, { passive: true });
		renderer.domElement.addEventListener("mousemove",   onHover);
		window.addEventListener("mouseup",   onUp);
		window.addEventListener("mousemove", onMove);
		window.addEventListener("resize",    onResize);

		// ── Render loop ───────────────────────────────────────────────────────────
		let rafId;
		const animate = () => {
			rafId = requestAnimationFrame(animate);

			// Sync clipping plane
			clipPlane.constant = clipRef.current;

			// Sync dot size and opacity from live refs
			mat.size    = 0.05 * (dotMultiplierRef.current || 1);
			mat.opacity = Math.max(0.001, 1 - (transparencyRef.current || 0));

			// Keep camera-position marker updated for the mini-map
			marker.position.set(camera.position.x, bboxCenter.y, camera.position.z);

			// Render scene to EDL target
			renderer.setRenderTarget(edlTarget);
			renderer.clear();
			renderer.render(scene, camera);

			// EDL post-process to full screen
			edlUniforms.uNear.value = camera.near;
			edlUniforms.uFar.value  = camera.far;
			renderer.setRenderTarget(null);
			renderer.setViewport(0, 0, W, H);
			renderer.setScissorTest(false);
			renderer.render(edlScene, edlCamera);

			// Mini-map with top-down view painted into bottom-right corner
			const miniX = W - MINI_W - MINI_RIGHT;
			const miniY = MINI_BOTTOM;
			renderer.setScissorTest(true);
			renderer.setScissor(miniX, miniY, MINI_W, MINI_H);
			renderer.setViewport(miniX, miniY, MINI_W, MINI_H);
			renderer.setClearColor(0x0d1117, 1);
			// clears the scissored mini-map region
			renderer.clear(); 
			renderer.render(scene, miniCamera);
			// Restore full-canvas state
			renderer.setScissorTest(false);
			renderer.setViewport(0, 0, W, H);
			renderer.setClearColor(0x0a0a0f);
		};
		animate();

		return () => {
			cancelAnimationFrame(rafId);
			window.removeEventListener("mouseup",   onUp);
			window.removeEventListener("mousemove", onMove);
			window.removeEventListener("resize",    onResize);
			renderer.domElement.removeEventListener("mousemove", onHover);
			geo.dispose();
			mat.dispose();
			markerGeo.dispose();
			markerMat.dispose();
			edlTarget.dispose();
			edlMat.dispose();
			renderer.dispose();
			if (mount.contains(renderer.domElement))
				mount.removeChild(renderer.domElement);
		};
	}, [data]);

	// Shared style for the frosted-glass panels
	const panelStyle = {
		background:     "rgba(0,0,0,0.55)",
		border:         "1px solid rgba(255,255,255,0.1)",
		borderRadius:   10,
		backdropFilter: "blur(6px)",
		color:          "#fff",
	};

	const labelStyle = {
		fontSize:    12,
		opacity:     0.65,
		whiteSpace:  "nowrap",
		flex:        1,
	};

	return (
		<div
			style={{
				position:   "relative",
				width:      "100%",
				height:     "100vh",
				background: "#0a0a0f",
			}}
		>
			{/* Three.js canvas */}
			<div ref={mountRef} style={{ width: "100%", height: "100%" }} />

			{/* ── Fit to View button ──────────────────────────────────────────────── */}
			<button
				onClick={() => fitRef.current?.()}
				style={{
					position:       "absolute",
					top:            16,
					right:          16,
					padding:        "7px 14px",
					cursor:         "pointer",
					background:     "rgba(255,255,255,0.08)",
					color:          "#fff",
					border:         "1px solid rgba(255,255,255,0.18)",
					borderRadius:   7,
					backdropFilter: "blur(6px)",
					fontSize:       13,
					letterSpacing:  "0.02em",
				}}
			>
				Fit to View
			</button>

			{/* ── Left-side panels (controls + stats stacked) ────────────────────── */}
			<div
				style={{
					position:      "absolute",
					top:           16,
					left:          16,
					display:       "flex",
					flexDirection: "column",
					gap:           10,
					maxHeight:     "calc(100vh - 110px)",
					overflowY:     "auto",
				}}
			>
				{/* ── Controls ─────────────────────────────────────────────────────── */}
				<div
					style={{
						display:       "flex",
						flexDirection: "column",
						gap:           12,
						padding:       "12px 16px",
						minWidth:      224,
						...panelStyle,
					}}
				>
					{/* Dot Size Multiplier */}
					<div style={{ display: "flex", alignItems: "center", gap: 10 }}>
						<span style={labelStyle}>Dot Size</span>
						<input
							type="number"
							min="0.01"
							step="0.1"
							value={dotMultiplier}
							onChange={handleDotMultiplier}
							style={{
								width:        64,
								background:   "rgba(255,255,255,0.08)",
								border:       "1px solid rgba(255,255,255,0.18)",
								borderRadius: 4,
								color:        "#fff",
								padding:      "3px 6px",
								fontSize:     12,
								fontFamily:   "monospace",
							}}
						/>
					</div>

					{/* Transparency */}
					<div style={{ display: "flex", alignItems: "center", gap: 10 }}>
						<span style={labelStyle}>Transparency</span>
						<input
							type="range"
							min={0}
							max={1}
							step={0.01}
							value={transparency}
							onChange={handleTransparency}
							style={{ width: 100, accentColor: "#5b8fff" }}
						/>
						<span
							style={{
								fontSize:   11,
								fontFamily: "monospace",
								opacity:    0.7,
								minWidth:   32,
								textAlign:  "right",
							}}
						>
							{Math.round(transparency * 100)}%
						</span>
					</div>
				</div>

				{/* ── Statistics ───────────────────────────────────────────────────── */}
				{stats && <CloudStats stats={stats} />}
			</div>

			{/* ── Mini-map CSS overlay ─ */}
			<div
				style={{
					position:      "absolute",
					bottom:        MINI_BOTTOM,
					right:         MINI_RIGHT,
					width:         MINI_W,
					height:        MINI_H,
					border:        "1px solid rgba(255,255,255,0.25)",
					borderRadius:  7,
					pointerEvents: "none",
				}}
			>
				<span
					style={{
						position:      "absolute",
						top:           5,
						left:          9,
						color:         "rgba(255,255,255,0.45)",
						fontSize:      10,
						letterSpacing: "0.08em",
						userSelect:    "none",
					}}
				>
					TOP VIEW
				</span>
			</div>

			{/* ── Clip height slider ──────────────────────────────────────────────── */}
			{clipState && (
				<div
					style={{
						position:  "absolute",
						bottom:    28,
						left:      "50%",
						transform: "translateX(-50%)",
						display:   "flex",
						alignItems: "center",
						gap:       12,
						padding:   "10px 18px",
						...panelStyle,
					}}
				>
					<span style={{ fontSize: 12, opacity: 0.65, whiteSpace: "nowrap" }}>
						Clip Height
					</span>
					<input
						type="range"
						min={clipState.min}
						max={clipState.max}
						step={(clipState.max - clipState.min) / 300}
						value={clipState.value}
						onChange={handleClip}
						style={{ width: 220, accentColor: "#5b8fff" }}
					/>
					<span
						style={{
							fontSize:   12,
							fontFamily: "monospace",
							minWidth:   64,
							opacity:    0.85,
						}}
					>
						{clipState.value.toFixed(2)}
					</span>
				</div>
			)}

			{/* ── Point picking tooltip ───────────────────────────────────────────── */}
			{tooltip && (
				<div
					style={{
						position:       "absolute",
						left:           tooltip.x + 14,
						top:            tooltip.y - 12,
						pointerEvents:  "none",
						background:     "rgba(10,10,20,0.82)",
						border:         "1px solid rgba(255,255,255,0.15)",
						borderRadius:   7,
						padding:        "7px 11px",
						backdropFilter: "blur(6px)",
						color:          "#fff",
						fontSize:       12,
						fontFamily:     "monospace",
						lineHeight:     1.7,
					}}
				>
					<div><span style={{ opacity: 0.55 }}>x </span>{tooltip.wx}</div>
					<div><span style={{ opacity: 0.55 }}>y </span>{tooltip.wy}</div>
					<div><span style={{ opacity: 0.55 }}>z </span>{tooltip.wz}</div>
					{tooltip.intensity !== null && (
						<div><span style={{ opacity: 0.55 }}>i </span>{tooltip.intensity}</div>
					)}
				</div>
			)}
		</div>
	);
}
