import { Chip, ChipRow } from './ui';
import { addDays, formatDay } from '@/format';

/** A row of upcoming days to pick from, starting at `from`. */
export function DayPicker({ from, days, value, onChange }: { from: string; days: number; value: string; onChange: (day: string) => void }) {
  const options = Array.from({ length: days }, (_, i) => addDays(from, i));
  return (
    <ChipRow>
      {options.map((day) => (
        <Chip key={day} label={formatDay(day)} selected={day === value} onPress={() => onChange(day)} />
      ))}
    </ChipRow>
  );
}
