import { PrismeIcon, type IconName as PrismeName } from '@shradsoft/ui';

const aliases = {
  library: 'layers',
  plus: 'add',
  x: 'close',
  alert: 'warning',
  grid: 'dashboard',
} satisfies Record<string, PrismeName>;

export type IconName = PrismeName | keyof typeof aliases;

function isAlias(name: IconName): name is keyof typeof aliases {
  return Object.prototype.hasOwnProperty.call(aliases, name);
}

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return (
    <span className={`icon prisme ${className}`} aria-hidden="true">
      <PrismeIcon name={isAlias(name) ? aliases[name] : name} />
    </span>
  );
}
