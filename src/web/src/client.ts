export type Index = {
	symbol: string;
	name: string;
	level: number;
	dailyChangePercent: number;
};
export type Snapshot = {
	revision: number;
	generatedAtUtc: string;
	indices: Index[];
};

function validIndex(x: Index, i: number) {
	const [symbol, name] = i === 0 ? ["SPX", "S&P 500"] : ["NDX", "Nasdaq-100"];
	const precise = (number: number) =>
		Number.isFinite(number) && Math.round(number * 100) / 100 === number;
	return (
		x.symbol === symbol &&
		x.name === name &&
		precise(x.level) &&
		x.level > 0 &&
		precise(x.dailyChangePercent) &&
		Math.abs(x.dailyChangePercent) <= 3
	);
}

export async function load(
	previous?: Snapshot,
	empty?: () => void,
): Promise<Snapshot> {
	const signal = AbortSignal.timeout(8000);
	const post = (action: string) =>
		fetch(`/api/snapshot/${action}`, { method: "POST", signal });
	let res = previous
		? await post("refresh")
		: await fetch("/api/indices", { signal });
	if (!previous && res.status === 204) {
		empty?.();
		res = await post("initialize");
	}
	if (!res.ok) throw Error("Request failed");
	const data: Snapshot = await res.json();
	const time = data.generatedAtUtc;
	if (
		!Number.isSafeInteger(data.revision) ||
		data.revision <= (previous?.revision ?? 0) ||
		typeof time !== "string" ||
		!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/.test(time) ||
		!(Date.parse(time) > 0) ||
		new Date(time).toISOString().slice(0, 19) !== time.slice(0, 19) ||
		(previous && Date.parse(time) < Date.parse(previous.generatedAtUtc)) ||
		!Array.isArray(data.indices) ||
		data.indices.length !== 2 ||
		!data.indices.every(validIndex)
	)
		throw Error("Invalid snapshot");
	return data;
}
