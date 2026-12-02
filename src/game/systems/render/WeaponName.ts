import { AssetLoader } from '../../../utils/AssetLoader';
import type { WeaponTemplate } from '../../data/WeaponTemplate';

/** Weapon template by id, or undefined if unknown. */
export function findWeaponTemplate(templateId: string): WeaponTemplate | undefined {
  return AssetLoader.getJSON<WeaponTemplate[]>('weapons')?.find((t) => t.id === templateId);
}

/** Display name of a weapon template; falls back to the raw id. */
export function weaponDisplayName(templateId: string): string {
  return findWeaponTemplate(templateId)?.name ?? templateId;
}
