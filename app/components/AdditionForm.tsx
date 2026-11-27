import { useState } from "react";
import { BLEACH_CHEMICAL, BROMINE_TABLET, fromOz, tabletsToOz, toOz } from "shared/chemistry";
import type { AmountUnit } from "shared/chemistry";
import { isAdditionInput, parseAdditionInput } from "shared/additions";
import type { AdditionInput } from "shared/additions";
import styles from "~/styles/test-wizard.module.css";

const CHOOSE_CHEMICAL = "";

// An amount box with the oz/tbsp/tsp toggle (or a tablet count). Switching unit
// converts the typed value.
export function AmountField({
  value,
  unit,
  label,
  tablets,
  onChange,
}: {
  value: string;
  unit: AmountUnit;
  label: string;
  tablets?: boolean;
  onChange: (next: { value: string; unit: AmountUnit }) => void;
}) {
  return (
    <div className={styles.recommendationAmount}>
      <input
        type="number"
        inputMode="decimal"
        className={styles.additionInput}
        aria-label={label}
        value={value}
        onChange={(e) => onChange({ value: e.target.value, unit })}
      />
      {tablets ? (
        <span className={styles.unitLabel}>tablets</span>
      ) : (
        <div className={styles.unitToggle}>
          {(["oz", "tbsp", "tsp"] as AmountUnit[]).map((u) => (
            <button
              key={u}
              className={`${styles.unitBtn} ${unit === u ? styles.unitActive : ""}`}
              onClick={() =>
                onChange({ value: String(fromOz(toOz(Number(value) || 0, unit), u)), unit: u })
              }
            >
              {u}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// The "add a chemical" button and form. The parent owns open/closed (so it can
// close on a successful save or a step change) and shows any error itself.
export function AdditionForm({
  open,
  defaultChemical = CHOOSE_CHEMICAL,
  busy,
  openLabel = "+ Add something else",
  onOpen,
  onClose,
  onSave,
  onError,
}: {
  open: boolean;
  defaultChemical?: string;
  busy: boolean;
  openLabel?: string;
  onOpen: () => void;
  onClose: () => void;
  onSave: (addition: AdditionInput) => void;
  onError: (message: string | null) => void;
}) {
  if (!open) {
    return (
      <button className={styles.addChemicalButton} onClick={onOpen}>
        {openLabel}
      </button>
    );
  }
  return <AdditionFields defaultChemical={defaultChemical} busy={busy} onClose={onClose} onSave={onSave} onError={onError} />;
}

// Mounted only while open, so each opening starts from a clean form.
function AdditionFields({
  defaultChemical,
  busy,
  onClose,
  onSave,
  onError,
}: {
  defaultChemical: string;
  busy: boolean;
  onClose: () => void;
  onSave: (addition: AdditionInput) => void;
  onError: (message: string | null) => void;
}) {
  const [chemical, setChemical] = useState(defaultChemical);
  const [otherChemical, setOtherChemical] = useState("");
  const [amount, setAmount] = useState("");
  const [unit, setUnit] = useState<AmountUnit>("oz");

  const handleSave = () => {
    if (chemical === CHOOSE_CHEMICAL) {
      onError("Choose a chemical.");
      return;
    }
    const name = chemical === "Other" ? otherChemical : chemical;
    const value = Number(amount);
    const amountOz = chemical === BROMINE_TABLET ? tabletsToOz(value) : toOz(value, unit);
    const addition = parseAdditionInput({ chemical: name, amountOz });
    if (!isAdditionInput(addition)) {
      onError(addition.error);
      return;
    }
    onError(null);
    onSave(addition);
  };

  return (
    <div className={styles.additionForm}>
      <select className={styles.additionSelect} value={chemical} onChange={(e) => setChemical(e.target.value)}>
        <option value={CHOOSE_CHEMICAL}>Choose chemical…</option>
        <option>{BLEACH_CHEMICAL}</option>
        <option>Baking Soda</option>
        <option>Borax</option>
        <option>Dry Acid (sodium bisulfate)</option>
        <option>Calcium Chloride</option>
        <option>Sodium Bromide</option>
        <option>{BROMINE_TABLET}</option>
        <option>Other</option>
      </select>
      {chemical === "Other" && (
        <input className={styles.additionInput} placeholder="Chemical name" value={otherChemical} onChange={(e) => setOtherChemical(e.target.value)} />
      )}
      <div className={styles.additionAmountRow}>
        <input type="number" inputMode="decimal" className={styles.additionInput} placeholder={chemical === BROMINE_TABLET ? "Tablets" : "Amount"} value={amount} onChange={(e) => setAmount(e.target.value)} />
        {chemical === BROMINE_TABLET ? (
          <span className={styles.unitLabel}>tablets</span>
        ) : (
          <div className={styles.unitToggle}>
            {(["oz", "tbsp", "tsp"] as AmountUnit[]).map((u) => (
              <button key={u} className={`${styles.unitBtn} ${unit === u ? styles.unitActive : ""}`} onClick={() => setUnit(u)}>{u}</button>
            ))}
          </div>
        )}
      </div>
      <div className={styles.btnRow}>
        <button className={styles.btnPrimary} disabled={busy} onClick={handleSave}>Save addition</button>
        <button className={styles.btnSecondary} disabled={busy} onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
