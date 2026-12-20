import { Input } from '@/src/components/form-controls';

export function DateField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <Input value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" accessibilityLabel="Transaction date" />;
}
