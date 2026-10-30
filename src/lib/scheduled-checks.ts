import { inspectRepository } from "./github";
import { storeChecks } from "./d1";

export type MonitorSelection = { fullName: string; defaultBranch: string };

export async function replaceMonitoredRepositories(
	db: D1Database,
	selection: MonitorSelection[],
): Promise<void> {
	if (selection.length > 100) throw new Error("Limite de 100 repositórios.");
	const unique = [
		...new Map(selection.map((item) => [item.fullName, item])).values(),
	];
	const existing = await db
		.prepare(
			"SELECT repository, default_branch FROM monitored_repositories",
		)
		.all<{ repository: string; default_branch: string }>();
	const current = new Map(
		existing.results.map((r) => [r.repository, r.default_branch]),
	);
	const desired = new Set(unique.map((r) => r.fullName));
	const statements: D1PreparedStatement[] = [];
	for (const row of existing.results) {
		if (!desired.has(row.repository)) {
			statements.push(
				db
					.prepare(
						"DELETE FROM monitored_repositories WHERE repository = ?",
					)
					.bind(row.repository),
			);
		}
	}
	for (const item of unique) {
		if (current.get(item.fullName) !== item.defaultBranch) {
			statements.push(
				db
					.prepare(
						"INSERT INTO monitored_repositories (repository, default_branch) VALUES (?, ?) ON CONFLICT(repository) DO UPDATE SET default_branch = excluded.default_branch, next_check_at = '1970-01-01T00:00:00.000Z'",
					)
					.bind(item.fullName, item.defaultBranch),
			);
		}
	}
	if (statements.length) await db.batch(statements);
}

type DueRepo = { repository: string; default_branch: string };
export async function runScheduledChecks(
	db: D1Database,
	token: string,
	now = new Date(),
): Promise<{ checked: number; failures: number }> {
	const timestamp = now.toISOString();
	// Select at most 3 due repositories per trigger to bound upstream GitHub API use.
	const due = await db
		.prepare(
			"SELECT repository, default_branch FROM monitored_repositories WHERE next_check_at <= ? ORDER BY next_check_at, repository LIMIT 3",
		)
		.bind(timestamp)
		.all<DueRepo>();
	let checked = 0;
	let failures = 0;
	for (const item of due.results) {
		const next = new Date(
			now.getTime() + 24 * 60 * 60 * 1000,
		).toISOString();
		try {
			const inspection = await inspectRepository(
				item.repository,
				item.default_branch,
				token,
			);
			await storeChecks(db, [inspection], timestamp);
			await db
				.prepare(
					"UPDATE monitored_repositories SET next_check_at = ?, last_checked_at = ?, last_error = NULL WHERE repository = ?",
				)
				.bind(next, timestamp, item.repository)
				.run();
			checked++;
		} catch (error) {
			failures++;
			await db
				.prepare(
					"UPDATE monitored_repositories SET next_check_at = ?, last_error = ? WHERE repository = ?",
				)
				.bind(
					new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
					error instanceof Error
						? error.message.slice(0, 300)
						: "Falha na verificação",
					item.repository,
				)
				.run();
			console.error(
				"SiteCare Cron inspection failed",
				item.repository,
				error,
			);
		}
	}
	return { checked, failures };
}
