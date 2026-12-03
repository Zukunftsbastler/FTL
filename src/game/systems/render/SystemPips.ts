import { PIP } from '../../../engine/ui/Theme';
import type { SystemComponent } from '../../components/SystemComponent';

/** Fill and border of one power bar. */
export type PipStyle = { readonly fill: string; readonly border: string };

/**
 * Style of bar `index` (0 = bottom/left) of a system: powered, Zoltan-powered, ion-locked,
 * damaged or free — the same colours in the power panel and in the rooms.
 */
export function systemPipStyle(sys: SystemComponent, index: number): PipStyle {
  if (index < sys.currentPower) return PIP.powered;
  if (index < sys.currentPower + sys.zoltanBonus) return PIP.zoltan;
  if (index >= sys.maxCapacity && index < sys.maxCapacity + sys.ionDamage) return PIP.ion;
  if (index >= sys.maxCapacity) return PIP.damaged;
  return PIP.empty;
}
