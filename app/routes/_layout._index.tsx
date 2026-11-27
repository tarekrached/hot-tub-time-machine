import { useEffect, useState } from "react";
import { Link, useFetcher, useLoaderData } from "react-router";
import type { Route } from "./+types/_layout._index";
import { getDashboardData, getSparklineData, getLastReadingValues, addChemicalAddition } from "server/db";
import {
  TEST_CADENCE_DAYS,
  MAINTENANCE_CADENCE_DAYS,
  daysSince,
  timeSinceLabel,
  formatPhValue,
  formatAddition,
  entriesToAdditions,
} from "shared/chemistry";
import { isAdditionInput, parseAdditionInput } from "shared/additions";
import { TEST_LABELS, TEST_RANGES, MAINTENANCE_LABELS } from "shared/types";
import type { TestType, MaintenanceType } from "shared/types";
import { SparklineChart } from "~/components/SparklineChart";
import { AdditionForm } from "~/components/AdditionForm";
import { readPendingEntries } from "~/components/wizardStorage";
import wizardStyles from "~/styles/test-wizard.module.css";
import styles from "~/styles/dashboard.module.css";

export async function loader({ context }: Route.LoaderArgs) {
  const env = context.cloudflare.env as { DB: D1Database };
  const [dashboard, lastValues] = await Promise.all([
    getDashboardData(env.DB),
    getLastReadingValues(env.DB),
  ]);

  const testTypes: TestType[] = ["ph", "bromine", "ta", "calcium"];
  const sparklines: Record<string, { before: number[]; after: number[] }> = {};
  for (const tt of testTypes) {
    sparklines[tt] = await getSparklineData(env.DB, tt);
  }

  return { dashboard, sparklines, lastValues };
}

// A chemical logged outside a test session (session_id stays NULL).
export async function action({ request, context }: Route.ActionArgs) {
  const env = context.cloudflare.env as { DB: D1Database };
  const formData = await request.formData();
  if (formData.get("intent") !== "saveAddition") return { error: "Unknown intent" };
  const addition = parseAdditionInput({
    chemical: formData.get("chemical"),
    amountOz: Number(formData.get("amountOz")),
  });
  if (!isAdditionInput(addition)) return addition;
  try {
    await addChemicalAddition(env.DB, null, addition.chemical, addition.amountOz);
    return { ok: true, addition };
  } catch {
    return { error: "Unable to save addition. Please try again." };
  }
}

function getUrgency(
  lastDate: string | null,
  cadenceDays: number
): "ok" | "warning" | "urgent" {
  if (!lastDate) return "urgent";
  const days = daysSince(lastDate);
  if (days === null) return "urgent";
  if (days >= cadenceDays) return "urgent";
  if (days >= cadenceDays * 0.75) return "warning";
  return "ok";
}

export default function Dashboard() {
  const { dashboard, sparklines, lastValues } = useLoaderData<typeof loader>();
  const testTypes: TestType[] = ["ph", "bromine", "ta", "calcium"];
  const maintTypes: MaintenanceType[] = ["filter_change", "drain_refill"];
  const fetcher = useFetcher<typeof action>();
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [logged, setLogged] = useState<string | null>(null);
  // Doses waiting in an unfinished test session are logged when it finishes;
  // read after mount so server and client render the same first pass.
  const [pendingDoses, setPendingDoses] = useState<string | null>(null);

  useEffect(() => {
    const doses = entriesToAdditions(readPendingEntries());
    setPendingDoses(
      doses.length > 0 ? doses.map((d) => formatAddition(d.chemical, d.amountOz)).join("; ") : null
    );
  }, []);

  useEffect(() => {
    const data = fetcher.data;
    if (!data) return;
    if ("error" in data && data.error) {
      setFormError(data.error);
    } else if ("addition" in data) {
      setShowForm(false);
      setFormError(null);
      setLogged(formatAddition(data.addition.chemical, data.addition.amountOz));
    }
  }, [fetcher.data]);

  return (
    <div className={styles.dashboard}>
      <div className={styles.grid}>
        {testTypes.map((tt) => {
          const lastDate = dashboard.lastTests[tt];
          const isDue = dashboard.suggestedTests.includes(tt);
          const cadenceDays = TEST_CADENCE_DAYS[tt];
          // Calcium has no day timer: it is urgent only while due after a drain & refill.
          const urgency =
            cadenceDays === null
              ? isDue
                ? "urgent"
                : "ok"
              : getUrgency(lastDate, cadenceDays);
          const sparkline = sparklines[tt];

          const lastVal = lastValues[tt];
          const range = TEST_RANGES[tt];
          const valInIdeal =
            lastVal !== null &&
            lastVal >= range.idealMin &&
            lastVal <= range.idealMax;
          const valOutOfSafe =
            lastVal !== null &&
            (lastVal < range.min || lastVal > range.max);
          const valClass = valOutOfSafe
            ? styles.cardValueBad
            : valInIdeal
              ? styles.cardValueGood
              : styles.cardValue;

          return (
            <div
              key={tt}
              className={`${styles.card} ${styles[urgency]}`}
            >
              <div className={styles.cardHeader}>
                <span className={styles.cardTitle}>{TEST_LABELS[tt]}</span>
                {isDue && <span className={styles.dueBadge}>Due</span>}
              </div>
              <Link to={`/test?only=${tt}`} className={styles.testLink}>
                Test just this
              </Link>
              {lastVal !== null && (
                <div className={valClass}>
                  {tt === "ph"
                    ? formatPhValue(lastVal)
                    : `${lastVal}${range.unit ? ` ${range.unit}` : ""}`}
                </div>
              )}
              <div className={styles.cardTime}>
                {timeSinceLabel(lastDate)}
              </div>
              <div className={styles.sparkline}>
                <SparklineChart
                  before={sparkline.before}
                  after={sparkline.after}
                  range={TEST_RANGES[tt]}
                />
              </div>
            </div>
          );
        })}

        {maintTypes.map((mt) => {
          const lastDate = dashboard.lastMaintenance[mt];
          const cadence = MAINTENANCE_CADENCE_DAYS[mt];
          const urgency = getUrgency(lastDate, cadence);

          return (
            <div
              key={mt}
              className={`${styles.card} ${styles[urgency]}`}
            >
              <div className={styles.cardHeader}>
                <span className={styles.cardTitle}>
                  {MAINTENANCE_LABELS[mt]}
                </span>
                {urgency === "urgent" && (
                  <span className={styles.dueBadge}>Due</span>
                )}
              </div>
              <div className={styles.cardTime}>
                {timeSinceLabel(lastDate)}
              </div>
            </div>
          );
        })}
      </div>
      <div className={styles.quickLog}>
        {pendingDoses && (
          <div className={styles.pendingNote}>
            A test in progress will log {pendingDoses} when you finish it.
          </div>
        )}
        <AdditionForm
          open={showForm}
          openLabel="Log a chemical"
          busy={fetcher.state !== "idle"}
          onOpen={() => {
            setFormError(null);
            setLogged(null);
            setShowForm(true);
          }}
          onClose={() => setShowForm(false)}
          onSave={(addition) =>
            fetcher.submit(
              { intent: "saveAddition", chemical: addition.chemical, amountOz: String(addition.amountOz) },
              { method: "post" }
            )
          }
          onError={setFormError}
        />
        {formError && <div className={wizardStyles.additionError}>{formError}</div>}
        {logged && !showForm && <div className={styles.loggedNote}>Logged: {logged}</div>}
      </div>
    </div>
  );
}
