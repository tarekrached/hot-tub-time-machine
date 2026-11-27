import { useEffect, useState } from "react";
import { useFetcher, useLoaderData } from "react-router";
import type { Route } from "./+types/_layout.settings.log";
import { getTimeline, updateAdditionAmount, deleteAddition } from "server/db";
import {
  timeSinceLabel,
  formatPhValue,
  formatAddition,
  BROMINE_TABLET,
  ozToTablets,
  tabletsToOz,
  toOz,
} from "shared/chemistry";
import type { AmountUnit } from "shared/chemistry";
import { parseAdditionId, parseAmountOz } from "shared/additions";
import { AmountField } from "~/components/AdditionForm";
import {
  TEST_LABELS,
  MAINTENANCE_LABELS,
  TEST_RANGES,
} from "shared/types";
import type { TestType, MaintenanceType, ChemicalAddition } from "shared/types";
import styles from "~/styles/timeline.module.css";
import wizardStyles from "~/styles/test-wizard.module.css";

export async function loader({ context }: Route.LoaderArgs) {
  const env = context.cloudflare.env as { DB: D1Database };
  const timeline = await getTimeline(env.DB);
  return { timeline };
}

export async function action({ request, context }: Route.ActionArgs) {
  const env = context.cloudflare.env as { DB: D1Database };
  const formData = await request.formData();
  const intent = formData.get("intent");
  const id = parseAdditionId(Number(formData.get("id")));
  if (typeof id !== "number") return id;

  try {
    if (intent === "updateAddition") {
      const amountOz = parseAmountOz(Number(formData.get("amountOz")));
      if (typeof amountOz !== "number") return amountOz;
      await updateAdditionAmount(env.DB, id, amountOz);
      return { ok: true };
    }
    if (intent === "deleteAddition") {
      await deleteAddition(env.DB, id);
      return { ok: true };
    }
  } catch {
    return { error: "Unable to save. Please try again." };
  }
  return { error: "Unknown intent" };
}

// One logged addition with Edit and a two-tap Delete.
function AdditionLine({ addition }: { addition: ChemicalAddition }) {
  const fetcher = useFetcher<typeof action>();
  // Rows hold display names ("Bromine tablet"), not the narrower ChemicalType.
  const isTablet = (addition.chemical as string) === BROMINE_TABLET;
  const [mode, setMode] = useState<"view" | "edit" | "confirmDelete">("view");
  const [value, setValue] = useState("");
  const [unit, setUnit] = useState<AmountUnit>("oz");
  const [error, setError] = useState<string | null>(null);
  const busy = fetcher.state !== "idle";

  useEffect(() => {
    if (!fetcher.data) return;
    if ("error" in fetcher.data) setError(fetcher.data.error);
    else setMode("view");
  }, [fetcher.data]);

  const startEdit = () => {
    setValue(String(isTablet ? ozToTablets(addition.amount_oz) : addition.amount_oz));
    setUnit("oz");
    setError(null);
    setMode("edit");
  };

  const save = () => {
    const amount = Number(value);
    const amountOz = isTablet ? tabletsToOz(amount) : toOz(amount, unit);
    fetcher.submit({ intent: "updateAddition", id: String(addition.id), amountOz: String(amountOz) }, { method: "post" });
  };

  const remove = () => {
    fetcher.submit({ intent: "deleteAddition", id: String(addition.id) }, { method: "post" });
  };

  return (
    <div className={styles.additionLine}>
      <div className={styles.additionRow}>
        <span>{formatAddition(addition.chemical, addition.amount_oz)}</span>
        {mode === "view" && (
          <span className={styles.lineActions}>
            <button className={styles.lineBtn} onClick={startEdit}>Edit</button>
            <button className={styles.lineBtn} onClick={() => { setError(null); setMode("confirmDelete"); }}>Delete</button>
          </span>
        )}
        {mode === "confirmDelete" && (
          <span className={styles.lineActions}>
            <span>Delete?</span>
            <button className={`${styles.lineBtn} ${styles.lineBtnDanger}`} disabled={busy} onClick={remove}>Yes</button>
            <button className={styles.lineBtn} disabled={busy} onClick={() => { setError(null); setMode("view"); }}>No</button>
          </span>
        )}
      </div>
      {mode === "edit" && (
        <div className={styles.editPanel}>
          <AmountField
            label={`${addition.chemical} amount`}
            value={value}
            unit={unit}
            tablets={isTablet}
            onChange={(next) => {
              setValue(next.value);
              setUnit(next.unit);
            }}
          />
          <div className={wizardStyles.btnRow}>
            <button className={wizardStyles.btnPrimary} disabled={busy} onClick={save}>Save</button>
            <button className={wizardStyles.btnSecondary} disabled={busy} onClick={() => { setError(null); setMode("view"); }}>Cancel</button>
          </div>
        </div>
      )}
      {mode !== "view" && error && <div className={wizardStyles.additionError}>{error}</div>}
    </div>
  );
}

