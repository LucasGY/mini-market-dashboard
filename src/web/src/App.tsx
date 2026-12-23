import { useEffect, useRef, useState } from "react";
import {
	Sun,
	Moon,
	Clock3,
	RefreshCw,
	ArrowUpRight,
	ArrowDownRight,
	ChartNoAxesColumnIncreasing,
} from "lucide-react";
import { type Index, type Snapshot, load } from "./client";

const eastern = new Intl.DateTimeFormat("en-GB", {
	timeZone: "America/New_York",
	day: "2-digit",
	month: "short",
	year: "numeric",
	hour: "2-digit",
	minute: "2-digit",
	second: "2-digit",
	hourCycle: "h23",
});
const level = new Intl.NumberFormat("en-US", {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2,
});

function Illustration({ item }: { item: Index }) {
	const id = item.symbol;
	const direction = Math.sign(item.dailyChangePercent);
	let seed = Math.round(item.level * 100);
	let noise = 0;
	const points = Array.from({ length: 101 }, (_, i) => {
		seed = (seed * 16807) % 2147483647;
		noise = noise * 0.79 + 16 * (seed / 2147483647 - 0.5);
		const y = 65 + direction * (44 - 0.88 * i) + Math.sin(i * 0.28) * 6 + noise;
		return [i * 5, Math.max(6, Math.min(124, y))];
	});
	const line = `M${points.join(" L")}`;
	return (
		<svg
			className="chart"
			viewBox="0 0 500 145"
			preserveAspectRatio="none"
			aria-hidden="true"
		>
			<defs>
				<linearGradient id={id} x2="0" y2="1">
					<stop stopColor="currentColor" stopOpacity=".22" />
					<stop offset="1" stopColor="currentColor" stopOpacity="0" />
				</linearGradient>
			</defs>
			<path d={`${line} V145 H0 Z`} fill={`url(#${id})`} />
			<path
				d="M0 65H500"
				stroke="var(--muted)"
				opacity=".46"
				strokeDasharray="5 5"
			/>
			<path
				d={line}
				fill="none"
				stroke="currentColor"
				strokeLinejoin="round"
				strokeWidth="2.5"
				vectorEffect="non-scaling-stroke"
			/>
			<circle cx="500" cy={points[100][1]} r="5" fill="currentColor" />
		</svg>
	);
}

function IndexCard({ item, time }: { item: Index; time: string }) {
	const change = item.dailyChangePercent;
	return (
		<article className={change > 0 ? "gain" : change < 0 ? "loss" : "flat"}>
			<div className="identity">
				{item.symbol === "SPX" ? (
					<span className="sp">S&amp;P</span>
				) : (
					<svg width="50" height="50" viewBox="0 0 50 50" aria-hidden="true">
						<path
							fill="#009cc6"
							d="M0 44L13 13H25L12 44ZM25 37L38 6H50L37 37Z"
						/>
						<path fill="#007aa7" d="M17 13H25L33 37H25Z" />
					</svg>
				)}
				<div>
					<h2>{item.name}</h2>
					{item.symbol}
				</div>
			</div>
			<div className="quote">
				<strong>{level.format(item.level)}</strong>
				<span className="change" title="Daily change">
					{change > 0 ? (
						<ArrowUpRight size={19} />
					) : change < 0 ? (
						<ArrowDownRight size={19} />
					) : null}
					{change > 0 ? "+" : ""}
					{change.toFixed(2)}%
				</span>
			</div>
			<Illustration item={item} />
			<footer>
				<Clock3 size={16} />
				Last updated{" "}
				<time dateTime={time}>{eastern.format(new Date(time))} ET</time>
			</footer>
		</article>
	);
}

export default function App() {
	const [dark, setDark] = useState(false);
	const [snapshot, setSnapshot] = useState<Snapshot>();
	const [state, setState] = useState<"loading" | "empty" | "ready" | "error">(
		"loading",
	);
	const active = useRef(false);
	const pending = state === "loading" || state === "empty";
	async function request(previous?: Snapshot) {
		if (active.current) return;
		active.current = true;
		setState("loading");
		try {
			const next = await load(previous, () => setState("empty"));
			setSnapshot(next);
			setState("ready");
		} catch {
			setState("error");
		} finally {
			active.current = false;
		}
	}
	// biome-ignore lint/correctness/useExhaustiveDependencies: read once on mount
	useEffect(() => {
		void request();
	}, []);
	const message =
		state === "error"
			? snapshot
				? "Refresh failed. Showing the last available data."
				: "Unable to load market data. Please try again."
			: state === "empty"
				? "No saved data yet. Creating the first snapshot…"
				: "";
	return (
		<div className={dark ? "app dark" : "app"}>
			<header>
				<div className="wrap">
					<span className="logo">
						<ChartNoAxesColumnIncreasing strokeWidth={3} />
					</span>
					Mini Market Dashboard
					<div className="themes">
						{[Sun, Moon].map((Icon, i) => (
							<button
								type="button"
								key={i ? "dark" : "light"}
								aria-label={i ? "Dark theme" : "Light theme"}
								aria-pressed={dark === !!i}
								onClick={() => setDark(!!i)}
							>
								<Icon size={18} />
							</button>
						))}
					</div>
				</div>
			</header>
			<main className="wrap">
				<section>
					<div>
						<div className="heading">
							<h1>Market overview</h1>
							<span className="badge">Synthetic Data</span>
						</div>
						<p>Values are simulated and do not represent live prices.</p>
					</div>
					<button
						className="refresh"
						type="button"
						disabled={pending}
						onClick={() => request(snapshot)}
					>
						<RefreshCw size={17} />
						{pending
							? snapshot
								? "Refreshing…"
								: "Loading…"
							: !snapshot
								? "Retry"
								: "Refresh"}
					</button>
				</section>
				<div role="status" className="status">
					{message || (
						<span className="sr">
							{pending ? "Loading market data" : "Snapshot updated"}
						</span>
					)}
				</div>
				<div className="grid">
					{snapshot
						? snapshot.indices.map((item) => (
								<IndexCard
									key={item.symbol}
									item={item}
									time={snapshot.generatedAtUtc}
								/>
							))
						: pending && (
								<>
									<article className="placeholder" />
									<article className="placeholder" />
								</>
							)}
				</div>
				{snapshot && <small>Trend lines are illustrative only.</small>}
			</main>
		</div>
	);
}
