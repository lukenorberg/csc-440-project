import { useState } from "react";
import UploadData from "./components/UploadData.jsx";
import Visualizer from "./components/Visualizer.jsx";

export default function App() {
	const [data, setData] = useState(null);

	if (!data) {
		return <UploadData onLoad={setData} />;
	}

	return (
		<div style={{ position: "relative", width: "100vw", height: "100vh" }}>
			<Visualizer data={data} />

			{/* Load New File */}
			<button
				onClick={() => setData(null)}
				style={{
					position:       "absolute",
					top:            58,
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
					fontFamily:     "system-ui, -apple-system, sans-serif",
					zIndex:         10,
				}}
			>
				↩ New File
			</button>
		</div>
	);
}