export default function LogPage() {
  const { timeline } = useLoaderData<typeof loader>();

  if (timeline.length === 0) {
    return (
      <div className={styles.empty}>
        <p>No activity yet. Start a test session to see your history.</p>
      </div>
    );
  }

  return (
    <div className={styles.timeline}>
      {timeline.map((entry) => {
        if (entry.type === "maintenance" && entry.maintenance) {
          const m = entry.maintenance;
          return (
            <div key={`m-${m.id}`} className={styles.entry}>
              <div className={styles.entryDot} data-type="maintenance" />
              <div className={styles.entryContent}>
                <div className={styles.entryHeader}>
                  <span className={styles.entryTitle}>
                    {MAINTENANCE_LABELS[m.event_type as MaintenanceType]}
                  </span>
                  <span className={styles.entryTime}>
                    {timeSinceLabel(m.created_at)}
                  </span>
                </div>
                {m.notes && (
                  <div className={styles.entryNotes}>{m.notes}</div>
                )}
              </div>
            </div>
          );
        }

        if (entry.type === "session" && entry.session) {
          const s = entry.session;
          const readings = s.readings || [];
          const testGroups: Record<string, typeof readings> = {};
          for (const r of readings) {
            if (!testGroups[r.test_type]) testGroups[r.test_type] = [];
            testGroups[r.test_type].push(r);
          }

          return (
            <div key={`s-${s.id}`} className={styles.entry}>
              <div className={styles.entryDot} data-type="session" />
              <div className={styles.entryContent}>
                <div className={styles.entryHeader}>
                  <span className={styles.entryTitle}>Test Session</span>
                  <span className={styles.entryTime}>
                    {timeSinceLabel(s.started_at)}
                  </span>
                </div>
                <div className={styles.readingsList}>
                  {Object.entries(testGroups).map(([tt, rds]) => {
                    const before = rds.find((r) => r.phase === "before");
                    const after = rds.find((r) => r.phase === "after");
                    const range = TEST_RANGES[tt as TestType];
                    const beforeOk =
                      before &&
                      before.value_ppm >= range.idealMin &&
                      before.value_ppm <= range.idealMax;
                    const afterOk =
                      after &&
                      after.value_ppm >= range.idealMin &&
                      after.value_ppm <= range.idealMax;

                    return (
                      <div key={tt} className={styles.readingRow}>
                        <span className={styles.readingLabel}>
                          {TEST_LABELS[tt as TestType]}
                        </span>
                        <span className={styles.readingValues}>
                          {before && (
                            <span className={beforeOk ? styles.good : styles.bad}>
                              {tt === "ph" ? formatPhValue(before.value_ppm) : before.value_ppm}
                            </span>
                          )}
                          {after && (
                            <>
                              <span className={styles.arrow}> → </span>
                              <span className={afterOk ? styles.good : styles.bad}>
                                {tt === "ph" ? formatPhValue(after.value_ppm) : after.value_ppm}
                              </span>
                            </>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {s.additions.length > 0 && (
                  <div className={styles.entryNotes}>
                    {s.additions.map((addition) => (
                      <AdditionLine key={addition.id} addition={addition} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        }

        if (entry.type === "addition" && entry.addition) {
          const a = entry.addition;
          return (
            <div key={`a-${a.id}`} className={styles.entry}>
              <div className={styles.entryDot} data-type="addition" />
              <div className={styles.entryContent}>
                <div className={styles.entryHeader}>
                  <span className={styles.entryTitle}>Chemical Added</span>
                  <span className={styles.entryTime}>{timeSinceLabel(a.created_at)}</span>
                </div>
                <div className={styles.entryNotes}>
                  <AdditionLine addition={a} />
                </div>
              </div>
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}
