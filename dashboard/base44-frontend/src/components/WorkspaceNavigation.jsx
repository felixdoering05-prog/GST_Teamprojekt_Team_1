import { useId } from 'react';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import './workspace.css';

export default function WorkspaceNavigation({ items, value, onChange, label, tabs = false, className }) {
  const id = useId();
  const List = tabs ? TabsList : 'nav';
  const Control = tabs ? TabsTrigger : 'button';
  if (!items.length) return null;

  return (
    <List className={cn('workspace-navigation', className)} aria-label={label}>
      {items.map(({ value: key, label: title, icon: Icon, detail }) => {
        const detailId = detail ? id + '-' + key : undefined;
        const props = tabs ? { value: key } : {
          type: 'button', 'aria-pressed': value === key, onClick: () => onChange(key),
        };
        return (
          <Control key={key} className="workspace-navigation-control" aria-label={title} aria-describedby={detailId} {...props}>
            {Icon && <Icon size={16} aria-hidden="true" />}
            <span className="min-w-0">
              <span className="block">{title}</span>
              {detail && <span id={detailId} className="workspace-navigation-detail">{detail}</span>}
            </span>
          </Control>
        );
      })}
    </List>
  );
}
