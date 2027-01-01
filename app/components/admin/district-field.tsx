import { SelectField } from "~/components/ui";
import { DIVISIONS } from "~/core/districts";

export const DistrictField = ({ defaultValue, error, onChange }: { defaultValue?: string; error?: string; onChange?: (code: string) => void }) => (
  <SelectField label="জেলা" name="district" defaultValue={defaultValue ?? ""} error={error} onChange={(event) => onChange?.(event.target.value)}>
    <option value="">জেলা বাছুন</option>
    {DIVISIONS.map((division) => <optgroup key={division.en} label={division.bn}>{division.districts.map(([code, bn]) => <option key={code} value={code}>{bn}</option>)}</optgroup>)}
  </SelectField>
);
