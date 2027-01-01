import { Check, CircleSlash } from 'lucide-react';
import type { NoteBlock } from '@/lib/v1-types';

type NodeColor = NonNullable<NoteBlock['color']>;
const colors: (NodeColor | null)[] = [null, '红', '橙', '黄', '绿', '蓝', '紫'];

type Props = {
  value?: NodeColor | null;
  label?: string;
  disabled?: boolean;
  onChange: (color: NodeColor | null) => void;
};

export function NodeColors({ value = null, label = '颜色', disabled, onChange }: Props) {
  return <div className="node-colors" role="group" aria-label={label}>
    <span>{label}</span>
    <div className="node-swatches">
      {colors.map(color => {
        const name = color ? color + '色' : '默认';
        return <button key={name} type="button" aria-label={name} title={name} disabled={disabled}
          data-node-color={color} aria-pressed={value === color} onClick={() => onChange(color)}>
          <span>{!color ? <CircleSlash/> : value === color && <Check strokeWidth={3}/>}</span>
        </button>;
      })}
    </div>
  </div>;
}
