import { resourceKey } from '../../engine/ResourceKey';
import type { MetaProfile } from '../meta/MetaProfile';

/** Typed ECS resource key for the persistent player MetaProfile. */
export const Profile = resourceKey<MetaProfile>('Profile');
