import { useState, useRef } from "react";

// ── Icons ─────────────────────────────────────────────────────────────────────

function UploadIcon({ color = "currentColor" }) {
	return (
		<svg
			width="26" height="26" viewBox="0 0 24 24" fill="none"
			stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
		>
			<polyline points="16 16 12 12 8 16" />
			<line x1="12" y1="12" x2="12" y2="21" />
			<path d="M20.39 18.39A5 5 0 0018 9h-1.26A8 8 0 103 16.3" />
		</svg>
	);
}

function Spinner() {
	return (
		<svg width="38" height="38" viewBox="0 0 38 38">
			<circle cx="19" cy="19" r="15" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3" />
			<path d="M19 4a15 15 0 0115 15" fill="none" stroke="#5b8fff" strokeWidth="3" strokeLinecap="round">
				<animateTransform
					attributeName="transform"
					type="rotate"
					from="0 19 19"
					to="360 19 19"
					dur="0.85s"
					repeatCount="indefinite"
				/>
			</path>
		</svg>
	);
}

function AlertIcon() {
	return (
		<svg
			width="26" height="26" viewBox="0 0 24 24" fill="none"
			stroke="#ff6b6b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
		>
			<circle cx="12" cy="12" r="10" />
			<line x1="12" y1="8"    x2="12"    y2="12" />
			<line x1="12" y1="16"   x2="12.01" y2="16" />
		</svg>
	);
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatSize(bytes) {
	if (bytes < 1024)            return `${bytes} B`;
	if (bytes < 1024 * 1024)     return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parseXYZ(text) {
	const points = [];
	for (const line of text.split("\n")) {
		const parts = line.trim().split(/\s+/);
		if (parts.length < 3) continue;
		const values = parts.map(Number);
		if (isNaN(values[0]) || isNaN(values[1]) || isNaN(values[2])) continue;
		points.push(values);
	}
	return points;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function UploadData({ onLoad }) {
	const [state, setState] = useState({ type: "idle" });
	const dragCounter       = useRef(0);
	const inputRef          = useRef(null);

	const processFile = (file) => {
		const ext = file.name.split(".").pop().toLowerCase();
		if (!["xyz", "txt"].includes(ext)) {
			setState({
				type:    "error",
				message: `Unsupported format ".${ext}". Please use a .xyz or .txt file.`,
			});
			return;
		}

		setState({ type: "loading", fileName: file.name, fileSize: file.size });

		const reader = new FileReader();
		reader.onload = (e) => {
			try {
				const points = parseXYZ(e.target.result);
				if (points.length === 0) {
					setState({
						type:    "error",
						message: "No valid points found. Each line must contain at least X Y Z coordinates separated by spaces.",
					});
					return;
				}
				onLoad(points);
			} catch {
				setState({ type: "error", message: "Failed to parse the file." });
			}
		};
		reader.onerror = () =>
			setState({ type: "error", message: "Failed to read the file." });
		reader.readAsText(file);
	};

	const onDragEnter = (e) => {
		e.preventDefault();
		dragCounter.current++;
		setState((s) => (s.type === "loading" ? s : { type: "dragging" }));
	};
	const onDragLeave = (e) => {
		e.preventDefault();
		dragCounter.current--;
		if (dragCounter.current === 0)
			setState((s) => (s.type === "loading" ? s : { type: "idle" }));
	};
	const onDragOver = (e) => e.preventDefault();
	const onDrop = (e) => {
		e.preventDefault();
		dragCounter.current = 0;
		if (state.type === "loading") return;
		const file = e.dataTransfer.files[0];
		if (file) processFile(file);
	};
	const onFileChange = (e) => {
		const file = e.target.files[0];
		if (file) processFile(file);
		e.target.value = "";
	};

	const isDragging = state.type === "dragging";
	const isLoading  = state.type === "loading";
	const isError    = state.type === "error";

	return (
		<div
			style={{
				width:          "100vw",
				height:         "100vh",
				background:     "#0a0a0f",
				display:        "flex",
				flexDirection:  "column",
				alignItems:     "center",
				justifyContent: "center",
				fontFamily:     "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
				color:          "#fff",
				userSelect:     "none",
			}}
			onDragEnter={onDragEnter}
			onDragLeave={onDragLeave}
			onDragOver={onDragOver}
			onDrop={onDrop}
		>
			{/* ── Branding ───────────────────────────────────────────────────────── */}
			<div
				style={{
					display:        "flex",
					flexDirection:  "column",
					alignItems:     "center",
					gap:            16,
					marginBottom:   40,
				}}
			>
				<div style={{ textAlign: "center" }}>
					<h1
						style={{
							fontSize:      34,
							fontWeight:    700,
							margin:        0,
							letterSpacing: "-0.025em",
							lineHeight:    1.1,
						}}
					>
						PointCloud Viewer
					</h1>
					<p
						style={{
							margin:    "10px 0 0",
							fontSize:  15,
							opacity:   0.4,
							lineHeight: 1.4,
						}}
					>
						Visualize LiDAR and 3D scan data in your browser
					</p>
				</div>
			</div>

			{/* ── Upload card ────────────────────────────────────────────────────── */}
			<div
				style={{
					width:          "min(460px, 88vw)",
					borderRadius:   14,
					background:     isError
						? "rgba(255,50,50,0.04)"
						: "rgba(255,255,255,0.03)",
					border:         isError
						? "1.5px solid rgba(255,100,100,0.35)"
						: isDragging
						? "1.5px solid #5b8fff"
						: "1.5px solid rgba(255,255,255,0.1)",
					boxShadow:      isDragging
						? "0 0 0 4px rgba(91,143,255,0.12), 0 24px 48px rgba(0,0,0,0.4)"
						: "0 24px 48px rgba(0,0,0,0.3)",
					backdropFilter: "blur(12px)",
					transition:     "border-color 0.15s, box-shadow 0.15s",
					overflow:       "hidden",
				}}
			>
				{/* Drop / browse zone */}
				{!isLoading && !isError && (
					<div
						onClick={() => inputRef.current?.click()}
						style={{
							padding:        "52px 36px 40px",
							display:        "flex",
							flexDirection:  "column",
							alignItems:     "center",
							gap:            18,
							cursor:         "pointer",
						}}
					>
						{/* Icon circle */}
						<div
							style={{
								width:          58,
								height:         58,
								borderRadius:   14,
								background:     isDragging
									? "rgba(91,143,255,0.18)"
									: "rgba(255,255,255,0.05)",
								border:         `1px solid ${isDragging ? "rgba(91,143,255,0.45)" : "rgba(255,255,255,0.08)"}`,
								display:        "flex",
								alignItems:     "center",
								justifyContent: "center",
								transition:     "all 0.15s",
							}}
						>
							<UploadIcon color={isDragging ? "#5b8fff" : "rgba(255,255,255,0.45)"} />
						</div>

						{/* Text */}
						<div style={{ textAlign: "center" }}>
							<div
								style={{
									fontSize:   15,
									fontWeight: 500,
									marginBottom: 7,
									color:      isDragging ? "#5b8fff" : "#fff",
									transition: "color 0.15s",
								}}
							>
								{isDragging ? "Release to load" : "Drop your file here"}
							</div>
							<div style={{ fontSize: 13, opacity: 0.4 }}>
								or{" "}
								<span
									style={{
										color:          "#5b8fff",
										textDecoration: "underline",
										textUnderlineOffset: 2,
									}}
								>
									browse files
								</span>
							</div>
						</div>
					</div>
				)}

				{/* Loading state */}
				{isLoading && (
					<div
						style={{
							padding:        "52px 36px",
							display:        "flex",
							flexDirection:  "column",
							alignItems:     "center",
							gap:            20,
						}}
					>
						<Spinner />
						<div style={{ textAlign: "center" }}>
							<div
								style={{
									fontSize:     14,
									fontWeight:   500,
									marginBottom: 6,
									fontFamily:   "monospace",
									maxWidth:     300,
									overflow:     "hidden",
									textOverflow: "ellipsis",
									whiteSpace:   "nowrap",
								}}
							>
								{state.fileName}
							</div>
							<div style={{ fontSize: 13, opacity: 0.4 }}>
								Parsing {formatSize(state.fileSize)}&hellip;
							</div>
						</div>
					</div>
				)}

				{/* Error state */}
				{isError && (
					<div
						style={{
							padding:        "44px 36px",
							display:        "flex",
							flexDirection:  "column",
							alignItems:     "center",
							gap:            16,
						}}
					>
						<AlertIcon />
						<div style={{ textAlign: "center" }}>
							<div
								style={{
									fontSize:     14,
									fontWeight:   600,
									color:        "#ff6b6b",
									marginBottom: 8,
								}}
							>
								Failed to load file
							</div>
							<div
								style={{
									fontSize:   13,
									opacity:    0.5,
									lineHeight: 1.6,
									maxWidth:   320,
								}}
							>
								{state.message}
							</div>
						</div>
						<button
							onClick={() => setState({ type: "idle" })}
							style={{
								marginTop:    6,
								padding:      "8px 22px",
								background:   "rgba(255,255,255,0.07)",
								border:       "1px solid rgba(255,255,255,0.15)",
								borderRadius: 8,
								color:        "#fff",
								fontSize:     13,
								cursor:       "pointer",
								fontFamily:   "inherit",
							}}
						>
							Try again
						</button>
					</div>
				)}

				{/* Format hint footer */}
				{!isLoading && !isError && (
					<div
						style={{
							borderTop: "1px solid rgba(255,255,255,0.06)",
							padding:   "11px 36px",
							display:   "flex",
							alignItems: "center",
							gap:       8,
						}}
					>
						<span style={{ fontSize: 11, opacity: 0.3 }}>Supported:</span>
						{[".xyz", ".txt"].map((fmt) => (
							<span
								key={fmt}
								style={{
									fontSize:     11,
									padding:      "2px 7px",
									background:   "rgba(255,255,255,0.06)",
									borderRadius: 4,
									fontFamily:   "monospace",
									opacity:      0.55,
								}}
							>
								{fmt}
							</span>
						))}
						<span style={{ fontSize: 11, opacity: 0.25, marginLeft: "auto" }}>
							x y z [r g b] per line
						</span>
					</div>
				)}
			</div>

			{/* ── Footer ─────────────────────────────────────────────────────────── */}
			<p style={{ marginTop: 44, fontSize: 12, opacity: 0.18, letterSpacing: "0.02em" }}>
				CSC 440 &mdash; all processing happens locally in your browser
			</p>

			{/* Hidden file input */}
			<input
				ref={inputRef}
				type="file"
				accept=".xyz,.txt"
				style={{ display: "none" }}
				onChange={onFileChange}
			/>
		</div>
	);
}
